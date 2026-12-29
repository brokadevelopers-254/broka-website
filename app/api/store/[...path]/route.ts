import { NextResponse, type NextRequest } from "next/server";
import {
  badRequest,
  callApi,
  crossSite,
  readJson,
  respond,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Method = "GET" | "POST" | "PATCH" | "DELETE";

interface RouteRule {
  method: Method;
  /** Matched against the decoded path after /api/store, without leading slash. */
  pattern: RegExp;
  upstreamPath: (m: RegExpMatchArray) => string;
  timeoutMs?: number;
  maxBody?: number;
  idempotency?: boolean;
  kind?: "create-store" | "patch-store" | "email-code" | "email-verify" | "pay-plan" | "share" | "upgrade-user" | "name-available" | "billing-quote";
}

const STORE_PATCH_KEYS = new Set([
  "name",
  "store_type",
  "opening_hours",
  "service_areas",
  "delivery_note",
  "slug",
  "category",
  "categories",
  "description",
  "county",
  "subcounty",
  "location_description",
  "lat",
  "lng",
  "business_email",
  "business_email_token",
  "logo_id",
  "cover_id",
  "photo_ids",
  "public_phone",
  "whatsapp_phone",
]);

const SHARE_CHANNELS = new Set([
  "whatsapp",
  "tiktok",
  "instagram",
  "facebook",
  "x",
  "copy",
  "qr",
  "other",
]);

const RULES: RouteRule[] = [
  { method: "GET", pattern: /^auth\/me$/, upstreamPath: () => "/auth/me" },
  { method: "GET", pattern: /^pricing\/launch-offers$/, upstreamPath: () => "/pricing/launch-offers" },

  { method: "GET", pattern: /^stores\/mine$/, upstreamPath: () => "/stores/mine" },
  { method: "GET", pattern: /^stores\/name-available$/, upstreamPath: () => "/stores/name-available", kind: "name-available" },
  {
    method: "POST",
    pattern: /^stores\/email\/request-code$/,
    upstreamPath: () => "/stores/email/request-code",
    maxBody: 4_000,
    kind: "email-code",
  },
  {
    method: "POST",
    pattern: /^stores\/email\/verify$/,
    upstreamPath: () => "/stores/email/verify",
    maxBody: 4_000,
    kind: "email-verify",
  },
  { method: "POST", pattern: /^stores$/, upstreamPath: () => "/stores", maxBody: 32_768, timeoutMs: 60_000, kind: "create-store" },
  { method: "GET", pattern: /^stores\/([^/]+)$/, upstreamPath: (m) => `/stores/${encodeURIComponent(m[1]!)}` },
  { method: "PATCH", pattern: /^stores\/([^/]+)$/, upstreamPath: (m) => `/stores/${encodeURIComponent(m[1]!)}`, maxBody: 32_768, timeoutMs: 45_000, kind: "patch-store" },
  { method: "DELETE", pattern: /^stores\/([^/]+)$/, upstreamPath: (m) => `/stores/${encodeURIComponent(m[1]!)}` },
  {
    method: "POST",
    pattern: /^stores\/([^/]+)\/share$/,
    upstreamPath: (m) => `/stores/${encodeURIComponent(m[1]!)}/share`,
    maxBody: 2_000,
    kind: "share",
  },
  {
    method: "GET",
    pattern: /^stores\/([^/]+)\/billing$/,
    upstreamPath: (m) => `/stores/${encodeURIComponent(m[1]!)}/billing`,
    kind: "billing-quote",
  },
  {
    method: "POST",
    pattern: /^stores\/([^/]+)\/billing\/pay$/,
    upstreamPath: (m) => `/stores/${encodeURIComponent(m[1]!)}/billing/pay`,
    maxBody: 8_000,
    timeoutMs: 45_000,
    idempotency: true,
    kind: "pay-plan",
  },
  {
    method: "GET",
    pattern: /^stores\/([^/]+)\/billing\/payments\/([^/]+)$/,
    upstreamPath: (m) => `/stores/${encodeURIComponent(m[1]!)}/billing/payments/${encodeURIComponent(m[2]!)}`,
  },
  {
    method: "POST",
    pattern: /^auth\/upgrade-to-seller$/,
    upstreamPath: () => "/auth/upgrade-to-seller",
    maxBody: 8_000,
    kind: "upgrade-user",
  },
];

function newKeyFallback(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

function cleanEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim();
  if (!email || email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return null;
  return email;
}

async function handle(req: NextRequest, segments: string[], method: Method) {
  const joined = segments.join("/");
  const match = RULES.map((rule) => ({ rule, m: rule.method === method ? joined.match(rule.pattern) : null }))
    .find((x) => x.m != null);

  if (!match || !match.m) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Unknown store endpoint." } },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { rule, m } = match;
  if (method !== "GET") {
    const refused = crossSite(req);
    if (refused) return refused;
  }

  let upstreamPath = rule.upstreamPath(m);
  const extraHeaders: Record<string, string> = {};
  let body: Record<string, unknown> | undefined;

  if (rule.kind === "name-available") {
    const name = new URL(req.url).searchParams.get("name")?.trim() ?? "";
    if (!name || name.length > 64) {
      return respond(badRequest("INVALID_NAME", "Choose a link name to check."), req);
    }
    upstreamPath = `/stores/name-available?name=${encodeURIComponent(name)}`;
  } else if (rule.kind === "billing-quote") {
    const rawListings = new URL(req.url).searchParams.get("listings");
    if (rawListings != null) {
      const listings = Number.parseInt(rawListings, 10);
      if (!Number.isFinite(listings) || listings < 1 || listings > 10_000) {
        return respond(badRequest("INVALID_SIZE", "Choose a valid number of listings."), req);
      }
      upstreamPath = `${upstreamPath}?listings=${listings}`;
    }
  }

  if (rule.idempotency) {
    const rawKey = req.headers.get("x-idempotency-key")?.trim() ?? "";
    extraHeaders["X-Idempotency-Key"] = /^[A-Za-z0-9-]{8,80}$/.test(rawKey) ? rawKey : newKeyFallback();
  }

  if (method !== "GET" && method !== "DELETE") {
    body = (await readJson(req, rule.maxBody ?? 16_384)) as Record<string, unknown> | null ?? undefined;
    if (!body) {
      return respond(badRequest("INVALID_JSON", "Please check the store details and try again."), req);
    }

    switch (rule.kind) {
      case "email-code": {
        const email = cleanEmail(body.email);
        if (!email) return respond(badRequest("INVALID_EMAIL", "Enter a valid email address."), req);
        body = { email };
        break;
      }
      case "email-verify": {
        const email = cleanEmail(body.email);
        const code = typeof body.code === "string" ? body.code.trim() : "";
        if (!email || code.length < 4 || code.length > 12) {
          return respond(badRequest("INVALID_CODE", "Enter the code from the email."), req);
        }
        body = { email, code };
        break;
      }
      case "share": {
        const channel = typeof body.channel === "string" ? body.channel : "";
        if (!SHARE_CHANNELS.has(channel)) {
          return respond(badRequest("INVALID_CHANNEL", "Unknown share channel."), req);
        }
        body = { channel, surface: "web" };
        break;
      }
      case "pay-plan": {
        const listings = Number(body.listings);
        const months = Number(body.months);
        const phone = typeof body.phone_number === "string" ? body.phone_number.trim().slice(0, 32) : "";
        if (!Number.isInteger(listings) || listings < 1 || listings > 10_000 || !Number.isInteger(months) || months < 1 || months > 24) {
          return respond(badRequest("INVALID_PLAN", "Choose the plan size and period again."), req);
        }
        if (phone.replace(/\D/g, "").length < 9) {
          return respond(badRequest("INVALID_PHONE", "Enter the Safaricom number to pay from, e.g. 0712 345 678."), req);
        }
        body = { listings, months, phone_number: phone };
        break;
      }
      case "patch-store": {
        const clean: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(body)) {
          if (STORE_PATCH_KEYS.has(k)) clean[k] = v;
        }
        if (!Object.keys(clean).length) {
          return respond(badRequest("EMPTY_PATCH", "There is nothing to change."), req);
        }
        body = clean;
        break;
      }
      case "upgrade-user": {
        const tier = body.seller_tier;
        if (tier !== "short_term" && tier !== "long_term") {
          return respond(badRequest("INVALID_TIER", "Choose what kind of seller you are."), req);
        }
        const payload: Record<string, unknown> = { seller_tier: tier };
        for (const key of ["business_name", "business_category", "business_location", "business_description"]) {
          const val = body[key];
          if (typeof val === "string" && (val.trim() || key === "business_description")) {
            payload[key] = val.trim().slice(0, key === "business_description" ? 600 : key === "business_category" ? 240 : 160);
          }
        }
        body = payload;
        break;
      }
      default:
        break;
    }
  }

  const result = await callApi(req, upstreamPath, {
    method,
    body,
    auth: true,
    timeoutMs: rule.timeoutMs,
    headers: Object.keys(extraHeaders).length ? extraHeaders : undefined,
  });
  return respond(result, undefined, req);
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  return handle(req, path, "GET");
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  if (path.length === 2 && path[0] === "media" && path[1] === "images") {
    return handleMediaUpload(req);
  }
  return handle(req, path, "POST");
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  return handle(req, path, "PATCH");
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  return handle(req, path, "DELETE");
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
    purpose === "store_logo" || purpose === "store_cover" || purpose === "store_photo" ? purpose : null;
  if (!safePurpose) {
    return respond(badRequest("BAD_PURPOSE", "This photo cannot be used for a store."), req);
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
