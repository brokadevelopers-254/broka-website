import { NextResponse, type NextRequest } from "next/server";
import {
  badRequest,
  callApi,
  crossSite,
  readJson,
  respond,
} from "@/lib/auth/session";
import { FEEDBACK_CATEGORY_KEYS, FEEDBACK_SEVERITIES } from "@/lib/listing-detail/logic";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Method = "GET" | "POST" | "DELETE";

interface Rule {
  method: Method;
  pattern: RegExp;
  auth: boolean;
  upstreamPath: (m: RegExpMatchArray) => string;
  maxBody?: number;
  timeoutMs?: number;
  kind?: "profile" | "history" | "feedback" | "message";
}

const ID = "([A-Za-z0-9-]{1,64})";

const RULES: Rule[] = [
  // Listing read (public, fresh so views / stock / sold-out are current).
  { method: "GET", pattern: new RegExp(`^listings/${ID}$`), auth: false, upstreamPath: (m) => `/listings/${encodeURIComponent(m[1]!)}` },

  // Likes, saves and engagement.
  { method: "GET", pattern: new RegExp(`^listings/${ID}/engagement$`), auth: true, upstreamPath: (m) => `/listings/${encodeURIComponent(m[1]!)}/engagement` },
  { method: "POST", pattern: new RegExp(`^listings/${ID}/like$`), auth: true, upstreamPath: (m) => `/listings/${encodeURIComponent(m[1]!)}/like` },
  { method: "DELETE", pattern: new RegExp(`^listings/${ID}/like$`), auth: true, upstreamPath: (m) => `/listings/${encodeURIComponent(m[1]!)}/like` },
  { method: "POST", pattern: new RegExp(`^listings/${ID}/save$`), auth: true, upstreamPath: (m) => `/listings/${encodeURIComponent(m[1]!)}/save` },
  { method: "DELETE", pattern: new RegExp(`^listings/${ID}/save$`), auth: true, upstreamPath: (m) => `/listings/${encodeURIComponent(m[1]!)}/save` },
  { method: "POST", pattern: new RegExp(`^listings/${ID}/sold-out$`), auth: true, upstreamPath: (m) => `/listings/${encodeURIComponent(m[1]!)}/sold-out` },
  { method: "DELETE", pattern: new RegExp(`^listings/${ID}/sold-out$`), auth: true, upstreamPath: (m) => `/listings/${encodeURIComponent(m[1]!)}/sold-out` },

  // Seller public profile (upstream requires sign-in) and problem reports.
  { method: "GET", pattern: new RegExp(`^auth/user/${ID}$`), auth: true, kind: "profile", upstreamPath: (m) => `/auth/user/${encodeURIComponent(m[1]!)}` },
  { method: "POST", pattern: /^feedback$/, auth: true, kind: "feedback", maxBody: 32_768, upstreamPath: () => "/feedback" },

  // Negotiation thread opened from Start Negotiation / Contact Seller.
  { method: "GET", pattern: new RegExp(`^negotiate/${ID}/history$`), auth: true, kind: "history", timeoutMs: 40_000, upstreamPath: (m) => `/negotiate/${encodeURIComponent(m[1]!)}/history` },
  { method: "POST", pattern: /^negotiate\/message$/, auth: true, kind: "message", maxBody: 16_384, timeoutMs: 90_000, upstreamPath: () => "/negotiate/message" },
];

function cleanOptId(v: unknown): string | null | undefined {
  if (v == null || v === "") return null;
  return typeof v === "string" && /^[A-Za-z0-9-]{1,64}$/.test(v) ? v : undefined;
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
  } else if (rule.kind === "history") {
    const buyerId = url.searchParams.get("buyer_id");
    if (buyerId && /^[A-Za-z0-9-]{1,64}$/.test(buyerId)) {
      upstreamPath += `?buyer_id=${encodeURIComponent(buyerId)}`;
    }
  }

  if (method === "POST") {
    body = (await readJson(req, rule.maxBody ?? 16_384)) as Record<string, unknown> | null ?? undefined;
    if (!body) {
      return respond(badRequest("INVALID_JSON", "Please check the details and try again."), req);
    }

    if (rule.kind === "feedback") {
      const kind = body.kind === "feedback" ? "feedback" : body.kind === "complaint" ? "complaint" : null;
      const category = typeof body.category === "string" && FEEDBACK_CATEGORY_KEYS.has(body.category) ? body.category : null;
      const severity =
        typeof body.severity === "string" && (FEEDBACK_SEVERITIES as readonly string[]).includes(body.severity)
          ? body.severity
          : null;
      const subject = typeof body.subject === "string" ? body.subject.trim() : "";
      const text = typeof body.body === "string" ? body.body.trim() : "";
      const relatedListingId = cleanOptId(body.related_listing_id);
      const relatedUserId = cleanOptId(body.related_user_id);
      if (!kind || !category || !severity || relatedListingId === undefined || relatedUserId === undefined) {
        return respond(badRequest("INVALID_FEEDBACK", "Choose a valid category and urgency."), req);
      }
      if (!subject || subject.length > 160 || !text || text.length > 5000) {
        return respond(badRequest("INVALID_FEEDBACK_BODY", "Add a subject and a few details first."), req);
      }
      body = {
        kind,
        category,
        severity,
        subject,
        body: text,
        related_listing_id: relatedListingId,
        related_user_id: relatedUserId,
      };
    } else if (rule.kind === "message") {
      const listingId = typeof body.listing_id === "string" ? body.listing_id : "";
      const senderRole = body.sender_role === "buyer" || body.sender_role === "seller" ? body.sender_role : null;
      const senderId = typeof body.sender_id === "string" ? body.sender_id : "";
      const content = typeof body.content === "string" ? body.content.trim() : "";
      if (!/^[A-Za-z0-9-]{1,64}$/.test(listingId) || !senderRole || !/^[A-Za-z0-9-]{1,64}$/.test(senderId)) {
        return respond(badRequest("INVALID_MESSAGE", "This conversation could not be opened."), req);
      }
      if (!content || content.length > 4000) {
        return respond(badRequest("INVALID_MESSAGE_TEXT", "Write a message to send."), req);
      }
      const clean: Record<string, unknown> = {
        listing_id: listingId,
        sender_role: senderRole,
        sender_id: senderId,
        content,
        language: "en",
      };
      if (typeof body.buyer_name === "string" && body.buyer_name.trim()) clean.buyer_name = body.buyer_name.trim().slice(0, 120);
      if (typeof body.seller_name === "string" && body.seller_name.trim()) clean.seller_name = body.seller_name.trim().slice(0, 160);
      if (typeof body.client_msg_id === "string" && /^[A-Za-z0-9-]{8,64}$/.test(body.client_msg_id)) {
        clean.client_msg_id = body.client_msg_id;
      }
      body = clean;
    }
  }

  const result = await callApi(req, upstreamPath, {
    method,
    body,
    auth: rule.auth,
    timeoutMs: rule.timeoutMs ?? 25_000,
  });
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

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  return handle(req, path, "DELETE");
}
