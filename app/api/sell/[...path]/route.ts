import { NextResponse, type NextRequest } from "next/server";
import {
  badRequest,
  callApi,
  crossSite,
  readJson,
  respond,
  sessionUserFromMe,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

interface RouteRule {
  method: "GET" | "POST";
  /** Matched against the decoded path after /api/sell, with leading slash. */
  pattern: RegExp;
  auth: boolean;
  upstreamPath: (m: RegExpMatchArray) => string;
  timeoutMs?: number;
  maxBody?: number;
  idempotency?: boolean;
  passthrough?: "upgrade-user";
  quoteQuery?: boolean;
}

const ZENO_TIMEOUT = 78_000;

const RULES: RouteRule[] = [
  // ── Public taxonomy & plans ────────────────────────────────────────────
  { method: "GET", pattern: /^categories\/tree$/, auth: false, upstreamPath: () => "/categories/tree" },
  {
    method: "GET",
    pattern: /^categories\/([^/]+)\/filters$/,
    auth: false,
    upstreamPath: (m) => `/categories/${encodeURIComponent(m[1]!)}/filters`,
  },
  { method: "GET", pattern: /^pricing\/plans$/, auth: false, upstreamPath: () => "/pricing/plans" },

  // ── Seller context ─────────────────────────────────────────────────────
  { method: "GET", pattern: /^stores\/mine$/, auth: true, upstreamPath: () => "/stores/mine" },
  { method: "GET", pattern: /^premium\/me$/, auth: true, upstreamPath: () => "/premium/me" },
  { method: "GET", pattern: /^pricing\/launch-offers$/, auth: true, upstreamPath: () => "/pricing/launch-offers" },
  {
    method: "GET",
    pattern: /^pricing\/listing-fee\/quote$/,
    auth: true,
    upstreamPath: () => "/pricing/listing-fee/quote",
    quoteQuery: true,
  },
  {
    method: "GET",
    pattern: /^pricing\/listing-fee\/listings\/([^/]+)\/quote$/,
    auth: true,
    upstreamPath: (m) => `/pricing/listing-fee/listings/${encodeURIComponent(m[1]!)}/quote`,
  },
  {
    method: "GET",
    pattern: /^pricing\/listing-fee\/payments\/([^/]+)$/,
    auth: true,
    upstreamPath: (m) => `/pricing/listing-fee/payments/${encodeURIComponent(m[1]!)}`,
  },
  {
    method: "GET",
    pattern: /^premium\/payments\/([^/]+)$/,
    auth: true,
    upstreamPath: (m) => `/premium/payments/${encodeURIComponent(m[1]!)}`,
  },

  // ── Publishing & upgrades ──────────────────────────────────────────────
  {
    method: "POST",
    pattern: /^listings(?:\/)?$/,
    auth: true,
    upstreamPath: () => "/listings/",
    timeoutMs: 115_000,
    maxBody: 48_000,
    idempotency: true,
  },
  {
    method: "POST",
    pattern: /^auth\/upgrade-to-seller$/,
    auth: true,
    upstreamPath: () => "/auth/upgrade-to-seller",
    maxBody: 8_000,
    passthrough: "upgrade-user",
  },

  // ── Zeno listing helpers ───────────────────────────────────────────────
  { method: "POST", pattern: /^zeno\/listing-draft\/describe$/, auth: true, upstreamPath: () => "/zeno/listing-draft/describe", timeoutMs: ZENO_TIMEOUT, maxBody: 40_000 },
  { method: "POST", pattern: /^zeno\/listing-draft\/describe\/turn$/, auth: true, upstreamPath: () => "/zeno/listing-draft/describe/turn", timeoutMs: ZENO_TIMEOUT, maxBody: 40_000 },
  { method: "POST", pattern: /^zeno\/listing-draft\/autolist$/, auth: true, upstreamPath: () => "/zeno/listing-draft/autolist", timeoutMs: ZENO_TIMEOUT, maxBody: 40_000 },
  { method: "POST", pattern: /^zeno\/listing-draft\/autolist\/turn$/, auth: true, upstreamPath: () => "/zeno/listing-draft/autolist/turn", timeoutMs: ZENO_TIMEOUT, maxBody: 40_000 },
  { method: "POST", pattern: /^zeno\/listing-draft\/autolist\/price$/, auth: true, upstreamPath: () => "/zeno/listing-draft/autolist/price", timeoutMs: ZENO_TIMEOUT, maxBody: 40_000 },
  { method: "POST", pattern: /^zeno\/listing-draft\/price\/turn$/, auth: true, upstreamPath: () => "/zeno/listing-draft/price/turn", timeoutMs: ZENO_TIMEOUT, maxBody: 40_000 },

  // ── Payments (listing fee & premium plans, via M-Pesa) ─────────────────
  {
    method: "POST",
    pattern: /^pricing\/listing-fee\/pay$/,
    auth: true,
    upstreamPath: () => "/pricing/listing-fee/pay",
    maxBody: 8_000,
    idempotency: true,
    timeoutMs: 45_000,
  },
  {
    method: "POST",
    pattern: /^pricing\/listing-fee\/renew-free$/,
    auth: true,
    upstreamPath: () => "/pricing/listing-fee/renew-free",
    maxBody: 4_000,
    timeoutMs: 30_000,
  },
  {
    method: "POST",
    pattern: /^premium\/subscribe$/,
    auth: true,
    upstreamPath: () => "/premium/subscribe",
    maxBody: 8_000,
    idempotency: true,
    timeoutMs: 45_000,
  },
];

function newKeyFallback(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function handle(req: NextRequest, segments: string[], method: "GET" | "POST") {
  const joined = segments.join("/");
  const match = RULES.map((rule) => ({ rule, m: rule.method === method ? joined.match(rule.pattern) : null }))
    .find((x) => x.m != null);

  if (!match || !match.m) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Unknown listing endpoint." } },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { rule, m } = match;
  if (method !== "GET") {
    const refused = crossSite(req);
    if (refused) return refused;
  }

  const extraHeaders: Record<string, string> = {};
  if (rule.idempotency) {
    const rawKey = req.headers.get("x-idempotency-key")?.trim() ?? "";
    extraHeaders["X-Idempotency-Key"] = /^[A-Za-z0-9-]{8,80}$/.test(rawKey) ? rawKey : newKeyFallback();
  }

  let upstreamPath = rule.upstreamPath(m);
  let body: unknown;

  if (method === "GET" && rule.quoteQuery) {
    const search = new URL(req.url).searchParams;
    const params = new URLSearchParams();
    const category = search.get("category")?.trim();
    const price = search.get("price")?.trim();
    if (!category || !price || !Number.isFinite(Number(price))) {
      return respond(badRequest("INVALID_QUOTE", "Choose the category and price first."), req);
    }
    params.set("category", category.slice(0, 80));
    params.set("price", price.slice(0, 20));
    const qty = Number.parseInt(search.get("quantity") || "1", 10);
    params.set("quantity", String(Number.isFinite(qty) && qty > 0 ? Math.min(qty, 1_000_000) : 1));
    const storeId = search.get("store_id")?.trim();
    if (storeId) params.set("store_id", storeId.slice(0, 64));
    upstreamPath = `${upstreamPath}?${params.toString()}`;
  }

  if (method === "POST") {
    body = await readJson(req, rule.maxBody ?? 32_768);
    if (!body) {
      return respond(badRequest("INVALID_JSON", "Please check the listing details and try again."), req);
    }
    if (rule.passthrough === "upgrade-user") {
      const payloadIn = (body ?? {}) as Record<string, unknown>;
      const tier = payloadIn.seller_tier;
      if (tier !== "short_term" && tier !== "long_term") {
        return respond(badRequest("INVALID_TIER", "Choose what kind of seller you are."), req);
      }
      const payload: Record<string, unknown> = { seller_tier: tier };
      for (const key of ["business_name", "business_category", "business_location", "business_description"]) {
        const val = payloadIn[key];
        if (typeof val === "string" && val.trim()) {
          payload[key] = val.trim().slice(0, key === "business_description" ? 600 : key === "business_category" ? 240 : 160);
        }
      }
      body = payload;
    }
  }

  const result = await callApi(req, upstreamPath, {
    method,
    body,
    auth: rule.auth,
    timeoutMs: rule.timeoutMs,
    headers: Object.keys(extraHeaders).length ? extraHeaders : undefined,
  });

  if (rule.passthrough === "upgrade-user" && result.status >= 200 && result.status < 300) {
    const user = sessionUserFromMe(result.data);
    return respond(result, () => ({ ok: true, user }), req);
  }
  return respond(result, undefined, req);
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  return handle(req, path, "GET");
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;

  // Multipart image upload to POST /media/images.
  if (
    (path.length === 1 && path[0] === "media") ||
    (path.length === 2 && path[0] === "media" && path[1] === "images")
  ) {
    return handleMediaUpload(req);
  }
  return handle(req, path, "POST");
}

async function handleMediaUpload(req: NextRequest) {
  const refused = crossSite(req);
  if (refused) return refused;

  const contentLength = Number(req.headers.get("content-length") || "0");
  if (contentLength > 13 * 1024 * 1024) {
    return respond(
      { status: 413, data: { detail: "Images must be 10 MB or smaller." }, cookies: [] },
      req,
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return respond(badRequest("BAD_FORM", "Send the photo as multipart form data."), req);
  }

  const file = form.get("file");
  const purpose = form.get("purpose");
  if (!(file instanceof File)) {
    return respond(badRequest("NO_FILE", "Choose a photo to upload."), req);
  }
  if (file.size > 10 * 1024 * 1024) {
    return respond(
      { status: 413, data: { detail: "Images must be 10 MB or smaller." }, cookies: [] },
      req,
    );
  }
  const safePurpose =
    purpose === "listing_showcase" ? "listing_showcase" : purpose === "listing_photo" ? "listing_photo" : null;
  if (!safePurpose) {
    return respond(badRequest("BAD_PURPOSE", "This photo cannot be used for a listing."), req);
  }

  const forward = new FormData();
  forward.append("file", file, file.name || "photo.jpg");
  forward.append("purpose", safePurpose);

  const result = await callApi(req, "/media/images", {
    method: "POST",
    body: forward,
    auth: true,
    timeoutMs: 65_000,
  });
  return respond(result, undefined, req);
}
