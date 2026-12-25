// Deterministic mock of the BROKA FastAPI backend for listing-posting E2E tests
// and screenshot capture. Serves the canonical category tree & filters extracted
// from backend/api/domains/categories/seed.py (tests/sell-taxonomy-fixture.json).
//
// Run directly: `node tests/mock-broka-sell-api.mjs` (listens on 127.0.0.1:4012,
// or process.env.MOCK_API_PORT).

import http from "node:http";
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT = Number(process.env.MOCK_API_PORT || 4012);
const HOST = process.env.MOCK_API_HOST || "127.0.0.1";
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const taxonomy = JSON.parse(
  fs.readFileSync(path.join(__dirname, "sell-taxonomy-fixture.json"), "utf8"),
);

function defaultConfig() {
  return {
    premiumMode: "unset", // unset | pro | freeTrial | locked
    store: null,
    launchOffer: null,
    feeMode: "free", // free | paid | storeCovered
    createFeeStatus: "live", // live | unpaid
    imageGoneOnce: false,
  };
}

function seedState() {
  const user = {
    id: "seller-user-1",
    name: "Amina Wanjiku",
    nickname: "Amina",
    email: "amina.seller@example.com",
    email_verified: true,
    phone: "+254712345678",
    phone_verified: true,
    account_type: "buyer_seller",
    seller_tier: "short_term",
    is_guest: false,
    is_verified: true,
    business_display_name: null,
    business_name: null,
    business_category: null,
    business_location: null,
    business_description: null,
    profile_photo: null,
    created_at: "2026-12-01T08:00:00Z",
    trust_score: 80,
    completed_deals: 4,
  };
  return {
    user,
    accessTokens: new Set(["sell-test-access-token"]),
    config: defaultConfig(),
    createdListings: [],
    listingHeaders: [],
    mediaUploads: [],
    idempotencyResults: new Map(),
    feePayments: new Map(),
    premiumPayments: new Map(),
    premiumSubscriptions: [],
    premiumLeft: { ai_descriptions: 1, price_checks: 0 },
    imageGoneTriggered: false,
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

function bearerUser(req) {
  const h = req.headers.authorization || "";
  if (!h.startsWith("Bearer ")) return null;
  return state.accessTokens.has(h.slice(7)) ? state.user : null;
}

function normPhone(p) {
  let s = String(p || "").trim().replace(/\s+/g, "");
  if (s.startsWith("0") && s.length === 10) s = "+254" + s.slice(1);
  else if (s && !s.startsWith("+")) s = "+" + s;
  return s;
}

function findIdByName(name, parentId = null) {
  if (parentId == null) {
    return taxonomy.tree.find((c) => c.name.toLowerCase() === String(name || "").toLowerCase())?.id ?? null;
  }
  for (const c of taxonomy.tree) {
    if (c.id !== parentId) continue;
    const sub = c.subcategories.find((s) => s.name.toLowerCase() === String(name || "").toLowerCase());
    if (sub) return sub.id;
  }
  for (const c of taxonomy.tree) {
    const sub = c.subcategories.find((s) => s.name.toLowerCase() === String(name || "").toLowerCase());
    if (sub) return sub.id;
  }
  return null;
}

const CEREALS_ID = findIdByName("Cereals & Grains", findIdByName("Agriculture"));
const AGRI_ID = findIdByName("Agriculture");

function premiumMe() {
  const mode = state.config.premiumMode;
  if (mode === "unset") return null;
  if (mode === "disabled") return { enabled: false, plan: null, usage: {}, trial: {} };
  if (mode === "pro") {
    return {
      enabled: true,
      plan: { id: "pro", name: "BROKA Pro", monthly_price: 1500 },
      usage: {
        ai_descriptions: { allowance: 50, used: 0, left: 50 },
        price_checks: { allowance: 30, used: 0, left: 30 },
      },
      trial: {},
    };
  }
  if (mode === "freeTrial") {
    return {
      enabled: true,
      plan: null,
      usage: {
        ai_descriptions: { allowance: 1, used: 0, left: 1 },
        price_checks: { allowance: 0, used: 0, left: 0 },
      },
      trial: { ai_descriptions: 1 },
    };
  }
  return {
    enabled: true,
    plan: null,
    usage: {
      ai_descriptions: { allowance: 1, used: 1, left: 0 },
      price_checks: { allowance: 0, used: 0, left: 0 },
    },
    trial: {},
  };
}

function feeQuoteFor(url, listingId = null) {
  const cat = url.searchParams.get("category") || "Agriculture";
  const price = Number(url.searchParams.get("price") || 3500) || 3500;
  const qty = Number(url.searchParams.get("quantity") || 1) || 1;
  const storeId = url.searchParams.get("store_id");
  const cfg = state.config;
  const feesEnabled = cfg.feeMode !== "free";
  const storeCovered =
    cfg.feeMode === "storeCovered" || Boolean(storeId && cfg.store && storeId === cfg.store.id);
  const launchOffer =
    cfg.launchOffer == null
      ? null
      : {
          limit: cfg.launchOffer.limit ?? 100,
          remaining: cfg.launchOffer.remaining ?? 42,
          free_days: cfg.launchOffer.free_days ?? 30,
          eligible: cfg.launchOffer.eligible ?? true,
        };
  return {
    category: cat,
    list_price: price,
    period_fee: 150,
    monthly_fee: 150,
    period_months: 2,
    discount_percent: 0,
    discounts: { apply: true, record_percent: 0, launch_percent: 0 },
    risk: { completion_rate: 0.5, category_completion_rate: 0.6, completed_deals: 0, own_record_share: 0 },
    recommendation: { months: 2, expected_days_to_sell: 14, strength: "none" },
    options: [
      { months: 2, total: 300, per_month: 150, saving_percent: 0, recommended: true },
      { months: 4, total: 560, per_month: 140, saving_percent: 7, recommended: false },
      { months: 6, total: 810, per_month: 135, saving_percent: 10, recommended: false },
    ],
    recommended_months: 2,
    expected_days_to_sell: 14,
    strength: "none",
    fees_enabled: feesEnabled,
    listing_value: price * qty,
    priced_on: price,
    quantity: qty,
    multi_unit_percent: 0,
    free_listing: !feesEnabled,
    store_covered: storeCovered,
    store_plan:
      storeCovered && cfg.store
        ? { store_name: cfg.store.name, places: 20, in_use: 3, free: 17, covered: true, until: null }
        : null,
    launch_offer: launchOffer,
    listing_fee: listingId
      ? { status: cfg.createFeeStatus === "unpaid" ? "unpaid" : "free", live: cfg.createFeeStatus !== "unpaid" }
      : null,
  };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks);
      const ct = req.headers["content-type"] || "";
      if (ct.includes("multipart/form-data")) {
        resolve({ raw, contentType: ct });
        return;
      }
      if (!raw.length) {
        resolve(null);
        return;
      }
      try {
        resolve(JSON.parse(raw.toString("utf8")));
      } catch {
        resolve(null);
      }
    });
    req.on("error", reject);
  });
}

function json(res, status, body, extraHeaders = {}) {
  const data = body === null ? "null" : JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    ...extraHeaders,
  });
  res.end(data);
}

function zenoAutoListing(overrides = {}) {
  return {
    name: "Dry maize",
    category: "Agriculture",
    category_id: AGRI_ID,
    subcategory: "Cereals & Grains",
    subcategory_id: CEREALS_ID,
    condition: "used",
    attributes: { crop: "Maize", bag_size_kg: "90kg" },
    description: "Clean, dry 90kg bags\nThis season's harvest, sun-dried",
    ...overrides,
  };
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || `${HOST}:${PORT}`}`);
    const p = url.pathname;
    const method = req.method || "GET";

    if (p === "/health" && method === "GET") {
      return json(res, 200, { ok: true });
    }

    // ── Test control surface ──────────────────────────────────────────────
    if (p === "/__test/reset" && method === "POST") {
      state = seedState();
      return json(res, 200, { ok: true });
    }
    if (p === "/__test/config" && method === "POST") {
      const body = (await readBody(req)) || {};
      Object.assign(state.config, body);
      if (body.premiumMode === "freeTrial") state.premiumLeft = { ai_descriptions: 1, price_checks: 0 };
      if (body.premiumMode === "locked") state.premiumLeft = { ai_descriptions: 0, price_checks: 0 };
      return json(res, 200, { ok: true, config: state.config });
    }
    if (p === "/__test/state" && method === "GET") {
      return json(res, 200, {
        listings: state.createdListings,
        listingHeaders: state.listingHeaders,
        mediaUploads: state.mediaUploads,
        premiumSubscriptions: state.premiumSubscriptions,
      });
    }

    // ── Auth ──────────────────────────────────────────────────────────────
    if (p === "/auth/login" && method === "POST") {
      const body = await readBody(req);
      if (normPhone(body?.phone) !== state.user.phone || body?.password !== "Secret123") {
        return json(res, 401, { detail: "Invalid phone number or password" });
      }
      return json(res, 200, {
        access_token: "sell-test-access-token",
        refresh_token: "sell-test-refresh-token",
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
    if (p === "/auth/me" && method === "GET") {
      const u = bearerUser(req);
      if (!u) return json(res, 401, { detail: "Not authenticated" });
      return json(res, 200, publicUser(u));
    }
    if (p === "/auth/upgrade-to-seller" && method === "POST") {
      const body = await readBody(req);
      state.user.account_type = "buyer_seller";
      state.user.seller_tier = body?.seller_tier || "short_term";
      return json(res, 200, publicUser(state.user));
    }

    // ── Categories ────────────────────────────────────────────────────────
    if (p === "/categories/tree" && method === "GET") {
      return json(res, 200, taxonomy.tree);
    }
    const filterMatch = p.match(/^\/categories\/([^/]+)\/filters$/);
    if (filterMatch && method === "GET") {
      return json(res, 200, taxonomy.filtersById[decodeURIComponent(filterMatch[1])] || []);
    }

    // ── Media upload ──────────────────────────────────────────────────────
    if (p === "/media/images" && method === "POST") {
      const u = bearerUser(req);
      if (!u) return json(res, 401, { detail: "Not authenticated" });
      const body = await readBody(req);
      const rawStr = body?.raw ? body.raw.toString("latin1") : "";
      const purposeMatch = rawStr.match(/name="purpose"\r?\n\r?\n([^\r\n]+)/);
      const purpose = purposeMatch ? purposeMatch[1].trim() : "listing_photo";
      const id = `img_${state.mediaUploads.length + 1}`;
      state.mediaUploads.push({ id, purpose });
      const px =
        "data:image/svg+xml;utf8," +
        encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#d4a64a"/></svg>');
      return json(
        res,
        201,
        { id, url: px, thumb: px, medium: px, large: px, small: px, purpose },
      );
    }

    // ── Stores & pricing ──────────────────────────────────────────────────
    if (p === "/stores/mine" && method === "GET") {
      return json(res, 200, state.config.store);
    }
    if (p === "/premium/me" && method === "GET") {
      return json(res, 200, premiumMe());
    }
    if (p === "/pricing/plans" && method === "GET") {
      return json(res, 200, {
        premium: [
          {
            id: "plus",
            name: "BROKA Plus",
            pitch: "More Zeno help for regular sellers.",
            monthly_price: 500,
            periods: [
              { months: 1, total: 500, per_month: 500, saving_percent: 0 },
              { months: 3, total: 1380, per_month: 460, saving_percent: 8 },
              { months: 6, total: 2550, per_month: 425, saving_percent: 15 },
              { months: 12, total: 4800, per_month: 400, saving_percent: 20 },
            ],
            allowances: { ai_descriptions: 20, price_checks: 10 },
          },
          {
            id: "pro",
            name: "BROKA Pro",
            pitch: "Full Zeno power for serious sellers.",
            monthly_price: 1500,
            periods: [
              { months: 1, total: 1500, per_month: 1500, saving_percent: 0 },
              { months: 3, total: 4140, per_month: 1380, saving_percent: 8 },
              { months: 6, total: 7650, per_month: 1275, saving_percent: 15 },
              { months: 12, total: 14400, per_month: 1200, saving_percent: 20 },
            ],
            allowances: { ai_descriptions: 50, price_checks: 30 },
          },
        ],
      });
    }
    if (p === "/pricing/launch-offers" && method === "GET") {
      return json(res, 200, {
        listing_free: state.config.launchOffer
          ? {
              limit: state.config.launchOffer.limit ?? 100,
              remaining: state.config.launchOffer.remaining ?? 42,
              free_days: state.config.launchOffer.free_days ?? 30,
              eligible: state.config.launchOffer.eligible ?? true,
              already_claimed: state.config.launchOffer.already_claimed ?? false,
              enabled: true,
            }
          : null,
        store_free: null,
      });
    }
    if (p === "/pricing/listing-fee/quote" && method === "GET") {
      return json(res, 200, feeQuoteFor(url));
    }
    const lq = p.match(/^\/pricing\/listing-fee\/listings\/([^/]+)\/quote$/);
    if (lq && method === "GET") {
      return json(res, 200, feeQuoteFor(url, decodeURIComponent(lq[1])));
    }
    if (p === "/pricing/listing-fee/pay" && method === "POST") {
      const body = await readBody(req);
      const id = `fee_pay_${state.feePayments.size + 1}`;
      const months = Number(body?.months || 2);
      const amount = months === 4 ? 560 : months === 6 ? 810 : 300;
      state.feePayments.set(id, { count: 0, months, amount });
      return json(res, 201, {
        payment_id: id,
        status: "pending",
        amount,
        months,
        paid_until: null,
      });
    }
    const fp = p.match(/^\/pricing\/listing-fee\/payments\/([^/]+)$/);
    if (fp && method === "GET") {
      const rec = state.feePayments.get(decodeURIComponent(fp[1]));
      if (!rec) return json(res, 404, { detail: "Payment not found" });
      rec.count += 1;
      const ok = rec.count >= 1;
      return json(res, 200, {
        payment_id: decodeURIComponent(fp[1]),
        status: ok ? "success" : "pending",
        amount: rec.amount,
        months: rec.months,
        failure_reason: null,
        paid_until: ok ? "2027-03-01T00:00:00Z" : null,
      });
    }
    if (p === "/premium/subscribe" && method === "POST") {
      const body = await readBody(req);
      const id = `prem_pay_${state.premiumPayments.size + 1}`;
      state.premiumPayments.set(id, { count: 0, plan_id: body?.plan_id, months: body?.months || 1 });
      state.premiumSubscriptions.push(body);
      return json(res, 201, {
        payment_id: id,
        status: "pending",
        amount: body?.months === 3 ? 4140 : 1500,
        months: body?.months || 1,
      });
    }
    const pp = p.match(/^\/premium\/payments\/([^/]+)$/);
    if (pp && method === "GET") {
      const rec = state.premiumPayments.get(decodeURIComponent(pp[1]));
      if (!rec) return json(res, 404, { detail: "Payment not found" });
      rec.count += 1;
      return json(res, 200, {
        payment_id: decodeURIComponent(pp[1]),
        status: "success",
        amount: 1500,
        months: rec.months,
        paid_until: "2027-01-25T00:00:00Z",
      });
    }

    // ── Listing publish ───────────────────────────────────────────────────
    if (p === "/listings/" && method === "POST") {
      const u = bearerUser(req);
      if (!u) return json(res, 401, { detail: "Not authenticated" });
      const body = await readBody(req);
      const idem = req.headers["x-idempotency-key"] || null;
      if (state.config.imageGoneOnce && !state.imageGoneTriggered) {
        state.imageGoneTriggered = true;
        return json(
          res,
          409,
          { detail: "One of the images was not found. Upload it again." },
          { "X-Error-Code": "IMAGE_GONE" },
        );
      }
      if (idem && state.idempotencyResults.has(idem)) {
        return json(res, 200, state.idempotencyResults.get(idem));
      }
      const id = `listing_${state.createdListings.length + 1}`;
      const unpaid = state.config.createFeeStatus === "unpaid";
      const resp = {
        id,
        ...body,
        status: "active",
        listing_fee: { status: unpaid ? "unpaid" : "free", live: !unpaid, paid_until: null },
      };
      state.createdListings.push(body);
      state.listingHeaders.push({ idempotencyKey: idem });
      if (idem) state.idempotencyResults.set(idem, resp);
      return json(res, 201, resp);
    }

    // ── Zeno endpoints ────────────────────────────────────────────────────
    if (p === "/zeno/listing-draft/autolist" && method === "POST") {
      await readBody(req);
      return json(res, 200, {
        listing: zenoAutoListing(),
        reply: "This looks like dry maize in 90kg bags. I filed it under Agriculture. Are the bags 90kg?",
        questions: [{ label: "Bag size", question: "Are these 90kg bags?" }],
      });
    }
    if (p === "/zeno/listing-draft/autolist/turn" && method === "POST") {
      const body = await readBody(req);
      const message = String(body?.message || "").trim();
      return json(res, 200, {
        listing: zenoAutoListing({
          description: `Clean, dry 90kg bags\n${message || "This season's harvest"}`,
        }),
        reply: "Got it - your listing is ready for a price.",
        questions: [],
      });
    }
    if (p === "/zeno/listing-draft/autolist/price" && method === "POST") {
      await readBody(req);
      return json(res, 200, {
        reply: "Similar dry maize bags on BROKA go for KES 3,000 to KES 4,200.",
        low: 3000,
        high: 4200,
        suggested_price: 3500,
        basis: "broka",
        can_check_broka: true,
        comparables: { count: 12, low: 2900, median: 3500, high: 4300, listings: [] },
      });
    }
    if (p === "/zeno/listing-draft/describe" && method === "POST") {
      await readBody(req);
      return json(res, 200, {
        description: "Condition: Used\nQuality: Clean, dry 90kg bags",
        reply: "I wrote a draft from your photo. One quick question to finish it:",
        questions: [{ label: "Harvested / made", question: "When was it harvested?" }],
      });
    }
    if (p === "/zeno/listing-draft/describe/turn" && method === "POST") {
      const body = await readBody(req);
      const message = String(body?.message || "This season").trim();
      return json(res, 200, {
        description: `Condition: Used\nQuality: Clean, dry 90kg bags\nHarvested / made: ${message}`,
        reply: "Updated with that detail. Ready when you are.",
        questions: [],
      });
    }
    if (p === "/zeno/listing-draft/price/turn" && method === "POST") {
      const body = await readBody(req);
      if (body?.research === true) {
        return json(res, 200, {
          reply: "12 similar dry maize listings on BROKA cluster around KES 4,200.",
          suggested_price: 4200,
          offer_research: false,
          comparables: { count: 12, low: 3800, median: 4200, high: 5000, listings: [] },
        });
      }
      return json(res, 200, {
        reply: "I'd ask KES 3,500 for 90kg bags — right in the middle of what buyers pay.",
        suggested_price: 3500,
        offer_research: true,
        comparables: null,
      });
    }

    void crypto;
    return json(res, 404, { detail: `Mock route not found: ${method} ${p}` });
  } catch (err) {
    console.error(err);
    return json(res, 500, { detail: String(err?.message || err) });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[mock-sell-api] listening on http://${HOST}:${PORT}`);
});
