"use client";

import { useEffect, useState } from "react";
import type { SessionUser } from "./shared";

export interface SessionUserState {
  ready: boolean;
  user: SessionUser | null;
}

let inflight: Promise<SessionUser | null> | null = null;

function readSession(): Promise<SessionUser | null> {
  if (!inflight) {
    inflight = fetch("/api/auth/session", { credentials: "same-origin", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { signed_in: false }))
      .then((d: { signed_in?: boolean; user?: SessionUser | null }) =>
        d.signed_in && d.user ? d.user : null,
      )
      .catch(() => null)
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
  const [state, setState] = useState<SessionUserState>({ ready: Boolean(initialUser), user: initialUser });

  useEffect(() => {
    let cancelled = false;
    void readSession().then((user) => {
      if (!cancelled) setState({ ready: true, user });
    });
    return () => {
      cancelled = true;
    };
    // Only re-check when the server-provided user id changes.
  }, [initialUser?.id]);

  return state;
}
