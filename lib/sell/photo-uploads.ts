// Port of PhotoUploadTracker semantics: uploads run in background as soon
// as a photo is taken; idsFor() waits for pending uploads and retries failed
// ones once. Tracks by local photo id instead of File path.

import { sellFetch } from "./client";
import { shrinkUploadBlob } from "./image-utils";

export type PhotoUploadStatus = "uploading" | "done" | "failed";

export type PhotoUploadPurpose =
  | "listing_photo"
  | "listing_showcase"
  | "store_logo"
  | "store_cover"
  | "store_photo";

export interface UploadedAssetResponse {
  id: string;
  url?: string;
  thumb?: string;
  medium?: string;
}

export type PhotoUploaderFn = (form: FormData) => Promise<UploadedAssetResponse>;

export interface PhotoUploadEntry {
  status: PhotoUploadStatus;
  assetId?: string;
  preview?: string;
}

export class PhotoUploadIncomplete extends Error {
  constructor(message = "Your photo hasn't finished uploading. Check your connection and try again.") {
    super(message);
    this.name = "PhotoUploadIncomplete";
  }
}

export class PhotoUploadTracker {
  private entries = new Map<string, PhotoUploadEntry>();
  private inflight = new Map<string, Promise<string>>();
  private purposes = new Map<string, PhotoUploadPurpose>();
  private listeners = new Set<() => void>();
  private readonly uploadFn: PhotoUploaderFn;

  constructor(uploadFn?: PhotoUploaderFn) {
    this.uploadFn =
      uploadFn ??
      (async (form) => sellFetch<UploadedAssetResponse>("/media/images", { method: "POST", body: form }));
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify() {
    for (const fn of this.listeners) fn();
  }

  getEntries(): Record<string, PhotoUploadEntry> {
    const out: Record<string, PhotoUploadEntry> = {};
    for (const [k, v] of this.entries) out[k] = { ...v };
    return out;
  }

  stateFor(localId: string): PhotoUploadEntry | undefined {
    return this.entries.get(localId);
  }

  restore(ids: Record<string, string>, previews?: Record<string, string>) {
    for (const [localId, assetId] of Object.entries(ids)) {
      if (assetId) {
        this.entries.set(localId, {
          status: "done",
          assetId,
          preview: previews?.[localId],
        });
      }
    }
    this.notify();
  }

  uploadedIds(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [localId, e] of this.entries) {
      if (e.status === "done" && e.assetId) out[localId] = e.assetId;
    }
    return out;
  }

  forget(localIds: string[]) {
    for (const id of localIds) {
      if (this.entries.get(id)?.status !== "uploading") this.entries.delete(id);
      this.inflight.delete(id);
      this.purposes.delete(id);
    }
    this.notify();
  }

  reset() {
    this.entries.clear();
    this.inflight.clear();
    this.purposes.clear();
    this.notify();
  }

  start(localId: string, blob: Blob, purpose: PhotoUploadPurpose = "listing_photo"): Promise<string> {
    const existing = this.inflight.get(localId);
    if (existing) return existing;
    const done = this.entries.get(localId);
    if (done?.status === "done" && done.assetId) return Promise.resolve(done.assetId);
    this.purposes.set(localId, purpose);
    const prevPreview = done?.preview;

    this.entries.set(localId, { status: "uploading", preview: prevPreview });
    this.notify();

    const task = (async () => {
      try {
        const shrunk = await shrinkUploadBlob(blob);
        const form = new FormData();
        form.append("file", shrunk, `${purpose}.jpg`);
        form.append("purpose", purpose);
        const res = await this.uploadFn(form);
        if (!res || typeof res.id !== "string" || !res.id) throw new Error("Upload returned no image id.");
        const preview = res.thumb || res.medium || res.url || prevPreview;
        this.entries.set(localId, { status: "done", assetId: res.id, preview });
        this.notify();
        return res.id;
      } catch (err) {
        this.entries.set(localId, { status: "failed", preview: prevPreview });
        this.notify();
        throw err;
      } finally {
        this.inflight.delete(localId);
      }
    })();

    this.inflight.set(localId, task);
    task.catch(() => undefined);
    return task;
  }

  async idsFor(localIds: string[], blobLookup: (localId: string) => Blob | undefined): Promise<string[]> {
    const ids: string[] = [];
    for (const localId of localIds) {
      let entry = this.entries.get(localId);
      if (entry?.status !== "done") {
        const pending = this.inflight.get(localId);
        if (pending) {
          try {
            await pending;
          } catch {
            // handled below
          }
        }
      }
      entry = this.entries.get(localId);
      if (entry?.status !== "done") {
        const blob = blobLookup(localId);
        if (!blob) throw new PhotoUploadIncomplete("One of your photos could not be found on this device. Take it again or start over.");
        const purpose = this.purposes.get(localId) ?? "listing_photo";
        try {
          await this.start(localId, blob, purpose);
        } catch {
          // One automatic retry, matching PhotoUploadTracker.idsFor.
          try {
            await this.start(localId, blob, purpose);
          } catch {
            throw new PhotoUploadIncomplete();
          }
        }
      }
      const assetId = this.entries.get(localId)?.assetId;
      if (!assetId) throw new PhotoUploadIncomplete();
      ids.push(assetId);
    }
    return ids;
  }
}
