import { NextResponse, type NextRequest } from "next/server";
import {
  badRequest,
  callApi,
  crossSite,
  readJson,
  resolveAvatarUrl,
  respond,
} from "@/lib/auth/session";
import { ID_RE } from "@/lib/messaging/messages";

export const dynamic = "force-dynamic";

const MAX_REVIEW_COMMENT = 500;

type Method = "GET" | "POST";

interface Rule {
  method: Method;
  pattern: RegExp;
  auth: boolean;
  upstreamPath: (m: RegExpMatchArray) => string;
  kind?: "profile" | "seller-reviews" | "my-deals" | "review";
  maxBody?: number;
}

const ID = "([A-Za-z0-9-]{1,64})";

const RULES: Rule[] = [
  // Full public user profile from the API (requires sign-in upstream for phone/presence/distance).
  {
    method: "GET",
    pattern: new RegExp(`^users/${ID}$`),
    auth: true,
    kind: "profile",
    upstreamPath: (m) => `/auth/user/${encodeURIComponent(m[1]!)}`,
  },
  {
    method: "GET",
    pattern: new RegExp(`^presence/${ID}$`),
    auth: true,
    upstreamPath: (m) => `/auth/user/${encodeURIComponent(m[1]!)}/presence`,
  },

  // Reviews: public summary and seller review pages; reviewable deals & submit require sign-in.
  {
    method: "GET",
    pattern: new RegExp(`^reviews/summary/${ID}$`),
    auth: false,
    upstreamPath: (m) => `/reviews/summary/${encodeURIComponent(m[1]!)}`,
  },
  {
    method: "GET",
    pattern: new RegExp(`^reviews/seller/${ID}$`),
    auth: false,
    kind: "seller-reviews",
    upstreamPath: (m) => `/reviews/seller/${encodeURIComponent(m[1]!)}`,
  },
  {
    method: "GET",
    pattern: /^reviews\/my-deals$/,
    auth: true,
    kind: "my-deals",
    upstreamPath: () => "/reviews/my-deals",
  },
  {
    method: "POST",
    pattern: /^reviews$/,
    auth: true,
    kind: "review",
    maxBody: 8192,
    // Upstream route is POST /reviews/ (FastAPI trailing slash).
    upstreamPath: () => "/reviews/",
  },
];

function clampInt(raw: string | null, min: number, max: number, fallback: number): number | null {
  if (raw == null || raw === "") return fallback;
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

function cleanString(v: unknown, max: number): string | null {
  return typeof v === "string" && v.trim().length <= max ? v.trim() : null;
}

async function handle(req: NextRequest, path: string[], method: Method): Promise<NextResponse> {
  const rel = path.join("/");
  let rule: Rule | undefined;
  let match: RegExpMatchArray | null = null;
  for (const candidate of RULES) {
    if (candidate.method !== method) continue;
    const m = rel.match(candidate.pattern);
    if (m) {
      rule = candidate;
      match = m;
      break;
    }
  }
  if (!rule || !match) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Not found." } }, { status: 404 });
  }

  if (method !== "GET") {
    const refused = crossSite(req);
    if (refused) return refused;
  }

  let upstreamPath = rule.upstreamPath(match);
  let body: Record<string, unknown> | undefined;
  const url = new URL(req.url);

  if (rule.kind === "profile") {
    const latRaw = url.searchParams.get("lat");
    const lngRaw = url.searchParams.get("lng");
    if (latRaw != null && lngRaw != null) {
      const lat = Number(latRaw);
      const lng = Number(lngRaw);
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        upstreamPath += `?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}`;
      }
    }
  } else if (rule.kind === "seller-reviews") {
    const limit = clampInt(url.searchParams.get("limit"), 1, 50, 10);
    const offset = clampInt(url.searchParams.get("offset"), 0, 100_000, 0);
    if (limit == null || offset == null) {
      return respond(badRequest("INVALID_PAGE", "That reviews page is not valid."), req);
    }
    upstreamPath += `?limit=${limit}&offset=${offset}`;
  } else if (rule.kind === "my-deals") {
    const sellerId = url.searchParams.get("seller_id");
    if (sellerId != null && sellerId !== "") {
      if (!ID_RE.test(sellerId)) {
        return respond(badRequest("INVALID_SELLER", "That seller could not be found."), req);
      }
      upstreamPath += `?seller_id=${encodeURIComponent(sellerId)}`;
    }
  }

  if (method === "POST") {
    body = (await readJson(req, rule.maxBody ?? 8192)) ?? undefined;
    if (!body) {
      return respond(badRequest("INVALID_JSON", "Please check the details and try again."), req);
    }
    if (rule.kind === "review") {
      const dealId = cleanString(body.deal_id, 100);
      const rating = typeof body.rating === "number" && Number.isInteger(body.rating) ? body.rating : null;
      const commentRaw = typeof body.comment === "string" ? body.comment.trim() : "";
      const commentLength = Array.from(commentRaw).length;
      if (!dealId) {
        return respond(badRequest("INVALID_REVIEW", "Please select a deal first."), req);
      }
      if (!rating || rating < 1 || rating > 5) {
        return respond(badRequest("INVALID_RATING", "Please select a star rating before submitting."), req);
      }
      if (commentLength > MAX_REVIEW_COMMENT) {
        return respond(
          badRequest(
            "COMMENT_TOO_LONG",
            `Your comment is ${commentLength} characters. The limit is ${MAX_REVIEW_COMMENT} - please shorten it.`,
          ),
          req,
        );
      }
      body = { deal_id: dealId, rating, comment: commentRaw };
    }
  }

  const result = await callApi(req, upstreamPath, {
    method,
    body,
    auth: rule.auth,
    timeoutMs: 25_000,
  });
  if (rule.kind === "profile" && result.status === 200) {
    // Never pass account-only fields through if upstream ever adds them to an own-profile response.
    const d = (result.data ?? {}) as Record<string, unknown>;
    const safe: Record<string, unknown> = { ...d };
    for (const key of ["email", "access_token", "refresh_token", "password_hash", "is_admin"]) delete safe[key];
    safe.profile_photo = resolveAvatarUrl(d.profile_photo);
    return respond({ ...result, data: safe }, undefined, req);
  }
  return respond(result, undefined, req);
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  return handle(req, path, "GET");
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  return handle(req, path, "POST");
}
