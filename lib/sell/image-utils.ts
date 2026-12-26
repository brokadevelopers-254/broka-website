// Image sizing rules from photo_capture.dart and upload_shrink.dart.

export const CAMERA_MAX_WIDTH = 1080;
export const CAMERA_QUALITY = 0.75;
export const GALLERY_MAX_SIDE = 1600;
export const GALLERY_QUALITY = 0.85;
export const UPLOAD_MAX_SIDE = 1600;
export const UPLOAD_QUALITY = 0.82;
export const UPLOAD_SHRINK_THRESHOLD = 400 * 1024;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export function randomLocalId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, "");
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

async function drawToJpeg(source: CanvasImageSource, srcW: number, srcH: number, maxW: number, maxH: number, quality: number): Promise<Blob | null> {
  const scale = Math.min(1, maxW / srcW, maxH / srcH);
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, w, h);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", quality));
}

export async function encodeVideoFrame(video: HTMLVideoElement): Promise<Blob | null> {
  const vw = video.videoWidth || 1080;
  const vh = video.videoHeight || 1920;
  return drawToJpeg(video, vw, vh, CAMERA_MAX_WIDTH, CAMERA_MAX_WIDTH * 2, CAMERA_QUALITY);
}

export async function galleryImageBlob(file: Blob, cover = true): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    try {
      const out = await drawToJpeg(bmp, bmp.width, bmp.height, GALLERY_MAX_SIDE, cover ? GALLERY_MAX_SIDE : GALLERY_MAX_SIDE, cover ? GALLERY_QUALITY : GALLERY_QUALITY);
      if (out) return out;
    } finally {
      bmp.close();
    }
  } catch {
    // Fall back to original file below.
  }
  return file;
}

export async function shrinkUploadBlob(blob: Blob): Promise<Blob> {
  if (blob.type !== "image/jpeg" || blob.size <= UPLOAD_SHRINK_THRESHOLD) return blob;
  try {
    const bmp = await createImageBitmap(blob);
    const longest = Math.max(bmp.width, bmp.height);
    if (longest <= UPLOAD_MAX_SIDE) {
      bmp.close();
      return blob;
    }
    const out = await drawToJpeg(bmp, bmp.width, bmp.height, UPLOAD_MAX_SIDE, UPLOAD_MAX_SIDE, UPLOAD_QUALITY);
    bmp.close();
    return out && out.size < blob.size ? out : blob;
  } catch {
    return blob;
  }
}

export function newBlobUrl(blob: Blob): string {
  return URL.createObjectURL(blob);
}
