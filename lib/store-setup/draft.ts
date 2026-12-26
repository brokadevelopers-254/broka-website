// Store setup draft persistence. Text form state in localStorage under the
// app's own per-user key ('store_setup_draft_v1:<uid>'), picked image Blobs in
// IndexedDB so a reloaded draft keeps its photos and resumes uploads.

import { parseStoreType, openingHoursFromJson, type DraftImage } from "./types";
import type { StoreFormState } from "./logic";

const DB_NAME = "broka_store_draft_media_v1";
const STORE_NAME = "blobs";

export function draftKeyFor(userId?: string | null): string {
  return `store_setup_draft_v1:${userId || "guest"}`;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
}

async function idbPut(key: string, blob: Blob): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(blob, key);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); resolve(); };
    });
  } catch {
    // Non-fatal: text draft still saves.
  }
}

async function idbGet(key: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    return await new Promise<Blob | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

async function idbClear(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); resolve(); };
    });
  } catch {
    // ignore
  }
}

function imageJson(img: DraftImage | null): Record<string, unknown> | null {
  if (!img) return null;
  return { path: img.localId ?? null, id: img.id ?? null, url: img.url ?? null };
}

export function writeDraftJson(userId: string, state: StoreFormState): void {
  try {
    localStorage.setItem(
      draftKeyFor(userId),
      JSON.stringify({
        name: state.name,
        slug: state.slug,
        slugEdited: state.slugEdited,
        categories: state.categories,
        description: state.description,
        county: state.county,
        subcounty: state.subcounty,
        landmark: state.landmark,
        lat: state.storeLat,
        lng: state.storeLng,
        store_type: state.storeType,
        opening_hours: (() => {
          const out: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(state.openingHours)) {
            out[k] = v?.allDay ? { all_day: true } : v && (v.open != null || v.close != null) ? { open: v.open, close: v.close } : null;
          }
          return out;
        })(),
        service_areas: state.serviceAreas,
        delivery_note: state.deliveryNote,
        logo: imageJson(state.logo),
        cover: imageJson(state.cover),
        photos: state.photos.map(imageJson),
        email: state.email,
        public_phone: state.publicPhone,
        whatsapp_phone: state.whatsappPhone,
      }),
    );
  } catch {
    // quota or private mode
  }
}

export function syncDraftBlobs(currentLocalIds: Set<string>, blobs: Map<string, Blob>): void {
  for (const [localId, blob] of blobs) {
    if (currentLocalIds.has(localId)) void idbPut(localId, blob);
  }
}

export async function saveStoreDraft(
  userId: string,
  state: StoreFormState,
  blobs: Map<string, Blob>,
): Promise<void> {
  if (state.isEditing) return;
  writeDraftJson(userId, state);
  const ids = new Set<string>();
  const collect = (img: DraftImage | null | undefined) => {
    if (img?.localId) ids.add(img.localId);
  };
  collect(state.logo);
  collect(state.cover);
  for (const p of state.photos) collect(p);
  syncDraftBlobs(ids, blobs);
  // Remove blobs no longer referenced by the draft.
  for (const key of Array.from(blobs.keys())) {
    if (!ids.has(key)) blobs.delete(key);
  }
}

export function hasStoreDraft(userId?: string | null): boolean {
  try {
    return localStorage.getItem(draftKeyFor(userId)) != null;
  } catch {
    return false;
  }
}

export async function discardStoreDraft(userId?: string | null): Promise<void> {
  try {
    localStorage.removeItem(draftKeyFor(userId));
  } catch {
    // ignore
  }
  await idbClear();
}

export interface RestoredStoreDraft {
  fields: Partial<StoreFormState>;
  blobs: Map<string, Blob>;
  uploadedIds: Record<string, string>;
  uploadedPreviews: Record<string, string>;
  unfinishedUploads: Array<{ localId: string; purpose: "store_logo" | "store_cover" | "store_photo" }>;
}

export async function loadStoreDraft(
  userId: string,
  owner: StoreFormState["owner"],
): Promise<RestoredStoreDraft | null> {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(draftKeyFor(userId));
  } catch {
    return null;
  }
  if (!raw) return null;

  let d: Record<string, unknown>;
  try {
    d = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }

  const blobs = new Map<string, Blob>();
  const uploadedIds: Record<string, string> = {};
  const uploadedPreviews: Record<string, string> = {};
  const unfinishedUploads: RestoredStoreDraft["unfinishedUploads"] = [];

  async function restoreImage(rawImg: unknown, purpose: "store_logo" | "store_cover" | "store_photo"): Promise<DraftImage | null> {
    if (!rawImg || typeof rawImg !== "object") return null;
    const r = rawImg as Record<string, unknown>;
    const localId = typeof r.path === "string" && r.path ? r.path : undefined;
    const id = typeof r.id === "string" && r.id ? r.id : null;
    const url = typeof r.url === "string" && r.url ? r.url : null;
    let blob: Blob | null = null;
    if (localId) {
      blob = await idbGet(localId);
      if (blob) blobs.set(localId, blob);
    }
    // Matches DraftImage.fromJson: without an id or surviving local file, drop it.
    if (!id && !blob) return null;
    if (localId && id) {
      uploadedIds[localId] = id;
      if (url) uploadedPreviews[localId] = url;
    } else if (localId && blob) {
      unfinishedUploads.push({ localId, purpose });
    }
    return { localId, id, url: url ?? undefined };
  }

  const logo = await restoreImage(d.logo, "store_logo");
  const cover = await restoreImage(d.cover, "store_cover");
  const photos: DraftImage[] = [];
  if (Array.isArray(d.photos)) {
    for (const p of d.photos) {
      const img = await restoreImage(p, "store_photo");
      if (img) photos.push(img);
    }
  }

  let categories = Array.isArray(d.categories) ? d.categories.filter((c): c is string => typeof c === "string") : [];
  if (!categories.length && typeof d.category === "string") categories = [d.category];

  const email = typeof d.email === "string" ? d.email : "";
  const emailVerified = Boolean(owner && owner.emailVerified && (owner.email ?? "").trim().toLowerCase() === email.trim().toLowerCase());

  const fields: Partial<StoreFormState> = {
    name: typeof d.name === "string" ? d.name : "",
    slug: typeof d.slug === "string" ? d.slug : "",
    slugEdited: d.slugEdited === true,
    categories,
    description: typeof d.description === "string" ? d.description : "",
    county: typeof d.county === "string" ? d.county : null,
    subcounty: typeof d.subcounty === "string" ? d.subcounty : null,
    landmark: typeof d.landmark === "string" ? d.landmark : "",
    storeLat: typeof d.lat === "number" ? d.lat : null,
    storeLng: typeof d.lng === "number" ? d.lng : null,
    storeType: parseStoreType(d.store_type),
    openingHours: openingHoursFromJson(d.opening_hours),
    serviceAreas: Array.isArray(d.service_areas) ? d.service_areas.filter((s): s is string => typeof s === "string") : [],
    deliveryNote: typeof d.delivery_note === "string" ? d.delivery_note : "",
    logo,
    cover,
    photos,
    email,
    emailVerified,
    emailToken: null,
    publicPhone: typeof d.public_phone === "string" ? d.public_phone : "",
    whatsappPhone: typeof d.whatsapp_phone === "string" ? d.whatsapp_phone : "",
  };
  return { fields, blobs, uploadedIds, uploadedPreviews, unfinishedUploads };
}
