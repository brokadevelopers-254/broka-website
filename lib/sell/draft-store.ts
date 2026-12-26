// Draft persistence: form state in localStorage under the app's own key
// ('broka_sell_draft_v1'), photo and cover blobs in IndexedDB so restored
// drafts keep their photos (mirroring SellPhotoStore on Flutter).

import {
  fromDraftJson,
  hasDraftContent,
  toDraftJson,
  type SellWizardData,
} from "./types";
import { SELL_RESUME_WINDOW_MS } from "./flow";

const DRAFT_KEY = "broka_sell_draft_v1";
const DB_NAME = "broka_sell_media_v1";
const STORE_NAME = "blobs";

export interface LoadedDraft {
  data: SellWizardData;
  photoBlobs: Map<string, Blob>;
  coverBlob: Blob | null;
  photoAssetIds: Record<string, string>;
  savedAt: string | null;
  isFresh: boolean;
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

async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

async function idbPut(key: string, value: Blob): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(value, key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Non-fatal: text draft still persists.
  }
}

async function idbDelete(key: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // ignore
  }
}

async function idbClearAll(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // ignore
  }
}

export async function persistPhotoBlob(localId: string, blob: Blob): Promise<void> {
  await idbPut(localId, blob);
}

export async function persistCoverBlob(coverKey: string, blob: Blob): Promise<void> {
  await idbPut(coverKey, blob);
}

export async function removeStoredPhotoBlob(localId: string): Promise<void> {
  await idbDelete(localId);
}

export async function removeStoredCoverBlob(coverKey: string): Promise<void> {
  await idbDelete(coverKey);
}

export function saveDraftJsonSync(data: SellWizardData, photoAssetIds: Record<string, string>): void {
  if (!hasDraftContent(data)) {
    clearDraftJsonOnly();
    return;
  }
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({
      ...toDraftJson(data, photoAssetIds),
      savedAt: new Date().toISOString(),
    }));
  } catch {
    // quota or private mode - non-fatal
  }
}

function clearDraftJsonOnly() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore
  }
}

export async function clearDraftStorage(): Promise<void> {
  clearDraftJsonOnly();
  await idbClearAll();
}

export function hasSavedDraft(): boolean {
  try {
    return localStorage.getItem(DRAFT_KEY) != null;
  } catch {
    return false;
  }
}

export async function loadDraft(): Promise<LoadedDraft | null> {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(DRAFT_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    await clearDraftStorage();
    return null;
  }

  const paths = Array.isArray(json.verifiedPhotoPaths)
    ? json.verifiedPhotoPaths.filter((p): p is string => typeof p === "string")
    : [];
  const photoBlobs = new Map<string, Blob>();
  await Promise.all(
    paths.map(async (p) => {
      const blob = await idbGet<Blob>(p);
      if (blob instanceof Blob) photoBlobs.set(p, blob);
    }),
  );
  const coverKey = typeof json.showcaseLocalPath === "string" ? json.showcaseLocalPath : null;
  const coverBlob = coverKey ? await idbGet<Blob>(coverKey) : null;

  const restored = fromDraftJson(json, new Set(photoBlobs.keys()), coverBlob != null);
  if (!restored) {
    await clearDraftStorage();
    return null;
  }

  // Trim blobs map to surviving photo ids.
  for (const key of Array.from(photoBlobs.keys())) {
    if (!restored.data.verifiedPhotoIds.includes(key)) photoBlobs.delete(key);
  }

  const savedAt = typeof json.savedAt === "string" ? json.savedAt : null;
  const savedMs = savedAt ? Date.parse(savedAt) : NaN;
  const isFresh = Number.isFinite(savedMs) && Date.now() - savedMs < SELL_RESUME_WINDOW_MS;

  return {
    data: restored.data,
    photoBlobs,
    coverBlob: coverBlob instanceof Blob ? coverBlob : null,
    photoAssetIds: restored.photoAssetIds,
    savedAt,
    isFresh,
  };
}
