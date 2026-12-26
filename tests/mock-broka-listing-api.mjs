// Deterministic mock of the BROKA FastAPI backend for listing detail E2E tests
// and screenshot parity capture against the Flutter ProductScreen goldens.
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
      business_name: "Sound Hub Kenya",
      is_verified: true,
      completed_deals: 28,
      phone: "0712345678",
      lat: -1.276,
      lng: 36.7505,
      location_name: "Kahawa West, Nairobi",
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

function seed(scenario = "default", options = {}) {
  const preset = (SCENARIOS[scenario] || SCENARIOS.default)();
  if (options.listingPatch) Object.assign(preset.listing, options.listingPatch);
  if (options.profilePatch) Object.assign(preset.profile, options.profilePatch);
  return {
    scenario,
    listing: preset.listing,
    profile: preset.profile,
    engagement: { liked: false, saved: false, likes: 12, saves: 4, ...(preset.engagement || {}), ...(options.engagementPatch || {}) },
    failLike: Boolean(options.failLike),
    failNegotiate: Boolean(options.failNegotiate),
    feedback: [],
    messages: [
      {
        id: "m-broker-1",
        role: "broker",
        content: "Hello! Tell me your offer for this listing and I will pass it to the seller.",
        via_ai: true,
        created_at: "2026-12-25T09:00:00Z",
      },
      {
        id: "m-hidden-raw",
        role: "buyer",
        content: "HIDDEN_NON_VIA_AI_MESSAGE",
        via_ai: false,
        created_at: "2026-12-25T09:01:00Z",
      },
    ],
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

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${HOST}:${PORT}`);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = req.method || "GET";
  const body = method === "GET" || method === "DELETE" ? {} : await readBody(req);

  // Test control plane (never reachable by the Next proxy).
  if (path === "/health") return send(res, 200, { ok: true });
  if (path === "/__test/reset" && method === "POST") {
    state = seed(body?.scenario || "default", body || {});
    return send(res, 200, { ok: true });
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
    });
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

  // Taxonomy & feeds for /browse (used by accessibility.spec.ts liveListingPath).
  if (path === "/categories/tree" || path === "/categories") {
    return send(res, 200, [
      { id: "Electronics", name: "Electronics", icon: null, parent_id: null },
      { id: "Land", name: "Land", icon: null, parent_id: null },
    ]);
  }
  if (path === "/listings/stats") return send(res, 200, { total: 3, active: 2, sold: 1 });
  if (path === "/listings" && method === "GET") {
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

  // Negotiation
  if (path === "/negotiate/message" && method === "POST") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    if (state.failNegotiate) return send(res, 503, { detail: "Negotiation service busy, try again." });
    state.messages.push({
      id: "msg-" + crypto.randomUUID(),
      role: body.sender_role || "buyer",
      content: body.content,
      via_ai: true,
      created_at: new Date().toISOString(),
    });
    const reply = {
      id: "reply-" + crypto.randomUUID(),
      role: "broker",
      content: `I have passed your offer to ${state.listing.seller_name || "the seller"} and will share their response here.`,
      via_ai: true,
      created_at: new Date().toISOString(),
    };
    state.messages.push(reply);
    return send(res, 200, reply);
  }
  const negMatch = path.match(/^\/negotiate\/([^/]+)\/history$/);
  if (negMatch && method === "GET") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    return send(res, 200, state.messages);
  }

  // Public user profile (requires sign-in on the real backend).
  const userMatch = path.match(/^\/auth\/user\/([^/]+)$/);
  if (userMatch && method === "GET") {
    const u = bearerUser(req);
    if (!u) return send(res, 401, { detail: "Not authenticated" });
    if (userMatch[1] !== state.profile.id) return send(res, 404, { detail: "User not found" });
    const profile = { ...state.profile };
    // Mimic distance calculation on backend when lat/lng passed: keep lat/lng.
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
    if (listingMatch[1] !== state.listing.id) return send(res, 404, { detail: "Listing not found" });
    return send(res, 200, { ...state.listing });
  }

  return send(res, 404, { detail: `No mock route for ${method} ${path}` });
});

server.listen(PORT, HOST, () => {
  console.log(`Mock listing API listening on http://${HOST}:${PORT}`);
});
