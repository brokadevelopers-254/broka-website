"use client";

import { useCallback, useEffect, useState } from "react";
import { useSessionUser } from "@/lib/auth/use-session-user";
import type { SessionUser } from "@/lib/auth/shared";
import { storeFetch } from "./api";
import { storeFromJson, type Store } from "./types";

/**
 * One shared "do I already own a store?" lookup for the whole site.
 *
 * The public CTAs (home hero, header, footer, stores directory, account hub)
 * used to offer "Open online store" to everyone, including sellers who
 * already run one. The API's GET /stores/mine answers this per signed-in
 * user; the result is cached per user id so a page with several CTAs makes
 * one request, and every CTA re-renders from the same answer.
 */

const STORE_CHANGED_EVENT = "broka:store-changed";

let cached: { userId: string; store: Store | null } | null = null;
let pending: { userId: string; promise: Promise<Store | null> } | null = null;

export function invalidateMyStore(): void {
  cached = null;
  pending = null;
}

/** Call after creating, archiving or deleting a store so every CTA updates. */
export function notifyStoreChanged(): void {
  invalidateMyStore();
  if (typeof window !== "undefined") window.dispatchEvent(new Event(STORE_CHANGED_EVENT));
}

function loadMyStore(userId: string): Promise<Store | null> {
  if (cached && cached.userId === userId) return Promise.resolve(cached.store);
  if (pending && pending.userId === userId) return pending.promise;
  const promise = storeFetch<unknown>("stores/mine")
    .then((raw) => {
      const store = storeFromJson(raw);
      cached = { userId, store };
      return store;
    })
    // A failed lookup must not claim the visitor owns a store, and must not
    // be cached, so the next mount tries again.
    .catch(() => null)
    .finally(() => {
      if (pending && pending.promise === promise) pending = null;
    });
  pending = { userId, promise };
  return promise;
}

export interface MyStoreState {
  ready: boolean;
  loading: boolean;
  user: SessionUser | null;
  store: Store | null;
  hasStore: boolean;
  refresh: () => void;
}

export function useMyStore(initialUser: SessionUser | null = null): MyStoreState {
  const { ready, user } = useSessionUser(initialUser);
  const [store, setStore] = useState<Store | null>(() =>
    initialUser && cached && cached.userId === initialUser.id ? cached.store : null,
  );
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  const userId = user?.id ?? null;

  useEffect(() => {
    if (!ready) return;
    if (!userId) {
      setStore(null);
      setLoading(false);
      return;
    }
    if (cached && cached.userId === userId) {
      setStore(cached.store);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void loadMyStore(userId).then((next) => {
      if (cancelled) return;
      setStore(next);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [ready, userId, revision]);

  useEffect(() => {
    const onStoreChanged = () => setRevision((value) => value + 1);
    window.addEventListener(STORE_CHANGED_EVENT, onStoreChanged);
    return () => window.removeEventListener(STORE_CHANGED_EVENT, onStoreChanged);
  }, []);

  const refresh = useCallback(() => {
    invalidateMyStore();
    setRevision((value) => value + 1);
  }, []);

  return {
    ready,
    loading,
    user,
    store,
    hasStore: store !== null,
    refresh,
  };
}
