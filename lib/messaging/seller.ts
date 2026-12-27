// The store owner's conversations with customers, as the API describes them
// (GET /stores/{id}/conversations, backend api/domains/store_orders/router.py):
// who, about what, the newest direct line, how many of the customer's
// messages are unread, and whether the customer is waiting for a reply -
// those come first. Mirrors the web storefront's lib/seller.ts.

export interface StoreThread {
  key: string;
  store_id: string;
  listing_id: string | null;
  listing_name: string | null;
  buyer_id: string;
  buyer_name: string;
  last: { role: "buyer" | "seller" | null; text: string | null; at: string | null };
  unread: number;
  awaiting_reply: boolean;
}

export interface StoreThreads {
  items: StoreThread[];
  /** How many conversations are waiting for the store's reply. */
  awaiting_reply: number;
  /** How many conversations have at least one unread customer message. */
  unread: number;
}

export function threadKey(t: { listing_id: string | null; store_id: string; buyer_id: string }): string {
  return t.listing_id ? `listing:${t.listing_id}:${t.buyer_id}` : `store:${t.store_id}:${t.buyer_id}`;
}

/** One customer's conversation in the store's workspace. */
export function sellerThreadPath(ids: { storeId: string; buyerId: string; listingId?: string | null }): string {
  const q = new URLSearchParams({ store: ids.storeId, buyer: ids.buyerId });
  if (ids.listingId) q.set("product", ids.listingId);
  return `/store-manage/messages?${q}`;
}
