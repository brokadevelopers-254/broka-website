// The buyer's conversations, as the marketplace website lists them, shaped
// from the inbox the BROKA app and the web storefront show
// (GET /negotiate/inbox/{user_id}, backend routers/negotiate.py get_inbox).
//
// The inbox holds more than this list shows: the seller's side of a store the
// user owns (that lives in the store workspace), Zeno's messages and chats
// about listings outside any store. Only the buyer's own direct conversations
// are listed here, newest first, each opening on the website's /negotiate
// page - a product thread by its listing, a store-general thread by its store.
import { parseBackendDate } from "./messages";

export type ConversationSide = "buyer" | "seller";

export interface Conversation {
  /** "product:<listing id>" or "store:<store id>". */
  key: string;
  store: { id: string | null; name: string; logo: string | null };
  product: { id: string; name: string; image: string | null } | null;
  /** The newest message as this website shows it: its words (null for a
   *  message it cannot show - Zeno's, a call, a deleted one), whose it was,
   *  and when. */
  last: { text: string | null; from: ConversationSide | null; at: string | null };
  /** Where the conversation opens on this website. */
  href: string;
  /** The store's messages the buyer has not read (0 when unknown). */
  unread: number;
}

const ID = /^[A-Za-z0-9-]{1,64}$/;
const id = (value: unknown): string | null => (typeof value === "string" && ID.test(value) ? value : null);
const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;

/** A picture fit for a list: an address, never a legacy base64 photo, which
 *  can be megabytes and would ride in every inbox read. */
function smallImage(value: unknown): string | null {
  const src = text(value);
  return src && !src.startsWith("data:") ? src : null;
}

/** The newest message's line, as the thread on this website would show it. */
function lastMessageOf(row: Record<string, unknown>): Conversation["last"] {
  const at = typeof row.last_message_at === "string" ? row.last_message_at : null;
  const role = row.last_role === "buyer" || row.last_role === "seller" ? row.last_role : null;
  if (!role) return { text: null, from: null, at };
  const kind = typeof row.last_msg_type === "string" ? row.last_msg_type : "text";
  const raw = text(row.last_message) ?? "";
  const shown =
    kind === "text"
      ? raw || null
      : kind === "image"
        ? "Photo"
        : kind === "voice" || kind === "audio"
          ? "Voice message"
          : kind === "file"
            ? "Document"
            : // A call, or a message since deleted: the thread leaves both out.
              null;
  return { text: shown ? shown.slice(0, 140) : null, from: role, at };
}

function unreadOf(row: Record<string, unknown>): number {
  const n = row.unread;
  return typeof n === "number" && Number.isInteger(n) && n > 0 ? Math.min(n, 999) : 0;
}

/** The buyer's direct conversations in an inbox response, newest first. */
export function conversationsFromInbox(data: unknown): Conversation[] {
  const rows = (Array.isArray(data) ? data : []).filter(
    (row): row is Record<string, unknown> => Boolean(row) && typeof row === "object",
  );
  const seen = new Set<string>();
  const out: Conversation[] = [];
  for (const row of rows) {
    // The buyer's side only: a store the user owns answers from the workspace.
    if (row.my_role !== "buyer") continue;
    const storeId = id(row.store_id);
    const listingId = id(row.listing_id);
    const isStoreThread = row.thread_type === "store" || (!listingId && Boolean(storeId));

    let conversation: Conversation | null = null;
    if (isStoreThread) {
      if (!storeId) continue;
      const key = `store:${storeId}`;
      conversation = {
        key,
        store: {
          id: storeId,
          name: text(row.store_name) ?? text(row.counterpart_name) ?? "Store",
          logo:
            smallImage(row.store_logo) ?? smallImage(row.store_photo) ?? smallImage(row.listing_image),
        },
        product: null,
        last: lastMessageOf(row),
        href: `/negotiate?store=${encodeURIComponent(storeId)}`,
        unread: unreadOf(row),
      };
    } else if (listingId) {
      const key = `product:${listingId}`;
      conversation = {
        key,
        store: {
          id: storeId,
          name:
            text(row.store_name) ??
            text(row.counterpart_name) ??
            text(row.seller_name) ??
            "Seller",
          logo:
            smallImage(row.store_logo) ??
            smallImage(row.store_photo) ??
            smallImage(row.seller_photo) ??
            smallImage(row.counterpart_photo),
        },
        product: {
          id: listingId,
          name: text(row.listing_name) ?? "Listing",
          image: smallImage(row.listing_image),
        },
        last: lastMessageOf(row),
        href: `/negotiate?listing=${encodeURIComponent(listingId)}`,
        unread: unreadOf(row),
      };
    }
    if (!conversation || seen.has(conversation.key)) continue;
    seen.add(conversation.key);
    out.push(conversation);
  }
  return out;
}

/** Sort newest first: inbox rows already arrive sorted, but a store list
 *  assembled elsewhere should keep the same order. */
export function sortByNewest(list: Conversation[]): Conversation[] {
  return [...list].sort((a, b) => {
    const ta = parseBackendDate(a.last.at)?.getTime() ?? 0;
    const tb = parseBackendDate(b.last.at)?.getTime() ?? 0;
    return tb - ta;
  });
}
