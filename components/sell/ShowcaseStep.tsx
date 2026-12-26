"use client";

import { useRef, useState } from "react";
import { CheckCircle2, Image as ImageIcon, Loader2 } from "lucide-react";
import { SellCard, SellLabel } from "./SellPrimitives";
import { SellStepScaffold } from "./SellStepScaffold";
import { SellsFasterNote } from "./SellBanners";
import { hasShowcase, type SellWizardData } from "@/lib/sell/types";
import { galleryImageBlob, randomLocalId } from "@/lib/sell/image-utils";
import { persistCoverBlob, removeStoredCoverBlob } from "@/lib/sell/draft-store";

/**
 * Port of SellShowcaseScreen with kAiCoversEnabled = false (the app's current
 * build): the seller's own cover from the gallery, or skip and their first
 * photo becomes the listing picture. The AI theme code stays dormant on the
 * server side; the Cover step never offers it here.
 */
export function ShowcaseStep({
  data,
  firstPhotoUrl,
  coverUrl,
  onCoverPick,
  onDataChange,
  onNext,
  onBack,
}: {
  data: SellWizardData;
  firstPhotoUrl?: string;
  coverUrl?: string | null;
  onCoverPick: (coverKey: string | null, blob: Blob | null) => void;
  onDataChange: (next: SellWizardData) => void;
  onNext: () => void;
  onBack: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shown = hasShowcase(data);
  const photoCount = data.verifiedPhotoIds.length;

  const label = data.showcaseLocalPath != null ? "YOUR COVER PHOTO" : data.showcasePreviewUrl != null ? "✨ AI COVER" : "YOUR PHOTO";
  const heroSrc = data.showcaseLocalPath != null ? coverUrl : data.showcasePreviewUrl || firstPhotoUrl;

  const handleFile = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file || picking) return;
    setPicking(true);
    setError(null);
    try {
      const blob = await galleryImageBlob(file, true);
      const coverKey = `cover-${randomLocalId()}`;
      // Replace previous local cover blob in IndexedDB if there was one.
      if (data.showcaseLocalPath) await removeStoredCoverBlob(data.showcaseLocalPath);
      await persistCoverBlob(coverKey, blob);
      onCoverPick(coverKey, blob);
      onDataChange({
        ...data,
        showcaseImageSource: "gallery",
        showcaseLocalPath: coverKey,
        showcaseAssetId: null,
        showcasePreviewUrl: null,
      });
    } catch {
      setError("Couldn't open your gallery. Check your browser's photo permission.");
    } finally {
      setPicking(false);
    }
  };

  const removeCover = async () => {
    setError(null);
    if (data.showcaseLocalPath) await removeStoredCoverBlob(data.showcaseLocalPath);
    onCoverPick(null, null);
    onDataChange({
      ...data,
      showcaseImageSource: null,
      showcaseLocalPath: null,
      showcaseAssetId: null,
      showcasePreviewUrl: null,
    });
  };

  return (
    <SellStepScaffold
      step={8}
      title="Cover image"
      subtitle="The first thing buyers see on Home. A cover that stands out gets more taps - and sells faster."
      error={error}
      onNext={onNext}
      onBack={onBack}
      nextLabel={shown ? "CONTINUE" : "SKIP - USE MY PHOTO"}
    >
      {photoCount === 0 ? (
        <SellCard>
          <p className="sl-note-text-block">Take your product photos first - go back to the Photos step.</p>
        </SellCard>
      ) : (
        <>
          <SellLabel>{label}</SellLabel>
          <div className="sl-space-label" />
          <div className="sl-holo-frame">
            <div className="sl-holo-inner">
              {heroSrc ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={heroSrc} alt="Cover preview" className="sl-holo-img" />
              ) : (
                <div className="sl-photo-fallback" />
              )}
            </div>
          </div>

          {shown ? (
            <>
              <div className="sl-space-label" />
              <div className="sl-cover-actions">
                <CheckCircle2 size={18} color="#10B981" aria-hidden="true" />
                <span className="sl-cover-actions-text">This is your cover. Upload another to change it.</span>
                <button type="button" className="sl-danger-link" onClick={() => void removeCover()} data-testid="showcase-remove">
                  Remove
                </button>
              </div>
            </>
          ) : null}

          <div className="sl-space-label" />
          <SellsFasterNote />
          <div className="sl-space-section" />

          <button
            type="button"
            className="sl-outline-btn sl-outline-btn-full"
            data-testid="showcase-gallery"
            disabled={picking}
            onClick={() => fileRef.current?.click()}
          >
            {picking ? <Loader2 size={16} className="sl-spin" aria-hidden="true" /> : <ImageIcon size={18} color="#8A9BBF" aria-hidden="true" />}
            <span>{shown ? "Upload another cover" : "Upload a cover from my gallery"}</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="sl-visually-hidden"
            aria-label="Choose cover photo from gallery"
            onChange={(e) => {
              void handleFile(e.target.files);
              e.target.value = "";
            }}
          />
          <p className="sl-cover-footnote" data-testid="showcase-upload-note">
            Buyers still inspect your camera photos on the listing itself.
          </p>
        </>
      )}
    </SellStepScaffold>
  );
}
