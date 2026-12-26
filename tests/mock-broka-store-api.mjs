// Deterministic mock of the BROKA FastAPI backend for online store setup E2E
// tests and screenshot parity capture. Never touches real stores or M-Pesa.
//
// Run directly: `node tests/mock-broka-store-api.mjs` (listens on 127.0.0.1:4013
// or process.env.MOCK_API_PORT).

import http from "node:http";

const PORT = Number(process.env.MOCK_API_PORT || 4013);
const HOST = process.env.MOCK_API_HOST || "127.0.0.1";
const ACCESS = "store-test-access-token";
const REFRESH = "store-test-refresh-token";

function defaultConfig() {
  return {
    // Launch offer JSON or null (null matches the clean Flutter goldens).
    storeOffer: null,
    takenLinks: ["taken-shop"],
    linkCheck429: false,
    emailDebugCode: "246810",
    storeBillingEnabled: false,
    createBillingUnpaid: false,
    createFailure: null, // {status, detail} one-shot failure on POST /stores
    paidAfterPolls: 1, // payment status becomes success after N polls
    liveListings: 0,
  };
}

function seedState() {
  return {
    user: {
      id: "owner-user-1",
      name: "James Mwangi",
      nickname: "James",
      email: "james@clanix.co.ke",
      email_verified: true,
      phone: "+254712345678",
      phone_verified: true,
      account_type: "buyer_seller",
      seller_tier: "long_term",
      is_guest: false,
      is_verified: true,
      business_display_name: null,
      business_name: "Clanix Electronics",
      business_category: "Electronics",
      business_location: "Nairobi",
      business_description: "Phones, laptops and genuine accessories in Nairobi.",
      profile_photo: null,
      created_at: "2026-11-01T08:00:00Z",
      trust_score: 90,
      completed_deals: 15,
    },
    store: null,
    config: defaultConfig(),
    createdStores: [],
    createPayloads: [],
    createHeaders: [],
    patchPayloads: [],
    mediaUploads: [],
    shareEvents: [],
    upgrades: [],
    emailRequests: [],
    billingPayments: new Map(),
    billingPayHeaders: [],
  };
}

let state = seedState();

function publicUser(u) {
  return {
    id: u.id,
    name: u.name,
    nickname: u.nickname,
    email: u.email,
    email_verified: u.email_verified,
    phone: u.phone,
    phone_verified: u.phone_verified,
    account_type: u.account_type,
    seller_tier: u.seller_tier,
    is_guest: false,
    is_verified: u.is_verified,
    business_display_name: u.business_display_name,
    business_name: u.business_name,
    business_category: u.business_category,
    business_location: u.business_location,
    business_description: u.business_description,
    profile_photo: u.profile_photo,
    created_at: u.created_at,
    trust_score: u.trust_score,
    completed_deals: u.completed_deals,
  };
}

function bearerOk(req) {
  const h = req.headers.authorization || "";
  return h.startsWith("Bearer ") && state.config && (h.slice(7) === ACCESS || h.slice(7) === REFRESH);
}

function normPhone(p) {
  let s = String(p || "").trim().replace(/\s+/g, "");
  if (s.startsWith("0") && s.length === 10) s = "+254" + s.slice(1);
  else if (s && !s.startsWith("+")) s = "+" + s;
  return s;
}

function json(res, status, body) {
  const text = JSON.stringify(body ?? null);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  res.end(text);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks);
      const ct = String(req.headers["content-type"] || "");
      if (ct.includes("application/json")) {
        try {
          resolve(raw.length ? JSON.parse(raw.toString("utf8")) : {});
        } catch {
          resolve(null);
        }
      } else {
        resolve({ raw, contentType: ct });
      }
    });
    req.on("error", reject);
  });
}

const RATE_CARDS = [
  {
    id: "goods",
    name: "Store",
    included: 20,
    base_price: 600,
    bands: [[30, 15], [100, 14], [250, 13], [1000, 13]],
    min_listings: 20,
    max_listings: 1000,
    categories: [],
    setup_fee: 0,
  },
  {
    id: "vehicles",
    name: "Car yard",
    included: 10,
    base_price: 2999,
    bands: [[25, 200], [60, 114], [200, 100]],
    min_listings: 5,
    max_listings: 200,
    categories: ["Automobiles"],
    setup_fee: 299,
  },
  {
    id: "property",
    name: "Agent",
    included: 10,
    base_price: 2999,
    bands: [[30, 150], [100, 57], [300, 50]],
    min_listings: 5,
    max_listings: 300,
    categories: ["Property", "Land"],
    setup_fee: 299,
  },
];

const PERIODS = { 2: 0.0, 4: 0.06, 6: 0.12, 12: 0.18 };
const charm = (amount) => Math.max(1, Math.floor(amount / 10 + 0.5) * 10 - 1);

function cardFor(category) {
  return RATE_CARDS.find((c) => category && c.categories.includes(category)) || RATE_CARDS[0];
}

function rateCardDict(card) {
  return {
    id: card.id,
    name: card.name,
    included_listings: card.included,
    base_price: card.base_price,
    per_listing_bands: card.bands.map(([up_to, price]) => ({ up_to, price })),
    min_listings: card.min_listings,
    max_listings: card.max_listings,
    categories: card.categories,
    setup_fee: card.setup_fee,
  };
}

function planDict(card, size, setupFee) {
  const n = Math.min(Math.max(Math.trunc(size), card.included), card.max_listings);
  let m = card.base_price;
  let lower = card.included;
  for (const [upper, rate] of card.bands) {
    if (n <= lower) break;
    m += (Math.min(n, upper) - lower) * rate;
    lower = upper;
  }
  const periods = Object.entries(PERIODS).map(([ms, off]) => {
    const months = Number(ms);
    const total = charm(m * months * (1 - off));
    const sf = setupFee === 0 ? 0 : months >= 6 ? 0 : setupFee;
    return {
      months,
      total,
      per_month: Math.round((total / months) * 100) / 100,
      saving_percent: Math.round(100 * (1 - total / (m * months))),
      setup_fee: sf,
      amount: total + sf,
    };
  });
  return {
    id: `${card.id}-${n}`,
    name: `${card.name}, ${n} listings`,
    trade: card.id,
    monthly_price: m,
    listings: n,
    price_per_listing: Math.round((m / n) * 100) / 100,
    sms_alerts: Math.min(n, 300),
    periods,
  };
}

function billingSummary(store, listings) {
  const card = cardFor(store?.category);
  const cfg = state.config;
  const setupPaid = Boolean(store?.billing?.setup_fee_paid);
  const setupFee = setupPaid || card.setup_fee === 0 ? 0 : card.setup_fee;
  const current = store?.billing
    ? { ...store.billing }
    : {
        active: false,
        plan_id: null,
        listings: null,
        monthly_price: null,
        paid_until: null,
        setup_fee_paid: false,
        time_left: null,
      };
  const out = {
    rate_card: rateCardDict(card),
    launch_offer_claimed: Boolean(store?.launch_offer_claimed),
    setup_fee: setupFee,
    setup_fee_waived_from_months: 6,
    min_listings: card.min_listings,
    live_listings: cfg.liveListings,
    current,
    months_options: [2, 4, 6, 12],
  };
  if (listings != null) {
    out.plan = planDict(card, listings, setupFee);
  }
  return out;
}

const assetUrl = (id) =>
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#312e81"/><stop offset="1" stop-color="#0e7490"/></linearGradient></defs><rect width="240" height="180" fill="url(#g)"/><text x="120" y="98" text-anchor="middle" fill="#e3d9f7" font-size="20" font-family="sans-serif">${id}</text></svg>`,
  );

function photoObj(id) {
  if (!id) return null;
  const u = assetUrl(id);
  return { id, thumb: u, medium: u, large: u, url: u };
}

function buildStoreDict(payload) {
  const cfg = state.config;
  const n = state.createdStores.length + 1;
  const slug = payload.slug || "store";
  const photoIds = Array.isArray(payload.photo_ids) ? payload.photo_ids : [];
  const hasClaimedOffer = Boolean(cfg.storeOffer && cfg.storeOffer.eligible !== false && cfg.storeOffer.already_claimed !== true && cfg.storeOffer.limit > cfg.storeOffer.claimed);
  const billing = cfg.createBillingUnpaid
    ? { active: false, plan_id: null, listings: null, monthly_price: null, paid_until: null, setup_fee_paid: false, time_left: null }
    : hasClaimedOffer && cfg.storeBillingEnabled
      ? { active: true, plan_id: "goods-20", listings: 20, monthly_price: 600, paid_until: "2027-02-24T08:00:00", setup_fee_paid: true, time_left: "60 days" }
      : null;
  return {
    id: `store-${n}`,
    owner_id: state.user.id,
    name: payload.name,
    slug,
    url: `https://broka.co.ke/store/${slug}`,
    category: payload.category || null,
    categories: Array.isArray(payload.categories) ? payload.categories : payload.category ? [payload.category] : [],
    description: payload.description ?? null,
    county: payload.county ?? null,
    subcounty: payload.subcounty ?? null,
    location_description: payload.location_description ?? null,
    lat: payload.lat ?? null,
    lng: payload.lng ?? null,
    store_type: payload.store_type || "physical",
    opening_hours: payload.opening_hours ?? null,
    service_areas: Array.isArray(payload.service_areas) ? payload.service_areas : [],
    delivery_note: payload.delivery_note ?? null,
    business_email: payload.business_email ?? null,
    business_email_verified: Boolean(payload.business_email_token),
    public_phone: payload.public_phone ?? null,
    whatsapp_phone: payload.whatsapp_phone ?? null,
    logo: photoObj(payload.logo_id),
    cover: photoObj(payload.cover_id),
    photo_images: photoIds.map(photoObj).filter(Boolean),
    logo_url: payload.logo_id ? assetUrl(payload.logo_id) : null,
    photos: photoIds.map(assetUrl),
    service_areas_label: null,
    listing_count: 0,
    is_active: true,
    billing,
    launch_offer_claimed: hasClaimedOffer,
    orders_enabled: false,
    accepting_orders: true,
  };
}

function applyPatchToStore(store, patch, currentOwnerEmail) {
  for (const [k, v] of Object.entries(patch)) {
    if (k === "logo_id") {
      store.logo = photoObj(v);
      store.logo_url = v ? assetUrl(v) : null;
    } else if (k === "cover_id") {
      store.cover = photoObj(v);
    } else if (k === "photo_ids") {
      store.photo_images = (Array.isArray(v) ? v : []).map(photoObj).filter(Boolean);
      store.photos = (Array.isArray(v) ? v : []).map(assetUrl);
    } else if (k === "business_email") {
      store.business_email = v;
      store.business_email_verified = Boolean(v && v === currentOwnerEmail);
    } else if (k in store) {
      store[k] = v;
    }
  }
  if (patch.business_email_token) store.business_email_verified = true;
  return store;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${HOST}:${PORT}`);
  const p = url.pathname;
  const method = req.method || "GET";

  try {
    if (p === "/health" && method === "GET") return json(res, 200, { status: "ok" });

    // ── Test control surface ──────────────────────────────────────────────
    if (p === "/__test/reset" && method === "POST") {
      state = seedState();
      return json(res, 200, { ok: true });
    }
    if (p === "/__test/config" && method === "POST") {
      const body = (await readBody(req)) || {};
      const { user, store, ...cfg } = body;
      Object.assign(state.config, cfg);
      if (user && typeof user === "object") Object.assign(state.user, user);
      if ("store" in body) state.store = store;
      return json(res, 200, { ok: true, config: state.config });
    }
    if (p === "/__test/state" && method === "GET") {
      return json(res, 200, {
        user: state.user,
        store: state.store,
        createdStores: state.createdStores,
        createPayloads: state.createPayloads,
        createHeaders: state.createHeaders,
        patchPayloads: state.patchPayloads,
        mediaUploads: state.mediaUploads,
        shareEvents: state.shareEvents,
        upgrades: state.upgrades,
        emailRequests: state.emailRequests,
        billingPayCount: state.billingPayHeaders.length,
        billingPayHeaders: state.billingPayHeaders,
      });
    }

    // ── Auth ──────────────────────────────────────────────────────────────
    if (p === "/auth/login" && method === "POST") {
      const body = await readBody(req);
      if (normPhone(body?.phone) !== state.user.phone || body?.password !== "Secret123") {
        return json(res, 401, { detail: "Invalid phone number or password" });
      }
      return json(res, 200, {
        access_token: ACCESS,
        refresh_token: REFRESH,
        token_type: "bearer",
        expires_in: 900,
        user_id: state.user.id,
        name: state.user.name,
        nickname: state.user.nickname,
        phone: state.user.phone,
        phone_verified: true,
        account_type: state.user.account_type,
        seller_tier: state.user.seller_tier,
        profile_photo: null,
      });
    }
    if (p === "/auth/token/refresh" && method === "POST") {
      return json(res, 200, { access_token: ACCESS, refresh_token: REFRESH, token_type: "bearer", expires_in: 900 });
    }
    if (p === "/auth/me" && method === "GET") {
      if (!bearerOk(req)) return json(res, 401, { detail: "Not authenticated" });
      return json(res, 200, publicUser(state.user));
    }
    if (p === "/auth/upgrade-to-seller" && method === "POST") {
      if (!bearerOk(req)) return json(res, 401, { detail: "Not authenticated" });
      const body = await readBody(req);
      state.upgrades.push(body || {});
      state.user.account_type = "buyer_seller";
      state.user.seller_tier = body?.seller_tier || "long_term";
      if (body?.business_name !== undefined) state.user.business_name = body.business_name;
      if (body?.business_category !== undefined) state.user.business_category = body.business_category;
      if (body?.business_location !== undefined) state.user.business_location = body.business_location;
      if (body?.business_description !== undefined) state.user.business_description = body.business_description;
      return json(res, 200, publicUser(state.user));
    }

    if (!bearerOk(req)) return json(res, 401, { detail: "Not authenticated" });

    // ── Pricing / launch offers ───────────────────────────────────────────
    if (p === "/pricing/launch-offers" && method === "GET") {
      return json(res, 200, { listing_free: null, store_free: state.config.storeOffer });
    }

    // ── Media upload ──────────────────────────────────────────────────────
    if (p === "/media/images" && method === "POST") {
      const body = await readBody(req);
      const rawStr = body?.raw ? body.raw.toString("latin1") : "";
      const purposeMatch = rawStr.match(/name="purpose"\r?\n\r?\n([^\r\n]+)/);
      const purpose = purposeMatch ? purposeMatch[1].trim() : "store_photo";
      const id = `img_${state.mediaUploads.length + 1}`;
      state.mediaUploads.push({ id, purpose, bytes: body?.raw?.length || 0 });
      const u = assetUrl(id);
      return json(res, 201, { id, url: u, thumb: u, medium: u, large: u, purpose });
    }

    // ── Stores ────────────────────────────────────────────────────────────
    if (p === "/stores/mine" && method === "GET") {
      return json(res, 200, state.store);
    }
    if (p === "/stores/name-available" && method === "GET") {
      if (state.config.linkCheck429) {
        return json(res, 429, { detail: "Too many requests" });
      }
      const name = String(url.searchParams.get("name") || "");
      const taken = state.config.takenLinks.includes(name);
      return json(res, 200, {
        name,
        available: !taken,
        reason: taken ? "That store link is already taken." : null,
        suggestion: taken ? `${name}-shop` : null,
        url: `https://broka.co.ke/store/${name}`,
      });
    }
    if (p === "/stores/email/request-code" && method === "POST") {
      const body = await readBody(req);
      state.emailRequests.push({ email: body?.email, kind: "request" });
      return json(res, 200, { sent: true, debug_code: state.config.emailDebugCode });
    }
    if (p === "/stores/email/verify" && method === "POST") {
      const body = await readBody(req);
      state.emailRequests.push({ email: body?.email, code: body?.code, kind: "verify" });
      if (String(body?.code || "") !== String(state.config.emailDebugCode)) {
        return json(res, 400, { detail: "Incorrect or expired verification code." });
      }
      return json(res, 200, { email_verify_token: "email-token-123", verified: true });
    }

    if (p === "/stores" && method === "POST") {
      const body = await readBody(req);
      const headers = { idempotencyKey: req.headers["x-idempotency-key"] || null };
      if (state.config.createFailure) {
        const f = state.config.createFailure;
        return json(res, f.status || 400, { detail: f.detail || "Could not create store." });
      }
      if (!body?.name || String(body.name).trim().length < 2) {
        return json(res, 422, { detail: "Store name is required" });
      }
      if (state.config.takenLinks.includes(body.slug)) {
        return json(res, 409, { detail: "That store link is already taken. Choose another." });
      }
      if (body.store_type !== "virtual" && (!Array.isArray(body.photo_ids) || body.photo_ids.length === 0)) {
        return json(res, 400, { detail: "Add at least one photo of your shop to open a physical store." });
      }
      if (body.business_email_token && body.business_email_token !== "email-token-123") {
        return json(res, 400, { detail: "Verify your business email address first." });
      }
      const store = buildStoreDict(body);
      if (store.business_email === state.user.email && state.user.email_verified) {
        store.business_email_verified = true;
      }
      state.store = store;
      state.createdStores.push(store);
      state.createPayloads.push(body);
      state.createHeaders.push(headers);
      return json(res, 201, store);
    }

    const storeMatch = p.match(/^\/stores\/([^/]+)$/);
    if (storeMatch && method === "GET") {
      if (!state.store || state.store.id !== decodeURIComponent(storeMatch[1])) {
        return json(res, 404, { detail: "Store not found" });
      }
      return json(res, 200, state.store);
    }
    if (storeMatch && method === "PATCH") {
      if (!state.store || state.store.id !== decodeURIComponent(storeMatch[1])) {
        return json(res, 404, { detail: "Store not found" });
      }
      const body = (await readBody(req)) || {};
      state.patchPayloads.push(body);
      applyPatchToStore(state.store, body, state.user.email);
      return json(res, 200, state.store);
    }
    if (storeMatch && method === "DELETE") {
      state.store = null;
      return json(res, 200, { deleted: true });
    }

    const shareMatch = p.match(/^\/stores\/([^/]+)\/share$/);
    if (shareMatch && method === "POST") {
      const body = await readBody(req);
      state.shareEvents.push(body || {});
      return json(res, 202, { counted: true });
    }

    const billingGet = p.match(/^\/stores\/([^/]+)\/billing$/);
    if (billingGet && method === "GET") {
      if (!state.config.storeBillingEnabled) {
        return json(res, 409, { detail: "Online store billing isn't switched on yet." });
      }
      const raw = url.searchParams.get("listings");
      const listings = raw != null ? Number.parseInt(raw, 10) : null;
      if (listings != null && (!Number.isFinite(listings) || listings < 20 || listings > 1000)) {
        return json(res, 422, { detail: "Store plans cover 20 to 1000 listings." });
      }
      return json(res, 200, billingSummary(state.store, listings));
    }

    const billingPay = p.match(/^\/stores\/([^/]+)\/billing\/pay$/);
    if (billingPay && method === "POST") {
      if (!state.config.storeBillingEnabled) {
        return json(res, 409, { detail: "Online store billing isn't switched on yet." });
      }
      const body = (await readBody(req)) || {};
      const id = `store_pay_${state.billingPayments.size + 1}`;
      const card = cardFor(state.store?.category);
      const plan = planDict(card, Number(body.listings || 20), state.store?.billing?.setup_fee_paid ? 0 : card.setup_fee);
      const period = plan.periods.find((per) => per.months === Number(body.months)) || plan.periods[0];
      state.billingPayHeaders.push(req.headers["x-idempotency-key"] || null);
      state.billingPayments.set(id, {
        id,
        status: "pending",
        plan_id: plan.id,
        listings: plan.listings,
        months: body.months,
        amount: period.amount,
        setup_fee: period.setup_fee,
        phone_number: body.phone_number,
        polls: 0,
      });
      return json(res, 200, {
        payment_id: id,
        status: "pending",
        plan_id: plan.id,
        listings: plan.listings,
        months: body.months,
        amount: period.amount,
        setup_fee: period.setup_fee,
        message: "Check your phone and enter your M-Pesa PIN.",
      });
    }

    const billingStatus = p.match(/^\/stores\/([^/]+)\/billing\/payments\/([^/]+)$/);
    if (billingStatus && method === "GET") {
      const pay = state.billingPayments.get(decodeURIComponent(billingStatus[2]));
      if (!pay) return json(res, 404, { detail: "Payment not found" });
      pay.polls += 1;
      if (pay.status === "pending" && pay.polls >= state.config.paidAfterPolls) {
        pay.status = "success";
        pay.paid_until = "2027-04-26T08:00:00";
        if (state.store) {
          const monthly = Math.round((pay.amount / pay.months) * 100) / 100;
          state.store.billing = {
            active: true,
            plan_id: pay.plan_id,
            listings: pay.listings,
            monthly_price: monthly,
            paid_until: pay.paid_until,
            setup_fee_paid: true,
            time_left: "120 days",
          };
        }
      }
      return json(res, 200, {
        payment_id: pay.id,
        status: pay.status,
        plan_id: pay.plan_id,
        listings: pay.listings,
        months: pay.months,
        amount: pay.amount,
        failure_reason: pay.status === "failed" ? "cancelled" : null,
        paid_until: pay.paid_until || null,
      });
    }

    return json(res, 404, { detail: `Mock route not found: ${method} ${p}` });
  } catch (err) {
    console.error(err);
    return json(res, 500, { detail: String(err?.message || err) });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[mock-store-api] listening on http://${HOST}:${PORT}`);
});
