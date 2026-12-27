import "server-only";

import { cache } from "react";
import { apiBaseUrl } from "@/lib/auth/session";
import { STORE_ID_RE, type ChatStore } from "./types";

export { STORE_ID_RE, type ChatStore };

function logoOf(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const l = raw as Record<string, unknown>;
  for (const key of ["medium", "thumb", "small", "large"]) {
    const v = l[key];
    if (typeof v === "string" && v && !v.startsWith("data:")) return v;
  }
  return null;
}

function chatStoreFromJson(data: unknown): ChatStore | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (typeof d.id !== "string" || typeof d.name !== "string") return null;
  const logoUrl = typeof d.logo_url === "string" && d.logo_url && !d.logo_url.startsWith("data:") ? d.logo_url : null;
  return {
    id: d.id,
    name: d.name,
    slug: typeof d.slug === "string" ? d.slug : d.id,
    logo: logoOf(d.logo) ?? logoUrl,
    whatsappPhone: typeof d.whatsapp_phone === "string" && d.whatsapp_phone ? d.whatsapp_phone : null,
    responseMinutes:
      typeof d.response_minutes === "number" && d.response_minutes > 0 ? d.response_minutes : null,
    verified: d.verified === true || d.is_verified === true,
  };
}

async function loadStoreByIdUncached(id: string): Promise<ChatStore | null> {
  if (!STORE_ID_RE.test(id)) return null;
  try {
    const res = await fetch(`${apiBaseUrl()}/stores/${encodeURIComponent(id)}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    return chatStoreFromJson(await res.json());
  } catch {
    return null;
  }
}

/** Per-request memoized store loader for the chat page (store-general threads). */
export const loadStoreById = cache(loadStoreByIdUncached);
