// Port of StoreEntry.open: first-time visitors with no store see the
// explainer; everyone else goes to My Store.

import { storeFetch } from "./api";
import { storeFromJson } from "./types";

export const EXPLAINER_SEEN_KEY = "store_explainer_seen";

export function markExplainerSeen(): void {
  try {
    localStorage.setItem(EXPLAINER_SEEN_KEY, "true");
  } catch {
    // ignore
  }
}

export function explainerSeen(): boolean {
  try {
    return localStorage.getItem(EXPLAINER_SEEN_KEY) === "true";
  } catch {
    return false;
  }
}

export async function openStoreEntry(push: (url: string) => void): Promise<void> {
  if (!explainerSeen()) {
    let hasStore = false;
    try {
      const mine = await storeFetch<unknown>("stores/mine");
      // storeFromJson knows what an empty answer looks like (null, {}, an
      // object without an id), so "no store" cannot be mistaken for a shop.
      hasStore = storeFromJson(mine) != null;
    } catch {
      hasStore = false;
    }
    if (!hasStore) {
      push("/store-explainer");
      return;
    }
  }
  push("/store-manage");
}
