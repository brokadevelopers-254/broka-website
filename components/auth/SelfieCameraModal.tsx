"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  Upload,
  X,
} from "lucide-react";

type LightingLevel = "veryDark" | "dim" | "good" | "bright" | "blownOut";

interface LightingAdvice {
  level: LightingLevel;
  headline: string;
  detail: string;
  color: string;
}

/** Exact port of lighting_coach.dart's adviceForBrightness. */
export function adviceForBrightness(brightness: number): LightingAdvice {
  if (brightness < 25) {
    return {
      level: "veryDark",
      headline: "Too dark to see you",
      detail: "Move somewhere brighter, or turn on a light and face it.",
      color: "#EF4444",
    };
  }
  if (brightness < 45) {
    return {
      level: "dim",
      headline: "A bit dim",
      detail: "Turn to face a window or lamp — you can still take the photo.",
      color: "#F59E0B",
    };
  }
  if (brightness > 225) {
    return {
      level: "blownOut",
      headline: "Too bright",
      detail: "Step out of the direct light, or turn slightly away from it.",
      color: "#F59E0B",
    };
  }
  if (brightness > 170) {
    return {
      level: "bright",
      headline: "Nice and bright",
      detail: "Hold steady and look straight at the camera.",
      color: "#4ADE80",
    };
  }
  return {
    level: "good",
    headline: "Lighting looks good",
    detail: "Hold steady and look straight at the camera.",
    color: "#4ADE80",
  };
}

/**
 * Sharpness estimate from Laplacian variance on a 128x128 grayscale copy.
 * The guidance never blocks the shutter or Use Anyway — advice, not a gate.
 */
function laplacianVariance(source: CanvasImageSource, width: number, height: number): number {
  try {
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return 100;
    ctx.drawImage(source, 0, 0, width, height, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size).data;
    const gray = new Float32Array(size * size);
    for (let i = 0; i < size * size; i++) {
      gray[i] = 0.299 * data[i * 4]! + 0.587 * data[i * 4 + 1]! + 0.114 * data[i * 4 + 2]!;
    }
    const responses: number[] = [];
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const idx = y * size + x;
        const lap =
          gray[idx - size]! + gray[idx + size]! + gray[idx - 1]! + gray[idx + 1]! - 4 * gray[idx]!;
        responses.push(lap);
      }
    }
    const mean = responses.reduce((a, b) => a + b, 0) / responses.length;
    return responses.reduce((a, b) => a + (b - mean) ** 2, 0) / responses.length;
  } catch {
    return 100;
  }
}

function canvasToJpegDataUrl(canvas: HTMLCanvasElement): string {
  return canvas.toDataURL("image/jpeg", 0.86);
}

interface SelfieCameraModalProps {
  open: boolean;
  onClose: () => void;
  onUsePhoto: (dataUrl: string) => void;
}

export function SelfieCameraModal({ open, onClose, onUsePhoto }: SelfieCameraModalProps) {
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<"loading" | "live" | "preview" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [blurry, setBlurry] = useState(false);
  const [brightness, setBrightness] = useState(128);
  const [capturing, setCapturing] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopStream();
    setPhase("loading");
    setErrorMsg(null);
    setPreviewDataUrl(null);

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setErrorMsg(
        "Live camera isn't available in this browser. Allow camera access in a supported browser, or upload a selfie below.",
      );
      setPhase("error");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "user" },
          width: { ideal: 960 },
          height: { ideal: 1280 },
        },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        try {
          await video.play();
        } catch {
          // Auto-play may still start once the stream attaches.
        }
      }
      setPhase("live");
    } catch (err) {
      const name = (err as DOMException)?.name ?? "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setErrorMsg(
          "Camera access was blocked. Allow camera permission in your browser and tap Try Again — or use your device camera / upload a photo below.",
        );
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setErrorMsg("No camera was found on this device. Upload a selfie below to continue.");
      } else {
        setErrorMsg("Couldn't start the camera. Please try again, or upload a selfie below.");
      }
      setPhase("error");
    }
  }, [stopStream]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) {
      stopStream();
      return;
    }
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    void startCamera();
    const focusTimer = window.setTimeout(() => closeBtnRef.current?.focus(), 60);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), [href], video[controls], [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => el.offsetParent !== null);
        if (!focusables.length) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKey);
      stopStream();
      document.body.style.overflow = prevOverflow;
      prevFocusRef.current?.focus?.();
    };
  }, [open, startCamera, stopStream]);

  // Ensure the stream is attached once <video> is visible in the live phase.
  useEffect(() => {
    if (!open || phase !== "live" || !videoRef.current || !streamRef.current) return;
    const video = videoRef.current;
    if (video.srcObject !== streamRef.current) {
      video.srcObject = streamRef.current;
    }
    void video.play().catch(() => undefined);
  }, [open, phase]);

  // Sample centre luminance every 400 ms and smooth by 0.35 (selfie_camera_screen.dart).
  useEffect(() => {
    if (!open || phase !== "live") return;
    const sample = document.createElement("canvas");
    sample.width = 40;
    sample.height = 40;
    const ctx = sample.getContext("2d");
    if (!ctx) return;

    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || !video.videoWidth) return;
      const sx = Math.max(0, video.videoWidth / 2 - 20);
      const sy = Math.max(0, video.videoHeight / 2 - 20);
      ctx.drawImage(video, sx, sy, 40, 40, 0, 0, 40, 40);
      try {
        const d = ctx.getImageData(0, 0, 40, 40).data;
        let sum = 0;
        for (let i = 0; i < d.length; i += 4) {
          sum += 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;
        }
        const measured = sum / (d.length / 4);
        setBrightness((prev) => (Math.abs(prev - (prev + (measured - prev) * 0.35)) < 0.5 ? prev : prev + (measured - prev) * 0.35));
      } catch {
        // ignore cross-origin/draw hiccups on a single sample
      }
    }, 400);
    return () => window.clearInterval(timer);
  }, [open, phase]);

  const handleCapture = useCallback(async () => {
    const video = videoRef.current;
    if (!video || capturing) return;
    setCapturing(true);
    try {
      const vw = video.videoWidth || 720;
      const vh = video.videoHeight || 960;
      const scale = Math.min(1, 720 / Math.max(vw, vh));
      const w = Math.max(1, Math.round(vw * scale));
      const h = Math.max(1, Math.round(vh * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");
      // Mirror horizontally so the photo matches what the user saw.
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, w, h);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const variance = laplacianVariance(canvas, w, h);
      const url = canvasToJpegDataUrl(canvas);
      stopStream();
      setPreviewDataUrl(url);
      setBlurry(variance < 8 || brightness < 20);
      setPhase("preview");
    } catch {
      setErrorMsg("Couldn't take the photo. Please try again.");
      setPhase("error");
    } finally {
      setCapturing(false);
    }
  }, [brightness, capturing, stopStream]);

  const handleUploadFile = async (file: File | undefined) => {
    if (!file) return;
    stopStream();
    setPhase("loading");
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("unreadable image"));
        el.src = objectUrl;
      });
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      const sx = Math.round((img.naturalWidth - side) / 2);
      const sy = Math.round((img.naturalHeight - side) / 2);
      const out = Math.min(720, side);
      const canvas = document.createElement("canvas");
      canvas.width = out;
      canvas.height = out;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");
      ctx.drawImage(img, sx, sy, side, side, 0, 0, out, out);
      const variance = laplacianVariance(canvas, out, out);
      setPreviewDataUrl(canvasToJpegDataUrl(canvas));
      setBlurry(variance < 4);
      setPhase("preview");
    } catch {
      setErrorMsg("Couldn't read that image. Try another photo or use your camera.");
      setPhase("error");
    } finally {
      URL.revokeObjectURL(objectUrl);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  if (!mounted || !open) return null;

  const advice = adviceForBrightness(brightness);

  return createPortal(
    <div
      ref={dialogRef}
      className="selfie-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="selfie-modal-title"
    >
      <div className="selfie-stage">
        <video
          ref={videoRef}
          className="selfie-media selfie-video"
          autoPlay
          playsInline
          muted
          style={{ display: phase === "live" ? undefined : "none" }}
        />
        {phase === "live" && (
          <>
            <svg
              className="selfie-vignette"
              viewBox="0 0 400 760"
              preserveAspectRatio="xMidYMid slice"
              aria-hidden="true"
            >
              <defs>
                <mask id="broka-selfie-oval-mask">
                  <rect x="0" y="0" width="400" height="760" fill="white" />
                  <ellipse cx="200" cy="330" rx="118" ry="152" fill="black" />
                </mask>
                <linearGradient id="broka-selfie-oval-stroke" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#a993ff" />
                  <stop offset="55%" stopColor="#5d8bff" />
                  <stop offset="100%" stopColor="#54d7e9" />
                </linearGradient>
              </defs>
              <rect
                x="0"
                y="0"
                width="400"
                height="760"
                fill="rgba(3, 5, 16, 0.72)"
                mask="url(#broka-selfie-oval-mask)"
              />
              <ellipse
                cx="200"
                cy="330"
                rx="118"
                ry="152"
                fill="none"
                stroke="url(#broka-selfie-oval-stroke)"
                strokeWidth="2.6"
              />
            </svg>
          </>
        )}

        {phase === "preview" && previewDataUrl && (
          // Plain img: data URIs should not go through the image optimizer.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewDataUrl} alt="Your captured selfie" className="selfie-media selfie-preview-media" />
        )}

        {(phase === "live" || phase === "preview") && (
          <>
            <div className="selfie-scrim-top" aria-hidden="true" />
            <div className="selfie-scrim-bottom" aria-hidden="true" />
          </>
        )}

        <div className="selfie-topbar">
          {phase === "preview" ? (
            <button
              type="button"
              className="selfie-icon-btn"
              onClick={() => void startCamera()}
              aria-label="Retake selfie"
            >
              <RefreshCw size={20} aria-hidden="true" />
            </button>
          ) : (
            <button
              ref={closeBtnRef}
              type="button"
              className="selfie-icon-btn"
              onClick={onClose}
              aria-label="Close selfie camera"
            >
              <X size={20} aria-hidden="true" />
            </button>
          )}
          <span className="selfie-brand-tag">BROKA · IDENTITY</span>
          {phase === "preview" ? (
            <button
              type="button"
              className="selfie-icon-btn"
              onClick={onClose}
              aria-label="Close selfie camera"
            >
              <X size={20} aria-hidden="true" />
            </button>
          ) : (
            <span className="selfie-top-spacer" aria-hidden="true" />
          )}
        </div>

        {phase === "loading" && (
          <div className="selfie-center-card">
            <span className="auth-spinner-lg" aria-hidden="true" />
            <p id="selfie-modal-title">Initialising camera…</p>
          </div>
        )}

        {phase === "error" && (
          <div className="selfie-center-card">
            <span className="selfie-error-icon" aria-hidden="true">
              <Camera size={32} />
            </span>
            <h2 id="selfie-modal-title">Take your profile selfie</h2>
            <p>{errorMsg}</p>
            <div className="selfie-error-actions">
              <button type="button" className="selfie-btn-primary" onClick={() => void startCamera()}>
                Try Again
              </button>
              <button
                type="button"
                className="selfie-btn-outline"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={17} aria-hidden="true" /> Upload a photo
              </button>
            </div>
            <button type="button" className="selfie-text-link" onClick={onClose}>
              Go Back
            </button>
          </div>
        )}

        {phase === "live" && (
          <>
            <div className="selfie-instructions">
              <h2 id="selfie-modal-title">Take a quick selfie</h2>
              <p>
                It protects your account and shows buyers and sellers they are dealing with a real person.
              </p>
            </div>
            <div className="selfie-oval-label">Position your face in the oval</div>
            <div className="selfie-bottom-ui">
              <div
                className="selfie-coach"
                style={{ borderColor: `${advice.color}88` }}
                data-lighting-level={advice.level}
              >
                <span className="selfie-coach-avatar" aria-hidden="true">
                  <Sparkles size={19} />
                </span>
                <div>
                  <p className="selfie-coach-title" style={{ color: advice.color }}>
                    {advice.headline}
                  </p>
                  <p className="selfie-coach-detail">{advice.detail}</p>
                </div>
              </div>
              <div className="selfie-shutter-row">
                <button
                  type="button"
                  className="selfie-side-btn"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Upload a photo from device"
                  title="Upload a photo"
                >
                  <Upload size={20} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="selfie-shutter"
                  onClick={() => void handleCapture()}
                  disabled={capturing}
                  aria-label="Take selfie"
                >
                  {capturing ? <span className="selfie-shutter-spinner" aria-hidden="true" /> : <Camera size={30} aria-hidden="true" />}
                </button>
                <span className="selfie-side-spacer" aria-hidden="true" />
              </div>
            </div>
          </>
        )}

        {phase === "preview" && (
          <>
            <p className="selfie-preview-title" id="selfie-modal-title">
              Profile Selfie
            </p>
            {blurry ? (
              <div className="selfie-badge selfie-badge-warn" role="status">
                <AlertTriangle size={18} aria-hidden="true" />
                <span>
                  This photo looks blurry or too dark. We recommend retaking it in better light.
                </span>
              </div>
            ) : (
              <div className="selfie-badge selfie-badge-good" role="status">
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>Photo looks good ✓</span>
              </div>
            )}
            <div className="selfie-preview-actions">
              <button
                type="button"
                className="selfie-btn-outline"
                onClick={() => void startCamera()}
              >
                <RefreshCw size={17} aria-hidden="true" /> Retake
              </button>
              <button
                type="button"
                className="selfie-btn-primary"
                onClick={() => {
                  if (previewDataUrl) onUsePhoto(previewDataUrl);
                }}
              >
                <Check size={18} aria-hidden="true" /> {blurry ? "Use Anyway" : "Use Photo"}
              </button>
            </div>
          </>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="auth-sr-only"
          aria-label="Upload selfie image"
          onChange={(e) => void handleUploadFile(e.target.files?.[0])}
        />
      </div>
    </div>,
    document.body,
  );
}
