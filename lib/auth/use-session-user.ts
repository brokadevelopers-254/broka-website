"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { syncForUser } from "@/lib/push-client";
import type { SessionUser } from "./shared";

export interface SessionUserState {
  ready: boolean;
  user: SessionUser | null;
}

let inflight: Promise<SessionUser | null | undefined> | null = null;

// Whose browser notifications this tab has already checked (lib/push-client).
const PUSH_SYNCED = "broka_push_synced";

function syncPush(userId: string) {
  try {
    if (sessionStorage.getItem(PUSH_SYNCED) === userId) return;
    sessionStorage.setItem(PUSH_SYNCED, userId);
  } catch {
    // Private mode: checked on every page instead.
  }
  // A browser another account turned notifications on in stops showing
  // that account's updates now; the same person's come back.
  void syncForUser(userId).catch(() => undefined);
}

function readSession(): Promise<SessionUser | null | undefined> {
  if (!inflight) {
    inflight = fetch("/api/auth/session", { credentials: "same-origin", cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error("Session check failed");
        return r.json();
      })
      .then((d: { signed_in?: boolean; user?: SessionUser | null; error?: unknown }) => {
        if (d.error) throw new Error("Session check unavailable");
        return d.signed_in && d.user ? d.user : null;
      })
      // An unavailable check isn't confirmation that this visitor is a guest.
      .catch(() => undefined)
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

/**
 * Session state resolved through the server session route (which also renews
 * an expired access cookie via its httpOnly refresh token). `initialUser`
 * from the server component renders immediately while this confirms it.
 */
export function useSessionUser(initialUser: SessionUser | null): SessionUserState {
  const pathname = usePathname();
  const [state, setState] = useState<SessionUserState>({ ready: Boolean(initialUser), user: initialUser });

  useEffect(() => {
    let cancelled = false;
    let revision = 0;
    const refresh = () => {
      const current = ++revision;
      void readSession().then((user) => {
        if (!cancelled && current === revision && user !== undefined) {
          setState({ ready: true, user });
          if (user) syncPush(user.id);
        }
      });
    };
    const onChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ user: SessionUser | null }>).detail;
      ++revision;
      inflight = null;
      if (detail && "user" in detail) {
        setState({ ready: true, user: detail.user });
        if (detail.user) syncPush(detail.user.id);
      } else refresh();
    };
    window.addEventListener("broka:session-changed", onChanged);
    refresh();
    return () => {
      cancelled = true;
      window.removeEventListener("broka:session-changed", onChanged);
    };
  }, [initialUser?.id, pathname]);

  return state;
}
