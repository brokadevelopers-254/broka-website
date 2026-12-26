"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MessageSquare, RefreshCw, Send } from "lucide-react";
import { ListingApiError, listingFetch } from "@/lib/listing-detail/client";
import { formattedPrice, priceLabel } from "@/lib/listing-detail/logic";
import type { DetailListing, ListingDetailUser, NegotiationMessageItem } from "@/lib/listing-detail/types";
import { ModalShell } from "./ModalShell";

interface RawMessage {
  id?: string;
  role?: string;
  content?: string;
  via_ai?: boolean;
  deleted?: boolean;
  msg_type?: string;
  created_at?: string | null;
}

function parseThread(data: unknown): NegotiationMessageItem[] {
  if (!Array.isArray(data)) return [];
  const items: NegotiationMessageItem[] = [];
  for (const raw of data as RawMessage[]) {
    if (!raw || typeof raw !== "object" || raw.deleted || raw.msg_type === "deleted") continue;
    const role = typeof raw.role === "string" ? raw.role : "";
    const viaAi = raw.via_ai === true;
    // Same thread filter as NegotiateScreen: broker replies plus this user's own messages.
    if (!(role === "broker" || ((role === "buyer" || role === "seller") && viaAi))) continue;
    items.push({
      id: typeof raw.id === "string" && raw.id ? raw.id : `${role}-${items.length}`,
      role,
      content: typeof raw.content === "string" ? raw.content : "",
      viaAi,
      createdAt: typeof raw.created_at === "string" ? raw.created_at : null,
    });
  }
  return items;
}

export function NegotiationSheet({
  listing,
  user,
  onClose,
  onRequireAuth,
}: {
  listing: DetailListing;
  user: ListingDetailUser;
  onClose: () => void;
  onRequireAuth: () => void;
}) {
  const [messages, setMessages] = useState<NegotiationMessageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadHistory = useCallback(async (quiet = false) => {
    if (!quiet) {
      setLoading(true);
      setLoadError(null);
    }
    try {
      const data = await listingFetch<RawMessage[]>(`negotiate/${encodeURIComponent(listing.id)}/history`);
      if (!mountedRef.current) return;
      setMessages(parseThread(data));
      setLoadError(null);
    } catch (err) {
      if (!mountedRef.current) return;
      if (err instanceof ListingApiError && err.status === 401) {
        onRequireAuth();
        return;
      }
      if (!quiet) setLoadError((err as Error).message || "Couldn't load this conversation.");
    } finally {
      if (mountedRef.current && !quiet) setLoading(false);
    }
  }, [listing.id, onRequireAuth]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, sending]);

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setSendError(null);
    setDraft("");

    const clientId = typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `msg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const optimistic: NegotiationMessageItem = {
      id: `local-${clientId}`,
      role: "buyer",
      content: text,
      viaAi: true,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);

    try {
      const reply = await listingFetch<RawMessage>(
        "negotiate/message",
        {
          method: "POST",
          timeoutMs: 95_000,
          body: {
            listing_id: listing.id,
            sender_role: "buyer",
            sender_id: user.id,
            content: text,
            buyer_name: user.name || undefined,
            seller_name: listing.seller_name || undefined,
            client_msg_id: clientId,
          },
        },
      );
      if (!mountedRef.current) return;
      if (reply && typeof reply.content === "string" && reply.content.trim()) {
        const replyItem: NegotiationMessageItem = {
          id: typeof reply.id === "string" && reply.id ? reply.id : `reply-${clientId}`,
          role: typeof reply.role === "string" ? reply.role : "broker",
          content: reply.content,
          viaAi: reply.via_ai !== false,
          createdAt: typeof reply.created_at === "string" ? reply.created_at : null,
        };
        setMessages((prev) => (prev.some((m) => m.id === replyItem.id) ? prev : [...prev, replyItem]));
      }
      // Pull the server's canonical thread once stored.
      setTimeout(() => {
        if (mountedRef.current) void loadHistory(true);
      }, 1500);
    } catch (err) {
      if (!mountedRef.current) return;
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      setDraft(text);
      if (err instanceof ListingApiError && err.status === 401) {
        onRequireAuth();
      } else {
        setSendError((err as Error).message || "Couldn't send that message. Try again.");
      }
    } finally {
      if (mountedRef.current) setSending(false);
    }
  }

  return (
    <ModalShell titleId="ld-neg-title" onClose={onClose} testId="negotiation-sheet" className="ld-neg-sheet" closeOnBackdrop={!sending}>
      <div className="ld-neg-head">
        <span className="ld-neg-icon" aria-hidden="true"><MessageSquare size={20} /></span>
        <div>
          <h2 id="ld-neg-title">{listing.price_negotiable || listing.listing_type === "auction" ? "Start Negotiation" : "Contact Seller"}</h2>
          <p>{listing.name} · {priceLabel(formattedPrice(listing), listing.price_unit)}</p>
        </div>
        <button type="button" className="ld-icon-btn" onClick={() => void loadHistory()} aria-label="Refresh conversation" title="Refresh conversation">
          <RefreshCw size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="ld-neg-messages" aria-live="polite" data-testid="negotiation-messages">
        {loading ? (
          <div className="ld-neg-status"><span className="ld-spinner" role="status" aria-label="Loading conversation" /></div>
        ) : loadError && messages.length === 0 ? (
          <div className="ld-neg-status">
            <p role="alert">{loadError}</p>
            <button type="button" className="ld-outline-btn ld-btn-sm" onClick={() => void loadHistory()}>Retry</button>
          </div>
        ) : messages.length === 0 ? (
          <div className="ld-neg-empty">
            <strong>About {listing.name}</strong>
            <p>Ask about availability, delivery or your offer. Your messages and replies appear here.</p>
          </div>
        ) : (
          messages.map((m) =>
            m.role === "broker" ? (
              <div key={m.id} className="ld-bubble-row left">
                <div className="ld-bubble broker">
                  <span className="ld-bubble-sender">BROKA broker</span>
                  <p>{m.content}</p>
                </div>
              </div>
            ) : (
              <div key={m.id} className="ld-bubble-row right">
                <div className="ld-bubble own"><p>{m.content}</p></div>
              </div>
            ),
          )
        )}
        {sending && (
          <div className="ld-bubble-row left">
            <div className="ld-bubble broker typing"><span className="ld-spinner small" aria-hidden="true" /> Sending...</div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {sendError && <p className="ld-form-error ld-neg-send-error" role="alert">{sendError}</p>}

      <form className="ld-neg-composer" onSubmit={sendMessage}>
        <label htmlFor="ld-neg-input" className="ld-sr-only">Write a message</label>
        <textarea
          id="ld-neg-input"
          rows={1}
          maxLength={4000}
          placeholder="Write a message or an offer..."
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void sendMessage(e as unknown as React.FormEvent);
            }
          }}
        />
        <button type="submit" className="ld-neg-send" disabled={sending || !draft.trim()} aria-label="Send message">
          <Send size={18} aria-hidden="true" />
        </button>
      </form>
    </ModalShell>
  );
}
