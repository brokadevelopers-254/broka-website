"use client";

// Direct buyer-seller conversation with a seller/store from a listing, modelled
// on the BROKA web storefront's EnquiryThread (broka/web/src/components/EnquiryThread.tsx):
// - Direct messages only (the API proxy also strips Zeno/broker rows server-side).
// - Store products send through POST /stores/{storeId}/enquiries, exactly like
//   the web storefront; personal listings send through /negotiate/direct-message
//   (the same direct_message engine with no AI reply).
// - Optimistic bubbles with client_msg_id dedupe, Sending… / Sent / Seen from
//   API watermarks only, safe Retry with the same id, Edit back into composer.
// - 20s polling while visible + immediate refresh on returning to the tab,
//   bounded read watermark (up_to_message_id, never "now"), sessionStorage drafts.
import {
  ArrowLeft,
  BadgeCheck,
  ChevronRight,
  Clock,
  Expand,
  MessageCircle,
  MessageSquare,
  RefreshCw,
  Shield,
  Store,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppPromo } from "@/components/app-promo/AppPromo";
import { ListingApiError, listingFetch } from "@/lib/listing-detail/client";
import {
  MAX_MESSAGE_LENGTH,
  MIN_MESSAGE_LENGTH,
  attachmentKind,
  attachmentProblem,
  newClientMsgId,
  replyTimeLabel,
  sendFailure,
  threadFromDirect,
  type Side,
  type ThreadMessage,
} from "@/lib/messaging/messages";
import { MessageComposer } from "./MessageComposer";
import { AvatarCircle, MessageHistory, type ShownMessage } from "./MessageHistory";
import { NotificationOptIn } from "./NotificationOptIn";

const POLL_MS = 20_000;
const PRESENCE_MS = 30_000;
const NEAR_LATEST_PX = 140;

interface Pending {
  id: string;
  content: string;
  status: "sending" | "sent" | "failed";
  at: string;
  serverId?: string | null;
  error?: string;
  retryable?: boolean;
  /** A photo or document on its way: its kind, preview, name and the file itself (for Retry). */
  kind?: "image" | "file";
  mediaUrl?: string | null;
  fileName?: string;
  fileSize?: number;
  fileMime?: string;
  file?: File;
}

export interface ChatProductContext {
  id: string;
  name: string;
  image: string | null;
  emoji: string;
  priceLabel: string | null;
  href: string;
}

const STARTERS = {
  product: ["Is it still available?", "How much is delivery to my area?", "When could I get it?"],
  general: ["Do you deliver to my area?", "When are you open?", "Can you help me find something?"],
};

const draftKey = (userId: string, threadKey: string, me: Side, buyerId?: string) =>
  `broka_direct_draft:${userId}:${me}:${threadKey}:${buyerId ?? "self"}`;

/** The WhatsApp greeting a seller's opted-in number opens with. */
function whatsappHref(phone: string, name: string, productName?: string): string | null {
  const digits = phone.replace(/[^\d]/g, "");
  if (digits.length < 9) return null;
  const greeting = `Hi ${name}, I'm contacting you on BROKA${productName ? ` about ${productName}` : ""}.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(greeting)}`;
}

function readDraft(key: string): string {
  try {
    return (sessionStorage.getItem(key) ?? "").slice(0, MAX_MESSAGE_LENGTH);
  } catch {
    return "";
  }
}

function writeDraft(key: string, text: string) {
  try {
    if (text) sessionStorage.setItem(key, text);
    else sessionStorage.removeItem(key);
  } catch {
    // Private mode: kept on this page only.
  }
}

const media = (query: string) => typeof window.matchMedia === "function" && window.matchMedia(query).matches;
const smoothly = (): ScrollBehavior => (media("(prefers-reduced-motion: reduce)") ? "auto" : "smooth");

const keyOf = (m: ShownMessage, i: number) =>
  m.client_msg_id ? `c:${m.client_msg_id}` : m.id ? `m:${m.id}` : `i:${i}`;

function sameThread(a: ThreadMessage[] | null, b: ThreadMessage[]): boolean {
  if (!a || a.length !== b.length) return false;
  return a.every((m, i) => {
    const n = b[i]!;
    return (
      m.id === n.id &&
      m.content === n.content &&
      m.kind === n.kind &&
      m.created_at === n.created_at &&
      (m.media_url ?? null) === (n.media_url ?? null) &&
      (m.file_name ?? null) === (n.file_name ?? null) &&
      (m.store_order_id ?? null) === (n.store_order_id ?? null) &&
      (m.client_msg_id ?? null) === (n.client_msg_id ?? null)
    );
  });
}

function shownMessages(messages: ThreadMessage[] | null, pending: Pending[], me: Side): ShownMessage[] {
  const shown: ShownMessage[] = [...(messages ?? [])];
  const ids = new Set(shown.map((m) => m.id).filter(Boolean));
  const clientIds = new Set(shown.map((m) => m.client_msg_id).filter(Boolean));
  for (const p of pending) {
    if (clientIds.has(p.id) || (p.serverId && ids.has(p.serverId))) continue;
    shown.push({
      id: null,
      role: me,
      content: p.content,
      kind: p.kind ?? "text",
      created_at: p.at,
      client_msg_id: p.id,
      ...(p.mediaUrl ? { media_url: p.mediaUrl } : {}),
      ...(p.fileName ? { file_name: p.fileName } : {}),
      ...(p.fileSize != null ? { file_size: p.fileSize } : {}),
      local: { status: p.status, error: p.error, retryable: p.retryable },
    });
  }
  return shown;
}

export function MessagingThread({
  listingId,
  storeId = null,
  storeName = null,
  storeSlug = null,
  whatsappPhone = null,
  otherName,
  otherAvatar = null,
  sellerId = null,
  verified = false,
  initialOnline = false,
  initialLastSeenLabel = null,
  responseMinutes = null,
  product,
  backHref,
  onClose,
  fullPageHref,
  titleId,
  asPageHeading = false,
  heading,
  user,
  me = "buyer",
  buyerId,
  onRequireAuth,
  onActivity,
}: {
  /** The listing this conversation is about; omitted for a store-general thread. */
  listingId?: string;
  storeId?: string | null;
  /** The store the conversation is with, when known (for the header and store-general threads). */
  storeName?: string | null;
  storeSlug?: string | null;
  /** The seller's opt-in WhatsApp number (E.164). Null hides the button. */
  whatsappPhone?: string | null;
  otherName: string;
  otherAvatar?: string | null;
  sellerId?: string | null;
  verified?: boolean;
  initialOnline?: boolean;
  initialLastSeenLabel?: string | null;
  responseMinutes?: number | null;
  product?: ChatProductContext | null;
  /** Standalone page back link (used when onClose is not provided). */
  backHref?: string;
  onClose?: () => void;
  fullPageHref?: string;
  titleId?: string;
  /** Standalone page mode: thread heading is the page's single <h1>. */
  asPageHeading?: boolean;
  /** What the header calls the other person (defaults to the buyer's wording). */
  heading?: string;
  user: { id: string; name: string };
  me?: Side;
  /** For seller mode: which buyer's thread this is. */
  buyerId?: string;
  onRequireAuth: () => void;
  /** The conversation moved - a message sent, or new ones read - so a list of conversations can catch up. */
  onActivity?: () => void;
}) {
  const them: Side = me === "buyer" ? "seller" : "buyer";
  const activeBuyerId = me === "seller" ? buyerId : undefined;
  const [messages, setMessages] = useState<ThreadMessage[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [counterpartLastRead, setCounterpartLastRead] = useState<string | null>(null);
  const [online, setOnline] = useState(initialOnline);
  const [lastSeenLabel, setLastSeenLabel] = useState<string | null>(initialLastSeenLabel);
  const [refreshing, setRefreshing] = useState(false);
  const [attaching, setAttaching] = useState(false);
  const [attachErrors, setAttachErrors] = useState<string[]>([]);
  // Object URLs made for photo previews while they upload; freed on unmount.
  const previews = useRef<Set<string>>(new Set());

  const threadKey = listingId ?? storeId ?? "chat";
  const draftAt = draftKey(user.id, threadKey, me, activeBuyerId);
  const [text, setText] = useState(() => readDraft(draftAt));
  const [unseen, setUnseen] = useState(false);

  const historyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const nearLatest = useRef(true);
  const typing = useRef(false);
  const reading = useRef(false);
  const readAgain = useRef(false);
  const lastRead = useRef(0);
  const sending = useRef(false);
  const nextId = useRef<string>(newClientMsgId());
  const latestKey = useRef<string | null>(null);
  const follow = useRef<ScrollBehavior | null>("auto");
  const mounted = useRef(true);
  const requireAuthRef = useRef(onRequireAuth);
  requireAuthRef.current = onRequireAuth;
  const activity = useRef(onActivity);
  useEffect(() => {
    activity.current = onActivity;
  }, [onActivity]);

  const qs = activeBuyerId ? `?buyer_id=${encodeURIComponent(activeBuyerId)}` : "";
  // A store-general thread (no product) lives on the API's /negotiate/store/{id}
  // routes; a product thread on /negotiate/{listingId}.
  const basePath =
    storeId && !listingId
      ? `negotiate/store/${encodeURIComponent(storeId)}`
      : `negotiate/${encodeURIComponent(listingId ?? "")}`;
  const historyPath = `${basePath}/history${qs}`;
  const readStatusPath = `${basePath}/read-status${qs}`;

  const isNearLatest = useCallback((): boolean => {
    const el = historyRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight <= NEAR_LATEST_PX;
  }, []);

  const scrollToLatest = useCallback((behavior: ScrollBehavior) => {
    const el = historyRef.current;
    if (!el) return;
    if (typeof el.scrollTo === "function") el.scrollTo({ top: el.scrollHeight, behavior });
    else el.scrollTop = el.scrollHeight;
    nearLatest.current = true;
  }, []);

  const read = useCallback(
    async (manual = false) => {
      if (reading.current) {
        readAgain.current = true;
        return;
      }
      reading.current = true;
      if (manual) setRefreshing(true);
      try {
        do {
          readAgain.current = false;
          try {
            const [hist, statusRes] = await Promise.all([
              listingFetch<unknown>(historyPath, { timeoutMs: 40_000 }),
              listingFetch<{ buyer_last_read?: string | null; seller_last_read?: string | null }>(readStatusPath).catch(
                () => null,
              ),
            ]);
            if (!mounted.current) return;
            lastRead.current = Date.now();
            const next = threadFromDirect(hist, me);
            setLoadError(null);
            setMessages((prev) => (sameThread(prev, next) ? prev : next));
            if (statusRes) {
              setCounterpartLastRead(
                me === "buyer" ? (statusRes.seller_last_read ?? null) : (statusRes.buyer_last_read ?? null),
              );
            }
          } catch (err) {
            if (!mounted.current) return;
            if (err instanceof ListingApiError && err.status === 401) {
              requireAuthRef.current();
              return;
            }
            setLoadError((err as Error).message || "Couldn't load this conversation.");
          }
        } while (readAgain.current && mounted.current);
      } finally {
        reading.current = false;
        if (mounted.current) setRefreshing(false);
      }
    },
    [historyPath, me, readStatusPath],
  );

  useEffect(() => {
    mounted.current = true;
    const made = previews.current;
    return () => {
      mounted.current = false;
      for (const url of made) URL.revokeObjectURL(url);
      made.clear();
    };
  }, []);

  useEffect(() => {
    void read();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void read();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastRead.current > 5_000) void read();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [read]);

  // Refresh presence periodically (same 30s cadence as the Flutter chat header).
  useEffect(() => {
    if (!sellerId) return;
    let cancelled = false;
    const fetchPresence = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const p = await listingFetch<{ is_online?: boolean; last_seen_label?: string | null }>(
          `auth/user/${encodeURIComponent(sellerId)}/presence`,
        );
        if (!cancelled && p && typeof p === "object") {
          setOnline(p.is_online === true);
          if (p.last_seen_label) setLastSeenLabel(p.last_seen_label);
        }
      } catch {
        // Presence is supplementary: keep the last known label on failure.
      }
    };
    const t = setInterval(() => void fetchPresence(), PRESENCE_MS);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [sellerId]);

  useEffect(() => {
    writeDraft(draftAt, text);
  }, [draftAt, text]);

  useEffect(() => {
    const el = historyRef.current;
    const onScroll = () => {
      nearLatest.current = isNearLatest();
      if (nearLatest.current) setUnseen(false);
    };
    el?.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el?.removeEventListener("scroll", onScroll);
    };
  }, [isNearLatest]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const onResize = () => {
      if (typing.current && nearLatest.current) scrollToLatest("auto");
    };
    viewport.addEventListener("resize", onResize);
    return () => viewport.removeEventListener("resize", onResize);
  }, [scrollToLatest]);

  const shown = useMemo(() => shownMessages(messages, pending, me), [messages, pending, me]);
  const last = shown.at(-1);
  const lastKey = last ? keyOf(last, shown.length - 1) : null;

  // Bounded read watermark: only the newest of the other side's messages on screen.
  const newestTheirs = useMemo(() => {
    for (let i = (messages?.length ?? 0) - 1; i >= 0; i--) {
      const m = messages![i]!;
      if (m.role === them && m.id) return m.id;
    }
    return null;
  }, [messages, them]);

  const marked = useRef<string | null>(null);
  const markTarget = useRef<string | null>(null);
  const marking = useRef(false);
  useEffect(() => {
    if (!newestTheirs) return;
    markTarget.current = newestTheirs;
    const mark = async () => {
      while (
        document.visibilityState === "visible" &&
        !marking.current &&
        markTarget.current &&
        marked.current !== markTarget.current
      ) {
        marking.current = true;
        const upTo = markTarget.current;
        try {
          await listingFetch(`${basePath}/mark-read`, {
            method: "POST",
            body: { up_to_message_id: upTo, ...(activeBuyerId ? { buyer_id: activeBuyerId } : {}) },
          });
          marked.current = upTo;
          activity.current?.();
        } catch (err) {
          marking.current = false;
          if (err instanceof ListingApiError && err.status === 401) requireAuthRef.current();
          return;
        }
        marking.current = false;
      }
    };
    void mark();
    const onVisible = () => void mark();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [activeBuyerId, basePath, newestTheirs]);

  useEffect(() => {
    if (!lastKey || lastKey === latestKey.current) return;
    const first = latestKey.current === null;
    latestKey.current = lastKey;
    if (!first) activity.current?.();
    const behavior = follow.current;
    follow.current = null;
    if (behavior || nearLatest.current) {
      scrollToLatest(behavior ?? (first ? "auto" : smoothly()));
      return;
    }
    const t = setTimeout(() => setUnseen(true), 0);
    return () => clearTimeout(t);
  }, [lastKey, scrollToLatest]);

  const deliver = useCallback(
    async (id: string, content: string) => {
      sending.current = true;
      setPending((list) => list.map((p) => (p.id === id ? { ...p, status: "sending", error: undefined } : p)));
      try {
        let reply: unknown;
        if (storeId && me === "buyer") {
          // The buyer's question to a store - about a product, or the store
          // itself - goes through the same rate-limited enquiry route the
          // storefront uses.
          reply = await listingFetch<unknown>(`stores/${encodeURIComponent(storeId)}/enquiries`, {
            method: "POST",
            timeoutMs: 30_000,
            body: { content, ...(listingId ? { listing_id: listingId } : {}), client_msg_id: id },
          });
        } else {
          reply = await listingFetch<unknown>("negotiate/direct-message", {
            method: "POST",
            timeoutMs: 30_000,
            body: {
              ...(listingId ? { listing_id: listingId } : { store_id: storeId }),
              sender_role: me,
              sender_id: user.id,
              content,
              client_msg_id: id,
              ...(activeBuyerId ? { buyer_id: activeBuyerId } : {}),
            },
          });
        }
        sending.current = false;
        if (!mounted.current) return;
        const serverMsg =
          reply && typeof reply === "object" && "message" in reply
            ? ((reply as { message?: { id?: unknown } }).message ?? null)
            : null;
        const serverId = serverMsg && typeof serverMsg.id === "string" ? serverMsg.id : null;
        setPending((list) => list.map((p) => (p.id === id ? { ...p, status: "sent", serverId } : p)));
        activity.current?.();
        await read();
      } catch (err) {
        sending.current = false;
        if (!mounted.current) return;
        if (err instanceof ListingApiError && err.status === 401) {
          setPending((list) => list.filter((p) => p.id !== id));
          setText((t) => (t.trim() ? t : content));
          requireAuthRef.current();
          return;
        }
        const status = err instanceof ListingApiError ? err.status : 0;
        const code = err instanceof ListingApiError ? err.code : undefined;
        const failure = sendFailure(status, { code, message: (err as Error).message });
        setPending((list) =>
          list.map((p) =>
            p.id === id ? { ...p, status: "failed", error: failure.message, retryable: failure.retryable } : p,
          ),
        );
      }
    },
    [activeBuyerId, listingId, me, read, storeId, user.id],
  );

  /** Uploads one photo or document to the thread (/media/upload). */
  const sendMedia = useCallback(
    async (item: Pending) => {
      const file = item.file;
      if (!file) return;
      setPending((list) => list.map((p) => (p.id === item.id ? { ...p, status: "sending", error: undefined } : p)));
      try {
        const form = new FormData();
        form.append("file", file, item.fileName || file.name || (item.kind === "image" ? "photo.jpg" : "document"));
        form.append("content_type", item.kind ?? "file");
        form.append("sender_role", me);
        form.append("sender_id", user.id);
        if (listingId) form.append("listing_id", listingId);
        else if (storeId) form.append("store_id", storeId);
        if (activeBuyerId) form.append("buyer_id", activeBuyerId);
        form.append("client_msg_id", item.id);
        if (item.content) form.append("caption", item.content);
        const reply = await listingFetch<unknown>("media/upload", {
          method: "POST",
          form,
          timeoutMs: 90_000,
        });
        if (!mounted.current) return;
        const serverMsg =
          reply && typeof reply === "object" && "id" in reply
            ? (reply as { id?: unknown })
            : reply && typeof reply === "object" && "message" in reply
              ? ((reply as { message?: { id?: unknown } }).message ?? null)
              : null;
        const serverId = serverMsg && typeof serverMsg.id === "string" ? serverMsg.id : null;
        setPending((list) => list.map((p) => (p.id === item.id ? { ...p, status: "sent", serverId } : p)));
        activity.current?.();
        await read();
      } catch (err) {
        if (!mounted.current) return;
        if (err instanceof ListingApiError && err.status === 401) {
          setPending((list) => list.filter((p) => p.id !== item.id));
          requireAuthRef.current();
          return;
        }
        const status = err instanceof ListingApiError ? err.status : 0;
        const code = err instanceof ListingApiError ? err.code : undefined;
        const failure = sendFailure(status, { code, message: (err as Error).message });
        setPending((list) =>
          list.map((p) =>
            p.id === item.id ? { ...p, status: "failed", error: failure.message, retryable: failure.retryable } : p,
          ),
        );
      }
    },
    [activeBuyerId, listingId, me, read, storeId, user.id],
  );

  /** Photos and documents picked in the composer: checked, shown at once, uploaded in turn. */
  const attach = useCallback(
    (files: File[]) => {
      const problems: string[] = [];
      const items: Pending[] = [];
      for (const file of files) {
        const problem = attachmentProblem(file);
        if (problem) {
          problems.push(problem);
          continue;
        }
        const kind = attachmentKind(file);
        if (!kind) continue;
        const preview = kind === "image" ? URL.createObjectURL(file) : null;
        if (preview) previews.current.add(preview);
        items.push({
          id: newClientMsgId(),
          content: "",
          status: "sending",
          at: new Date().toISOString(),
          kind,
          mediaUrl: preview,
          fileName: file.name,
          fileSize: file.size,
          fileMime: file.type || undefined,
          file,
        });
      }
      setAttachErrors(problems);
      if (!items.length) return;
      // Whatever is typed in the box rides along as the caption of the first one.
      const caption = text.trim();
      if (caption) {
        items[0] = { ...items[0]!, content: caption };
        setText("");
      }
      setPending((list) => [...list, ...items]);
      follow.current = smoothly();
      setAttaching(true);
      void (async () => {
        for (const item of items) await sendMedia(item);
        if (mounted.current) setAttaching(false);
      })();
    },
    [sendMedia, text],
  );

  const busy = pending.some((p) => p.status === "sending");

  const failures = pending.filter((p) => p.status === "failed").length;
  useEffect(() => {
    if (failures && nearLatest.current) scrollToLatest(smoothly());
  }, [failures, scrollToLatest]);

  const submit = useCallback(() => {
    const content = text.trim();
    if (sending.current || content.length < MIN_MESSAGE_LENGTH) return;
    const id = nextId.current;
    nextId.current = newClientMsgId();
    setPending((list) => [...list, { id, content, status: "sending", at: new Date().toISOString() }]);
    setText("");
    follow.current = smoothly();
    void deliver(id, content);
  }, [deliver, text]);

  const retry = useCallback(
    (id: string) => {
      const p = pending.find((x) => x.id === id);
      if (!p) return;
      follow.current = smoothly();
      if (p.kind && p.file) {
        setAttaching(true);
        void sendMedia(p).finally(() => {
          if (mounted.current) setAttaching(false);
        });
        return;
      }
      if (sending.current) return;
      void deliver(id, p.content);
    },
    [deliver, pending, sendMedia],
  );

  const edit = useCallback((id: string) => {
    const p = pending.find((x) => x.id === id);
    if (!p || p.kind) return;
    setPending((list) => list.filter((x) => x.id !== id));
    setText((t) => (t.trim() ? `${t.trimEnd()}\n${p.content}` : p.content));
    inputRef.current?.focus();
  }, [pending]);

  const replyLabel = replyTimeLabel(responseMinutes);
  const presenceText =
    me === "seller"
      ? "Customer on BROKA"
      : online
        ? "Online now"
        : lastSeenLabel || replyLabel || (product ? "Seller on BROKA" : "On BROKA");
  const profileHref = sellerId ? `/users/${encodeURIComponent(sellerId)}` : null;
  const waHref = whatsappPhone ? whatsappHref(whatsappPhone, storeName ?? otherName, product?.name) : null;
  const storeHref = storeSlug ? `/stores/${encodeURIComponent(storeSlug)}` : null;

  const headingText = heading ?? (product ? otherName : `Message ${otherName}`);

  return (
    <section className="msg-thread" data-testid="messaging-thread" aria-label={`Conversation with ${otherName}`}>
      {asPageHeading ? (
        <h1 id={titleId} className="ld-sr-only">
          {product ? `Chat with ${otherName} about ${product.name}` : `Conversation with ${otherName}`}
        </h1>
      ) : (
        <h2 id={titleId} className="ld-sr-only">
          {product ? `Chat with ${otherName} about ${product.name}` : `Conversation with ${otherName}`}
        </h2>
      )}

      <div className="msg-chat-top">
        <header className="msg-chat-head">
          {onClose ? (
            <button
              type="button"
              className="msg-icon-btn msg-back-btn"
              onClick={onClose}
              aria-label="Close chat"
              data-testid="chat-close"
            >
              <ArrowLeft size={19} aria-hidden="true" />
            </button>
          ) : (
            <Link
              href={backHref ?? "/browse"}
              className="msg-icon-btn msg-back-btn"
              aria-label={me === "seller" ? "Back to conversations" : product ? "Back to listing" : "Back"}
              data-testid="chat-back"
            >
              <ArrowLeft size={19} aria-hidden="true" />
            </Link>
          )}

          {profileHref ? (
            <Link href={profileHref} className="msg-identity" data-testid="chat-seller-link">
              <AvatarCircle name={otherName} image={otherAvatar} size={38} />
              <span className="msg-identity-text">
                <strong>
                  {headingText}
                  {verified && <BadgeCheck size={14} aria-label="Verified seller" className="msg-verified" />}
                </strong>
                <small className={online ? "msg-online" : undefined}>
                  {online && <span className="msg-online-dot" aria-hidden="true" />}
                  {presenceText}
                </small>
              </span>
            </Link>
          ) : (
            <div className="msg-identity">
              <AvatarCircle name={otherName} image={otherAvatar} size={38} />
              <span className="msg-identity-text">
                <strong>{headingText}</strong>
                <small>{presenceText}</small>
              </span>
            </div>
          )}

          <div className="msg-head-actions">
            {fullPageHref && onClose && (
              <Link
                href={fullPageHref}
                className="msg-icon-btn msg-head-link"
                aria-label="Open chat in full page"
                title="Open in full page"
              >
                <Expand size={16} aria-hidden="true" />
              </Link>
            )}
            <button
              type="button"
              className="msg-icon-btn msg-head-link"
              onClick={() => void read(true)}
              aria-label="Refresh conversation"
              title="Refresh conversation"
              data-testid="chat-refresh"
            >
              <RefreshCw size={16} aria-hidden="true" className={refreshing ? "msg-spin" : undefined} />
            </button>
            {onClose && (
              <button
                type="button"
                className="msg-icon-btn msg-head-link"
                onClick={onClose}
                aria-label="Close"
                data-testid="chat-close-x"
              >
                <X size={18} aria-hidden="true" />
              </button>
            )}
          </div>
        </header>

        {me === "buyer" && (
          <div className="msg-deal-tools" aria-label="Deal tools">
            <Link href="/escrow" className="msg-tool-pill" data-testid="chat-escrow">
              <Shield size={15} aria-hidden="true" /> Escrow guide
            </Link>
            {storeHref && (
              <Link href={storeHref} className="msg-tool-pill" data-testid="chat-visit-store">
                <Store size={15} aria-hidden="true" /> Visit store
              </Link>
            )}
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="msg-tool-pill msg-tool-whatsapp"
                data-testid="chat-whatsapp"
              >
                <MessageCircle size={15} aria-hidden="true" /> WhatsApp
              </a>
            )}
          </div>
        )}

        {product && (
          <Link href={product.href} className="msg-product-context" data-testid="chat-product">
            <span className="msg-product-thumb" aria-hidden="true">
              {product.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={product.image} alt="" loading="lazy" decoding="async" />
              ) : (
                product.emoji
              )}
            </span>
            <span className="msg-product-text">
              <small>About this product</small>
              <strong>{product.name}</strong>
              {product.priceLabel && <span>{product.priceLabel}</span>}
            </span>
            <span className="msg-product-go">
              View <ChevronRight size={15} aria-hidden="true" />
            </span>
          </Link>
        )}
      </div>

      <div className="msg-call-promo">
        <AppPromo
          feature="calls"
          compact
          title={`Call ${otherName} in the BROKA app`}
          body="Voice or video, right inside the chat - your phone number stays private."
          showPreviewLink={false}
        />
      </div>

      <div
        ref={historyRef}
        className="msg-history"
        role="log"
        aria-label={`Messages with ${otherName}`}
        aria-busy={messages === null}
        data-testid="negotiation-messages"
      >
        {messages === null && !loadError && <HistoryPlaceholder />}
        {messages === null && loadError && (
          <div className="msg-load-error" role="alert">
            <p>{loadError}</p>
            <button type="button" className="ld-outline-btn ld-btn-sm" onClick={() => void read(true)} data-testid="chat-load-retry">
              Try again
            </button>
          </div>
        )}
        {messages !== null && shown.length === 0 && (
          <div className="msg-empty">
            <span className="msg-empty-icon" aria-hidden="true">
              <MessageSquare size={26} />
            </span>
            <p className="msg-empty-title">
              {product ? `Ask ${otherName} about ${product.name}` : `Start a conversation with ${otherName}`}
            </p>
            <p className="msg-empty-text">
              No messages yet. Ask about stock, delivery or your offer - {otherName} replies here and in the BROKA app.
            </p>
            <div className="msg-starters" role="group" aria-label="Start with">
              {STARTERS[product ? "product" : "general"].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setText(s);
                    inputRef.current?.focus();
                  }}
                  data-testid="chat-starter"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {shown.length > 0 && (
          <MessageHistory
            messages={shown}
            otherName={otherName}
            otherAvatar={otherAvatar}
            onRetry={retry}
            onEdit={edit}
            me={me}
            counterpartLastRead={counterpartLastRead}
          />
        )}
        {messages !== null && loadError && (
          <p className="msg-refresh-note" role="status">
            Couldn&apos;t check for new messages just now - trying again shortly.
          </p>
        )}
        {shown.some((m) => m.role === me) && (
          <div className="msg-thread-summary">
            <p className="msg-reply-expectation" role="status" data-testid="reply-expectation">
              <Clock size={14} aria-hidden="true" />
              <span>
                {me === "seller"
                  ? `Replying here answers ${otherName} in the BROKA app too.`
                  : responseMinutes && responseMinutes > 0
                    ? responseMinutes < 60
                      ? `${otherName} usually replies within ${Math.round(responseMinutes)} min. We'll text you when they reply.`
                      : `${otherName} usually replies within ~${Math.round(responseMinutes / 60)}h. We'll text you when they reply.`
                    : `We'll text you when ${otherName} replies. The conversation also stays in your BROKA app.`}
              </span>
            </p>
            {me === "buyer" && (
              <div className="msg-thread-optin">
                <NotificationOptIn context="messages" userId={user.id} />
              </div>
            )}
          </div>
        )}
      </div>

      <div className="msg-composer-dock">
        {unseen && (
          <button
            type="button"
            className="msg-unseen"
            onClick={() => {
              scrollToLatest(smoothly());
              setUnseen(false);
            }}
            data-testid="chat-new-messages"
          >
            New messages
          </button>
        )}
        <MessageComposer
          value={text}
          onChange={setText}
          onSend={submit}
          onAttach={attach}
          sending={busy}
          attaching={attaching}
          recipientName={otherName}
          inputRef={inputRef}
          onFocusChange={(focused) => {
            typing.current = focused;
          }}
        />
        {attachErrors.length > 0 && (
          <div className="msg-attach-errors" role="alert" data-testid="chat-attach-errors">
            <p>{attachErrors[0]}</p>
            <button
              type="button"
              className="msg-attach-dismiss"
              onClick={() => setAttachErrors([])}
              aria-label="Dismiss attachment warning"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

function HistoryPlaceholder() {
  return (
    <div className="msg-placeholder" data-testid="chat-history-loading">
      <span className="ld-sr-only">Loading the conversation…</span>
      <span className="msg-skel msg-skel-theirs" />
      <span className="msg-skel msg-skel-mine" />
      <span className="msg-skel msg-skel-theirs" />
    </div>
  );
}
