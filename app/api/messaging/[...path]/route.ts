import { NextResponse, type NextRequest } from "next/server";
import { badRequest, callApi, crossSite, readJson, respond } from "@/lib/auth/session";
import { conversationsFromInbox } from "@/lib/messaging/conversations";
import { ID_RE, isClientId, threadFromDirect } from "@/lib/messaging/messages";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// The website's messaging, notifications and store-workspace proxy.
//
// Browser JavaScript never calls the FastAPI upstream directly: every call
// goes through this allowlisted route, which forwards the session's httpOnly
// cookies and renews them when needed (lib/auth/session.ts callApi). The
// allowlist mirrors the web storefront's /api/stores/* routes (broka/web):
//
//   GET    conversations?user=            the buyer's inbox (GET /negotiate/inbox/{user})
//   GET    summary                        badge counts (GET /notifications/summary)
//   GET    preferences                    notification choices (GET /notifications/preferences)
//   POST   preferences                    change a choice (PATCH /notifications/preferences)
//   GET    updates                        order updates feed (GET /orders/notifications)
//   POST   updates/read                   mark updates read (POST /orders/notifications/read)
//   GET    push/config                    public VAPID key (GET /notifications/web-push/config)
//   POST   push/subscription              this browser turns notifications on
//   DELETE push/subscription              this browser turns notifications off
//   POST   push/sync                      "this browser holds this endpoint" - is it mine?
//   POST   push/turn-off                  every browser of the account, off
//   POST   push/receipt                   service worker showed / tapped one
//   GET    seller/conversations?store=    the owner's store conversations
//   GET    seller/thread?store=&buyer=&product=
//   POST   seller/reply                   the owner answers a customer
//   POST   seller/read                    the owner has read up to a message
//
// Strict method+path allowlists: anything else returns 404. State-changing
// calls require X-Broka-Web + same-origin (crossSite), body size limits are
// enforced, and only known fields are forwarded.

type Method = "GET" | "POST" | "DELETE";

const PREF_NAMES = [
  "order_sms",
  "message_reminder_sms",
  "browser_push",
  "marketing_sms",
  "marketing_email",
  "announcement_email",
] as const;
const PREF_SOURCES = new Set(["settings", "checkout", "messages"]);
const PUSH_KEY = /^[A-Za-z0-9_-]{8,200}$/;
const RECEIPT_TOKEN = /^[A-Za-z0-9_-]{8,64}$/;
const RECEIPT_EVENTS = new Set(["shown", "shown_generic", "clicked"]);

function cleanId(value: unknown): string | null {
  return typeof value === "string" && ID_RE.test(value) ? value : null;
}

function endpoint(value: unknown): string | null {
  return typeof value === "string" && value.startsWith("https://") && value.length <= 2048 ? value : null;
}

const invalid = (code: string, message: string) => respond(badRequest(code, message));

async function handle(req: NextRequest, path: string[], method: Method): Promise<NextResponse> {
  const rel = path.join("/");
  const url = new URL(req.url);

  // ── Reads ────────────────────────────────────────────────────────────────
  if (method === "GET") {
    if (rel === "conversations") {
      const user = cleanId(url.searchParams.get("user"));
      if (!user) return invalid("INVALID_USER", "Sign in again to see your messages.");
      const result = await callApi(req, `/negotiate/inbox/${encodeURIComponent(user)}`, { auth: true });
      return respond(result, conversationsFromInbox, req);
    }
    if (rel === "summary") {
      return respond(await callApi(req, "/notifications/summary", { auth: true }), undefined, req);
    }
    if (rel === "preferences") {
      return respond(await callApi(req, "/notifications/preferences", { auth: true }), undefined, req);
    }
    if (rel === "updates") {
      const offsetRaw = url.searchParams.get("offset");
      const offset = offsetRaw && /^\d{1,6}$/.test(offsetRaw) ? Math.min(100_000, Number(offsetRaw)) : 0;
      const q = new URLSearchParams({ limit: "30", offset: String(offset) });
      if (url.searchParams.get("unread") === "1") q.set("unread_only", "true");
      return respond(await callApi(req, `/orders/notifications?${q}`, { auth: true }), undefined, req);
    }
    if (rel === "push/config") {
      const result = await callApi(req, "/notifications/web-push/config", { auth: false });
      return respond(
        result,
        (data) => {
          const d = (data ?? {}) as Record<string, unknown>;
          const key =
            typeof d.public_key === "string" && /^[A-Za-z0-9_-]{40,120}$/.test(d.public_key) ? d.public_key : null;
          return { enabled: d.enabled === true && key !== null, public_key: key };
        },
        req,
      );
    }
    if (rel === "seller/conversations") {
      const store = cleanId(url.searchParams.get("store"));
      if (!store) return invalid("INVALID_STORE", "Which store?");
      return respond(
        await callApi(req, `/stores/${encodeURIComponent(store)}/conversations`, { auth: true }),
        undefined,
        req,
      );
    }
    if (rel === "seller/thread") {
      const store = cleanId(url.searchParams.get("store"));
      const buyer = cleanId(url.searchParams.get("buyer"));
      const rawProduct = url.searchParams.get("product");
      const product = rawProduct ? cleanId(rawProduct) : null;
      if (!store || !buyer || (rawProduct && !product)) {
        return invalid("NOT_FOUND", "That conversation could not be opened.");
      }
      const q = new URLSearchParams({ buyer_id: buyer });
      const upstream = product
        ? `/negotiate/${encodeURIComponent(product)}/history?${q}`
        : `/negotiate/store/${encodeURIComponent(store)}/history?${q}`;
      const result = await callApi(req, upstream, { auth: true, timeoutMs: 40_000 });
      return respond(result, (data) => threadFromDirect(data, "seller"), req);
    }
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Not found." } }, { status: 404 });
  }

  // Every write must come from this site's own pages.
  const refused = crossSite(req);
  if (refused) return refused;

  // ── Deletes ──────────────────────────────────────────────────────────────
  if (method === "DELETE") {
    if (rel === "push/subscription") {
      const body = await readJson(req, 4096);
      const urlToRemove = endpoint(body?.endpoint);
      if (!urlToRemove) return invalid("INVALID", "This browser’s notification details couldn’t be read.");
      return respond(
        await callApi(req, "/notifications/web-push/unsubscribe", {
          method: "POST",
          body: { endpoint: urlToRemove },
          auth: true,
        }),
        undefined,
        req,
      );
    }
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Not found." } }, { status: 404 });
  }

  // ── Posts ────────────────────────────────────────────────────────────────
  if (rel === "preferences") {
    const body = (await readJson(req, 4096)) ?? {};
    const changes: Record<string, unknown> = {};
    for (const name of PREF_NAMES) if (typeof body[name] === "boolean") changes[name] = body[name];
    const source = typeof body.source === "string" && PREF_SOURCES.has(body.source) ? body.source : "settings";
    return respond(
      await callApi(req, "/notifications/preferences", {
        method: "PATCH",
        body: { ...changes, source },
        auth: true,
      }),
      undefined,
      req,
    );
  }

  if (rel === "updates/read") {
    const body = (await readJson(req, 8192)) ?? {};
    const ids = Array.isArray(body.ids)
      ? body.ids
          .map((v) => cleanId(v))
          .filter((v): v is string => Boolean(v))
          .slice(0, 100)
      : undefined;
    const orderId = body.order_id ? cleanId(body.order_id) : null;
    return respond(
      await callApi(req, "/orders/notifications/read", {
        method: "POST",
        body: {
          ...(ids?.length ? { ids } : {}),
          ...(orderId ? { order_id: orderId } : {}),
          all: body.all === true,
        },
        auth: true,
      }),
      undefined,
      req,
    );
  }

  if (rel === "push/subscription") {
    const body = await readJson(req, 6144);
    const keys = (body?.keys ?? {}) as Record<string, unknown>;
    const urlToAdd = endpoint(body?.endpoint);
    if (
      !urlToAdd ||
      typeof keys.p256dh !== "string" ||
      !PUSH_KEY.test(keys.p256dh) ||
      typeof keys.auth !== "string" ||
      !PUSH_KEY.test(keys.auth)
    ) {
      return invalid("INVALID", "This browser’s notification details couldn’t be read.");
    }
    return respond(
      await callApi(req, "/notifications/web-push/subscriptions", {
        method: "POST",
        body: {
          endpoint: urlToAdd,
          keys: { p256dh: keys.p256dh, auth: keys.auth },
          previous_endpoint: endpoint(body?.previous_endpoint) ?? undefined,
          restore: body?.restore === true,
        },
        auth: true,
      }),
      undefined,
      req,
    );
  }

  if (rel === "push/sync") {
    const body = await readJson(req, 4096);
    const urlToCheck = endpoint(body?.endpoint);
    if (!urlToCheck) return invalid("INVALID", "Nothing to check.");
    const result = await callApi(req, "/notifications/web-push/sync", {
      method: "POST",
      body: { endpoint: urlToCheck },
      auth: true,
    });
    return respond(
      result,
      (data) => {
        const d = (data ?? {}) as Record<string, unknown>;
        return { bound: d.bound === true, cleared: d.cleared === true };
      },
      req,
    );
  }

  if (rel === "push/turn-off") {
    return respond(
      await callApi(req, "/notifications/web-push/turn-off", { method: "POST", body: {}, auth: true }),
      undefined,
      req,
    );
  }

  if (rel === "push/receipt") {
    const body = await readJson(req, 1024);
    const d = body?.d;
    const t = body?.t;
    const e = body?.e;
    if (
      typeof d !== "string" ||
      !RECEIPT_TOKEN.test(d) ||
      typeof t !== "string" ||
      !RECEIPT_TOKEN.test(t) ||
      typeof e !== "string" ||
      !RECEIPT_EVENTS.has(e)
    ) {
      return invalid("INVALID", "Not a receipt.");
    }
    return respond(
      await callApi(req, "/notifications/web-push/receipt", {
        method: "POST",
        body: { d, t, e },
        auth: false,
      }),
      undefined,
      req,
    );
  }

  if (rel === "seller/reply") {
    const body = await readJson(req, 8192);
    const store = cleanId(body?.store);
    const buyer = cleanId(body?.buyer);
    const me = cleanId(body?.me);
    const rawProduct = body?.product;
    const product = rawProduct ? cleanId(rawProduct) : null;
    const content = typeof body?.content === "string" ? body.content.trim() : "";
    if (
      !store ||
      !buyer ||
      !me ||
      (rawProduct && !product) ||
      content.length < 1 ||
      content.length > 2000
    ) {
      return invalid("INVALID", "Write your reply first.");
    }
    const clientId = isClientId(body?.client_msg_id) ? body.client_msg_id : undefined;
    return respond(
      await callApi(req, "/negotiate/direct-message", {
        method: "POST",
        body: {
          ...(product ? { listing_id: product } : { store_id: store }),
          sender_role: "seller",
          sender_id: me,
          buyer_id: buyer,
          content,
          ...(clientId ? { client_msg_id: clientId } : {}),
        },
        auth: true,
      }),
      undefined,
      req,
    );
  }

  if (rel === "seller/read") {
    const body = (await readJson(req, 4096)) ?? {};
    const store = cleanId(body.store);
    const buyer = cleanId(body.buyer);
    const rawProduct = body.product;
    const product = rawProduct ? cleanId(rawProduct) : null;
    const upTo = cleanId(body.up_to_message_id);
    if (!store || !buyer || (rawProduct && !product) || !upTo) {
      return invalid("INVALID", "Nothing to mark read.");
    }
    const upstream = product
      ? `/negotiate/${encodeURIComponent(product)}/mark-read`
      : `/negotiate/store/${encodeURIComponent(store)}/mark-read`;
    return respond(
      await callApi(req, upstream, {
        method: "POST",
        body: { buyer_id: buyer, up_to_message_id: upTo },
        auth: true,
      }),
      () => ({ read: true }),
      req,
    );
  }

  return NextResponse.json({ error: { code: "NOT_FOUND", message: "Not found." } }, { status: 404 });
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
