// Deterministic mock of the BROKA FastAPI backend for listing detail,
// direct messaging and standalone user profile E2E tests.
//
// Run directly: `node tests/mock-broka-listing-api.mjs` (listens on 127.0.0.1:4014,
// or process.env.MOCK_API_PORT).

import http from "node:http";
import crypto from "node:crypto";

const PORT = Number(process.env.MOCK_API_PORT || 4014);
const HOST = process.env.MOCK_API_HOST || "127.0.0.1";

const BUYER_TOKEN = "listing-test-access-token";
const OWNER_TOKEN = "listing-owner-access-token";
const REFRESH_TOKEN = "listing-test-refresh-token";

const PHOTO_URLS = [
  "https://img.test/photo1.jpg",
  "https://img.test/photo2.jpg",
  "https://img.test/photo3.jpg",
];

function photos(count) {
  return PHOTO_URLS.slice(0, count).map((url, i) => ({
    id: `p${i + 1}`,
    thumb: url,
    medium: url,
    large: url,
  }));
}

function baseListing(overrides = {}) {
  return {
    id: "listing-1",
    name: "Oraimo Headphones",
    category: "Electronics",
    price: 2500,
    price_unit: null,
    description: "",
    condition: "used",
    attributes: { brand: "Oraimo" },
    price_negotiable: true,
    delivery_available: true,
    delivery_note: null,
    location_name: "Kahawa West, Nairobi",
    listing_type: "direct",
    status: "active",
    views: 10,
    sold_out: false,
    reported_sold_out: false,
    quantity: 1,
    units_left: 1,
    photos: photos(1),
    verified_photos: null,
    seller_id: "seller-1",
    seller_name: "Mwangi Peter",
    seller_verified: false,
    seller_completed_deals: 0,
    seller_standing: { overall_rating: 6.7, completed_deals: 0 },
    seller_dcr: null,
    seller_response_minutes: null,
    seller_avg_deal_time_minutes: null,
    seller_timed_deals: 0,
    seller_phone: null,
    seller_lat: null,
    seller_lng: null,
    created_at: "2026-11-14T10:00:00",
    store_id: null,
    store_name: null,
    store_slug: null,
    ...overrides,
  };
}

function extraSellerListings(main, count) {
  const extras = [];
  for (let i = 2; i <= count; i++) {
    extras.push(
      baseListing({
        id: `listing-${i}`,
        name: i === 2 ? "Soundcore R50i Earbuds" : `Seller Item ${i}`,
        price: 1500 + i * 500,
        photos: photos(1),
        store_id: main.store_id,
        store_name: main.store_name,
        store_slug: main.store_slug,
        seller_id: main.seller_id,
        seller_name: main.seller_name,
        seller_verified: main.seller_verified,
        seller_completed_deals: main.seller_completed_deals,
        seller_standing: main.seller_standing,
      }),
    );
  }
  return extras;
}

const SCENARIOS = {
  default: () => ({
    listing: baseListing(),
    profile: {
      id: "seller-1",
      name: "Mwangi Peter",
      business_name: null,
      is_verified: false,
      completed_deals: 0,
      phone: "0712345678",
      lat: -1.276,
      lng: 36.7505,
      location_name: "Kahawa West, Nairobi",
      business_location: "Kahawa West, Nairobi",
      account_type: "buyer_seller",
      dispute_rate_pct: null,
      seller_standing: { overall_rating: 6.7, completed_deals: 0 },
      avg_deal_time_minutes: null,
      timed_deals: 0,
      is_online: false,
      last_seen_label: "Last seen 2h ago",
      created_at: "2025-03-10T10:00:00Z",
    },
  }),
  rich: () => ({
    listing: baseListing({
      description:
        "Clean Oraimo wireless headphones, 45-hour battery life. Box and Type-C cable included. Works perfectly.",
      delivery_note: "Within Nairobi CBD for KES 300",
      seller_verified: true,
      seller_completed_deals: 28,
      seller_lat: -1.276,
      seller_lng: 36.7505,
      seller_standing: { overall_rating: 8.6, dcr: 93.4, median_response_minutes: 18, completed_deals: 28 },
      seller_dcr: 93.4,
      seller_response_minutes: 18,
      seller_avg_deal_time_minutes: 360,
      seller_timed_deals: 12,
      photos: photos(3),
    }),
    profile: {
      id: "seller-1",
      name: "Peter Mwangi",
      nickname: "Peter",
      business_name: "Sound Hub Kenya",
      business_display_name: "Sound Hub Kenya",
      account_type: "buyer_seller",
      dispute_rate_pct: 2,
      is_verified: true,
      completed_deals: 28,
      phone: "0712345678",
      lat: -1.276,
      lng: 36.7505,
      location_name: "Kahawa West, Nairobi",
      business_location: "Kahawa West, Nairobi",
      seller_standing: { overall_rating: 8.6, dcr: 93.4, median_response_minutes: 18, completed_deals: 28 },
      avg_deal_time_minutes: 360,
      timed_deals: 12,
      is_online: true,
      last_seen_label: "Online now",
      created_at: "2025-03-10T10:00:00Z",
    },
  }),
  "sold-out": () => ({
    ...SCENARIOS.default(),
    listing: baseListing({ sold_out: true, units_left: 0 }),
  }),
  cancelled: () => ({
    ...SCENARIOS.default(),
    listing: baseListing({ status: "cancelled", sold_out: true, units_left: 0 }),
  }),
  "reported-owner": () => ({
    ...SCENARIOS.default(),
    listing: baseListing({ reported_sold_out: true, sold_out: false, sold_out_reported_at: "2026-12-20T09:00:00Z" }),
    engagement: { liked: false, saved: false, likes: 12, saves: 4 },
  }),
  store: () => ({
    ...SCENARIOS.default(),
    listing: baseListing({
      store_id: "store-1",
      store_name: "Sound Hub Kenya",
      store_slug: "sound-hub",
      photos: photos(3),
    }),
  }),
  fixed: () => ({
    ...SCENARIOS.default(),
    listing: baseListing({ price_negotiable: false, delivery_available: false }),
  }),
  land: () => ({
    ...SCENARIOS.default(),
    listing: baseListing({
      name: "Quarter Acre Plot in Kitengela",
      category: "Land",
      price: 1850000,
      location_name: "Kitengela, Kajiado",
      price_negotiable: true,
      delivery_available: null,
      attributes: { acreage: 0.25, land_size_value: 0.25, land_size_unit: "acres", title_ready: true },
    }),
  }),
  auction: () => ({
    ...SCENARIOS.default(),
    listing: baseListing({ listing_type: "auction", price_negotiable: false, price: 1800 }),
  }),
  "multi-photo": () => ({
    ...SCENARIOS.default(),
    listing: baseListing({ photos: photos(3) }),
  }),
};

function users() {
  return {
    "buyer-1": {
      id: "buyer-1",
      name: "Amina Wanjiku",
      nickname: "Amina",
      email: "amina.buyer@example.com",
      email_verified: true,
      phone: "+254712345678",
      phone_verified: true,
      account_type: "buyer",
      is_guest: false,
      is_verified: true,
      completed_deals: 3,
      created_at: "2026-01-15T08:00:00Z",
    },
    "seller-1": {
      id: "seller-1",
      name: "Mwangi Peter",
      nickname: "Mwangi",
      email: "mwangi@example.com",
      email_verified: true,
      phone: "+254799999999",
      phone_verified: true,
      account_type: "buyer_seller",
      is_guest: false,
      is_verified: true,
      completed_deals: 0,
      created_at: "2025-03-10T08:00:00Z",
    },
  };
}

function publicUser(u) {
  return { ...u };
}

function defaultReviews(sellerId) {
  return [
    {
      id: "rev-1",
      seller_id: sellerId,
      reviewer_id: "buyer-9",
      reviewer_name: "Wanjiru M.",
      rating: 5,
      comment: "Item was exactly as described, very quick to respond.",
      created_at: "2026-12-20T09:30:00Z",
    },
    {
      id: "rev-2",
      seller_id: sellerId,
      reviewer_id: "buyer-8",
      reviewer_name: "Kevin O.",
      rating: 5,
      comment: "Genuine seller and smooth pickup in town.",
      created_at: "2026-12-18T14:10:00Z",
    },
    {
      id: "rev-3",
      seller_id: sellerId,
      reviewer_id: "buyer-7",
      reviewer_name: "Faith N.",
      rating: 4,
      comment: "Good condition, delivery took a little longer than agreed.",
      created_at: "2026-12-15T11:00:00Z",
    },
    {
      id: "rev-4",
      seller_id: sellerId,
      reviewer_id: "buyer-6",
      reviewer_name: "BROKA buyer",
      rating: 4,
      comment: "",
      created_at: "2026-12-11T16:20:00Z",
    },
  ];
}

function defaultMyDeals(sellerId) {
  return [
    {
      deal_id: "deal-101",
      seller_id: sellerId,
      buyer_id: "buyer-1",
      listing_name: "Oraimo Headphones",
      store_name: null,
      agreed_price: 2300,
      status: "released",
      created_at: "2026-12-20T10:00:00Z",
      already_reviewed: false,
    },
    {
      deal_id: "chat-conv-1",
      seller_id: sellerId,
      buyer_id: "buyer-1",
      listing_name: "Oraimo Headphones",
      store_name: null,
      agreed_price: null,
      status: "conversation",
      created_at: "2026-12-24T12:00:00Z",
      already_reviewed: false,
    },
  ];
}

function seed(scenario = "default", options = {}) {
  const preset = (SCENARIOS[scenario] || SCENARIOS.default)();
  if (options.listingPatch) Object.assign(preset.listing, options.listingPatch);
  if (options.profilePatch) Object.assign(preset.profile, options.profilePatch);
  const sellerListingCount = options.sellerListingCount ?? 3;
  const extraListings = Array.isArray(options.sellerListings)
    ? options.sellerListings
    : extraSellerListings(preset.listing, Math.max(1, sellerListingCount));

  const reviews = options.emptyReviews
    ? []
    : Array.isArray(options.reviews)
      ? options.reviews
      : defaultReviews(preset.profile.id);
  const myDeals = options.emptyMyDeals
    ? []
    : (options.myDeals || defaultMyDeals(preset.profile.id)).map((d) => ({
        ...d,
        ...(options.allReviewed ? { already_reviewed: true } : {}),
      }));

  return {
    scenario,
    listing: preset.listing,
    extraListings,
    profile: preset.profile,
    engagement: { liked: false, saved: false, likes: 12, saves: 4, ...(preset.engagement || {}), ...(options.engagementPatch || {}) },
    failLike: Boolean(options.failLike),
    failNegotiate: Boolean(options.failNegotiate),
    failReviews: Boolean(options.failReviews),
    failMyDeals: Boolean(options.failMyDeals),
    storeOpen: options.storeOpen !== false,
    failEnquiryStatuses: Array.isArray(options.failEnquiryStatuses) ? [...options.failEnquiryStatuses] : [],
    failDirectStatuses: Array.isArray(options.failDirectStatuses) ? [...options.failDirectStatuses] : [],
    storeThenFailStatus: options.storeThenFailStatus || 0,
    autoReply: Boolean(options.autoReply),
    buyerLastRead: options.buyerLastRead || "2026-12-25T09:00:00Z",
    sellerLastRead: options.sellerLastRead || null,
    reviews,
    myDeals,
    feedback: [],
    launchOffers: options.launchOffers ?? {
      listing_free: { limit: 0, claimed: 0, remaining: 0, free_days: 60 },
      store_free: { limit: 0, claimed: 0, remaining: 0, free_days: 60 },
    },
    launchOffersError: false,
    markReadCalls: [],
    // Documents shared in a chat, by id (GET /media/chat-files/{id}).
    chatFiles: new Map(),
    // The storefront's messaging/notification surfaces (account pages, store workspace).
    store: {
      id: "store-1",
      name: "Sound Hub Kenya",
      slug: "sound-hub",
      logo: { id: "sl1", thumb: "https://img.test/photo1.jpg", medium: "https://img.test/photo1.jpg", large: "https://img.test/photo1.jpg" },
      logo_url: null,
      whatsapp_phone: "+254712000111",
      response_minutes: 15,
      verified: true,
      is_active: true,
    },
    notifications: options.emptyUpdates
      ? []
      : [
          {
            id: "n-1",
            order_id: "order-1",
            kind: "order_placed",
            role: "seller",
            title: "New order in your store",
            body: "A customer placed an order - open it to accept or decline.",
            created_at: "2026-12-26T08:30:00Z",
            read: false,
          },
          {
            id: "n-2",
            order_id: "order-2",
            kind: "order_accepted",
            role: "buyer",
            title: "Your order was accepted",
            body: "The seller accepted your order and will let you know when it is ready.",
            created_at: "2026-12-25T14:10:00Z",
            read: true,
          },
        ],
    preferences: {
      order_sms: { enabled: true, chosen: false, category: "transactional" },
      message_reminder_sms: { enabled: true, chosen: false, category: "transactional" },
      browser_push: { enabled: false, chosen: false, category: "transactional" },
      marketing_sms: { enabled: false, chosen: false, category: "marketing" },
      marketing_email: { enabled: false, chosen: false, category: "marketing" },
      announcement_email: { enabled: true, chosen: false, category: "announcement" },
    },
    storeThreads: options.emptyStoreThreads
      ? []
      : [
          {
            key: "listing:listing-1:buyer-1",
            store_id: "store-1",
            listing_id: "listing-1",
            listing_name: "Oraimo Headphones",
            buyer_id: "buyer-1",
            buyer_name: "Amina Wanjiku",
            last: { role: "buyer", text: "Do you deliver to Westlands?", at: "2026-12-26T09:00:00Z" },
            unread: 1,
            awaiting_reply: true,
          },
        ],
    pushEnabled: Boolean(options.pushEnabled),
    pushKey: "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U",
    messages: [
      {
        id: "m-broker-1",
        role: "broker",
        content: "ZENO_BROKER_LINE: Tell me your offer and I will pass it on.",
        via_ai: true,
        msg_type: "text",
        created_at: "2026-12-25T09:00:00Z",
      },
      {
        id: "m-private-ai",
        role: "buyer",
        content: "HIDDEN_VIA_AI_MESSAGE",
        via_ai: true,
        msg_type: "text",
        created_at: "2026-12-25T09:01:00Z",
      },
      {
        id: "m-theirs-1",
        role: "seller",
        content: "Yes, it is available. Pickup in Kahawa West or delivery within Nairobi.",
        via_ai: false,
        msg_type: "text",
        created_at: "2026-12-25T09:05:00Z",
      },
      {
        id: "m-photo-1",
        role: "seller",
        content: "",
        media_url: "https://img.test/private-photo.jpg",
        via_ai: false,
        msg_type: "image",
        created_at: "2026-12-25T09:07:00Z",
      },
      {
        id: "m-deleted-1",
        role: "seller",
        content: "DELETED_MESSAGE_SHOULD_NOT_APPEAR",
        via_ai: false,
        msg_type: "deleted",
        deleted: true,
        created_at: "2026-12-25T09:08:00Z",
      },
      ...(Array.isArray(options.seedMessages) ? options.seedMessages : []),
    ].filter((m) => !options.emptyDirectThread || m.via_ai === true),
    requests: [],
  };
}

let state = seed();

function normPhone(p) {
  let s = String(p || "").trim().replace(/\s+/g, "");
  if (s.startsWith("0") && s.length === 10) s = "+254" + s.slice(1);
  else if (s && !s.startsWith("+")) s = "+" + s;
  return s;
}

function userForToken(token) {
  if (token === BUYER_TOKEN) return users()["buyer-1"];
  if (token === OWNER_TOKEN) return users()["seller-1"];
  return null;
}

function bearerUser(req) {
  const h = req.headers.authorization || "";
  if (!h.startsWith("Bearer ")) return null;
  return userForToken(h.slice(7));
}

function send(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(payload),
    "Cache-Control": "no-store",
  });
  res.end(payload);
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** The raw request bytes (a multipart upload is not JSON). */
async function readRaw(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

/** A small multipart/form-data parser: the fields and the one file part. */
function parseMultipart(raw, contentType) {
  const bm = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || "");
  if (!bm) return { fields: {}, file: null };
  const boundary = Buffer.from(`--${bm[1] || bm[2]}`);
  const fields = {};
  let file = null;
  let at = raw.indexOf(boundary);
  while (at !== -1) {
    const next = raw.indexOf(boundary, at + boundary.length);
    if (next === -1) break;
    let part = raw.subarray(at + boundary.length, next);
    if (part[0] === 13 && part[1] === 10) part = part.subarray(2);
    if (part.length >= 2 && part[part.length - 2] === 13 && part[part.length - 1] === 10) {
      part = part.subarray(0, part.length - 2);
    }
    const sep = part.indexOf("\r\n\r\n");
    if (sep !== -1) {
      const head = part.subarray(0, sep).toString("utf8");
      const content = part.subarray(sep + 4);
      const name = /name="([^"]*)"/.exec(head)?.[1] ?? "";
      const filename = /filename="([^"]*)"/.exec(head)?.[1];
      const type = /Content-Type:\s*([^\r\n]+)/i.exec(head)?.[1]?.trim();
      if (filename !== undefined) {
        file = { field: name, name: filename, type: type || "application/octet-stream", bytes: Buffer.from(content) };
      } else {
        fields[name] = content.toString("utf8");
      }
    }
    at = next;
  }
  return { fields, file };
}

function cpLen(s) {
  return Array.from(String(s || "")).length;
}

function findListing(id) {
  if (id === state.listing.id) return state.listing;
  return state.extraListings.find((l) => l.id === id) || null;
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const rad = (v) => (v * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function storeDirectMessage({ role, senderId, content, clientMsgId }) {
  if (clientMsgId) {
    const existing = state.messages.find(
      (m) => m.client_msg_id === clientMsgId && m.sender_id === senderId && m.role === role,
    );
    if (existing) return { message: existing, deduped: true };
  }
  const msg = {
    id: "msg-" + crypto.randomUUID(),
    role,
    sender_id: senderId,
    content,
    msg_type: "text",
    via_ai: false,
    store_order_id: null,
    created_at: new Date().toISOString(),
    ...(clientMsgId ? { client_msg_id: clientMsgId } : {}),
  };
  state.messages.push(msg);
  return { message: msg, deduped: false };
}

function publicStoredMessage(m) {
  return {
    id: m.id,
    role: m.role,
    content: m.content,
    msg_type: m.msg_type || "text",
    via_ai: false,
    created_at: m.created_at,
    ...(m.client_msg_id ? { client_msg_id: m.client_msg_id } : {}),
    store_order_id: m.store_order_id ?? null,
  };
}

function reviewSummaryFor(sellerId) {
  const list = state.reviews.filter((r) => r.seller_id === sellerId);
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;
  for (const r of list) {
    distribution[r.rating] = (distribution[r.rating] || 0) + 1;
    sum += r.rating;
  }
  return {
    avg: list.length ? Math.round((sum / list.length) * 10) / 10 : null,
    count: list.length,
    distribution,
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${HOST}:${PORT}`);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = req.method || "GET";
  const contentTypeHeader = String(req.headers["content-type"] || "");
  const multipart = method !== "GET" && contentTypeHeader.startsWith("multipart/form-data");
  const raw = multipart ? await readRaw(req) : null;
  const body = method === "GET" || method === "DELETE" ? {} : multipart ? {} : await readBody(req);

  // Test control plane (never reachable by the Next proxy).
  if (path === "/health") return send(res, 200, { ok: true });
  if (path === "/__test/reset" && method === "POST") {
    state = seed(body?.scenario || "default", body || {});
    return send(res, 200, { ok: true });
  }
  if (path === "/__test/launch-offers" && method === "POST") {
    state.launchOffers = body?.offers ?? state.launchOffers;
    state.launchOffersError = Boolean(body?.error);
    return send(res, 200, { ok: true });
  }
  if (path === "/pricing/launch-offers" && method === "GET") {
    const u = bearerUser(req);
    state.requests.push({ method, path, authenticated: Boolean(u) });
    if (req.headers.authorization && !u) return send(res, 401, { detail: "Not authenticated" });
    if (state.launchOffersError) return send(res, 503, { detail: "Offers unavailable" });
    const data = structuredClone(state.launchOffers);
    for (const offer of Object.values(data)) {
      if (!u) {
        delete offer.eligible;
        delete offer.already_claimed;
      } else {
        offer.eligible ??= true;
        offer.already_claimed ??= false;
      }
    }
    return send(res, 200, data);
  }
  if (path === "/__test/state" && method === "GET") {
    return send(res, 200, {
      scenario: state.scenario,
      liked: state.engagement.liked,
      saved: state.engagement.saved,
      likes: state.engagement.likes,
      saves: state.engagement.saves,
      sold_out: Boolean(state.listing.sold_out),
      reported_sold_out: Boolean(state.listing.reported_sold_out),
      feedback: state.feedback,
      requests: state.requests,
      messagesCount: state.messages.length,
      messages: state.messages,
      buyerLastRead: state.buyerLastRead,
      sellerLastRead: state.sellerLastRead,
      reviewsCount: state.reviews.length,
      markReadCalls: state.markReadCalls,
      notifications: state.notifications,
      preferences: state.preferences,
      storeThreads: state.storeThreads,
    });
  }
  if (path === "/__test/seller-read" && method === "POST") {
    const msgs = state.messages.filter((m) => m.role === "buyer" && m.via_ai === false);
    const last = msgs.at(-1);
    state.sellerLastRead = last ? last.created_at : new Date().toISOString();
    for (const m of msgs) m.read_at = m.read_at || m.created_at;
    return send(res, 200, { ok: true, sellerLastRead: state.sellerLastRead });
  }
  if (path === "/__test/seller-reply" && method === "POST") {
    const content = String(body?.content || "How many pieces do you need?");
    const msg = {
      id: "msg-" + crypto.randomUUID(),
      role: "seller",
      sender_id: state.listing.seller_id,
      content,
      msg_type: "text",
      via_ai: false,
      created_at: new Date().toISOString(),
    };
    state.messages.push(msg);
    return send(res, 201, msg);
  }

  state.requests.push({ method, path: url.pathname, query: Object.fromEntries(url.searchParams), body });

  const allUsers = users();

  // Auth endpoints
  if (path === "/auth/login" && method === "POST") {
    const phone = normPhone(body?.phone);
    const u = Object.values(allUsers).find((candidate) => candidate.phone === phone);
    if (!u || body?.password !== "Secret123") {
      return send(res, 401, { error: { code: "BAD_CREDENTIALS", message: "Wrong phone number or password." }, detail: "Wrong phone number or password." });
    }
    const isOwner = u.id === "seller-1";
    return send(res, 200, {
      access_token: isOwner ? OWNER_TOKEN : BUYER_TOKEN,
      refresh_token: REFRESH_TOKEN,
      token_type: "bearer",
      expires_in: 900,
      user_id: u.id,
      name: u.name,
      nickname: u.nickname,
      phone: u.phone,
      phone_verified: true,
      account_type: u.account_type,
      profile_photo: null,
    });
  }
  if (path === "/auth/me" && method === "GET") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    return send(res, 200, publicUser(u));
  }
  if (path === "/auth/token/revoke" && method === "POST") return send(res, 200, { revoked: true });
  if (path === "/auth/token/refresh" && method === "POST") {
    return send(res, 200, { access_token: BUYER_TOKEN, refresh_token: REFRESH_TOKEN, token_type: "bearer", expires_in: 900 });
  }

  // Taxonomy & feeds.
  if (path === "/categories/tree" || path === "/categories") {
    return send(res, 200, [
      { id: "Electronics", name: "Electronics", icon: null, parent_id: null },
      { id: "Land", name: "Land", icon: null, parent_id: null },
    ]);
  }
  if (path === "/listings/stats") return send(res, 200, { total: 3, active: 2, sold: 1 });
  if (path === "/listings" && method === "GET") {
    const sellerId = url.searchParams.get("seller_id");
    if (sellerId) {
      const pool = [state.listing, ...state.extraListings].filter(
        (l) => l.seller_id === sellerId && l.status === "active" && !l.sold_out,
      );
      const limit = Number(url.searchParams.get("limit") || 40);
      return send(res, 200, pool.slice(0, Math.min(40, limit)));
    }
    return send(res, 200, { items: [state.listing], total: 1 });
  }

  // Feedback
  if (path === "/feedback" && method === "POST") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    if (!body?.subject || !body?.body) return send(res, 422, { detail: "Subject and body are required" });
    const record = { id: "a1b2c3d4-1111-4222-8333-444455556666", ...body, reporter_id: u.id };
    state.feedback.push(record);
    return send(res, 201, record);
  }

  // Direct messaging (web storefront model).
  // Photos and documents shared in a chat (POST /media/upload), and a shared
  // document's bytes (GET /media/chat-files/{id}).
  if (path === "/media/upload" && method === "POST") {
    const { fields, file } = parseMultipart(raw, contentTypeHeader);
    if (!file) return send(res, 400, { detail: "Choose a photo or document first." });
    if (fields.sender_role !== "buyer" && fields.sender_role !== "seller") {
      return send(res, 400, { detail: "sender_role required" });
    }
    const isImage = fields.content_type === "image";
    const msg = {
      id: "msg-" + crypto.randomUUID(),
      role: fields.sender_role,
      sender_id: fields.sender_id || "",
      content: fields.caption || "",
      msg_type: isImage ? "image" : "file",
      media_url: "",
      file_name: file.name,
      file_size: file.bytes.length,
      file_mime: file.type,
      via_ai: false,
      created_at: new Date().toISOString(),
      ...(fields.client_msg_id ? { client_msg_id: fields.client_msg_id } : {}),
      ...(fields.store_id ? { store_id: fields.store_id } : {}),
      ...(fields.listing_id ? { listing_id: fields.listing_id } : {}),
    };
    if (isImage) {
      msg.media_url = `data:${file.type};base64,${file.bytes.toString("base64")}`;
    } else {
      const fid = crypto.randomUUID().replace(/-/g, "");
      state.chatFiles.set(fid, { bytes: file.bytes, type: file.type, name: file.name });
      msg.media_url = `/media/chat-files/${fid}`;
    }
    state.messages.push(msg);
    return send(res, 200, msg);
  }
  if (path.startsWith("/media/chat-files/") && method === "GET") {
    const file = state.chatFiles.get(path.slice("/media/chat-files/".length));
    if (!file) return send(res, 404, { detail: "Not found" });
    res.writeHead(200, {
      "Content-Type": file.type,
      "Content-Disposition": `attachment; filename="${file.name}"`,
      "Content-Length": file.bytes.length,
      "Cache-Control": "no-store",
    });
    return res.end(file.bytes);
  }

  const storeEnqMatch = path.match(/^\/stores\/([^/]+)\/enquiries$/);
  if (storeEnqMatch && method === "POST") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    if (!state.storeOpen) {
      return send(res, 409, { detail: { code: "STORE_NOT_OPEN", message: "This store is closed for messages right now. Try again later." } });
    }
    if (u.id === state.listing.seller_id) {
      return send(res, 400, { detail: { code: "ENQUIRY_OWN_STORE", message: "You cannot message your own store." } });
    }
    const content = String(body?.content ?? "").trim();
    const len = cpLen(content);
    if (len < 2 || len > 2000) {
      return send(res, 400, { detail: { code: "ENQUIRY_EMPTY", message: "Write a message between 2 and 2000 characters first." } });
    }
    if (body.listing_id && !findListing(body.listing_id)) {
      return send(res, 404, { detail: "Listing not found" });
    }
    if (state.failEnquiryStatuses.length > 0) {
      const st = state.failEnquiryStatuses.shift();
      return send(res, st, { detail: { code: st === 429 ? "RATE_LIMITED" : `HTTP_${st}`, message: st === 429 ? "Too many messages. Please wait." : "Enquiry service unavailable" } });
    }
    const { message } = storeDirectMessage({
      role: "buyer",
      senderId: u.id,
      content,
      clientMsgId: body.client_msg_id,
    });
    if (state.storeThenFailStatus) {
      const st = state.storeThenFailStatus;
      state.storeThenFailStatus = 0;
      return send(res, st, { detail: "Gateway timeout after write" });
    }
    if (state.autoReply) {
      state.messages.push({
        id: "msg-" + crypto.randomUUID(),
        role: "seller",
        content: "Thanks for reaching out! We will confirm shortly.",
        msg_type: "text",
        via_ai: false,
        created_at: new Date(Date.now() + 1000).toISOString(),
      });
    }
    return send(res, 201, { ok: true, message: publicStoredMessage(message) });
  }

  if (path === "/negotiate/direct-message" && method === "POST") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    const isStoreThread = !body?.listing_id && Boolean(body?.store_id);
    const listing = body?.listing_id ? findListing(String(body.listing_id)) : null;
    if (body?.listing_id && !listing) return send(res, 404, { detail: "Listing not found" });
    if (isStoreThread && body.store_id !== "store-1") return send(res, 404, { detail: "Store not found" });
    const isSeller = isStoreThread ? u.id === "seller-1" : u.id === listing.seller_id;
    const expectedRole = isSeller ? "seller" : "buyer";
    if (body.sender_role !== expectedRole || body.sender_id !== u.id) {
      return send(res, 403, { detail: "Sender identity does not match signed-in account" });
    }
    const content = String(body?.content ?? "").trim();
    const len = cpLen(content);
    if (len < 2 || len > 2000) {
      return send(res, 400, { detail: "Message must be between 2 and 2000 characters." });
    }
    if (state.failDirectStatuses.length > 0) {
      const st = state.failDirectStatuses.shift();
      return send(res, st, { detail: st === 429 ? "Too many messages" : "Direct message failed" });
    }
    if (state.storeThenFailStatus) {
      storeDirectMessage({ role: expectedRole, senderId: u.id, content, clientMsgId: body.client_msg_id });
      const st = state.storeThenFailStatus;
      state.storeThenFailStatus = 0;
      return send(res, st, { detail: "Gateway timeout after write" });
    }
    const { message } = storeDirectMessage({
      role: expectedRole,
      senderId: u.id,
      content,
      clientMsgId: body.client_msg_id,
    });
    return send(res, 201, { ok: true, message: publicStoredMessage(message) });
  }

  // Legacy Zeno broker endpoint (must never be called by the new UI).
  if (path === "/negotiate/message" && method === "POST") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    state.messages.push({
      id: "msg-" + crypto.randomUUID(),
      role: body.sender_role || "buyer",
      content: body.content,
      via_ai: true,
      created_at: new Date().toISOString(),
    });
    return send(res, 200, { id: "reply-" + crypto.randomUUID(), role: "broker", content: "Broker reply", via_ai: true });
  }

  const readStatusMatch = path.match(/^\/negotiate\/([^/]+)\/read-status$/);
  if (readStatusMatch && method === "GET") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    return send(res, 200, { buyer_last_read: state.buyerLastRead, seller_last_read: state.sellerLastRead });
  }

  const markReadMatch = path.match(/^\/negotiate\/([^/]+)\/mark-read$/);
  if (markReadMatch && method === "POST") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    const upTo = String(body?.up_to_message_id || "");
    const target = state.messages.find((m) => m.id === upTo);
    if (!target) return send(res, 400, { detail: "Message not found" });
    state.markReadCalls.push({ up_to_message_id: upTo });
    if (u.id === state.listing.seller_id) {
      state.sellerLastRead = target.created_at;
    } else {
      state.buyerLastRead = target.created_at;
    }
    return send(res, 200, { ok: true });
  }

  const negMatch = path.match(/^\/negotiate\/([^/]+)\/history$/);
  if (negMatch && method === "GET") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    return send(res, 200, state.messages);
  }

  // Store-general threads (no listing): /negotiate/store/{id}/...
  const storeNegMatch = path.match(/^\/negotiate\/store\/([^/]+)\/(history|read-status|mark-read)$/);
  if (storeNegMatch) {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    const action = storeNegMatch[2];
    if (action === "history" && method === "GET") return send(res, 200, state.messages);
    if (action === "read-status" && method === "GET") {
      return send(res, 200, { buyer_last_read: state.buyerLastRead, seller_last_read: state.sellerLastRead });
    }
    if (action === "mark-read" && method === "POST") {
      const upTo = String(body?.up_to_message_id || "");
      const target = state.messages.find((m) => m.id === upTo);
      if (!target) return send(res, 400, { detail: "Message not found" });
      state.markReadCalls.push({ up_to_message_id: upTo, store: true });
      if (u.id === "seller-1") state.sellerLastRead = target.created_at;
      else state.buyerLastRead = target.created_at;
      return send(res, 200, { ok: true });
    }
    return send(res, 405, { detail: "Method not allowed" });
  }

  // ── Storefront parity: inbox, updates, choices, push, store workspace ─────
  const inboxMatch = path.match(/^\/negotiate\/inbox\/([^/]+)$/);
  if (inboxMatch && method === "GET") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    return send(res, 200, [
      {
        my_role: "buyer",
        thread_type: "store",
        store_id: "store-1",
        store_name: "Sound Hub Kenya",
        store_logo: "https://img.test/photo1.jpg",
        last_message: "Do you deliver to Westlands?",
        last_role: "buyer",
        last_msg_type: "text",
        last_message_at: "2026-12-26T09:00:00Z",
        unread: 1,
      },
      {
        my_role: "buyer",
        store_id: "store-1",
        store_name: "Sound Hub Kenya",
        listing_id: state.listing.id,
        listing_name: state.listing.name,
        listing_image: "https://img.test/photo1.jpg",
        last_message: "Yes, it is available. Pickup in Kahawa West or delivery within Nairobi.",
        last_role: "seller",
        last_msg_type: "text",
        last_message_at: "2026-12-25T09:05:00Z",
        unread: 0,
      },
      {
        my_role: "seller",
        thread_type: "store",
        store_id: "store-1",
        store_name: "Sound Hub Kenya",
        last_message: "Not the buyer's side",
        last_role: "seller",
        last_msg_type: "text",
        last_message_at: "2026-12-27T09:00:00Z",
        unread: 0,
      },
    ]);
  }
  if (path === "/notifications/summary" && method === "GET") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    const unreadUpdates = state.notifications.filter((n) => !n.read).length;
    const isOwner = u.id === "seller-1";
    return send(res, 200, {
      order_updates_unread: unreadUpdates,
      conversations_unread: 1,
      seller: isOwner
        ? {
            store: { id: "store-1", name: "Sound Hub Kenya", slug: "sound-hub" },
            orders_new: 1,
            orders_needs_action: 1,
            conversations_awaiting_reply: state.storeThreads.filter((t) => t.awaiting_reply).length,
            conversations_unread: state.storeThreads.filter((t) => t.unread > 0).length,
          }
        : null,
    });
  }
  if (path === "/notifications/preferences" && method === "GET") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    return send(res, 200, {
      preferences: state.preferences,
      phone: "+254 7•• ••• 678",
      phone_verified: true,
      quiet_hours: { start: "21:00", end: "07:00", timezone: "Africa/Nairobi" },
      browsers: [],
      web_push: { available: state.pushEnabled },
    });
  }
  if (path === "/notifications/preferences" && method === "PATCH") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    for (const name of Object.keys(state.preferences)) {
      if (typeof body?.[name] === "boolean") {
        state.preferences[name] = { ...state.preferences[name], enabled: body[name], chosen: true };
      }
    }
    return send(res, 200, {
      preferences: state.preferences,
      phone: "+254 7•• ••• 678",
      phone_verified: true,
      quiet_hours: { start: "21:00", end: "07:00", timezone: "Africa/Nairobi" },
      browsers: [],
      web_push: { available: state.pushEnabled },
    });
  }
  if (path === "/orders/notifications" && method === "GET") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    const unreadOnly = url.searchParams.get("unread_only") === "true";
    const items = state.notifications.filter((n) => !unreadOnly || !n.read);
    return send(res, 200, { items, unread: state.notifications.filter((n) => !n.read).length });
  }
  if (path === "/orders/notifications/read" && method === "POST") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    for (const n of state.notifications) {
      if (body?.all === true || (Array.isArray(body?.ids) && body.ids.includes(n.id))) n.read = true;
    }
    return send(res, 200, { unread: state.notifications.filter((n) => !n.read).length });
  }
  if (path === "/notifications/web-push/config" && method === "GET") {
    return send(res, 200, {
      enabled: state.pushEnabled,
      public_key: state.pushEnabled ? state.pushKey : null,
    });
  }
  if (
    method === "POST" &&
    /^\/notifications\/web-push\/(subscriptions|unsubscribe|sync|turn-off|receipt)$/.test(path)
  ) {
    if (path === "/notifications/web-push/sync") {
      const u = bearerUser(req);
      if (!u) return send(res, 401, { detail: "Not authenticated" });
      return send(res, 200, { bound: false, cleared: false });
    }
    return send(res, 200, { ok: true });
  }
  const storeConversationsMatch = path.match(/^\/stores\/([^/]+)\/conversations$/);
  if (storeConversationsMatch && method === "GET") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    if (u.id !== "seller-1") return send(res, 403, { detail: "Not your store" });
    return send(res, 200, {
      items: state.storeThreads,
      awaiting_reply: state.storeThreads.filter((t) => t.awaiting_reply).length,
      unread: state.storeThreads.filter((t) => t.unread > 0).length,
    });
  }
  const storeReadMatch = path.match(/^\/stores\/([^/]+)$/);
  if (storeReadMatch && method === "GET") {
    if (storeReadMatch[1] !== "store-1") return send(res, 404, { detail: "Store not found" });
    return send(res, 200, { ...state.store });
  }

  // Reviews (public summary/list; auth my-deals and POST).
  const revSummaryMatch = path.match(/^\/reviews\/summary\/([^/]+)$/);
  if (revSummaryMatch && method === "GET") {
    if (state.failReviews) return send(res, 503, { detail: "Reviews service unavailable" });
    return send(res, 200, reviewSummaryFor(revSummaryMatch[1]));
  }
  const revSellerMatch = path.match(/^\/reviews\/seller\/([^/]+)$/);
  if (revSellerMatch && method === "GET") {
    if (state.failReviews) return send(res, 503, { detail: "Reviews service unavailable" });
    const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") || 20)));
    const offset = Math.max(0, Number(url.searchParams.get("offset") || 0));
    const rows = state.reviews
      .filter((r) => r.seller_id === revSellerMatch[1])
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    return send(res, 200, rows.slice(offset, offset + limit));
  }
  if (path === "/reviews/my-deals" && method === "GET") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    if (state.failMyDeals) return send(res, 500, { detail: "Could not load deals" });
    const sellerId = url.searchParams.get("seller_id");
    const deals = state.myDeals
      .filter((d) => d.buyer_id === u.id && (!sellerId || d.seller_id === sellerId))
      .map((d) => ({
        ...d,
        already_reviewed:
          d.already_reviewed || state.reviews.some((r) => r.deal_id === d.deal_id && r.reviewer_id === u.id),
      }));
    return send(res, 200, { deals });
  }
  if (path === "/reviews" && method === "POST") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    const deal = state.myDeals.find((d) => d.deal_id === body?.deal_id && d.buyer_id === u.id);
    if (!deal) return send(res, 404, { detail: "Deal not found" });
    if (
      deal.already_reviewed ||
      state.reviews.some((r) => r.deal_id === deal.deal_id && r.reviewer_id === u.id)
    ) {
      return send(res, 409, { detail: "You have already reviewed this deal" });
    }
    const rating = Number(body?.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return send(res, 422, { detail: "Rating must be between 1 and 5" });
    }
    const comment = String(body?.comment ?? "").trim();
    if (cpLen(comment) > 500) {
      return send(res, 400, { detail: `Your comment is ${cpLen(comment)} characters. The limit is 500 - please shorten it.` });
    }
    const review = {
      id: "rev-" + crypto.randomUUID(),
      deal_id: deal.deal_id,
      seller_id: deal.seller_id,
      reviewer_id: u.id,
      reviewer_name: u.nickname || u.name || "BROKA buyer",
      rating,
      comment,
      created_at: new Date().toISOString(),
    };
    state.reviews.unshift(review);
    deal.already_reviewed = true;
    return send(res, 201, review);
  }

  // Public user profile (requires sign-in on the real backend).
  const presenceMatch = path.match(/^\/auth\/user\/([^/]+)\/presence$/);
  if (presenceMatch && method === "GET") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    if (presenceMatch[1] !== state.profile.id) return send(res, 404, { detail: "User not found" });
    return send(res, 200, {
      is_online: Boolean(state.profile.is_online),
      last_seen_label: state.profile.last_seen_label || null,
      last_seen: state.profile.is_online ? null : "2026-12-26T06:00:00Z",
    });
  }

  const userMatch = path.match(/^\/auth\/user\/([^/]+)$/);
  if (userMatch && method === "GET") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    if (userMatch[1] !== state.profile.id) return send(res, 404, { detail: "User not found" });
    const profile = { ...state.profile };
    const lat = Number(url.searchParams.get("lat"));
    const lng = Number(url.searchParams.get("lng"));
    if (
      url.searchParams.get("lat") != null &&
      url.searchParams.get("lng") != null &&
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      typeof profile.lat === "number" &&
      typeof profile.lng === "number"
    ) {
      profile.distance_km = Math.round(haversineKm(lat, lng, profile.lat, profile.lng) * 10) / 10;
    }
    return send(res, 200, profile);
  }

  // Listing sub-resources.
  const engMatch = path.match(/^\/listings\/([^/]+)\/engagement$/);
  if (engMatch && method === "GET") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    return send(res, 200, { ...state.engagement });
  }
  const likeMatch = path.match(/^\/listings\/([^/]+)\/like$/);
  if (likeMatch && (method === "POST" || method === "DELETE")) {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    if (state.failLike) return send(res, 500, { detail: "Could not save like right now" });
    const next = method === "POST";
    if (state.engagement.liked !== next) {
      state.engagement.liked = next;
      state.engagement.likes = Math.max(0, state.engagement.likes + (next ? 1 : -1));
    }
    return send(res, 200, { liked: state.engagement.liked, likes: state.engagement.likes });
  }
  const saveMatch = path.match(/^\/listings\/([^/]+)\/save$/);
  if (saveMatch && (method === "POST" || method === "DELETE")) {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    const next = method === "POST";
    if (state.engagement.saved !== next) {
      state.engagement.saved = next;
      state.engagement.saves = Math.max(0, state.engagement.saves + (next ? 1 : -1));
    }
    return send(res, 200, { saved: state.engagement.saved, saves: state.engagement.saves });
  }
  const soldMatch = path.match(/^\/listings\/([^/]+)\/sold-out$/);
  if (soldMatch && (method === "POST" || method === "DELETE")) {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    if (method === "POST") {
      state.listing.sold_out = true;
      if (u.id !== state.listing.seller_id) {
        state.listing.reported_sold_out = true;
        state.listing.sold_out_reported_at = new Date().toISOString();
      }
    } else {
      state.listing.sold_out = false;
      state.listing.reported_sold_out = false;
      state.listing.sold_out_reported_at = null;
      state.listing.units_left = Math.max(1, state.listing.units_left ?? 1);
    }
    return send(res, 200, { ok: true });
  }

  // Single listing read (public).
  const listingMatch = path.match(/^\/listings\/([^/]+)$/);
  if (listingMatch && method === "GET") {
    const item = findListing(listingMatch[1]);
    if (!item) return send(res, 404, { detail: "Listing not found" });
    return send(res, 200, { ...item });
  }

  return send(res, 404, { detail: `No mock route for ${method} ${path}` });
});

server.listen(PORT, HOST, () => {
  console.log(`Mock listing API listening on http://${HOST}:${PORT}`);
});
