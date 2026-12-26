"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { SessionUser } from "./shared";

export interface SessionUserState {
  ready: boolean;
  user: SessionUser | null;
}

let inflight: Promise<SessionUser | null | undefined> | null = null;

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
        if (!cancelled && current === revision && user !== undefined) setState({ ready: true, user });
      });
    };
    const onChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ user: SessionUser | null }>).detail;
      ++revision;
      inflight = null;
      if (detail && "user" in detail) setState({ ready: true, user: detail.user });
      else refresh();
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
