"use client";

import { useRef, useState } from "react";
import { Camera, CheckCircle2, RefreshCw, ShieldCheck } from "lucide-react";
import { SellCard, SellLabel, SellZenoBoostCard } from "./SellPrimitives";
import { SellStepScaffold } from "./SellStepScaffold";
import { SELL_LIMITS, type SellWizardData } from "@/lib/sell/types";
import type { PhotoUploadEntry } from "@/lib/sell/photo-uploads";

export function PhotosStep({
  data,
  error,
  onNext,
  onBack,
  photoUrls,
  uploadEntries,
  showDraftBanner,
  onStartOver,
  onOpenCamera,
  onFilesSelected,
  onRemovePhoto,
  onRetryPhoto,
  onZenoAutoList,
  premiumLocked,
  premiumBadge,
  premiumFreeTry,
  premiumFootnote,
}: {
  data: SellWizardData;
  error: string | null;
  onNext: () => void;
  onBack: () => void;
  photoUrls: Record<string, string>;
  uploadEntries: Record<string, PhotoUploadEntry>;
  showDraftBanner: boolean;
  onStartOver: () => void;
  onOpenCamera: () => void;
  onFilesSelected: (files: FileList | null) => void;
  onRemovePhoto: (localId: string) => void;
  onRetryPhoto: (localId: string) => void;
  onZenoAutoList: () => void;
  premiumLocked: boolean;
  premiumBadge: string | null;
  premiumFreeTry: boolean;
  premiumFootnote: string | null;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const photos = data.verifiedPhotoIds;
  const [localError, setLocalError] = useState<string | null>(null);
  const shownError = localError ?? error;
  const maxPhotos = SELL_LIMITS.maxPhotos;

  const handleAddTap = () => {
    if (photos.length >= maxPhotos) {
      setLocalError("Maximum 6 photos allowed");
      return;
    }
    setLocalError(null);
    onOpenCamera();
  };

  const nextWithCheck = () => {
    if (photos.length === 0) {
      setLocalError("Please take at least one verified photo (camera required).");
      return;
    }
    setLocalError(null);
    onNext();
  };

  return (
    <SellStepScaffold
      step={1}
      title="Photos"
      subtitle="Real photos of the real item - buyers trust what they can see."
      error={shownError}
      onNext={nextWithCheck}
      onBack={onBack}
      backLabel="Back to Home"
      topBanner={
        showDraftBanner ? (
          <div className="sl-restore-banner" data-testid="sell-draft-restored-banner">
            <RefreshCw size={18} color="#60A5FA" aria-hidden="true" />
            <div className="sl-restore-text">Your listing was saved - pick up where you left off</div>
            <button type="button" data-testid="sell-start-over" className="sl-link-underline" onClick={onStartOver}>
              Start over
            </button>
          </div>
        ) : undefined
      }
    >
      <SellCard>
        <div className="sl-photo-intro">
          <div className="sl-photo-intro-icon" aria-hidden="true">
            <ShieldCheck size={21} color="#fff" />
          </div>
          <div>
            <div className="sl-photo-intro-title">CAMERA-VERIFIED PHOTOS</div>
            <p className="sl-photo-intro-body">
              Taken live with the camera, never from the gallery - so buyers know they&apos;re looking at your item, not a picture from the internet.
            </p>
          </div>
        </div>
      </SellCard>

      <div className="sl-space-section" />

      <div className="sl-row-between">
        <SellLabel>YOUR PHOTOS</SellLabel>
        <span className="sl-counter-text" data-testid="sell-photo-count">{photos.length} / {maxPhotos}</span>
      </div>

      <div className="sl-space-label" />

      <div className="sl-photo-grid">
        {photos.map((id, i) => {
          const upload = uploadEntries[id];
          const url = photoUrls[id];
          return (
            <div key={id} className={`sl-photo-tile${i === 0 ? " sl-photo-tile-main" : ""}`} data-testid={`photo-tile-${i}`}>
              {url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={url} alt={`Listing photo ${i + 1}`} className="sl-photo-img" />
              ) : (
                <div className="sl-photo-fallback" />
              )}
              {i === 0 && <span className="sl-main-badge">MAIN</span>}
              <button
                type="button"
                className="sl-photo-remove"
                aria-label={`Remove photo ${i + 1}`}
                onClick={() => {
                  setLocalError(null);
                  onRemovePhoto(id);
                }}
              >
                ×
              </button>
              {upload?.status === "uploading" && (
                <div className="sl-photo-overlay" aria-label={`Uploading photo ${i + 1}`}>
                  <span className="sl-spinner sl-spinner-white" />
                </div>
              )}
              {upload?.status === "done" && (
                <span className="sl-photo-done" title="Uploaded" aria-hidden="true">
                  <CheckCircle2 size={20} color="#4DD6A5" fill="rgba(0,0,0,0.35)" />
                </span>
              )}
              {upload?.status === "failed" && (
                <button
                  type="button"
                  className="sl-photo-retry"
                  aria-label={`Retry uploading photo ${i + 1}`}
                  onClick={() => onRetryPhoto(id)}
                >
                  <span>Retry</span>
                </button>
              )}
            </div>
          );
        })}
        {photos.length < maxPhotos && (
          <button
            type="button"
            onClick={handleAddTap}
            aria-label={photos.length === 0 ? "Take photos" : "Add more photos"}
            className={`sl-photo-add${photos.length === 0 ? " sl-photo-add-glow" : ""}`}
          >
            <Camera size={28} color="#C4B5FD" aria-hidden="true" />
            <span className="sl-photo-add-label">{photos.length === 0 ? "Take photos" : "Add more"}</span>
          </button>
        )}
      </div>

      <div className="sl-space-label" />
      <button type="button" className="sl-subtle-link" data-testid="sell-upload-from-device" onClick={() => fileRef.current?.click()}>
        Camera unavailable? Choose photos from this device
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        className="sl-visually-hidden"
        aria-label="Choose photos from this device"
        onChange={(e) => {
          onFilesSelected(e.target.files);
          e.target.value = "";
        }}
      />

      <p className="sl-tip-text">
        Tip: the first photo is the one buyers see first. Shoot in daylight, fill the frame, and show any wear honestly - it prevents disputes later.
      </p>

      <div className="sl-space-section" />

      <SellZenoBoostCard
        testId="sell-zeno-autolist"
        icon="sparkles"
        title="Let Zeno list it for you"
        benefit={photos.length === 0 ? "One photo, and Zeno writes the whole listing." : "Zeno writes the whole listing from your photo."}
        badge={premiumBadge}
        locked={premiumLocked}
        ribbon={premiumFreeTry ? "FIRST ONE FREE" : undefined}
        footnote={premiumFootnote}
        cta={premiumLocked ? "Unlock" : premiumFreeTry ? "Try free" : photos.length === 0 ? "Snap it" : "List it"}
        onTap={onZenoAutoList}
      />
      <p className="sl-center-note">Or tap NEXT to fill it in yourself - free.</p>
    </SellStepScaffold>
  );
}
