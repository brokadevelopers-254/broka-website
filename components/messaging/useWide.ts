"use client";

// Whether there is room for a list of conversations beside the open one.
// Same breakpoint as the web storefront (broka/web MessagingWorkspace) and
// the website's own wide chat frame (app/messaging.css: 861px). On a phone
// the list is not mounted at all, rather than hidden - a hidden list would
// still read the inbox on every visit, for nothing anyone sees.
import { useSyncExternalStore } from "react";

const WIDE = "(min-width: 861px)";

function subscribeWide(onChange: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const isWide = () => typeof window.matchMedia === "function" && window.matchMedia(WIDE).matches;

export function useWide(): boolean {
  return useSyncExternalStore(subscribeWide, isWide, () => false);
}
