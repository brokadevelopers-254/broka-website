"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PhotoUploadIncomplete, PhotoUploadTracker, type PhotoUploadPurpose } from "@/lib/sell/photo-uploads";
import { canonicalCounty } from "@/lib/sell/kenya-locations";
import { galleryImageBlob } from "@/lib/sell/image-utils";
import { randomLocalId } from "@/lib/sell/image-utils";
import { StoreApiError, friendlyStoreError, storeFetch } from "@/lib/store-setup/api";
import { discardStoreDraft, loadStoreDraft, saveStoreDraft, writeDraftJson } from "@/lib/store-setup/draft";
import {
  DEFAULT_LINK_PREFIX,
  MAX_PHOTOS,
  buildCreatePayload,
  buildSectionPayload,
  canUseAccountEmail,
  deliversNationwide,
  emailLooksValid,
  firstIncompleteStoreStep,
  initialFormState,
  linkProblem,
  mapLaunchProblem,
  normalizePublicPhone,
  normalizeWhatsappPhone,
  publicPhoneProblemOf,
  sameEmail,
  setDayHours,
  setEmailInState,
  storeCategoryFromAny,
  suggestLink,
  validateStoreStep,
  whatsappPhoneProblemOf,
  type SetupProblem,
  type StoreFormState,
} from "@/lib/store-setup/logic";
import {
  OPENING_DAY_KEYS,
  ownerCanOpenStore,
  ownerProfileFromJson,
  storeFromJson,
  type DraftImage,
  type OpeningHoursDay,
  type Store,
  type StoreSetupStep,
  type StoreType,
} from "@/lib/store-setup/types";
import { guessCounty } from "@/lib/sell/kenya-locations";
import type { UploadedAssetResponse } from "@/lib/sell/photo-uploads";

interface LinkCheckResponse {
  available?: boolean;
  reason?: string | null;
  suggestion?: string | null;
  url?: string | null;
}

export interface FormControllerOptions {
  userId: string;
  mode: "create" | "edit";
  existingStore?: Store | null;
}

export function useStoreFormController({ userId, mode, existingStore = null }: FormControllerOptions) {
  const isEditing = mode === "edit" && existingStore != null;

  const [state, setState] = useState<StoreFormState>(() => {
    const base = initialFormState();
    if (!isEditing || !existingStore) return base;
    return stateFromExisting(existingStore, base);
  });

  const stateRef = useRef(state);
  stateRef.current = state;

  const blobsRef = useRef(new Map<string, Blob>());
  const draftLoadedRef = useRef(false);
  const linkSeqRef = useRef(0);
  const linkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressLinkRef = useRef(false);

  const [needsBusiness, setNeedsBusiness] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [linkSuggestion, setLinkSuggestion] = useState<string | null>(null);
  const [linkCheckTick, setLinkCheckTick] = useState(0);
  const [, setUploadTick] = useState(0);

  // Single tracker handles all three store image purposes; each localId remembers its own purpose.
  const trackerRef = useRef<PhotoUploadTracker | null>(null);
  if (!trackerRef.current) {
    trackerRef.current = new PhotoUploadTracker(async (form) => {
      return storeFetch<UploadedAssetResponse>("media/images", { method: "POST", body: form });
    });
  }

  useEffect(() => {
    const unsub = trackerRef.current!.subscribe(() => {
      // Sync finished asset ids into draft images (mirrors _syncUploads).
      setState((prev) => {
        const syncOne = (img: DraftImage | null): DraftImage | null => {
          if (!img || !img.localId || img.id) return img;
          const entry = trackerRef.current!.stateFor(img.localId);
          if (entry?.status === "done" && entry.assetId) {
            return { ...img, id: entry.assetId, url: entry.preview || img.url };
          }
          return img;
        };
        const newLogo = syncOne(prev.logo);
        const newCover = syncOne(prev.cover);
        const newPhotos = prev.photos.map((p) => syncOne(p)!);
        if (newLogo === prev.logo && newCover === prev.cover && newPhotos.every((p, i) => p === prev.photos[i])) {
          return prev;
        }
        return { ...prev, logo: newLogo, cover: newCover, photos: newPhotos };
      });
      setUploadTick((n) => n + 1);
    });
    return unsub;
  }, []);

  // Keep blobs map clean and revoke object URLs on unmount.
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (linkTimerRef.current) clearTimeout(linkTimerRef.current);
    };
  }, []);

  const runLinkCheck = useCallback((slug: string, immediate = false) => {
    if (linkTimerRef.current) clearTimeout(linkTimerRef.current);
    const seq = ++linkSeqRef.current;
    const local = linkProblem(slug);
    if (local != null) {
      setLinkSuggestion(null);
      setState((prev) => ({
        ...prev,
        linkStatus: "invalid",
        linkMessage: slug.length === 0 ? null : local,
        checkedSlug: null,
      }));
      return;
    }
    setLinkSuggestion(null);
    setState((prev) => ({ ...prev, linkStatus: "checking", linkMessage: null }));

    linkTimerRef.current = setTimeout(() => {
      void (async () => {
        try {
          const data = await storeFetch<LinkCheckResponse>(`stores/name-available?name=${encodeURIComponent(slug)}`);
          if (seq !== linkSeqRef.current) return;
          let prefix: string | undefined;
          if (data.url && data.url.endsWith(slug)) {
            prefix = data.url.slice(0, data.url.length - slug.length).replace(/^https?:\/\//, "");
          }
          setState((prev) => ({
            ...prev,
            checkedSlug: slug,
            linkStatus: data.available ? "available" : "unavailable",
            linkMessage: data.reason ?? null,
            linkPrefix: prefix || prev.linkPrefix || DEFAULT_LINK_PREFIX,
          }));
          setLinkSuggestion(data.suggestion ?? null);
        } catch (err) {
          if (seq !== linkSeqRef.current) return;
          const status = err instanceof StoreApiError ? err.status : undefined;
          setState((prev) => ({
            ...prev,
            linkStatus: "error",
            linkMessage: status === 429 ? "Too many checks - wait a moment, then tap Retry." : friendlyStoreError(err, "Couldn't check the link."),
          }));
        }
      })();
    }, immediate ? 0 : 450);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const raw = await storeFetch<Record<string, unknown>>("auth/me");
      const owner = ownerProfileFromJson(raw);
      setState((prev) => ({ ...prev, owner }));

      if (mode === "create") {
        const restored = await loadStoreDraft(userId, owner);
        if (restored) {
          blobsRef.current = restored.blobs;
          trackerRef.current!.restore(restored.uploadedIds, restored.uploadedPreviews);
          suppressLinkRef.current = true;
          setState((prev) => ({ ...prev, ...restored.fields, owner }));
          suppressLinkRef.current = false;
          for (const u of restored.unfinishedUploads) {
            const blob = restored.blobs.get(u.localId);
            if (blob) trackerRef.current!.start(u.localId, blob, u.purpose).catch(() => undefined);
          }
          const restoredSlug = restored.fields.slug ?? "";
          if (restoredSlug) runLinkCheck(restoredSlug, true);
          setNeedsBusiness(!ownerCanOpenStore(owner));
          draftLoadedRef.current = true;
          setLoading(false);
          return;
        }
        const name = (owner.businessName ?? "").trim();
        const slug = suggestLink(name);
        const mapped = storeCategoryFromAny(owner.businessCategory);
        suppressLinkRef.current = true;
        setState((prev) => ({
          ...prev,
          owner,
          name,
          slug,
          slugEdited: false,
          categories: mapped ? [mapped] : [],
          description: (owner.businessDescription ?? "").trim(),
          county: guessCounty(owner.businessLocation),
          subcounty: null,
          landmark: "",
        }));
        suppressLinkRef.current = false;
        setNeedsBusiness(!ownerCanOpenStore(owner));
        if (slug) runLinkCheck(slug, true);
      }
      draftLoadedRef.current = true;
      setLoading(false);
    } catch (err) {
      setLoadError(friendlyStoreError(err, "Couldn't load your store details."));
      setLoading(false);
    }
  }, [mode, runLinkCheck, userId]);

  useEffect(() => {
    draftLoadedRef.current = false;
    void load();
  }, [load]);

  // Debounced draft save (300ms) matching Flutter's _changed.
  useEffect(() => {
    if (isEditing || loading || !draftLoadedRef.current) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      void saveStoreDraft(userId, stateRef.current, blobsRef.current);
    }, 300);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [state, isEditing, loading, userId]);

  // Flush text draft on pagehide so closing mid-typing loses nothing.
  useEffect(() => {
    if (isEditing) return;
    const flush = () => {
      if (draftLoadedRef.current) writeDraftJson(userId, stateRef.current);
    };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, [isEditing, userId]);

  // Retry link when user clicks Retry.
  useEffect(() => {
    if (linkCheckTick > 0) {
      runLinkCheck(stateRef.current.slug, true);
    }
  }, [linkCheckTick, runLinkCheck]);

  const update = useCallback((fn: (prev: StoreFormState) => StoreFormState) => {
    setState((prev) => fn(prev));
  }, []);

  const actions = {
    setName(v: string) {
      update((prev) => {
        if (!prev.slugEdited && !isEditing) {
          const suggested = suggestLink(v);
          if (suggested !== prev.slug) {
            // Run link check after state commit.
            queueMicrotask(() => runLinkCheck(suggested));
            return { ...prev, name: v, slug: suggested, linkMessage: null };
          }
        }
        return { ...prev, name: v };
      });
    },
    setSlug(v: string) {
      if (isEditing) return;
      const next = v.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
      runLinkCheck(next);
      update((prev) => ({ ...prev, slugEdited: true, slug: next }));
    },
    useSuggestedLink() {
      if (linkSuggestion) actions.setSlug(linkSuggestion);
    },
    retryLinkCheck() {
      setLinkCheckTick((n) => n + 1);
    },
    setStoreType(type: StoreType) {
      update((prev) => ({ ...prev, storeType: type }));
    },
    toggleCategory(name: string) {
      update((prev) => ({
        ...prev,
        categories: prev.categories.includes(name) ? prev.categories.filter((c) => c !== name) : [...prev.categories, name],
      }));
    },
    setDescription(v: string) {
      update((prev) => ({ ...prev, description: v }));
    },
    setCounty(v: string | null) {
      update((prev) => (v === prev.county ? prev : { ...prev, county: v, subcounty: null }));
    },
    setSubcounty(v: string | null) {
      update((prev) => ({ ...prev, subcounty: v }));
    },
    setLandmark(v: string) {
      update((prev) => ({ ...prev, landmark: v }));
    },
    setStorePin(lat: number, lng: number) {
      update((prev) => ({ ...prev, storeLat: lat, storeLng: lng }));
    },
    clearStorePin() {
      update((prev) => ({ ...prev, storeLat: null, storeLng: null }));
    },
    setDayHours(day: string, value: OpeningHoursDay | null) {
      update((prev) => ({ ...prev, openingHours: setDayHours(prev.openingHours, day, value) }));
    },
    applyTypicalHours() {
      const hours: Record<string, OpeningHoursDay | null> = {};
      for (const d of OPENING_DAY_KEYS) hours[d] = d === "sun" ? null : { open: "08:00", close: "18:00" };
      update((prev) => ({ ...prev, openingHours: hours }));
    },
    applyAllDayHours() {
      const hours: Record<string, OpeningHoursDay | null> = {};
      for (const d of OPENING_DAY_KEYS) hours[d] = { allDay: true };
      update((prev) => ({ ...prev, openingHours: hours }));
    },
    clearOpeningHours() {
      update((prev) => {
        const hours: Record<string, OpeningHoursDay | null> = {};
        for (const d of OPENING_DAY_KEYS) hours[d] = null;
        return { ...prev, openingHours: hours };
      });
    },
    toggleServiceArea(county: string) {
      update((prev) => ({
        ...prev,
        serviceAreas: prev.serviceAreas.includes(county) ? prev.serviceAreas.filter((c) => c !== county) : [...prev.serviceAreas, county],
      }));
    },
    setNationwide(value: boolean) {
      update((prev) => ({ ...prev, serviceAreas: value ? ["Nationwide"] : [] }));
    },
    setDeliveryNote(v: string) {
      update((prev) => ({ ...prev, deliveryNote: v.slice(0, 200) }));
    },

    // Images
    async setLogoBlob(rawBlob: Blob) {
      const blob = await prepareBlob(rawBlob);
      const prev = stateRef.current.logo;
      if (prev?.localId) forgetImage(prev.localId);
      const localId = randomLocalId();
      blobsRef.current.set(localId, blob);
      update((s) => ({ ...s, logo: { localId, id: null } }));
      trackerRef.current!.start(localId, blob, "store_logo").catch(() => undefined);
    },
    removeLogo() {
      const prev = stateRef.current.logo;
      if (prev?.localId) forgetImage(prev.localId);
      update((s) => ({ ...s, logo: null }));
    },
    async setCoverBlob(rawBlob: Blob) {
      const blob = await prepareBlob(rawBlob);
      const prev = stateRef.current.cover;
      if (prev?.localId) forgetImage(prev.localId);
      const localId = randomLocalId();
      blobsRef.current.set(localId, blob);
      update((s) => ({ ...s, cover: { localId, id: null } }));
      trackerRef.current!.start(localId, blob, "store_cover").catch(() => undefined);
    },
    removeCover() {
      const prev = stateRef.current.cover;
      if (prev?.localId) forgetImage(prev.localId);
      update((s) => ({ ...s, cover: null }));
    },
    async addPhotoBlobs(rawBlobs: Blob[]) {
      for (const raw of rawBlobs) {
        if (stateRef.current.photos.length >= MAX_PHOTOS) break;
        const blob = await prepareBlob(raw);
        const localId = randomLocalId();
        blobsRef.current.set(localId, blob);
        update((s) => (s.photos.length < MAX_PHOTOS ? { ...s, photos: [...s.photos, { localId, id: null }] } : s));
        trackerRef.current!.start(localId, blob, "store_photo").catch(() => undefined);
      }
    },
    async replacePhotoBlob(index: number, rawBlob: Blob) {
      const blob = await prepareBlob(rawBlob);
      const old = stateRef.current.photos[index];
      if (!old) return;
      if (old.localId) forgetImage(old.localId);
      const localId = randomLocalId();
      blobsRef.current.set(localId, blob);
      update((s) => {
        const next = [...s.photos];
        next[index] = { localId, id: null };
        return { ...s, photos: next };
      });
      trackerRef.current!.start(localId, blob, "store_photo").catch(() => undefined);
    },
    removePhoto(index: number) {
      const old = stateRef.current.photos[index];
      if (!old) return;
      if (old.localId) forgetImage(old.localId);
      update((s) => ({ ...s, photos: s.photos.filter((_, i) => i !== index) }));
    },
    retryImageUpload(localId: string) {
      const blob = blobsRef.current.get(localId);
      if (!blob) return;
      // Purpose comes from which slot holds this localId.
      const s = stateRef.current;
      const purpose: PhotoUploadPurpose =
        s.logo?.localId === localId ? "store_logo" : s.cover?.localId === localId ? "store_cover" : "store_photo";
      trackerRef.current!.start(localId, blob, purpose).catch(() => undefined);
    },
    retryUploads() {
      const s = stateRef.current;
      const retry = (img: DraftImage | null, purpose: PhotoUploadPurpose) => {
        if (img?.localId && !img.id) {
          const b = blobsRef.current.get(img.localId);
          if (b) trackerRef.current!.start(img.localId, b, purpose).catch(() => undefined);
        }
      };
      retry(s.logo, "store_logo");
      retry(s.cover, "store_cover");
      for (const p of s.photos) retry(p, "store_photo");
    },

    // Email & contact
    setEmail(v: string) {
      update((prev) => setEmailInState(prev, v));
    },
    useAccountEmail() {
      const o = stateRef.current.owner;
      if (o?.email) update((prev) => setEmailInState(prev, o.email!));
    },
    setPublicPhone(v: string) {
      update((prev) => ({ ...prev, publicPhone: v }));
    },
    setWhatsappPhone(v: string) {
      update((prev) => ({ ...prev, whatsappPhone: v }));
    },
    usePublicPhoneAsWhatsapp() {
      const n = normalizePublicPhone(stateRef.current.publicPhone);
      if (n != null) update((prev) => ({ ...prev, whatsappPhone: n }));
    },
  };

  function forgetImage(localId: string) {
    trackerRef.current!.forget([localId]);
    blobsRef.current.delete(localId);
  }

  async function prepareBlob(raw: Blob): Promise<Blob> {
    if (raw.type === "image/jpeg") return raw;
    try {
      return await galleryImageBlob(raw);
    } catch {
      return raw;
    }
  }

  // Keep local UI-only email verification flags in hook state.
  const [emailCodeSent, setEmailCodeSentState] = useState(false);
  const [debugEmailCode, setDebugEmailCode] = useState<string | null>(null);

  // Wrap email action so changing the address clears pending OTP state.
  actions.setEmail = (v: string) => {
    const prev = stateRef.current;
    if (!sameEmail(v, prev.email)) {
      setEmailCodeSentState(false);
      setDebugEmailCode(null);
    }
    update((s) => setEmailInState(s, v));
  };

  async function sendCodeFlow(): Promise<string | null> {
    const s = stateRef.current;
    if (!emailLooksValid(s.email)) return "Enter a valid email address.";
    setBusy(true);
    try {
      const res = await storeFetch<{ debug_code?: string | null }>("stores/email/request-code", {
        method: "POST",
        body: { email: s.email.trim() },
      });
      setEmailCodeSentState(true);
      setDebugEmailCode(res.debug_code ?? null);
      return null;
    } catch (err) {
      if (err instanceof StoreApiError && err.status === 429) {
        return "You've asked for several codes. Wait a few minutes, then try again.";
      }
      return friendlyStoreError(err, "Couldn't send the code. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyEmailCode(code: string): Promise<string | null> {
    const s = stateRef.current;
    if (code.trim().length < 4) return "Enter the code from the email.";
    setBusy(true);
    try {
      const res = await storeFetch<{ email_verify_token?: string }>("stores/email/verify", {
        method: "POST",
        body: { email: s.email.trim(), code: code.trim() },
      });
      if (!res.email_verify_token) throw new Error("Verification token missing.");
      setEmailCodeSentState(false);
      setDebugEmailCode(null);
      update((prev) => ({ ...prev, emailVerified: true, emailToken: res.email_verify_token! }));
      return null;
    } catch (err) {
      return friendlyStoreError(err, "Couldn't verify that code. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function emailMetaReset() {
    setEmailCodeSentState(false);
    setDebugEmailCode(null);
  }

  async function resolveImageIds() {
    const s = stateRef.current;
    const lookup = (id: string) => blobsRef.current.get(id);
    const single = async (img: DraftImage | null, label: string): Promise<string | null> => {
      if (!img) return null;
      if (img.id) return img.id;
      if (!img.localId) return null;
      try {
        const ids = await trackerRef.current!.idsFor([img.localId], lookup);
        return ids[0] ?? null;
      } catch (err) {
        const reason = err instanceof PhotoUploadIncomplete ? err.message : friendlyStoreError(err, "Upload failed");
        throw { message: `${label} couldn't be uploaded (${reason}). Try again, or remove it.` } as SetupProblem;
      }
    };

    const logoId = await single(s.logo, "Your logo");
    const coverId = await single(s.cover, "Your cover photo");
    const photoIds: string[] = [];
    for (let i = 0; i < s.photos.length; i++) {
      const id = await single(s.photos[i], `Shop photo ${i + 1}`);
      if (id) photoIds.push(id);
    }
    return { logoId, coverId, photoIds };
  }

  function applyProblem(p: SetupProblem) {
    if (p.needsBusiness) setNeedsBusiness(true);
    if (p.linkUnavailable) {
      update((s) => ({ ...s, linkStatus: "unavailable", linkMessage: p.message, checkedSlug: s.slug }));
    }
    if (p.clearEmailVerification) {
      emailMetaReset();
      update((s) => ({ ...s, emailVerified: false, emailToken: null }));
    }
  }

  async function launch(): Promise<{ store: Store | null; problem: SetupProblem | null }> {
    const incomplete = firstIncompleteStoreStep(stateRef.current);
    if (incomplete != null) {
      return { store: null, problem: { message: validateStoreStep(incomplete, stateRef.current)!, step: incomplete } };
    }
    setBusy(true);
    try {
      const imgs = await resolveImageIds();
      const payload = buildCreatePayload(stateRef.current, imgs);
      const raw = await storeFetch<unknown>("stores", { method: "POST", body: payload });
      const store = storeFromJson(raw);
      if (!store) throw { message: "The server did not return the new store. Try again." } as SetupProblem;
      await discardStoreDraft(userId);
      return { store, problem: null };
    } catch (err) {
      if (err && typeof err === "object" && "message" in err && !(err instanceof StoreApiError) && !("status" in err)) {
        return { store: null, problem: err as SetupProblem };
      }
      const status = err instanceof StoreApiError ? err.status : undefined;
      const p = mapLaunchProblem(status, friendlyStoreError(err, "Something went wrong. Try again."), stateRef.current.storeType);
      applyProblem(p);
      return { store: null, problem: p };
    } finally {
      setBusy(false);
    }
  }

  async function saveSection(step: StoreSetupStep): Promise<{ store: Store | null; problem: SetupProblem | null }> {
    if (!existingStore) return { store: null, problem: { message: "Nothing to save.", step: null } };
    const s = stateRef.current;
    const problem = validateStoreStep(step, s);
    if (problem) return { store: null, problem: { message: problem, step } };
    if (step === "type" && s.storeType === "physical" && (!s.county || !s.subcounty?.trim())) {
      return {
        store: null,
        problem: {
          message: "A physical store needs your county and area. Add them under Where to find you, then switch the type again.",
          step: "location",
        },
      };
    }
    setBusy(true);
    try {
      const imgs = await resolveImageIds();
      const payload = buildSectionPayload(step, s, imgs);
      const raw = await storeFetch<unknown>(`stores/${encodeURIComponent(existingStore.id)}`, { method: "PATCH", body: payload });
      const store = storeFromJson(raw);
      if (!store) throw { message: "The server did not return the updated store." } as SetupProblem;
      return { store, problem: null };
    } catch (err) {
      if (err && typeof err === "object" && "message" in err && !(err instanceof StoreApiError) && !("status" in err)) {
        return { store: null, problem: err as SetupProblem };
      }
      const status = err instanceof StoreApiError ? err.status : undefined;
      const p = mapLaunchProblem(status, friendlyStoreError(err, "Something went wrong. Try again."), stateRef.current.storeType);
      applyProblem(p);
      return { store: null, problem: p };
    } finally {
      setBusy(false);
    }
  }

  const objectUrlCacheRef = useRef(new Map<string, string>());

  function imageSrc(img: DraftImage | null | undefined): string | null {
    if (!img) return null;
    if (img.localId && blobsRef.current.has(img.localId)) {
      const cache = objectUrlCacheRef.current;
      let url = cache.get(img.localId);
      if (!url) {
        url = URL.createObjectURL(blobsRef.current.get(img.localId)!);
        cache.set(img.localId, url);
      }
      return url;
    }
    if (img.url) return img.url;
    if (img.localId) {
      const preview = trackerRef.current!.stateFor(img.localId)?.preview;
      if (preview) return preview;
    }
    return null;
  }

  const computed = {
    canUseAccountEmail: canUseAccountEmail(state),
    deliversNationwide: deliversNationwide(state),
    normalizedPublicPhone: normalizePublicPhone(state.publicPhone),
    normalizedWhatsappPhone: normalizeWhatsappPhone(state.whatsappPhone),
    publicPhoneProblem: publicPhoneProblemOf(state.publicPhone),
    whatsappPhoneProblem: whatsappPhoneProblemOf(state.whatsappPhone),
    hasStorePin: state.storeLat != null && state.storeLng != null,
    hasAnyImageFailed:
      [state.logo, state.cover, ...state.photos].some(
        (img) => img?.localId && !img.id && trackerRef.current!.stateFor(img.localId)?.status === "failed",
      ),
  };

  return {
    state,
    update,
    actions,
    needsBusiness,
    setNeedsBusiness,
    loading,
    loadError,
    reload: load,
    busy,
    linkSuggestion,
    emailCodeSent,
    debugEmailCode,
    sendEmailCode: sendCodeFlow,
    verifyEmailCode,
    resetEmailMeta: emailMetaReset,
    tracker: trackerRef.current,
    blobsRef,
    imageSrc,
    launch,
    saveSection,
    computed,
    draftLoadedRef,
    canonicalCounty,
  };
}

export type StoreFormController = ReturnType<typeof useStoreFormController>;

function stateFromExisting(s: Store, base: StoreFormState): StoreFormState {
  const county = canonicalCounty(s.county) ?? s.county;
  const logo: DraftImage | null = s.logo
    ? { id: s.logo.id, url: s.logo.thumb }
    : s.logoUrl
      ? { url: s.logoUrl }
      : null;
  const cover: DraftImage | null = s.cover ? { id: s.cover.id, url: s.cover.medium } : null;
  const photos: DraftImage[] = s.photoImages.length
    ? s.photoImages.map((p) => ({ id: p.id, url: p.thumb }))
    : s.photos.map((p) => ({ url: p }));
  const hours = s.openingHours ?? base.openingHours;
  let linkPrefix = DEFAULT_LINK_PREFIX;
  if (s.url.endsWith(s.slug) && s.slug) {
    linkPrefix = s.url.slice(0, s.url.length - s.slug.length).replace(/^https?:\/\//, "");
  }
  return {
    ...base,
    isEditing: true,
    name: s.name,
    slug: s.slug,
    slugEdited: true,
    categories: [...s.categories],
    description: s.description ?? "",
    county,
    subcounty: s.subcounty,
    landmark: s.locationDescription ?? "",
    storeType: s.storeType,
    openingHours: hours,
    serviceAreas: [...s.serviceAreas],
    deliveryNote: s.deliveryNote ?? "",
    storeLat: s.lat,
    storeLng: s.lng,
    logo,
    cover,
    photos,
    email: s.businessEmail ?? "",
    emailVerified: s.businessEmailVerified,
    emailToken: null,
    publicPhone: s.publicPhone ?? "",
    whatsappPhone: s.whatsappPhone ?? "",
    linkStatus: "available",
    checkedSlug: s.slug,
    linkPrefix,
    savedEmail: s.businessEmail,
    existingEmailVerified: s.businessEmailVerified,
  };
}
