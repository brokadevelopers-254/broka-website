import { NextResponse, type NextRequest } from "next/server";
import { STOREFRONT_PROXY_KEY, STOREFRONT_URL } from "./lib/storefront";

// The storefront's own API (store visits, shares, "load more" products),
// passed on to it like its pages (next.config.ts), plus who the visitor is.
// A plain rewrite would reach the storefront from this site's servers, and
// every web visitor would count as one client against the API's
// per-visitor limits: the store owner's stats would stop at a handful of
// web visitors.

const IPV4 = /^(\d{1,3}\.){3}\d{1,3}$/;
const IPV6 = /^[0-9a-f:.]+$/i;

/** The visitor's address as Vercel saw it (Vercel sets these, overwriting what the visitor sent). */
function visitorAddress(req: NextRequest): string | null {
  for (const raw of [req.headers.get("x-real-ip"), req.headers.get("x-forwarded-for")?.split(",")[0]]) {
    const value = raw?.trim();
    if (value && value.length <= 45 && (IPV4.test(value) || (value.includes(":") && IPV6.test(value)))) {
      return value;
    }
  }
  return null;
}

// ── Remembered sessions ─────────────────────────────────────────────────────
//
// The access cookie lasts 15 minutes; the refresh cookie lasts 30 days and
// slides forward whenever the API rotates it. Server components can only
// READ cookies, so an expired access cookie used to make /store-manage,
// /store-setup, /create-store and /account render as signed-out (and the
// first three redirect to the login page) even though the visitor still had
// a valid 30-day refresh cookie. Middleware runs before the page on every
// navigation, so it renews the access cookie here and hands the fresh cookie
// header to the server component - the visitor stays signed in.

const ACCESS_COOKIE = "broka_at";
const REFRESH_COOKIE = "broka_rt";
const ACCESS_MAX_AGE = 15 * 60;
const REFRESH_MAX_AGE = 30 * 24 * 60 * 60;
const REFRESH_SKEW_SECONDS = 60;
const UPSTREAM_FALLBACK = "https://api.production.broka.co.ke";

function apiBaseUrl(): string {
  return (
    process.env.BROKA_API_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_BASE_URL?.trim() ||
    UPSTREAM_FALLBACK
  ).replace(/\/+$/, "");
}

function tokenExpiry(token: string): number | null {
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const padded = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
    const payload = JSON.parse(atob(padded)) as { exp?: unknown };
    return typeof payload.exp === "number" ? payload.exp : null;
  } catch {
    return null;
  }
}

function accessNeedsRefresh(token: string | undefined, nowSeconds: number): boolean {
  if (!token) return true;
  const exp = tokenExpiry(token);
  // An opaque token (no readable exp) cannot be judged here. Leave it to the
  // page's own API calls, which refresh on a 401; guessing would refresh on
  // every navigation.
  if (exp == null) return false;
  return exp - nowSeconds <= REFRESH_SKEW_SECONDS;
}

function isSecure(req: NextRequest): boolean {
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (proto) return proto === "https";
  return req.nextUrl.protocol === "https:";
}

type RefreshOutcome =
  | { ok: true; accessToken: string; refreshToken: string | null }
  | { ok: false; definitive: boolean };

async function refreshAccess(req: NextRequest, refreshToken: string): Promise<RefreshOutcome> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
    "User-Agent": req.headers.get("user-agent") ?? "BROKA-Website",
  };
  const ip = visitorAddress(req);
  if (ip) headers["X-Forwarded-For"] = ip;
  try {
    const res = await fetch(`${apiBaseUrl()}/auth/token/refresh`, {
      method: "POST",
      headers,
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 401 || res.status === 403) return { ok: false, definitive: true };
    if (!res.ok) return { ok: false, definitive: false };
    const data = (await res.json()) as { access_token?: unknown; refresh_token?: unknown };
    if (typeof data.access_token !== "string" || !data.access_token) {
      return { ok: false, definitive: false };
    }
    return {
      ok: true,
      accessToken: data.access_token,
      refreshToken: typeof data.refresh_token === "string" && data.refresh_token ? data.refresh_token : null,
    };
  } catch {
    // Network error or timeout: never treat that as a sign-out.
    return { ok: false, definitive: false };
  }
}

function updatedCookieHeader(
  current: string | null,
  accessToken: string,
  refreshToken: string | null,
): string {
  const pairs = new Map<string, string>();
  for (const part of (current ?? "").split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) pairs.set(trimmed.slice(0, eq), trimmed.slice(eq + 1));
  }
  pairs.set(ACCESS_COOKIE, accessToken);
  if (refreshToken) pairs.set(REFRESH_COOKIE, refreshToken);
  return Array.from(pairs, ([key, value]) => `${key}=${value}`).join("; ");
}

function setSessionCookie(res: NextResponse, req: NextRequest, name: string, value: string, maxAge: number) {
  res.cookies.set(name, value, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: isSecure(req),
    maxAge,
  });
}

function clearSessionCookie(res: NextResponse, req: NextRequest, name: string) {
  res.cookies.set(name, "", {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: isSecure(req),
    maxAge: 0,
  });
}

async function withRememberedSession(req: NextRequest): Promise<NextResponse> {
  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) return NextResponse.next();

  const accessToken = req.cookies.get(ACCESS_COOKIE)?.value;
  if (!accessNeedsRefresh(accessToken, Math.floor(Date.now() / 1000))) {
    return NextResponse.next();
  }

  const refreshed = await refreshAccess(req, refreshToken);
  if (!refreshed.ok) {
    if (!refreshed.definitive) return NextResponse.next();
    const res = NextResponse.next();
    clearSessionCookie(res, req, ACCESS_COOKIE);
    clearSessionCookie(res, req, REFRESH_COOKIE);
    return res;
  }

  const headers = new Headers(req.headers);
  headers.set("cookie", updatedCookieHeader(req.headers.get("cookie"), refreshed.accessToken, refreshed.refreshToken));
  const res = NextResponse.next({ request: { headers } });
  setSessionCookie(res, req, ACCESS_COOKIE, refreshed.accessToken, ACCESS_MAX_AGE);
  if (refreshed.refreshToken) {
    setSessionCookie(res, req, REFRESH_COOKIE, refreshed.refreshToken, REFRESH_MAX_AGE);
  }
  return res;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Storefront proxy (existing behaviour).
  if (pathname.startsWith("/api/stores")) {
    // No storefront deployed: nothing here answers these, so a 404.
    if (!STOREFRONT_URL) return NextResponse.next();
    const headers = new Headers(req.headers);
    // Only ever this site's word, never the visitor's.
    headers.delete("x-broka-proxy-key");
    headers.delete("x-broka-visitor-ip");
    const address = visitorAddress(req);
    if (STOREFRONT_PROXY_KEY && address) {
      headers.set("x-broka-proxy-key", STOREFRONT_PROXY_KEY);
      headers.set("x-broka-visitor-ip", address);
    }
    const target = new URL(`${STOREFRONT_URL}${req.nextUrl.pathname}${req.nextUrl.search}`);
    return NextResponse.rewrite(target, { request: { headers } });
  }

  // Only page loads refresh the session; API routes already do it in callApi,
  // and prefetches stay quiet so they never race a navigation's refresh.
  if (req.method !== "GET" && req.method !== "HEAD") return NextResponse.next();
  if (req.headers.get("next-router-prefetch") === "1") return NextResponse.next();
  return withRememberedSession(req);
}

export const config = {
  matcher: [
    "/api/stores/:path*",
    "/((?!api/|_next/|favicon.ico|assets/|downloads/|store-assets/|og/|\\.well-known/|.*\\.[a-zA-Z0-9]+$).*)",
  ],
};
