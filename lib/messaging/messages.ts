/**
 * Direct buyer-seller messaging rules, adapted from the BROKA web storefront
 * (`broka/web/src/lib/messages.ts` and `thread-shape.ts`).
 *
 * What a visitor sees in a listing's direct chat is the direct conversation
 * between buyer and seller: no Zeno broker lines, no private messages typed
 * to Zeno (`via_ai: true`), no call cards, and no deleted tombstones. Media
 * messages are shown as a safe mention - never a raw media address.
 *
 * Times are shown on Kenya time (Africa/Nairobi) on a 24-hour clock, matching
 * the web storefront.
 */

export type Side = "buyer" | "seller";

export interface ThreadMessage {
  id: string | null;
  role: Side;
  content: string;
  /** text, order_request, image, voice, audio, file - voice shows as a mention. */
  kind: string;
  store_order_id?: string | null;
  created_at: string | null;
  /** The id the sender's browser gave its own message when sending it. */
  client_msg_id?: string | null;
  read_at?: string | null;
  is_read?: boolean;
  /**
   * Where an attachment lives: a `data:image/...` URI for a photo (sent by
   * the API in the history), or a `/media/chat-files/{id}` path for a
   * document, fetched through the listing proxy with the session.
   */
  media_url?: string | null;
  file_name?: string | null;
  file_size?: number | null;
  file_mime?: string | null;
  /** Browser-only flag for a bubble still being delivered. */
  localPending?: boolean;
}

export const MIN_MESSAGE_LENGTH = 2;
export const MAX_MESSAGE_LENGTH = 2000;
/** Messages from one side this close together read as one turn. */
export const TURN_GAP_MS = 5 * 60_000;

const CLIENT_ID = /^[A-Za-z0-9_-]{8,64}$/;
export const ID_RE = /^[A-Za-z0-9-]{1,64}$/;

export const isClientId = (value: unknown): value is string =>
  typeof value === "string" && CLIENT_ID.test(value);

export function newClientMsgId(): string {
  try {
    return crypto.randomUUID().replace(/-/g, "");
  } catch {
    return `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`.replace(
      /[^A-Za-z0-9_-]/g,
      "",
    );
  }
}

const ZONE = "Africa/Nairobi";
const dayParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const weekdayDayMonth = new Intl.DateTimeFormat("en-GB", {
  timeZone: ZONE,
  weekday: "short",
  day: "numeric",
  month: "short",
});
const weekday = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, weekday: "short" });
const dayMonth = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, day: "numeric", month: "short" });
const dayMonthYear = new Intl.DateTimeFormat("en-GB", {
  timeZone: ZONE,
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** Parse backend timestamps; bare ISO strings without a zone are UTC. */
export function parseBackendDate(iso: string | null | undefined): Date | null {
  if (typeof iso !== "string" || !iso.trim()) return null;
  const s = iso.trim();
  const withZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(s) ? s : `${s}Z`;
  const d = new Date(withZone);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toDate(iso: string | null | undefined): Date | null {
  return parseBackendDate(iso);
}

export function dayKey(d: Date): string {
  const parts = Object.fromEntries(dayParts.formatToParts(d).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

const DAY_MS = 86_400_000;

export function timeLabel(iso: string | null | undefined): string {
  const d = toDate(iso);
  return d ? clock.format(d) : "";
}

export function dayLabel(iso: string | null | undefined, now: Date = new Date()): string {
  const d = toDate(iso);
  if (!d) return "";
  const key = dayKey(d);
  if (key === dayKey(now)) return "Today";
  if (key === dayKey(new Date(now.getTime() - DAY_MS))) return "Yesterday";
  return key.slice(0, 4) === dayKey(now).slice(0, 4)
    ? weekdayDayMonth.format(d)
    : dayMonthYear.format(d);
}

/** A conversation's time in a list: clock today, "Yesterday", weekday within
 *  the last six days, then day + month (with the year when it differs). */
export function listTime(iso: string | null | undefined, now: Date = new Date()): string {
  const d = toDate(iso);
  if (!d) return "";
  const label = dayLabel(iso, now);
  if (label === "Today") return clock.format(d);
  if (label === "Yesterday") return label;
  const age = now.getTime() - d.getTime();
  if (age >= 0 && age < 6 * DAY_MS) return weekday.format(d);
  return dayKey(d).slice(0, 4) === dayKey(now).slice(0, 4) ? dayMonth.format(d) : dayMonthYear.format(d);
}

/** What the website shows for a message kind it cannot render itself. */
export function mention(kind: string): string | null {
  if (kind === "text" || kind === "order_request" || kind === "image" || kind === "file") return null;
  return "🎙️ A voice note - open the BROKA app.";
}

/** A photo or document whose bytes the page cannot fetch safely: shown as a
 *  mention instead of an empty bubble (the app still has it). */
export function mediaFallback(kind: string): string | null {
  if (kind === "image") return "📷 A photo - open the BROKA app to see it.";
  if (kind === "file") return "📄 A document - open the BROKA app to see it.";
  return null;
}

/** The extension of a file name, lower-cased, or "" when it has none. */
export function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

export type AttachmentKind = "image" | "file";

/** Whether a picked file goes as a photo or as a document (null: not sent). */
export function attachmentKind(file: { name: string; type: string }): AttachmentKind | null {
  if (file.type.startsWith("image/")) return "image";
  if ((DOCUMENT_EXTENSIONS as readonly string[]).includes(fileExtension(file.name))) return "file";
  return null;
}

/** Why a picked file cannot be sent, in the words the composer shows; null when it can. */
export function attachmentProblem(file: { name: string; type: string; size: number }): string | null {
  const kind = attachmentKind(file);
  if (!kind) {
    return `${file.name} can't be sent - only photos, PDF, Word, Excel, PowerPoint, text and CSV files.`;
  }
  if (kind === "image" && file.size > MAX_PHOTO_BYTES) {
    return `${file.name} is over ${MAX_PHOTO_BYTES / (1024 * 1024)} MB.`;
  }
  if (kind === "file" && file.size > MAX_DOCUMENT_BYTES) {
    return `${file.name} is over ${MAX_DOCUMENT_BYTES / (1024 * 1024)} MB.`;
  }
  if (file.size === 0) return `${file.name} is empty.`;
  return null;
}

/** Only the media addresses the page may render: a photo the API inlined
 *  as a data URI, or a chat document on the API (fetched through the
 *  proxy). Anything else - a remote URL, a script - is never rendered. */
export function safeMediaUrl(kind: string, value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  if (kind === "image" && /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value)) return value;
  if (kind === "file" && /^\/media\/chat-files\/[A-Za-z0-9-]{1,64}$/.test(value)) return value;
  return null;
}

/** "14 KB", "2.1 MB" - a document's size in the bubble. */
export function fileSizeLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** The document types the API accepts (api/core/chat_files.py). */
export const DOCUMENT_EXTENSIONS = [
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "odt",
  "ods",
  "odp",
  "rtf",
  "txt",
  "csv",
] as const;

/** At most this many photos or documents in one send (the app's limit). */
export const MAX_FILES_PER_SEND = 10;
/** The API's ceilings for a chat attachment. */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;

export interface Turn<M extends ThreadMessage = ThreadMessage> {
  key: string;
  role: Side;
  messages: M[];
  at: string | null;
}

export interface Day<M extends ThreadMessage = ThreadMessage> {
  key: string;
  label: string;
  turns: Turn<M>[];
}

/**
 * Group direct messages into Kenya days and same-side turns. Order request
 * cards always stand in their own turn rather than merging into text.
 */
export function daysOf<M extends ThreadMessage>(messages: readonly M[], now: Date = new Date()): Day<M>[] {
  const days: Day<M>[] = [];
  let lastTime: number | null = null;
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i]!;
    const d = toDate(m.created_at);
    const key = d ? dayKey(d) : days.at(-1)?.key ?? dayKey(now);
    let day = days.at(-1);
    if (!day || day.key !== key) {
      day = { key, label: d ? dayLabel(m.created_at, now) : "Today", turns: [] };
      days.push(day);
      lastTime = null;
    }
    const turn = day.turns.at(-1);
    const t = d?.getTime() ?? null;
    const close =
      turn &&
      turn.role === m.role &&
      m.kind !== "order_request" &&
      !turn.messages.some((x) => x.kind === "order_request") &&
      (t === null || lastTime === null || t - lastTime <= TURN_GAP_MS);
    if (turn && close) {
      turn.messages.push(m);
      if (m.created_at) turn.at = m.created_at;
    } else {
      day.turns.push({
        key: `${key}-${m.id ?? m.client_msg_id ?? i}`,
        role: m.role,
        messages: [m],
        at: m.created_at,
      });
    }
    if (t !== null) lastTime = t;
  }
  return days;
}

/**
 * Shape raw `/negotiate/{listing_id}/history` rows into the direct thread.
 * Used on the server inside the API proxy (so Zeno / private AI rows never
 * reach browser JavaScript) and as a defensive guard on the client.
 */
export function threadFromDirect(data: unknown, me?: Side): ThreadMessage[] {
  const rows = Array.isArray(data) ? data : [];
  const messages: ThreadMessage[] = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== "object") continue;
    const m = raw as Record<string, unknown>;
    const role = m.role;
    if (m.via_ai === true || (role !== "buyer" && role !== "seller")) continue;
    // Accept both raw API rows (`msg_type`) and already-shaped rows (`kind`)
    // so running this on the server and again on the client is idempotent.
    const kind =
      typeof m.msg_type === "string"
        ? m.msg_type
        : typeof m.kind === "string"
          ? m.kind
          : "text";
    if (kind === "deleted" || kind === "call" || m.deleted === true) continue;
    const mediaUrl = safeMediaUrl(kind, m.media_url);
    const item: ThreadMessage = {
      id: typeof m.id === "string" && m.id ? m.id : null,
      role,
      content:
        kind === "text" || kind === "order_request" || kind === "image" || kind === "file"
          ? String(m.content ?? "")
          : "",
      kind,
      ...(kind === "order_request" && typeof m.store_order_id === "string" && m.store_order_id
        ? { store_order_id: m.store_order_id }
        : {}),
      ...(mediaUrl ? { media_url: mediaUrl } : {}),
      ...(kind === "file" && typeof m.file_name === "string" && m.file_name
        ? { file_name: m.file_name }
        : {}),
      ...(kind === "file" && typeof m.file_size === "number" && Number.isFinite(m.file_size)
        ? { file_size: m.file_size }
        : {}),
      ...(kind === "file" && typeof m.file_mime === "string" && m.file_mime ? { file_mime: m.file_mime } : {}),
      created_at: typeof m.created_at === "string" ? m.created_at : null,
    };
    // Only the sender's own rows carry their client_msg_id upstream; keep a
    // valid one so optimistic bubbles reconcile without ever duplicating.
    if (isClientId(m.client_msg_id) && (me == null || role === me)) {
      item.client_msg_id = m.client_msg_id;
    }
    if (typeof m.read_at === "string") item.read_at = m.read_at;
    if (typeof m.is_read === "boolean") item.is_read = m.is_read;
    messages.push(item);
  }
  return messages;
}

/**
 * Whether an outgoing message has been seen, from explicit API receipts only
 * (never guessed locally): a row's own read receipt, or the counterpart's
 * last_read watermark from /read-status at or after the message's time.
 */
export function messageSeen(m: ThreadMessage, me: Side, counterpartLastRead?: string | null): boolean {
  if (m.role !== me || m.localPending) return false;
  if (m.is_read === true || (typeof m.read_at === "string" && m.read_at)) return true;
  const at = parseBackendDate(m.created_at)?.getTime();
  const readAt = parseBackendDate(counterpartLastRead)?.getTime();
  return at != null && readAt != null && readAt >= at;
}

export interface SendFailure {
  message: string;
  /** Whether sending again with the same client_msg_id is safe and may work. */
  retryable: boolean;
}

export function sendFailure(
  status: number,
  error: { code?: string; message?: string },
): SendFailure {
  if (status === 0) {
    return { message: "Not sent - couldn't reach BROKA. Check your connection, then try again.", retryable: true };
  }
  if (status === 429 || error.code === "RATE_LIMITED") {
    return {
      message: "Not sent - you've sent several messages in a short time. Wait a few minutes, then try again.",
      retryable: true,
    };
  }
  if (status === 401) {
    return { message: "Not sent - you were signed out. Sign in again to send it.", retryable: false };
  }
  if (status >= 500 || error.code === "API_UNREACHABLE") {
    return { message: "Not sent - BROKA couldn't take it just now. Try again in a moment.", retryable: true };
  }
  return { message: error.message ? `Not sent - ${error.message}` : "Not sent.", retryable: false };
}

export function replyTimeLabel(minutes: number | null | undefined): string | null {
  if (minutes == null || Number.isNaN(minutes) || minutes < 0) return null;
  if (minutes < 1) return "Usually replies straight away";
  if (minutes < 60) return `Usually replies in about ${Math.round(minutes)} min`;
  if (minutes < 1440) return `Usually replies in about ${(minutes / 60).toFixed(1)} h`;
  return `Usually replies in about ${(minutes / 1440).toFixed(1)} days`;
}
