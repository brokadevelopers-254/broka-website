import "server-only";

import { cache } from "react";
import { apiBaseUrl } from "@/lib/auth/session";
import { getListing } from "@/lib/api/listings";
import type { DetailListing } from "./types";

export const LISTING_ID_RE = /^[A-Za-z0-9-]{1,64}$/;

async function loadListingById(id: string): Promise<DetailListing | null> {
  if (!LISTING_ID_RE.test(id)) return null;
  try {
    const res = await fetch(`${apiBaseUrl()}/listings/${encodeURIComponent(id)}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) {
      const data = (await res.json()) as DetailListing | null;
      if (data && typeof data.id === "string") return data;
    } else if (res.status === 404) {
      return null;
    }
  } catch {
    // Fall back to the cached public reader below.
  }
  try {
    const fallback = await getListing(id);
    return fallback ? (fallback as unknown as DetailListing) : null;
  } catch {
    return null;
  }
}

/** Per-request memoized listing loader shared by listing and chat pages. */
export const loadListing = cache(loadListingById);
