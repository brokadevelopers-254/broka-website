"use client";

// The buyer's conversations on this website, as rows: with whom, about what,
// the newest line and when, and how many of the seller's messages are
// unread (lib/messaging/conversations.ts). Shown on the account's Messages
// page and down the side of a conversation on a wide screen. Each row links
// to the conversation's own /negotiate address, so a conversation keeps one
// address everywhere.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { messagingFetch, notifySessionLost } from "@/lib/messaging/api";
import type { Conversation } from "@/lib/messaging/conversations";
import { listTime } from "@/lib/messaging/messages";

import { AvatarCircle } from "./MessageHistory";

const POLL_MS = 30_000;

function preview(c: Conversation): string {
  if (!c.last.text) return "Open the conversation";
  return c.last.from === "buyer" ? `You: ${c.last.text}` : c.last.text;
}

export function ConversationList({
  userId,
  activeKey = null,
  version = 0,
  compact = false,
}: {
  userId: string;
  /** The conversation open beside the list, if any. */
  activeKey?: string | null;
  /** Bumped by the thread to read the list again: a message was sent or read. */
  version?: number;
  /** A narrow sidebar panel (no outer card) rather than the inbox page's list. */
  compact?: boolean;
}) {
  const [list, setList] = useState<Conversation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retries, setRetries] = useState(0);

  const load = useCallback(async () => {
    const r = await messagingFetch<Conversation[]>(`conversations?user=${encodeURIComponent(userId)}`);
    if (r.ok) {
      setList(r.data);
      setError(null);
    } else if (r.status === 401 || r.status === 403) {
      notifySessionLost();
    } else {
      setError(r.error.message);
    }
  }, [userId]);

  useEffect(() => {
    let live = true;
    void load();
    const read = () => {
      if (live && document.visibilityState === "visible") void load();
    };
    const t = setInterval(read, POLL_MS);
    const onVisible = () => {
      if (live && document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      live = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load, version, retries]);

  if (list === null && error) {
    return (
      <div className="mh-conv-error" role="alert">
        <p>{error}</p>
        <button type="button" className="mh-link-btn" onClick={() => setRetries((n) => n + 1)}>
          Try again
        </button>
      </div>
    );
  }

  if (list === null) {
    return (
      <div className="mh-conv-rows" aria-busy="true">
        <span className="ld-sr-only">Loading your conversations…</span>
        {[0, 1, 2].map((i) => (
          <div key={i} className="mh-conv-placeholder">
            <span className="mh-skel mh-skel-avatar" />
            <span className="mh-conv-placeholder-lines">
              <span className="mh-skel" />
              <span className="mh-skel" />
            </span>
          </div>
        ))}
      </div>
    );
  }

  if (list.length === 0) {
    return (
      <div className="mh-empty" data-testid="no-conversations">
        <span className="mh-empty-icon" aria-hidden="true">
          <MessageCircle size={26} />
        </span>
        <p className="mh-empty-title">No conversations yet</p>
        <p className="mh-empty-text">
          Ask a seller about a product, delivery or anything else from its listing page, and the conversation shows
          here.
        </p>
      </div>
    );
  }

  return (
    <ul className={`mh-conv-rows${compact ? " mh-conv-rows-compact" : ""}`} aria-label="Your conversations">
      {list.map((c) => {
        const active = c.key === activeKey;
        const unread = active ? 0 : c.unread;
        const when = listTime(c.last.at);
        return (
          <li key={c.key}>
            <Link
              href={c.href}
              prefetch={false}
              className="mh-conv-row"
              aria-current={active ? "page" : undefined}
              data-testid="conversation"
            >
              <span className="mh-conv-media">
                {c.product?.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.product.image} alt="" loading="lazy" decoding="async" className="mh-conv-image" />
                ) : (
                  <AvatarCircle name={c.store.name} image={c.store.logo} size={44} />
                )}
              </span>
              <span className="mh-conv-body">
                <span className="mh-conv-top">
                  <span className="mh-conv-title">
                    {unread > 0 && <span className="ld-sr-only">New reply: </span>}
                    {c.store.name}
                  </span>
                  {when && (
                    <time className="mh-conv-time" dateTime={c.last.at ?? undefined}>
                      {when}
                    </time>
                  )}
                </span>
                <span className="mh-conv-sub">
                  {c.product ? `About ${c.product.name}` : "Store conversation"}
                </span>
                <span className="mh-conv-bottom">
                  <span
                    className={`mh-conv-preview${c.last.from === "seller" ? " mh-conv-preview-theirs" : ""}${
                      unread > 0 ? " mh-conv-preview-unread" : ""
                    }`}
                  >
                    {preview(c)}
                  </span>
                  {unread > 0 && (
                    <span className="mh-unread" aria-label={`${unread} unread`} data-testid="unread">
                      {unread > 99 ? "99+" : unread}
                    </span>
                  )}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
