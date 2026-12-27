"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import type { SessionUser } from "@/lib/auth/shared";
import { sellFetch, SellApiError, isImageGoneError } from "@/lib/sell/client";
import {
  DEFAULT_LAT,
  DEFAULT_LNG,
  createInitialWizardData,
  listingPayloadFor,
  type SellWizardData,
} from "@/lib/sell/types";
import { SELL_STEP, SELL_TOTAL_STEPS, resumableStep, stepAfterZeno } from "@/lib/sell/flow";
import { categoryTreeFromJson, type CategoryNode } from "@/lib/sell/category-search";
import { galleryImageBlob, randomLocalId } from "@/lib/sell/image-utils";
import {
  PhotoUploadIncomplete,
  PhotoUploadTracker,
  type PhotoUploadEntry,
} from "@/lib/sell/photo-uploads";
import {
  clearDraftStorage,
  loadDraft,
  persistPhotoBlob,
  removeStoredPhotoBlob,
  saveDraftJsonSync,
} from "@/lib/sell/draft-store";
import { feeStateFromJson } from "@/lib/sell/listing-fee";
import {
  PREMIUM_FEATURE,
  premiumCanUse,
  premiumHasPlan,
  premiumIncludes,
  premiumLeft,
  premiumStatusFromJson,
  type PremiumStatus,
} from "@/lib/sell/premium";
import { zenoDescribeTurnFromJson, zenoListingDraft, type ZenoDescribeTurn } from "@/lib/sell/zeno";

import { PhotosStep } from "./PhotosStep";
import { CategoryStep, SubcategoryStep } from "./CategoryStep";
import { DetailsStep } from "./DetailsStep";
import { DescriptionStep } from "./DescriptionStep";
import { PriceStep } from "./PriceStep";
import { StockStep } from "./StockStep";
import { LocationStep } from "./LocationStep";
import { ShowcaseStep } from "./ShowcaseStep";
import { ReviewStep } from "./ReviewStep";
import { GoLiveStep } from "./GoLiveStep";
import { ListingCameraModal } from "./ListingCameraModal";
import { ZenoAutolistModal } from "./ZenoAutolistModal";
import { ZenoDescribeModal } from "./ZenoDescribeModal";
import { ZenoPricingModal } from "./ZenoPricingModal";
import { PremiumUpsellModal, type UpsellOptions } from "./PremiumUpsellModal";

/** Port of the SellFlow navigation stack + SellWizardData owner for web. */
export function SellWizard({
  user,
  presetStoreId = null,
}: {
  user: SessionUser;
  presetStoreId?: string | null;
}) {
  const router = useRouter();
  const [data, setDataState] = useState<SellWizardData>(() => ({
    ...createInitialWizardData(),
    ...(presetStoreId ? { storeId: presetStoreId } : {}),
  }));
  const dataRef = useRef(data);
  dataRef.current = data;
  const updateData = useCallback((next: SellWizardData) => {
    dataRef.current = next;
    setDataState(next);
  }, []);

  const [hydrated, setHydrated] = useState(false);
  const hydratedRef = useRef(false);
  const [step, setStep] = useState<number>(1);
  const [subcategoryNode, setSubcategoryNode] = useState<CategoryNode | null>(null);
  const [catQuery, setCatQuery] = useState("");

  const [tree, setTree] = useState<CategoryNode[]>([]);
  const [treeLoading, setTreeLoading] = useState(true);
  const [treeFailed, setTreeFailed] = useState(false);
  const [treeRetry, setTreeRetry] = useState(0);

  const trackerRef = useRef<PhotoUploadTracker | null>(null);
  if (trackerRef.current == null) trackerRef.current = new PhotoUploadTracker();
  const photoBlobsRef = useRef<Map<string, Blob>>(new Map());
  const photoUrlsRef = useRef<Record<string, string>>({});
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [uploadEntries, setUploadEntries] = useState<Record<string, PhotoUploadEntry>>({});
  const [showDraftBanner, setShowDraftBanner] = useState(false);
  const [photosError, setPhotosError] = useState<string | null>(null);
  const [catError, setCatError] = useState<string | null>(null);
  const [descError, setDescError] = useState<string | null>(null);

  const coverBlobRef = useRef<Blob | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const coverUploadedRef = useRef<{ key: string; id: string } | null>(null);

  const [premium, setPremium] = useState<PremiumStatus | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [autolistOpen, setAutolistOpen] = useState(false);
  const [describeOpen, setDescribeOpen] = useState(false);
  const [describeTurn, setDescribeTurn] = useState<ZenoDescribeTurn | null>(null);
  const [zenoWriting, setZenoWriting] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [upsell, setUpsell] = useState<UpsellOptions | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const pendingZenoAfterCameraRef = useRef(false);

  // Toast auto-dismiss.
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4800);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Photo upload tracker subscription.
  useEffect(() => {
    const tracker = trackerRef.current!;
    const sync = () => setUploadEntries(tracker.getEntries());
    const unsub = tracker.subscribe(sync);
    sync();
    return unsub;
  }, []);

  // Premium status loader (re-reads after subscriptions or Zeno turns).
  const loadPremium = useCallback(() => {
    sellFetch<unknown>("premium/me")
      .then((res) => setPremium(premiumStatusFromJson(res)))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    loadPremium();
  }, [loadPremium]);

  // Category tree loader.
  useEffect(() => {
    let cancelled = false;
    setTreeLoading(true);
    setTreeFailed(false);
    sellFetch<unknown>("categories/tree")
      .then((res) => {
        if (cancelled) return;
        setTree(categoryTreeFromJson(res));
        setTreeLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setTreeFailed(true);
        setTreeLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [treeRetry]);

  // Draft restore on mount (mirrors _initPhotos / _restoreDraftIfAny).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const draft = await loadDraft();
        if (cancelled) return;
        const tracker = trackerRef.current!;
        if (draft) {
          photoBlobsRef.current = draft.photoBlobs;
          const urls: Record<string, string> = {};
          for (const [id, blob] of draft.photoBlobs.entries()) urls[id] = URL.createObjectURL(blob);
          photoUrlsRef.current = urls;
          setPhotoUrls(urls);
          coverBlobRef.current = draft.coverBlob;
          if (draft.coverBlob) setCoverUrl(URL.createObjectURL(draft.coverBlob));
          tracker.restore(draft.photoAssetIds);
          if (presetStoreId) {
            draft.data.storeId = presetStoreId;
          }
          updateData(draft.data);
          setShowDraftBanner(true);
          if (draft.isFresh && draft.data.resumeStep > SELL_STEP.photos) {
            const target = resumableStep(draft.data);
            draft.data.resumeStep = target;
            setStep(target);
          }
          for (const id of draft.data.verifiedPhotoIds) {
            const blob = draft.photoBlobs.get(id);
            if (blob && tracker.stateFor(id)?.status !== "done") {
              void tracker.start(id, blob).catch(() => undefined);
            }
          }
        }
      } catch {
        // Corrupt/unavailable storage: start fresh.
      } finally {
        if (!cancelled) {
          hydratedRef.current = true;
          setHydrated(true);
        }
      }
    })();
    const urls = photoUrlsRef.current;
    return () => {
      cancelled = true;
      for (const u of Object.values(urls)) URL.revokeObjectURL(u);
      for (const u of Object.values(photoUrlsRef.current)) URL.revokeObjectURL(u);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced draft persistence once restore has finished (and until published).
  useEffect(() => {
    if (!hydrated || !hydratedRef.current) return;
    const timer = window.setTimeout(() => {
      if (hydratedRef.current) saveDraftJsonSync(dataRef.current, trackerRef.current!.uploadedIds());
    }, 650);
    return () => window.clearTimeout(timer);
  }, [data, uploadEntries, hydrated]);

  // Keep scroll position sane between wizard screens (app pushes new routes at top).
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step, subcategoryNode]);

  const goForward = useCallback((from: number) => {
    const to = Math.min(SELL_TOTAL_STEPS, from + 1);
    const next = { ...dataRef.current, resumeStep: to };
    updateData(next);
    saveDraftJsonSync(next, trackerRef.current!.uploadedIds());
    setStep(to);
    setSubcategoryNode(null);
    setCatError(null);
    setDescError(null);
  }, [updateData]);

  const goBackFrom = useCallback((from: number) => {
    if (from === SELL_STEP.photos) {
      router.push("/");
      return;
    }
    setStep(from - 1);
  }, [router]);

  // ── Photo management ─────────────────────────────────────────────────────

  const addPhotoBlobs = useCallback((blobs: Blob[]) => {
    const cur = dataRef.current;
    const room = 6 - cur.verifiedPhotoIds.length;
    const batch = blobs.slice(0, Math.max(0, room));
    if (!batch.length) return;
    const newIds: string[] = [];
    for (const blob of batch) {
      const id = randomLocalId();
      photoBlobsRef.current.set(id, blob);
      void persistPhotoBlob(id, blob);
      photoUrlsRef.current[id] = URL.createObjectURL(blob);
      newIds.push(id);
      void trackerRef.current!.start(id, blob).catch(() => undefined);
    }
    setPhotoUrls({ ...photoUrlsRef.current });
    const next = { ...cur, verifiedPhotoIds: [...cur.verifiedPhotoIds, ...newIds] };
    updateData(next);
    saveDraftJsonSync(next, trackerRef.current!.uploadedIds());
  }, [updateData]);

  const removePhoto = useCallback((localId: string) => {
    const cur = dataRef.current;
    const blobUrl = photoUrlsRef.current[localId];
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    delete photoUrlsRef.current[localId];
    setPhotoUrls({ ...photoUrlsRef.current });
    photoBlobsRef.current.delete(localId);
    void removeStoredPhotoBlob(localId);
    trackerRef.current!.forget([localId]);
    setPhotosError(null);
    updateData({ ...cur, verifiedPhotoIds: cur.verifiedPhotoIds.filter((id) => id !== localId) });
  }, [updateData]);

  const retryPhoto = useCallback((localId: string) => {
    const blob = photoBlobsRef.current.get(localId);
    if (blob) void trackerRef.current!.start(localId, blob).catch(() => undefined);
  }, []);

  const startOver = useCallback(async () => {
    const fresh = { ...createInitialWizardData(), storeId: presetStoreId };
    for (const u of Object.values(photoUrlsRef.current)) URL.revokeObjectURL(u);
    photoUrlsRef.current = {};
    photoBlobsRef.current.clear();
    coverBlobRef.current = null;
    coverUploadedRef.current = null;
    setCoverUrl(null);
    setPhotoUrls({});
    trackerRef.current!.reset();
    // Rebuild tracker entries by forgetting everything previously known.
    await clearDraftStorage();
    updateData(fresh);
    setStep(1);
    setSubcategoryNode(null);
    setShowDraftBanner(false);
    setPhotosError(null);
  }, [presetStoreId, updateData]);

  // ── Zeno & Premium ───────────────────────────────────────────────────────

  const zenoLocked = premium != null && !premiumCanUse(premium, PREMIUM_FEATURE.aiDescriptions);
  const freeTry =
    premium != null && premium.enabled && !premiumHasPlan(premium) && premiumLeft(premium, PREMIUM_FEATURE.aiDescriptions) > 0;
  const zenoLeftText =
    premium != null && premium.enabled && premiumHasPlan(premium) && premiumIncludes(premium, PREMIUM_FEATURE.aiDescriptions)
      ? `${premiumLeft(premium, PREMIUM_FEATURE.aiDescriptions)} of ${premium.usage[PREMIUM_FEATURE.aiDescriptions]?.allowance ?? 0} left this month`
      : null;

  const pricingLocked = premium != null && !premiumIncludes(premium, PREMIUM_FEATURE.priceChecks);
  const checksLeftText =
    premium != null && premium.enabled && premiumHasPlan(premium) && !pricingLocked
      ? `${premiumLeft(premium, PREMIUM_FEATURE.priceChecks)} of ${premium.usage[PREMIUM_FEATURE.priceChecks]?.allowance ?? 0} price checks left this month`
      : null;

  const requestFirstPhotoId = useCallback(async () => {
    const d = dataRef.current;
    const first = d.verifiedPhotoIds[0];
    if (!first) throw new PhotoUploadIncomplete("Take a photo of the item first - I list it from the photo.");
    const ids = await trackerRef.current!.idsFor([first], (id) => photoBlobsRef.current.get(id));
    return ids[0]!;
  }, []);

  const handleZenoAutolist = () => {
    const p = premium;
    if (p != null && !premiumCanUse(p, PREMIUM_FEATURE.aiDescriptions)) {
      setUpsell({
        message: premiumHasPlan(p)
          ? `You've used this month's listings by Zeno on BROKA ${p.planName}. You can still list it yourself, free - tap NEXT.`
          : "You've used your free listing by Zeno. You can still list it yourself, free - tap NEXT.",
        upgradeTo: premiumHasPlan(p) ? null : "plus",
        feature: PREMIUM_FEATURE.aiDescriptions,
        preview: "beforeAfter",
      });
      return;
    }
    if (dataRef.current.verifiedPhotoIds.length === 0) {
      pendingZenoAfterCameraRef.current = true;
      setCameraOpen(true);
      return;
    }
    setAutolistOpen(true);
  };

  const handleAutolistClose = useCallback((finished: boolean, nextData: SellWizardData) => {
    setAutolistOpen(false);
    updateData(nextData);
    saveDraftJsonSync(nextData, trackerRef.current!.uploadedIds());
    if (premium?.enabled) loadPremium();
    if (finished) {
      const target = stepAfterZeno(nextData);
      const jumped = { ...nextData, resumeStep: target };
      updateData(jumped);
      setStep(target);
      setSubcategoryNode(null);
    }
  }, [loadPremium, premium?.enabled, updateData]);

  const handleZenoWrite = async () => {
    if (zenoWriting) return;
    const p = premium;
    if (zenoLocked && p != null) {
      setUpsell({
        message:
          premiumHasPlan(p) && premiumIncludes(p, PREMIUM_FEATURE.aiDescriptions)
            ? `You've used this month's descriptions by Zeno on BROKA ${p.planName}. Listings with a clear, detailed description sell faster - you can still write your own, free.`
            : 'Let Zeno write your description from your photo with BROKA Premium. Listings with a clear, detailed description sell faster - buyers don\'t have to message to ask the basics. You can still write your own, free.',
        upgradeTo: premiumHasPlan(p) ? null : "plus",
        feature: PREMIUM_FEATURE.aiDescriptions,
        preview: "beforeAfter",
      });
      return;
    }
    const d = dataRef.current;
    if (d.verifiedPhotoIds.length === 0) {
      setDescError("Take your listing photos first - Zeno writes from them.");
      return;
    }
    setZenoWriting(true);
    setDescError(null);
    try {
      const photoId = await requestFirstPhotoId();
      const cur = dataRef.current;
      const res = await sellFetch<unknown>("zeno/listing-draft/describe", {
        method: "POST",
        body: {
          draft: zenoListingDraft(cur),
          photo_id: photoId,
          language: "en",
          conversation: true,
        },
      });
      const turn = zenoDescribeTurnFromJson(res);
      if (!turn.description && turn.questions.length === 0) {
        throw new SellApiError("Zeno couldn't write that one. Please try again.", 502, "DESCRIBE_EMPTY");
      }
      if (p?.enabled) loadPremium();
      if (turn.questions.length > 0) {
        setDescribeTurn(turn);
        setDescribeOpen(true);
      } else {
        const next = { ...cur, description: turn.description, autoDescription: "" };
        updateData(next);
        setToast("Zeno wrote this from your photo. Check it before you go on.");
      }
    } catch (err) {
      if (err instanceof PhotoUploadIncomplete) {
        setDescError("Your photo hasn't finished uploading. Check your connection and try again.");
      } else if (err instanceof SellApiError && err.status === 402) {
        if (p?.enabled) loadPremium();
        setUpsell({
          message: err.message,
          upgradeTo: err.upgradeTo,
          feature: PREMIUM_FEATURE.aiDescriptions,
          preview: "beforeAfter",
        });
      } else if (err instanceof SellApiError) {
        setDescError(err.message);
      } else {
        setDescError("Couldn't reach Zeno. Check your connection and try again.");
      }
    } finally {
      setZenoWriting(false);
    }
  };

  const handleZenoPrice = () => {
    if (pricingLocked) {
      setUpsell({
        message:
          "Pricing with Zeno is part of BROKA Pro. A listing priced right from the start sells faster - Zeno suggests your price and checks it against similar listings on BROKA.",
        upgradeTo: "pro",
        feature: PREMIUM_FEATURE.priceChecks,
        preview: "lockedRange",
      });
      return;
    }
    setPricingOpen(true);
  };

  // ── Publishing (port of ListingPublisher.publish) ─────────────────────────

  const publishListing = useCallback(async (): Promise<{ listingId: string | null; unpaidId: string | null }> => {
    const tracker = trackerRef.current!;
    let working = { ...dataRef.current };

    for (let attempt = 0; ; attempt++) {
      const photoIds = await tracker.idsFor(working.verifiedPhotoIds, (id) => photoBlobsRef.current.get(id));
      let showcaseId: string | null = working.showcaseAssetId;

      if (working.showcaseLocalPath != null) {
        const cached = coverUploadedRef.current;
        if (cached && cached.key === working.showcaseLocalPath) {
          showcaseId = cached.id;
        } else {
          const coverBlob = coverBlobRef.current;
          if (!coverBlob) {
            if (showcaseId == null) {
              // Local cover bytes missing: fall back to first photo as the listing cover.
              working = { ...working, showcaseLocalPath: null, showcaseImageSource: null };
            }
          } else {
            const form = new FormData();
            form.append("file", coverBlob, "cover.jpg");
            form.append("purpose", "listing_showcase");
            const uploaded = await sellFetch<{ id: string }>("media/images", { method: "POST", body: form });
            showcaseId = uploaded.id;
            coverUploadedRef.current = { key: working.showcaseLocalPath!, id: showcaseId };
            updateData({ ...working, showcaseAssetId: showcaseId });
          }
        }
      }

      const body = listingPayloadFor(working, photoIds, showcaseId, DEFAULT_LAT, DEFAULT_LNG);
      try {
        const created = await sellFetch<Record<string, unknown>>("listings", {
          method: "POST",
          body,
          idempotencyKey: working.draftKey,
        });
        const id = typeof created.id === "string" ? created.id : null;
        const feeState = feeStateFromJson(created.listing_fee);
        if (feeState?.status === "unpaid" && id) {
          return { listingId: id, unpaidId: id };
        }
        return { listingId: id, unpaidId: null };
      } catch (err) {
        if (isImageGoneError(err) && attempt === 0) {
          tracker.forget(working.verifiedPhotoIds);
          if (working.showcaseLocalPath != null) {
            coverUploadedRef.current = null;
            working = { ...working, showcaseAssetId: null };
          } else if (working.showcaseImageSource === "ai") {
            working = {
              ...working,
              showcaseImageSource: null,
              showcaseAssetId: null,
              showcasePreviewUrl: null,
            };
          }
          continue;
        }
        throw err;
      }
    }
  }, [updateData]);

  const handleListingFullyLive = useCallback(() => {
    hydratedRef.current = false; // stop the debounced saver from recreating a cleared draft
    void clearDraftStorage();
    photoBlobsRef.current.clear();
    photoUrlsRef.current = {};
    coverBlobRef.current = null;
    coverUploadedRef.current = null;
  }, []);

  const handleCoverPick = useCallback((_coverKey: string | null, blob: Blob | null) => {
    if (coverUrl) URL.revokeObjectURL(coverUrl);
    coverBlobRef.current = blob;
    coverUploadedRef.current = null;
    setCoverUrl(blob ? URL.createObjectURL(blob) : null);
  }, [coverUrl]);

  const onNext = useCallback(() => {
    // Read current rendered step via ref-free closure over `step` from render.
    setStep((s) => {
      const to = Math.min(SELL_TOTAL_STEPS, s + 1);
      const next = { ...dataRef.current, resumeStep: to };
      updateData(next);
      saveDraftJsonSync(next, trackerRef.current!.uploadedIds());
      return to;
    });
    setSubcategoryNode(null);
  }, [updateData]);

  const firstPhotoId = data.verifiedPhotoIds[0];
  const firstPhotoUrl = firstPhotoId ? photoUrls[firstPhotoId] : undefined;

  return (
    <div className="sl-wizard-root" data-testid="sell-wizard">
      {subcategoryNode && step === SELL_STEP.category ? (
        <SubcategoryStep
          data={data}
          node={subcategoryNode}
          onPick={(next) => {
            updateData(next);
            goForward(SELL_STEP.category);
          }}
          onBack={() => setSubcategoryNode(null)}
        />
      ) : (
        <>
          {step === SELL_STEP.photos && (
            <PhotosStep
              data={data}
              error={photosError}
              onNext={() => {
                setPhotosError(null);
                onNext();
              }}
              onBack={() => goBackFrom(SELL_STEP.photos)}
              photoUrls={photoUrls}
              uploadEntries={uploadEntries}
              showDraftBanner={showDraftBanner}
              onStartOver={() => void startOver()}
              onOpenCamera={() => setCameraOpen(true)}
              onFilesSelected={(files) => {
                if (!files || files.length === 0) return;
                void Promise.all(Array.from(files).map((f) => galleryImageBlob(f, false))).then(addPhotoBlobs);
              }}
              onRemovePhoto={removePhoto}
              onRetryPhoto={retryPhoto}
              onZenoAutoList={handleZenoAutolist}
              premiumLocked={zenoLocked}
              premiumBadge={(premium?.enabled ?? true) ? "PREMIUM" : null}
              premiumFreeTry={freeTry}
              premiumFootnote={zenoLeftText}
            />
          )}

          {step === SELL_STEP.category && (
            <CategoryStep
              data={data}
              error={catError}
              onErrorChange={setCatError}
              tree={tree}
              loading={treeLoading}
              failed={treeFailed}
              onRetryTree={() => setTreeRetry((n) => n + 1)}
              query={catQuery}
              onQueryChange={setCatQuery}
              onOpenSubcategories={(node, presetData) => {
                if (!node) {
                  setSubcategoryNode(null);
                  return;
                }
                if (presetData) updateData(presetData);
                setSubcategoryNode(node);
              }}
              onAdvanceToDetails={(nextData) => {
                updateData(nextData);
                goForward(SELL_STEP.category);
              }}
              onBack={() => goBackFrom(SELL_STEP.category)}
            />
          )}

          {step === SELL_STEP.details && (
            <DetailsStep data={data} onDataChange={updateData} onNext={() => onNext()} onBack={() => goBackFrom(SELL_STEP.details)} />
          )}

          {step === SELL_STEP.description && (
            <DescriptionStep
              data={data}
              onDataChange={(next) => {
                setDescError(null);
                updateData(next);
              }}
              onNext={() => onNext()}
              onBack={() => goBackFrom(SELL_STEP.description)}
              onZenoWrite={() => void handleZenoWrite()}
              zenoWriting={zenoWriting}
              premiumLocked={zenoLocked}
              premiumBadge={(premium?.enabled ?? true) ? "PREMIUM" : null}
              premiumFreeTry={freeTry}
              premiumFootnote={zenoLeftText}
              error={descError}
            />
          )}

          {step === SELL_STEP.price && (
            <PriceStep
              data={data}
              onDataChange={updateData}
              onNext={() => onNext()}
              onBack={() => goBackFrom(SELL_STEP.price)}
              onPriceWithZeno={handleZenoPrice}
              premiumBadge={(premium?.enabled ?? true) ? "PRO" : null}
              pricingLocked={pricingLocked}
              checksFootnote={checksLeftText}
            />
          )}

          {step === SELL_STEP.stock && (
            <StockStep data={data} onDataChange={updateData} onNext={() => onNext()} onBack={() => goBackFrom(SELL_STEP.stock)} />
          )}

          {step === SELL_STEP.location && (
            <LocationStep data={data} onDataChange={updateData} onNext={() => onNext()} onBack={() => goBackFrom(SELL_STEP.location)} />
          )}

          {step === SELL_STEP.showcase && (
            <ShowcaseStep
              data={data}
              firstPhotoUrl={firstPhotoUrl}
              coverUrl={coverUrl}
              onCoverPick={handleCoverPick}
              onDataChange={updateData}
              onNext={() => onNext()}
              onBack={() => goBackFrom(SELL_STEP.showcase)}
            />
          )}

          {step === SELL_STEP.review && (
            <ReviewStep
              data={data}
              onDataChange={updateData}
              photoUrls={photoUrls}
              coverUrl={coverUrl}
              onNext={() => onNext()}
              onBack={() => goBackFrom(SELL_STEP.review)}
              presetStoreId={presetStoreId}
            />
          )}

          {step === SELL_STEP.goLive && (
            <GoLiveStep
              data={data}
              onDataChange={updateData}
              userPhone={user.phone}
              userName={user.nickname || user.name}
              onPublish={publishListing}
              onListingFullyLive={handleListingFullyLive}
              onBack={() => goBackFrom(SELL_STEP.goLive)}
              onOpenDashboard={() => router.push("/download?feature=seller-dashboard#seller-dashboard")}
              onGoHome={() => router.push("/")}
            />
          )}
        </>
      )}

      <ListingCameraModal
        open={cameraOpen}
        alreadyTaken={data.verifiedPhotoIds.length}
        maxPhotos={6}
        onClose={() => {
          setCameraOpen(false);
          pendingZenoAfterCameraRef.current = false;
        }}
        onComplete={(shots) => {
          setCameraOpen(false);
          addPhotoBlobs(shots.map((s) => s.blob));
          if (pendingZenoAfterCameraRef.current) {
            pendingZenoAfterCameraRef.current = false;
            if (shots.length > 0 || dataRef.current.verifiedPhotoIds.length > 0) {
              window.setTimeout(() => setAutolistOpen(true), 80);
            }
          }
        }}
      />

      <ZenoAutolistModal
        open={autolistOpen}
        data={data}
        firstPhotoUrl={firstPhotoUrl}
        onRequestPhotoId={requestFirstPhotoId}
        onCloseWithData={handleAutolistClose}
        onOpenPlans={(opts) => {
          setUpsell({
            message: opts.message,
            upgradeTo: opts.upgradeTo,
            feature: opts.feature ?? PREMIUM_FEATURE.aiDescriptions,
            preview: "beforeAfter",
          });
        }}
      />

      <ZenoDescribeModal
        open={describeOpen}
        data={data}
        firstTurn={describeTurn}
        onClose={(text) => {
          setDescribeOpen(false);
          const cur = dataRef.current;
          updateData({ ...cur, description: text, autoDescription: "" });
          const blanks = text.split("\n").some((l) => l.trimEnd().endsWith(":"));
          setToast(
            blanks
              ? "Zeno wrote this from your photo. Check it, and fill in the blank lines."
              : "Zeno wrote this from your photo. Check it before you go on.",
          );
        }}
        onOpenPlans={(opts) => {
          setUpsell({
            message: opts.message,
            upgradeTo: opts.upgradeTo,
            feature: opts.feature ?? PREMIUM_FEATURE.aiDescriptions,
            preview: "beforeAfter",
          });
        }}
      />

      <ZenoPricingModal
        open={pricingOpen}
        data={data}
        firstPhotoUrl={firstPhotoUrl}
        onClose={() => setPricingOpen(false)}
        onPickPrice={(price) => {
          setPricingOpen(false);
          updateData({ ...dataRef.current, price: String(price) });
        }}
        onOpenPlans={(opts) => {
          setUpsell({
            message: opts.message,
            upgradeTo: opts.upgradeTo,
            feature: opts.feature ?? PREMIUM_FEATURE.priceChecks,
            preview: "lockedRange",
          });
        }}
      />

      <PremiumUpsellModal
        open={upsell != null}
        options={upsell}
        category={data.category}
        subcategory={data.subcategoryName}
        defaultPhone={user.phone}
        onClose={() => setUpsell(null)}
        onSubscribed={() => {
          loadPremium();
          setToast("Your BROKA plan is active.");
        }}
      />

      {toast && (
        <div className="sl-toast" role="status" data-testid="sell-toast">
          <CheckCircle2 size={18} color="#10B981" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
