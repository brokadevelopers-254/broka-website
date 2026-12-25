"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CameraOff, Flashlight, Grid3X3, LayoutGrid, Loader2, X, Zap } from "lucide-react";
import { ModalShell } from "./SellPrimitives";
import { encodeVideoFrame, randomLocalId } from "@/lib/sell/image-utils";

const DEFAULT_HINT =
  "Good light, the whole item in frame. Take the front, the back, and any marks or damage.";

export interface CapturedShot {
  localId: string;
  blob: Blob;
  url: string;
}

type FlashState = "off" | "auto" | "torch";

export function ListingCameraModal({
  open,
  alreadyTaken,
  maxPhotos,
  onClose,
  onComplete,
}: {
  open: boolean;
  alreadyTaken: number;
  maxPhotos: number;
  onClose: () => void;
  /** Returns all newly taken photos when Done, Close, or auto-full happens. */
  onComplete: (shots: CapturedShot[], fallback?: boolean) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const shotsRef = useRef<CapturedShot[]>([]);
  const closedRef = useRef(false);

  const [shots, setShots] = useState<CapturedShot[]>([]);
  const [phase, setPhase] = useState<"starting" | "live" | "error">("starting");
  const [error, setError] = useState<string | null>(null);
  const [permissionProblem, setPermissionProblem] = useState(false);
  const [grid, setGrid] = useState(true);
  const [flash, setFlash] = useState<FlashState>("off");
  const [torchSupported, setTorchSupported] = useState(false);
  const [flashOverlay, setFlashOverlay] = useState(false);
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number; key: number } | null>(null);
  const [capturing, setCapturing] = useState(false);

  shotsRef.current = shots;

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const finishAndClose = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    const collected = shotsRef.current;
    shotsRef.current = [];
    stopStream();
    if (collected.length) onComplete(collected);
    else onClose();
  }, [onClose, onComplete, stopStream]);

  const startCamera = useCallback(async () => {
    setPhase("starting");
    setError(null);
    setPermissionProblem(false);
    stopStream();
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("NO_MEDIA_DEVICES");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      const caps = track?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined;
      setTorchSupported(Boolean(caps?.torch));
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setPhase("live");
    } catch (err) {
      const name = (err as DOMException | undefined)?.name ?? "";
      const denied = name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError";
      setPermissionProblem(denied);
      setError(denied ? "BROKA needs your permission to use the camera." : "The camera couldn't start here.");
      setPhase("error");
    }
  }, [stopStream]);

  useEffect(() => {
    if (!open) return;
    closedRef.current = false;
    setShots([]);
    shotsRef.current = [];
    void startCamera();
    return () => stopStream();
  }, [open, startCamera, stopStream]);

  // Release camera when tab goes to background (mirrors WidgetsBindingObserver).
  useEffect(() => {
    if (!open) return;
    const onVis = () => {
      if (document.hidden) stopStream();
      else if (!closedRef.current && phase !== "error") void startCamera();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [open, phase, startCamera, stopStream]);

  const count = alreadyTaken + shots.length;
  const isFull = count >= maxPhotos;

  const cycleFlash = async () => {
    const next: FlashState = flash === "off" ? "auto" : flash === "auto" ? "torch" : "off";
    setFlash(next);
    const track = streamRef.current?.getVideoTracks()[0];
    if (track && torchSupported) {
      try {
        await track.applyConstraints({ advanced: [{ torch: next === "torch" } as MediaTrackConstraintSet] });
      } catch {
        // torch best effort
      }
    }
  };

  const handleCapture = async () => {
    if (!videoRef.current || capturing || phase !== "live" || isFull) return;
    setCapturing(true);
    setFlashOverlay(true);
    try {
      const blob = await encodeVideoFrame(videoRef.current);
      if (blob) {
        const shot: CapturedShot = { localId: randomLocalId(), blob, url: URL.createObjectURL(blob) };
        const nextShots = [...shotsRef.current, shot];
        shotsRef.current = nextShots;
        setShots(nextShots);
        if (alreadyTaken + nextShots.length >= maxPhotos) {
          window.setTimeout(() => finishAndClose(), 240);
        }
      }
    } finally {
      window.setTimeout(() => setFlashOverlay(false), 180);
      window.setTimeout(() => setCapturing(false), 160);
    }
  };

  const handleFallback = () => {
    fileInputRef.current?.click();
  };

  return (
    <ModalShell
      open={open}
      onClose={finishAndClose}
      label="Take listing photos"
      variant="fullscreen"
      closeOnBackdrop={false}
      testId="listing-camera-modal"
    >
      <div className="sl-cam-stage" onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setFocusPoint({ x: e.clientX - r.left, y: e.clientY - r.top, key: Date.now() });
      }}>
        {phase !== "error" && (
          <video ref={videoRef} className="sl-cam-video" autoPlay playsInline muted aria-label="Camera viewfinder" />
        )}

        {grid && phase === "live" && (
          <div className="sl-cam-grid" aria-hidden="true">
            <i style={{ left: "33.33%" }} className="sl-cam-vline" />
            <i style={{ left: "66.66%" }} className="sl-cam-vline" />
            <i style={{ top: "33.33%" }} className="sl-cam-hline" />
            <i style={{ top: "66.66%" }} className="sl-cam-hline" />
          </div>
        )}

        {focusPoint && phase === "live" && (
          <span
            key={focusPoint.key}
            className="sl-cam-focus-ring"
            style={{ left: focusPoint.x - 32, top: focusPoint.y - 32 }}
            aria-hidden="true"
          />
        )}

        {phase === "starting" && (
          <div className="sl-cam-center-state">
            <Loader2 size={34} color="#A78BFA" className="sl-spin" aria-label="Starting camera" />
          </div>
        )}

        {phase === "error" && (
          <div className="sl-cam-center-state sl-cam-error-box" onClick={(e) => e.stopPropagation()}>
            <CameraOff size={46} color="#8A9BBF" aria-hidden="true" />
            <p className="sl-cam-error-text">{error}</p>
            {permissionProblem && (
              <p className="sl-cam-error-hint">Allow camera access in your browser settings, or upload photos from your phone.</p>
            )}
            <button type="button" className="sl-cta sl-cam-retry-btn" onClick={() => void startCamera()}>
              Try again
            </button>
            <button type="button" className="sl-cam-fallback-link" onClick={handleFallback}>
              Use the phone&apos;s camera instead
            </button>
          </div>
        )}

        {flashOverlay && <div className="sl-cam-flash" aria-hidden="true" />}

        <div className="sl-cam-ui" onClick={(e) => e.stopPropagation()}>
          <div className="sl-cam-topbar">
            <button type="button" className="sl-cam-round-btn" aria-label="Close" title="Close" onClick={finishAndClose}>
              <X size={21} />
            </button>
            <div className="sl-cam-counter" aria-live="polite">
              {maxPhotos === 1 ? "Photo" : `${count} of ${maxPhotos} photos`}
            </div>
            <div className="sl-cam-top-actions">
              <button
                type="button"
                className="sl-cam-round-btn"
                aria-label="Grid"
                aria-pressed={grid}
                title="Grid"
                onClick={() => setGrid((g) => !g)}
              >
                {grid ? <Grid3X3 size={20} /> : <LayoutGrid size={20} />}
              </button>
              <button type="button" className="sl-cam-round-btn" aria-label={`Flash: ${flash}`} title="Flash" onClick={() => void cycleFlash()}>
                {flash === "off" ? <Zap size={19} style={{ opacity: 0.65 }} /> : flash === "auto" ? <Zap size={20} /> : <Flashlight size={20} />}
              </button>
            </div>
          </div>

          <div className="sl-cam-bottom-area">
            {phase === "live" && count === 0 && <div className="sl-cam-hint">{DEFAULT_HINT}</div>}
            <div className="sl-cam-bottom-bar">
              <div className="sl-cam-thumbs" aria-hidden="true">
                {shots.slice(-3).map((s, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={s.localId} src={s.url} alt="" className="sl-cam-thumb" style={{ left: i * 12 }} />
                ))}
              </div>
              <button
                type="button"
                className={`sl-cam-shutter${isFull || phase !== "live" ? " sl-cam-shutter-disabled" : ""}`}
                aria-label="Take photo"
                disabled={capturing || isFull || phase !== "live"}
                onClick={() => void handleCapture()}
              >
                <span className="sl-cam-shutter-inner" />
              </button>
              <div className="sl-cam-done-wrap">
                <button type="button" className="sl-cam-done" onClick={finishAndClose}>
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sl-visually-hidden"
          aria-label="Use the phone's camera instead"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            if (!files.length) return;
            const converted: CapturedShot[] = [];
            for (const f of files) {
              converted.push({ localId: randomLocalId(), blob: f, url: URL.createObjectURL(f) });
            }
            closedRef.current = true;
            stopStream();
            onComplete(converted);
          }}
        />
      </div>
    </ModalShell>
  );
}
