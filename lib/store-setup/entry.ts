// Port of StoreEntry.open: first-time visitors with no store see the
// explainer; everyone else goes to My Store.

import { storeFetch } from "./api";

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
      hasStore = mine != null && typeof mine === "object" && Object.keys(mine as object).length > 0;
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
