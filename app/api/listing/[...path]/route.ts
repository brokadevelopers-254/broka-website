import { NextResponse, type NextRequest } from "next/server";
import {
  badRequest,
  callApi,
  crossSite,
  readJson,
  respond,
} from "@/lib/auth/session";
import { FEEDBACK_CATEGORY_KEYS, FEEDBACK_SEVERITIES } from "@/lib/listing-detail/logic";
import {
  ID_RE,
  MAX_MESSAGE_LENGTH,
  MIN_MESSAGE_LENGTH,
  isClientId,
  threadFromDirect,
} from "@/lib/messaging/messages";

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
  kind?: "profile" | "history" | "read-status" | "mark-read" | "enquiry" | "direct-message" | "feedback" | "presence" | "seller-listings";
}

const ID = "([A-Za-z0-9-]{1,64})";

const RULES: Rule[] = [
  // Seller's public active listings for the standalone profile page.
  {
    method: "GET",
    pattern: new RegExp(`^listings-by-seller/${ID}$`),
    auth: false,
    kind: "seller-listings",
    upstreamPath: (m) => `/listings/?seller_id=${encodeURIComponent(m[1]!)}&limit=40&lean=true`,
  },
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

  // Seller public profile, presence and problem reports.
  { method: "GET", pattern: new RegExp(`^auth/user/${ID}$`), auth: true, kind: "profile", upstreamPath: (m) => `/auth/user/${encodeURIComponent(m[1]!)}` },
  { method: "GET", pattern: new RegExp(`^auth/user/${ID}/presence$`), auth: true, kind: "presence", upstreamPath: (m) => `/auth/user/${encodeURIComponent(m[1]!)}/presence` },
  { method: "POST", pattern: /^feedback$/, auth: true, kind: "feedback", maxBody: 32_768, upstreamPath: () => "/feedback" },

  // Direct buyer-seller chat (web storefront model, no Zeno broker):
  // history is shaped on this server so broker / via_ai rows never reach the browser.
  // Store-general threads (no listing) use the API's /negotiate/store/{id} routes.
  { method: "GET", pattern: new RegExp(`^negotiate/store/${ID}/history$`), auth: true, kind: "history", timeoutMs: 40_000, upstreamPath: (m) => `/negotiate/store/${encodeURIComponent(m[1]!)}/history` },
  { method: "GET", pattern: new RegExp(`^negotiate/store/${ID}/read-status$`), auth: true, kind: "read-status", timeoutMs: 25_000, upstreamPath: (m) => `/negotiate/store/${encodeURIComponent(m[1]!)}/read-status` },
  { method: "POST", pattern: new RegExp(`^negotiate/store/${ID}/mark-read$`), auth: true, kind: "mark-read", maxBody: 4096, timeoutMs: 25_000, upstreamPath: (m) => `/negotiate/store/${encodeURIComponent(m[1]!)}/mark-read` },
  { method: "GET", pattern: new RegExp(`^negotiate/${ID}/history$`), auth: true, kind: "history", timeoutMs: 40_000, upstreamPath: (m) => `/negotiate/${encodeURIComponent(m[1]!)}/history` },
  { method: "GET", pattern: new RegExp(`^negotiate/${ID}/read-status$`), auth: true, kind: "read-status", timeoutMs: 25_000, upstreamPath: (m) => `/negotiate/${encodeURIComponent(m[1]!)}/read-status` },
  { method: "POST", pattern: new RegExp(`^negotiate/${ID}/mark-read$`), auth: true, kind: "mark-read", maxBody: 4096, timeoutMs: 25_000, upstreamPath: (m) => `/negotiate/${encodeURIComponent(m[1]!)}/mark-read` },
  { method: "POST", pattern: new RegExp(`^stores/${ID}/enquiries$`), auth: true, kind: "enquiry", maxBody: 8192, timeoutMs: 30_000, upstreamPath: (m) => `/stores/${encodeURIComponent(m[1]!)}/enquiries` },
  { method: "POST", pattern: /^negotiate\/direct-message$/, auth: true, kind: "direct-message", maxBody: 8192, timeoutMs: 30_000, upstreamPath: () => "/negotiate/direct-message" },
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
  } else if (rule.kind === "history" || rule.kind === "read-status") {
    const buyerId = url.searchParams.get("buyer_id");
    if (buyerId) {
      if (!ID_RE.test(buyerId)) {
        return respond(badRequest("INVALID_BUYER", "That conversation could not be opened."), req);
      }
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
    } else if (rule.kind === "mark-read") {
      const upTo = typeof body.up_to_message_id === "string" ? body.up_to_message_id : "";
      const buyerId = cleanOptId(body.buyer_id);
      if (!ID_RE.test(upTo) || buyerId === undefined) {
        return respond(badRequest("INVALID_READ", "Nothing to mark read."), req);
      }
      body = { up_to_message_id: upTo, ...(buyerId ? { buyer_id: buyerId } : {}) };
    } else if (rule.kind === "enquiry") {
      const rawContent = typeof body.content === "string" ? body.content.trim() : "";
      const listingId = cleanOptId(body.listing_id);
      const clientId = body.client_msg_id === undefined ? undefined : isClientId(body.client_msg_id) ? body.client_msg_id : undefined;
      const cpLength = Array.from(rawContent).length;
      if (
        !rawContent ||
        cpLength < MIN_MESSAGE_LENGTH ||
        cpLength > MAX_MESSAGE_LENGTH ||
        listingId === undefined
      ) {
        return respond(badRequest("ENQUIRY_EMPTY", `Write a message between ${MIN_MESSAGE_LENGTH} and ${MAX_MESSAGE_LENGTH} characters first.`), req);
      }
      if (body.listing_id && !listingId) {
        return respond(badRequest("INVALID_MESSAGE", "That product is not available for messaging."), req);
      }
      body = {
        content: rawContent,
        ...(listingId ? { listing_id: listingId } : {}),
        ...(clientId ? { client_msg_id: clientId } : {}),
      };
    } else if (rule.kind === "direct-message") {
      const listingId = cleanOptId(body.listing_id);
      const storeId = cleanOptId(body.store_id);
      const senderRole = body.sender_role === "buyer" || body.sender_role === "seller" ? body.sender_role : null;
      const senderId = typeof body.sender_id === "string" ? body.sender_id : "";
      const content = typeof body.content === "string" ? body.content.trim() : "";
      const buyerId = cleanOptId(body.buyer_id);
      const clientId = body.client_msg_id === undefined ? undefined : isClientId(body.client_msg_id) ? body.client_msg_id : undefined;
      if (
        !senderRole ||
        !ID_RE.test(senderId) ||
        buyerId === undefined ||
        listingId === undefined ||
        storeId === undefined ||
        (!listingId && !storeId) ||
        (listingId && storeId)
      ) {
        return respond(badRequest("INVALID_MESSAGE", "This conversation could not be opened."), req);
      }
      const cpLength = Array.from(content).length;
      if (!content || cpLength < MIN_MESSAGE_LENGTH || cpLength > MAX_MESSAGE_LENGTH) {
        return respond(badRequest("INVALID_MESSAGE_TEXT", `Write a message between ${MIN_MESSAGE_LENGTH} and ${MAX_MESSAGE_LENGTH} characters to send.`), req);
      }
      body = {
        ...(listingId ? { listing_id: listingId } : { store_id: storeId }),
        sender_role: senderRole,
        sender_id: senderId,
        content,
        ...(buyerId ? { buyer_id: buyerId } : {}),
        ...(clientId ? { client_msg_id: clientId } : {}),
      };
    }
  }

  const result = await callApi(req, upstreamPath, {
    method,
    body,
    auth: rule.auth,
    timeoutMs: rule.timeoutMs ?? 25_000,
  });
  if (rule.kind === "history") {
    return respond(result, (data) => threadFromDirect(data), req);
  }
  if (rule.kind === "seller-listings" && result.status === 200) {
    return respond(result, (data) => {
      const rows = Array.isArray(data) ? data : ((data as { items?: unknown })?.items ?? []);
      return { items: Array.isArray(rows) ? rows.slice(0, 40) : [] };
    }, req);
  }
  if (rule.kind === "read-status" && result.status === 200) {
    return respond(result, (data) => {
      const d = (data ?? {}) as Record<string, unknown>;
      return {
        buyer_last_read: typeof d.buyer_last_read === "string" ? d.buyer_last_read : null,
        seller_last_read: typeof d.seller_last_read === "string" ? d.seller_last_read : null,
      };
    }, req);
  }
  if (rule.kind === "presence" && result.status === 200) {
    return respond(result, (data) => {
      const d = (data ?? {}) as Record<string, unknown>;
      return {
        is_online: d.is_online === true,
        last_seen: typeof d.last_seen === "string" ? d.last_seen : null,
        last_seen_label: typeof d.last_seen_label === "string" ? d.last_seen_label : null,
      };
    }, req);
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

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  return handle(req, path, "DELETE");
}
