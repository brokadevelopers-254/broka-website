// Server-only BROKA session handling for the website.
//
// Tokens (access_token, refresh_token) never reach page JavaScript or
// localStorage: they are held in httpOnly cookies and every call to the BROKA
// API goes through this site's server, following the same security model as
// broka/web/src/lib/session.ts.
//
// - State-changing routes must pass crossSite() (X-Broka-Web: 1 header and a
//   same-origin Sec-Fetch-Site). Cookies are SameSite=Lax besides.
// - An expired access token is renewed once via POST /auth/token/refresh,
//   storing a rotated refresh token when the API sends one.

import { NextResponse, type NextRequest } from "next/server";
import type { SessionUser } from "./shared";

export const ACCESS_COOKIE = "broka_at";
export const REFRESH_COOKIE = "broka_rt";

const ACCESS_MAX_AGE = 15 * 60;
const REFRESH_MAX_AGE = 30 * 24 * 60 * 60;
const COOKIE_PATH = "/";
const DEFAULT_TIMEOUT_MS = 25_000;
const UPSTREAM_FALLBACK = "https://api.production.broka.co.ke";

const IPV4 = /^(\d{1,3}\.){3}\d{1,3}$/;
const IPV6 = /^[0-9a-f:.]+$/i;

export function apiBaseUrl(): string {
  return (
    process.env.BROKA_API_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_BASE_URL?.trim() ||
    UPSTREAM_FALLBACK
  ).replace(/\/+$/, "");
}

export interface CookieChange {
  name: string;
  value: string | null;
  maxAge?: number;
}

export interface ApiResult {
  status: number;
  data: unknown;
  cookies: CookieChange[];
  /** Safe upstream headers to pass back to the browser (e.g. x-error-code). */
  headers?: Record<string, string>;
}

/** Reject state-changing calls not coming from this site's own pages. */
export function crossSite(req: NextRequest): NextResponse | null {
  const site = req.headers.get("sec-fetch-site");
  if (
    req.headers.get("x-broka-web") !== "1" ||
    (site && site !== "same-origin" && site !== "none")
  ) {
    return NextResponse.json(
      { error: { code: "CROSS_SITE", message: "This request must come from the BROKA website." } },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  return null;
}

export async function readJson(
  req: Request,
  limit = 16_384,
): Promise<Record<string, unknown> | null> {
  try {
    const text = await req.text();
    if (text.length > limit) return null;
    const parsed: unknown = text ? JSON.parse(text) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function badRequest(code: string, message: string): ApiResult {
  return { status: 400, data: { detail: { code, message } }, cookies: [] };
}

/** The API's error in one shape the client always understands. */
export function errorBody(status: number, data: unknown): { error: { code: string; message: string; upgrade_to?: string } } {
  const detail = (data as { detail?: unknown } | null)?.detail;
  if (detail && typeof detail === "object" && !Array.isArray(detail)) {
    const d = detail as Record<string, unknown>;
    const msg =
      (typeof d.message === "string" && d.message) ||
      (typeof d.msg === "string" && d.msg) ||
      "Something went wrong. Please try again.";
    return {
      error: {
        code: typeof d.code === "string" ? d.code : `HTTP_${status}`,
        message: msg,
        ...(typeof d.upgrade_to === "string" ? { upgrade_to: d.upgrade_to } : {}),
      },
    };
  }
  if (typeof detail === "string" && detail.trim()) {
    return { error: { code: `HTTP_${status}`, message: detail } };
  }
  if (Array.isArray(detail)) {
    return {
      error: {
        code: "INVALID",
        message: "Some of the details are not valid. Check them and try again.",
      },
    };
  }
  if (status === 429) {
    return {
      error: {
        code: "RATE_LIMITED",
        message: "Too many attempts. Please wait a little while and try again.",
      },
    };
  }
  if (status >= 500) {
    return {
      error: {
        code: `HTTP_${status}`,
        message: "BROKA is having trouble reaching its servers right now. Please try again shortly.",
      },
    };
  }
  return { error: { code: `HTTP_${status}`, message: "BROKA could not do that just now. Try again." } };
}

function visitorIp(req: Request): string | null {
  for (const raw of [req.headers.get("x-real-ip"), req.headers.get("x-forwarded-for")?.split(",")[0]]) {
    const v = raw?.trim();
    if (v && v.length <= 45 && (IPV4.test(v) || (v.includes(":") && IPV6.test(v)))) return v;
  }
  return null;
}

function isRailwayMissingHost(status: number, data: unknown): boolean {
  if (status !== 404 || !data || typeof data !== "object") return false;
  const body = data as Record<string, unknown>;
  return body.status === "error" && body.message === "Application not found";
}

interface SendInit {
  method: string;
  body?: unknown;
  token?: string | null;
  timeoutMs?: number;
  headers?: Record<string, string>;
  /** Read the answer as bytes (a chat document), not JSON. */
  binary?: boolean;
}

interface RawSendResult {
  status: number;
  data: unknown;
  headers?: Record<string, string>;
}

async function sendOnce(
  base: string,
  req: Request,
  path: string,
  init: SendInit,
): Promise<RawSendResult> {
  const isForm = typeof FormData !== "undefined" && init.body instanceof FormData;
  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": req.headers.get("user-agent") ?? "BROKA-Website",
  };
  if (init.body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  for (const [k, v] of Object.entries(init.headers ?? {})) {
    headers[k] = v;
  }

  // Forward the visitor's own address so the API's per-IP rate limits apply
  // to the person, not to this website's servers. Uses the authenticated
  // storefront headers when STOREFRONT_API_KEY is configured, plus a
  // standard X-Forwarded-For chain for deployments that read it.
  const ip = visitorIp(req);
  const storefrontKey = process.env.STOREFRONT_API_KEY?.trim();
  if (ip && storefrontKey) {
    headers["X-Broka-Storefront-Key"] = storefrontKey;
    headers["X-Broka-Client-IP"] = ip;
  }
  if (ip) {
    const prior = req.headers.get("x-forwarded-for");
    headers["X-Forwarded-For"] = prior ? `${ip}, ${prior}` : ip;
  }

  const bodyInit: BodyInit | undefined =
    init.body === undefined
      ? undefined
      : isForm
        ? (init.body as FormData)
        : JSON.stringify(init.body);

  const res = await fetch(`${base}${path}`, {
    method: init.method,
    headers,
    body: bodyInit,
    signal: AbortSignal.timeout(init.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    cache: "no-store",
  });
  const responseHeaders: Record<string, string> = {};
  if (init.binary && res.ok) {
    // A chat document: the bytes themselves, with the type the API pinned.
    for (const name of ["content-type", "content-disposition"]) {
      const value = res.headers.get(name);
      if (value) responseHeaders[name] = value;
    }
    return { status: res.status, data: await res.arrayBuffer(), headers: responseHeaders };
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text || null;
  }
  for (const name of ["x-error-code", "retry-after"]) {
    const value = res.headers.get(name);
    if (value) responseHeaders[name] = value;
  }
  return { status: res.status, data, headers: responseHeaders };
}

async function send(req: Request, path: string, init: SendInit): Promise<RawSendResult> {
  const primary = apiBaseUrl();
  const result = await sendOnce(primary, req, path, init);
  // The old Railway development project can still be set in BROKA_API_URL
  // after the app moved to api.production.broka.co.ke. When Railway answers
  // with its own edge "Application not found" (not an API route 404), retry
  // once against the production service rather than failing every login.
  if (isRailwayMissingHost(result.status, result.data) && primary !== UPSTREAM_FALLBACK) {
    return sendOnce(UPSTREAM_FALLBACK, req, path, init);
  }
  return result;
}

function sessionCookies(access: string, refresh?: string | null): CookieChange[] {
  const out: CookieChange[] = [{ name: ACCESS_COOKIE, value: access, maxAge: ACCESS_MAX_AGE }];
  if (refresh) out.push({ name: REFRESH_COOKIE, value: refresh, maxAge: REFRESH_MAX_AGE });
  return out;
}

export function signedInCookies(tokens: {
  access_token?: unknown;
  refresh_token?: unknown;
}): CookieChange[] {
  return typeof tokens.access_token === "string" && tokens.access_token
    ? sessionCookies(
        tokens.access_token,
        typeof tokens.refresh_token === "string" ? tokens.refresh_token : null,
      )
    : [];
}

export const signedOutCookies: CookieChange[] = [
  { name: ACCESS_COOKIE, value: null },
  { name: REFRESH_COOKIE, value: null },
];

type RefreshResult =
  | { ok: true; accessToken: string; cookies: CookieChange[] }
  | { ok: false; definitive: boolean };

async function refreshSession(req: Request, refreshToken: string): Promise<RefreshResult> {
  try {
    const r = await send(req, "/auth/token/refresh", {
      method: "POST",
      body: { refresh_token: refreshToken },
    });
    // Only a rejected refresh credential (401/403) ends the session. A 5xx
    // or rate limit is the API having a bad moment: keep the cookies so the
    // next request can try again instead of signing the visitor out.
    if (r.status !== 200) {
      return { ok: false, definitive: r.status === 401 || r.status === 403 };
    }
    const d = (r.data ?? {}) as { access_token?: string; refresh_token?: string };
    if (!d.access_token) return { ok: false, definitive: false };
    return {
      ok: true,
      accessToken: d.access_token,
      cookies: sessionCookies(d.access_token, d.refresh_token),
    };
  } catch {
    return { ok: false, definitive: false };
  }
}

/** Call the BROKA API, with or without session authentication. */
export async function callApi(
  req: Request,
  path: string,
  init: {
    method?: string;
    body?: unknown;
    auth?: boolean;
    timeoutMs?: number;
    headers?: Record<string, string>;
    binary?: boolean;
  } = {},
): Promise<ApiResult> {
  const method = init.method ?? "GET";
  const auth = init.auth ?? false;
  const cookies: CookieChange[] = [];
  const cookieHeader = req.headers.get("cookie") ?? "";
  const tokenFromCookie = (name: string) => {
    const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
    return match ? decodeURIComponent(match[1]!) : null;
  };
  let token = auth ? tokenFromCookie(ACCESS_COOKIE) : null;
  const refreshToken = auth ? tokenFromCookie(REFRESH_COOKIE) : null;
  let renewed = false;

  try {
    if (auth && !token && refreshToken) {
      const fresh = await refreshSession(req, refreshToken);
      renewed = true;
      if (!fresh.ok) {
        if (fresh.definitive) {
          return {
            status: 401,
            data: { detail: { code: "SIGNED_OUT", message: "Sign in to continue." } },
            cookies: signedOutCookies,
          };
        }
        return {
          status: 503,
          data: { detail: { code: "API_UNREACHABLE", message: "Couldn't reach BROKA right now. Check your connection and try again." } },
          cookies,
        };
      }
      cookies.push(...fresh.cookies);
      token = fresh.accessToken;
    }
    if (auth && !token) {
      return {
        status: 401,
        data: { detail: { code: "SIGNED_OUT", message: "Sign in to continue." } },
        cookies,
      };
    }

    let result = await send(req, path, {
      method,
      body: init.body,
      token,
      timeoutMs: init.timeoutMs,
      headers: init.headers,
      binary: init.binary,
    });
    if (auth && result.status === 401 && refreshToken && !renewed) {
      const fresh = await refreshSession(req, refreshToken);
      if (!fresh.ok) {
        if (fresh.definitive) return { ...result, cookies: [...cookies, ...signedOutCookies] };
        return {
          status: 503,
          data: { detail: { code: "API_UNREACHABLE", message: "Couldn't reach BROKA right now. Check your connection and try again." } },
          cookies,
        };
      }
      cookies.push(...fresh.cookies);
      result = await send(req, path, {
        method,
        body: init.body,
        token: fresh.accessToken,
        timeoutMs: init.timeoutMs,
        headers: init.headers,
        binary: init.binary,
      });
    }
    if (auth && result.status === 401) {
      return { ...result, cookies: [...cookies, ...signedOutCookies] };
    }
    return { ...result, cookies };
  } catch {
    return {
      status: 503,
      data: {
        detail: {
          code: "API_UNREACHABLE",
          message: "Couldn't reach BROKA right now. Check your connection and try again.",
        },
      },
      cookies,
    };
  }
}

/** Keep `access_token` and `refresh_token` out of any response body. */
export function stripTokens(data: unknown): Record<string, unknown> {
  const d = (data && typeof data === "object" ? { ...(data as Record<string, unknown>) } : {}) as Record<string, unknown>;
  delete d.access_token;
  delete d.refresh_token;
  return d;
}

/** Mirrors BrokaImage.networkUrl / inlineBytes for avatar rendering. */
export function resolveAvatarUrl(source: unknown): string | null {
  if (typeof source !== "string") return null;
  const s = source.trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith("/media/")) return `${apiBaseUrl()}${s}`;
  if (s.startsWith("data:image/")) return s;
  // Bare base64 (a JPEG starts "/9j/", so only treat non-path strings as base64).
  if (!s.includes(":") && !s.includes(".") && s.length > 100) {
    return `data:image/jpeg;base64,${s}`;
  }
  return null;
}

export function sessionUserFromMe(data: unknown): SessionUser | null {
  const u = (data ?? {}) as Record<string, unknown>;
  if (typeof u.id !== "string" || !u.id) return null;
  return {
    id: u.id,
    name: typeof u.name === "string" ? u.name : "",
    nickname: typeof u.nickname === "string" ? u.nickname : null,
    phone: typeof u.phone === "string" ? u.phone : null,
    email: typeof u.email === "string" ? u.email : null,
    phone_verified: u.phone_verified === true,
    email_verified: u.email_verified === true,
    account_type: typeof u.account_type === "string" ? u.account_type : "buyer",
    seller_tier: typeof u.seller_tier === "string" ? u.seller_tier : null,
    is_guest: u.is_guest === true,
    is_verified: u.is_verified === true,
    business_display_name: typeof u.business_display_name === "string" ? u.business_display_name : null,
    business_name: typeof u.business_name === "string" ? u.business_name : null,
    business_category: typeof u.business_category === "string" ? u.business_category : null,
    business_location: typeof u.business_location === "string" ? u.business_location : null,
    business_description: typeof u.business_description === "string" ? u.business_description : null,
    profile_photo: typeof u.profile_photo === "string" ? u.profile_photo : null,
    avatar_url: resolveAvatarUrl(u.profile_photo),
    created_at: typeof u.created_at === "string" ? u.created_at : null,
    trust_score: typeof u.trust_score === "number" ? u.trust_score : undefined,
    completed_deals: typeof u.completed_deals === "number" ? u.completed_deals : undefined,
  };
}

export function sessionUserFromAuthResponse(
  data: unknown,
  fallback: { phone?: string; name?: string } = {},
): SessionUser {
  const d = (data ?? {}) as Record<string, unknown>;
  return {
    id: typeof d.user_id === "string" ? d.user_id : typeof d.id === "string" ? d.id : "",
    name: typeof d.name === "string" ? d.name : fallback.name ?? "",
    nickname: typeof d.nickname === "string" ? d.nickname : null,
    phone: typeof d.phone === "string" ? d.phone : fallback.phone ?? null,
    email: null,
    phone_verified: d.phone_verified === true,
    email_verified: false,
    account_type: typeof d.account_type === "string" ? d.account_type : "buyer",
    seller_tier: typeof d.seller_tier === "string" ? d.seller_tier : null,
    profile_photo: typeof d.profile_photo === "string" ? d.profile_photo : null,
    avatar_url: resolveAvatarUrl(d.profile_photo),
  };
}

/**
 * Secure cookies on HTTPS requests (Vercel / reverse proxy x-forwarded-proto)
 * and in production by default, while still allowing plain-HTTP localhost
 * sessions when running a local production build (`next start`).
 */
export function cookieSecure(req?: Request): boolean {
  if (req) {
    const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
    if (proto) return proto === "https";
    try {
      const urlProto = new URL(req.url).protocol;
      if (urlProto === "http:" || urlProto === "https:") return urlProto === "https:";
    } catch {
      // fall back to NODE_ENV default
    }
  }
  return process.env.NODE_ENV === "production";
}

export function withCookies(
  res: NextResponse,
  changes: CookieChange[],
  req?: Request,
): NextResponse {
  const secure = cookieSecure(req);
  for (const c of changes) {
    if (c.value === null) {
      res.cookies.set(c.name, "", {
        path: COOKIE_PATH,
        httpOnly: true,
        sameSite: "lax",
        secure,
        maxAge: 0,
      });
    } else {
      res.cookies.set(c.name, c.value, {
        path: COOKIE_PATH,
        httpOnly: true,
        sameSite: "lax",
        secure,
        maxAge: c.maxAge,
      });
    }
  }
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export function respond(
  result: ApiResult,
  shapeOrReq?: ((data: unknown) => unknown) | Request,
  maybeReq?: Request,
): NextResponse {
  const shape = typeof shapeOrReq === "function" ? shapeOrReq : undefined;
  const req =
    maybeReq ?? (shape ? undefined : (shapeOrReq as Request | undefined));
  const ok = result.status >= 200 && result.status < 300;
  const body = ok
    ? shape
      ? shape(result.data)
      : result.data ?? {}
    : errorBody(result.status, result.data);
  const res = NextResponse.json(body, { status: result.status });
  for (const [key, value] of Object.entries(result.headers ?? {})) {
    if (key === "x-error-code" || key === "retry-after") res.headers.set(key, value);
  }
  return withCookies(res, result.cookies, req);
}

/**
 * Fetch the canonical `/auth/me` profile with the access token just issued by
 * login / register / reset. Falls back to the token response's own fields if
 * `/auth/me` is briefly unreachable, so a fresh sign-in never loses its session.
 */
export async function fetchUserAfterAuth(
  req: Request,
  accessToken: string,
  fallbackData: unknown,
  fallbackExtra: { phone?: string; name?: string } = {},
): Promise<SessionUser> {
  try {
    const me = await send(req, "/auth/me", { method: "GET", token: accessToken });
    if (me.status === 200) {
      const parsed = sessionUserFromMe(me.data);
      if (parsed) return parsed;
    }
  } catch {
    // fall through to fallback
  }
  return sessionUserFromAuthResponse(fallbackData, fallbackExtra);
}
