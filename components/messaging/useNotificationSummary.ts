"use client";

// What is waiting in the account: unread order updates, store conversations
// with a reply not yet read, and - for a store's owner - new orders and
// customers waiting for an answer (GET /api/messaging/summary). Read once
// when a surface mounts, again every minute while the page is on screen and
// whenever the person comes back to the tab: the page keeps itself current;
// a notification is only for when it is closed.
import { useEffect, useState } from "react";
import { messagingFetch } from "@/lib/messaging/api";
import type { NotificationSummary } from "@/lib/notifications";

const POLL_MS = 60_000;

export function useNotificationSummary(userId: string | null | undefined): NotificationSummary | null {
  const [summary, setSummary] = useState<NotificationSummary | null>(null);
  useEffect(() => {
    if (!userId) {
      setSummary(null);
      return;
    }
    let live = true;
    const read = async () => {
      const r = await messagingFetch<NotificationSummary>("summary");
      if (live && r.ok) setSummary(r.data);
    };
    void read();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void read();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void read();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      live = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId]);
  return userId ? summary : null;
}
