"use client";

import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { Camera, ImagePlus, Plus, RefreshCw, RotateCcw, X } from "lucide-react";
import { ModalShell } from "@/components/sell/SellPrimitives";
import { ListingCameraModal } from "@/components/sell/ListingCameraModal";
import type { PhotoUploadEntry, PhotoUploadTracker } from "@/lib/sell/photo-uploads";
import type { DraftImage } from "@/lib/store-setup/types";
import { MAX_PHOTOS } from "@/lib/store-setup/logic";

type PickTarget = "logo" | "cover" | "photos" | "replace";

interface PickerContextValue {
  requestLogo: () => void;
  requestCover: () => void;
  requestAddPhotos: () => void;
  requestReplacePhoto: (index: number) => void;
}

const PickerContext = createContext<PickerContextValue | null>(null);

export function useStoreImagePicker(): PickerContextValue {
  const ctx = useContext(PickerContext);
  if (!ctx) throw new Error("useStoreImagePicker must be used inside StoreImagePickerProvider");
  return ctx;
}

const PICK_HINTS: Record<PickTarget, string> = {
  logo: "Your logo or shop sign, straight on and filling the frame, in good light.",
  cover: "Your shop front or your best display - it runs across the top of your store.",
  photos: "Real photos build trust with buyers.",
  replace: "A clearer photo - it takes the place of this one.",
};

export function StoreImagePickerProvider({
  children,
  physical,
  photoCount,
  onSetLogo,
  onSetCover,
  onAddPhotos,
  onReplacePhoto,
}: {
  children: ReactNode;
  physical: boolean;
  photoCount: number;
  onSetLogo: (blob: Blob) => void;
  onSetCover: (blob: Blob) => void;
  onAddPhotos: (blobs: Blob[]) => void;
  onReplacePhoto: (index: number, blob: Blob) => void;
}) {
  const [target, setTarget] = useState<PickTarget | null>(null);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const replaceIndexRef = useRef<number>(0);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  function openSource(next: PickTarget, index?: number) {
    if (index != null) replaceIndexRef.current = index;
    setTarget(next);
    setSourceOpen(true);
  }

  function chooseGallery() {
    setSourceOpen(false);
    const t = target;
    // Click after sheet close animation starts so focus restoration doesn't steal it.
    setTimeout(() => {
      if (t === "logo") logoInputRef.current?.click();
      else if (t === "cover") coverInputRef.current?.click();
      else if (t === "photos") photoInputRef.current?.click();
      else if (t === "replace") replaceInputRef.current?.click();
    }, 40);
  }

  const ctx: PickerContextValue = {
    requestLogo: () => openSource("logo"),
    requestCover: () => openSource("cover"),
    requestAddPhotos: () => openSource("photos"),
    requestReplacePhoto: (i: number) => openSource("replace", i),
  };

  const hint = target === "cover" && !physical
    ? "A wide photo for the top of your store - your products or brand."
    : target === "photos" && !physical
      ? "Your products, packaging or workspace - real photos build trust with buyers."
      : target ? PICK_HINTS[target] : "";

  async function handleFiles(files: FileList | null, kind: PickTarget) {
    if (!files || !files.length) return;
    const arr = Array.from(files);
    if (kind === "logo") onSetLogo(arr[0]!);
    else if (kind === "cover") onSetCover(arr[0]!);
    else if (kind === "replace") onReplacePhoto(replaceIndexRef.current, arr[0]!);
    else onAddPhotos(arr.slice(0, MAX_PHOTOS - photoCount));
  }

  return (
    <PickerContext.Provider value={ctx}>
      {children}

      <input ref={logoInputRef} type="file" accept="image/*" className="sl-visually-hidden" aria-label="Choose logo from this device" data-testid="logo-file-input" onChange={(e) => { void handleFiles(e.target.files, "logo"); e.target.value = ""; }} />
      <input ref={coverInputRef} type="file" accept="image/*" className="sl-visually-hidden" aria-label="Choose cover photo from this device" data-testid="cover-file-input" onChange={(e) => { void handleFiles(e.target.files, "cover"); e.target.value = ""; }} />
      <input ref={photoInputRef} type="file" accept="image/*" multiple className="sl-visually-hidden" aria-label="Choose store photos from this device" data-testid="photo-file-input" onChange={(e) => { void handleFiles(e.target.files, "photos"); e.target.value = ""; }} />
      <input ref={replaceInputRef} type="file" accept="image/*" className="sl-visually-hidden" aria-label="Choose replacement photo from this device" data-testid="replace-photo-input" onChange={(e) => { void handleFiles(e.target.files, "replace"); e.target.value = ""; }} />

      <ModalShell open={sourceOpen} onClose={() => setSourceOpen(false)} label="Add a photo" variant="sheet" testId="store-photo-source-sheet">
        <div className="sl-sheet-handle" aria-hidden="true" />
        <div className="sl-sheet-head">
          <h2 className="sl-sheet-title">Add a photo</h2>
        </div>
        {hint ? <p style={{ color: "#A5B4D4", fontSize: 12.5, padding: "0 20px 12px", margin: 0, lineHeight: 1.45 }}>{hint}</p> : null}
        <div style={{ padding: "0 16px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
          <button
            type="button"
            data-testid="source-camera"
            className="ss-method-tile"
            onClick={() => { setSourceOpen(false); setCameraOpen(true); }}
          >
            <span className="ss-row-icon" aria-hidden="true"><Camera size={20} /></span>
            <span style={{ flex: 1 }}>
              <span className="ss-row-title" style={{ display: "block" }}>Take a photo</span>
              <span className="ss-row-val" style={{ display: "block" }}>Open BROKA&apos;s camera</span>
            </span>
          </button>
          <button type="button" data-testid="source-gallery" className="ss-method-tile" onClick={chooseGallery}>
            <span className="ss-row-icon" aria-hidden="true"><ImagePlus size={20} /></span>
            <span style={{ flex: 1 }}>
              <span className="ss-row-title" style={{ display: "block" }}>Choose from gallery</span>
              <span className="ss-row-val" style={{ display: "block" }}>Pick a photo from this device</span>
            </span>
          </button>
          <button type="button" className="ss-text-btn" style={{ justifyContent: "center" }} onClick={() => setSourceOpen(false)}>Cancel</button>
        </div>
      </ModalShell>

      <ListingCameraModal
        open={cameraOpen}
        alreadyTaken={target === "photos" ? photoCount : 0}
        maxPhotos={target === "photos" ? MAX_PHOTOS : 1}
        onClose={() => setCameraOpen(false)}
        onComplete={(shots) => {
          setCameraOpen(false);
          if (!shots.length) return;
          if (target === "logo") onSetLogo(shots[0]!.blob);
          else if (target === "cover") onSetCover(shots[0]!.blob);
          else if (target === "replace") onReplacePhoto(replaceIndexRef.current, shots[0]!.blob);
          else onAddPhotos(shots.map((s) => s.blob));
        }}
      />
    </PickerContext.Provider>
  );
}

export function StoreImageTile({
  image,
  src,
  entry,
  onRemove,
  onRetry,
  onReplace,
  testId,
  squareSize,
}: {
  image: DraftImage;
  src: string | null;
  entry?: PhotoUploadEntry;
  onRemove: () => void;
  onRetry: () => void;
  onReplace?: () => void;
  testId?: string;
  squareSize?: number;
}) {
  // Local picked image still shows immediately even before the upload returns.
  const uploading = entry?.status === "uploading";
  const failed = entry?.status === "failed";
  const displaySrc = src || entry?.preview || null;

  return (
    <div className="ss-img-tile" data-testid={testId} data-upload-status={entry?.status ?? (image.id ? "done" : "idle")} style={squareSize ? { width: squareSize, height: squareSize } : undefined}>
      {displaySrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={displaySrc} alt="Store" />
      ) : (
        <div style={{ width: "100%", height: "100%", background: "linear-gradient(135deg, #17223B, #0F172A)" }} />
      )}
      {uploading && (
        <div className="ss-img-overlay" aria-label="Uploading image">
          <span className="ss-spinner" />
        </div>
      )}
      {failed && (
        <button type="button" className="ss-img-overlay" onClick={onRetry} aria-label="Retry upload">
          <span style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            <RefreshCw size={22} aria-hidden="true" />
            <span>Retry</span>
          </span>
        </button>
      )}
      <button type="button" className="ss-img-remove" aria-label="Remove image" title="Remove image" onClick={onRemove}>
        <X size={16} aria-hidden="true" />
      </button>
      {onReplace && (
        <button type="button" className="ss-img-replace" aria-label="Replace image" title="Replace image" onClick={onReplace}>
          <RotateCcw size={12} aria-hidden="true" />
          <span>Replace</span>
        </button>
      )}
    </div>
  );
}

export function AddImageTile({
  label,
  onClick,
  icon = "add",
  testId,
  ariaLabel,
}: {
  label: string;
  onClick: () => void;
  icon?: "add" | "photo" | "panorama";
  testId?: string;
  ariaLabel?: string;
}) {
  return (
    <button type="button" className="ss-add-tile" onClick={onClick} data-testid={testId} aria-label={ariaLabel || label}>
      {icon === "add" ? <Plus size={28} aria-hidden="true" /> : <ImagePlus size={28} aria-hidden="true" />}
      <span style={{ color: "#A5B4D4", fontSize: 12.5 }}>{label}</span>
    </button>
  );
}

export function tileUploadState(tracker: PhotoUploadTracker, image: DraftImage | null): PhotoUploadEntry | undefined {
  if (!image?.localId) return undefined;
  return tracker.stateFor(image.localId);
}
