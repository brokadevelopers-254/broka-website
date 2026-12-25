// Deterministic mock of the BROKA FastAPI backend for auth end-to-end tests
// and screenshot capture. Implements the contract of
// backend/api/domains/auth/router.py + refresh_router.py + service.py.
//
// Run directly: `node tests/mock-broka-api.mjs` (listens on 127.0.0.1:4011,
// or process.env.MOCK_API_PORT).

import http from "node:http";
import crypto from "node:crypto";

const PORT = Number(process.env.MOCK_API_PORT || 4011);
const HOST = process.env.MOCK_API_HOST || "127.0.0.1";
const OTP_CODE = "123456";
const TERMS_VERSION = "2026-12-21";
const PRIVACY_VERSION = "unpublished";
const LEGAL_KEYS = [
  "age_confirmed",
  "privacy_acknowledged",
  "privacy_version",
  "terms_accepted",
  "terms_version",
];

function seedState() {
  return {
    users: new Map(),
    phoneIndex: new Map(),
    emailIndex: new Map(),
    otps: new Map(), // "sms:<phone>" | "email:<email>" -> code
    resetTokens: new Map(), // token -> { userId, passwordHash }
    phoneVerifyTokens: new Map(), // token -> phone
    emailVerifyTokens: new Map(), // token -> email
    accessTokens: new Map(), // token -> { userId, expiresAt }
    refreshTokens: new Map(), // token -> { userId, revoked, rotateNext }
    media: new Map(), // path -> Buffer
    registrations: [], // captured /auth/register payloads for assertions
    revokedRefreshTokens: [],
  };
}

let state = seedState();

function normPhone(p) {
  let s = String(p || "").trim().replace(/\s+/g, "");
  if (s.startsWith("0") && s.length === 10) s = "+254" + s.slice(1);
  else if (s && !s.startsWith("+")) s = "+" + s;
  return s;
}

function normEmail(e) {
  const s = String(e || "").trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s) ? s : "";
}

function bizDisplayName(name, category, location) {
  return [name, category, location]
    .map((p) => (p || "").trim())
    .filter(Boolean)
    .join(" · ");
}

function publicUser(u) {
  return {
    id: u.id,
    name: u.name,
    nickname: u.nickname ?? null,
    email: u.email ?? null,
    email_verified: Boolean(u.email_verified),
    phone: u.phone,
    phone_verified: Boolean(u.phone_verified),
    account_type: u.account_type || "buyer",
    seller_tier: u.seller_tier ?? null,
    is_guest: false,
    is_verified: Boolean(u.is_verified),
    business_display_name: u.business_display_name ?? null,
    business_name: u.business_name ?? null,
    business_category: u.business_category ?? null,
    business_location: u.business_location ?? null,
    business_description: u.business_description ?? null,
    profile_photo: u.profile_photo ?? null,
    created_at: u.created_at,
    trust_score: 50,
    completed_deals: 0,
  };
}

function issueTokens(userId) {
  const access = "at_" + crypto.randomBytes(24).toString("hex");
  const refresh = "rt_" + crypto.randomBytes(32).toString("hex");
  state.accessTokens.set(access, { userId, expiresAt: Date.now() + 15 * 60 * 1000 });
  state.refreshTokens.set(refresh, { userId, revoked: false, rotateNext: false });
  return { access_token: access, refresh_token: refresh, token_type: "bearer", expires_in: 900 };
}

function authResponse(u, extra = {}) {
  return {
    ...issueTokens(u.id),
    user_id: u.id,
    name: u.name,
    nickname: u.nickname ?? null,
    phone: u.phone,
    phone_verified: Boolean(u.phone_verified),
    account_type: u.account_type || "buyer",
    profile_photo: u.profile_photo ?? null,
    lat: -1.286389,
    lng: 36.817223,
    ...extra,
  };
}

function bearerUser(req) {
  const h = req.headers.authorization || "";
  if (!h.startsWith("Bearer ")) return null;
  const entry = state.accessTokens.get(h.slice(7));
  if (!entry || entry.expiresAt < Date.now()) return null;
  return state.users.get(entry.userId) || null;
}

function saveProfilePhoto(u, photo) {
  if (!photo || typeof photo !== "string") return;
  if (photo.startsWith("data:image/")) {
    const comma = photo.indexOf(",");
    if (comma === -1) return;
    const buf = Buffer.from(photo.slice(comma + 1), "base64");
    const path = `/media/avatar-${u.id}.jpg`;
    state.media.set(path, buf);
    u.profile_photo = path;
  } else if (!photo.includes(":") && photo.length > 100) {
    const buf = Buffer.from(photo, "base64");
    const path = `/media/avatar-${u.id}.jpg`;
    state.media.set(path, buf);
    u.profile_photo = path;
  }
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 5_000_000) throw new Error("body too large");
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function json(res, status, body, headers = {}) {
  const payload = body === undefined ? "" : JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    ...headers,
  });
  res.end(payload);
}

function makeUser(fields) {
  const id = crypto.randomUUID();
  const email = fields.email ? normEmail(fields.email) : null;
  const bName = fields.account_type === "buyer_seller" && fields.seller_tier === "long_term" ? (fields.business_name || "").trim() : "";
  const bCat = fields.account_type === "buyer_seller" && fields.seller_tier === "long_term" ? (fields.business_category || "").trim() : "";
  const bLoc = fields.account_type === "buyer_seller" && fields.seller_tier === "long_term" ? (fields.business_location || "").trim() : "";
  const completeBiz = Boolean(bName && bCat && bLoc);
  const user = {
    id,
    password_hash: `hash:${fields.password}`,
    name: fields.name,
    nickname: fields.nickname ?? null,
    email: email || null,
    email_verified: Boolean(fields.email_verified),
    phone: fields.phone,
    phone_verified: Boolean(fields.phone_verified),
    account_type: fields.account_type || "buyer",
    seller_tier: fields.account_type === "buyer_seller" ? fields.seller_tier || "short_term" : null,
    is_guest: false,
    is_verified: Boolean(fields.phone_verified),
    business_name: completeBiz ? bName : null,
    business_category: completeBiz ? bCat : null,
    business_location: completeBiz ? bLoc : null,
    business_description: completeBiz ? (fields.business_description || "").trim() || null : null,
    business_display_name: completeBiz ? bizDisplayName(bName, bCat, bLoc) : null,
    profile_photo: null,
    created_at: new Date().toISOString(),
  };
  saveProfilePhoto(user, fields.profile_photo);
  state.users.set(id, user);
  state.phoneIndex.set(user.phone, id);
  if (user.email) state.emailIndex.set(user.email, id);
  return user;
}

// Seed one long-standing account for login/conflict tests.
makeUser({
  name: "Amina Wanjiku",
  nickname: "Amina",
  password: "Secret123",
  phone: "+254700000001",
  phone_verified: true,
  email: "amina@example.com",
  email_verified: true,
  account_type: "buyer",
});
// Seed a second account dedicated to password-reset tests so the first stays stable.
makeUser({
  name: "Brian Otieno",
  password: "OldPass123",
  phone: "+254700000099",
  phone_verified: true,
  account_type: "buyer_seller",
  seller_tier: "short_term",
});

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || `${HOST}:${PORT}`}`);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = req.method || "GET";

  if (method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
    });
    return res.end();
  }

  try {
    // ── Test-only control endpoints ──────────────────────────────────────
    if (path === "/__test/state" && method === "GET") {
      return json(res, 200, {
        users: [...state.users.values()].map(publicUser),
        registrations: state.registrations,
        revokedRefreshTokens: state.revokedRefreshTokens,
      });
    }
    if (path === "/__test/expire-access" && method === "POST") {
      const body = await readBody(req);
      const phone = normPhone(body?.phone);
      const id = state.phoneIndex.get(phone);
      for (const entry of state.accessTokens.values()) {
        if (entry.userId === id) entry.expiresAt = 0;
      }
      return json(res, 200, { ok: true });
    }
    if (path === "/__test/rotate-next-refresh" && method === "POST") {
      const body = await readBody(req);
      const phone = normPhone(body?.phone);
      const id = state.phoneIndex.get(phone);
      for (const entry of state.refreshTokens.values()) {
        if (entry.userId === id && !entry.revoked) entry.rotateNext = true;
      }
      return json(res, 200, { ok: true });
    }

    // ── Media ────────────────────────────────────────────────────────────
    if (method === "GET" && state.media.has(path)) {
      res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "no-store" });
      return res.end(state.media.get(path));
    }

    // ── Public / non-auth API stubs ──────────────────────────────────────
    if (method === "GET" && (path === "/listings" || path === "/listings/")) {
      return json(res, 200, { items: [], total: 0, listings: [] });
    }
    if (method === "GET" && path === "/health") {
      return json(res, 200, { status: "ok" });
    }

    // ── Auth legal & OTP ─────────────────────────────────────────────────
    if (path === "/auth/legal/current" && method === "GET") {
      return json(res, 200, {
        terms: { version: TERMS_VERSION },
        privacy: { version: PRIVACY_VERSION },
        age_declaration_version: "1",
      });
    }

    if (path === "/auth/otp/request" && method === "POST") {
      const body = await readBody(req);
      const phone = normPhone(body?.phone);
      const existingId = state.phoneIndex.get(phone);
      if (existingId) {
        return json(res, 409, { detail: "This phone number is already registered" });
      }
      state.otps.set(`sms:${phone}`, OTP_CODE);
      return json(res, 200, { ok: true, phone, expires_in_seconds: 300, debug_code: OTP_CODE });
    }

    if (path === "/auth/otp/verify" && method === "POST") {
      const body = await readBody(req);
      const phone = normPhone(body?.phone);
      const code = String(body?.code || "");
      if (!state.otps.has(`sms:${phone}`) || state.otps.get(`sms:${phone}`) !== code) {
        return json(res, 400, { detail: "That code is incorrect or has expired." });
      }
      state.otps.delete(`sms:${phone}`);
      const token = "pvt_" + crypto.randomBytes(24).toString("hex");
      state.phoneVerifyTokens.set(token, phone);
      return json(res, 200, { ok: true, phone: phone, phone_verify_token: token });
    }

    if (path === "/auth/email/otp/request" && method === "POST") {
      const body = await readBody(req);
      const email = normEmail(body?.email);
      if (!email) return json(res, 422, { detail: "Enter a valid email address" });
      if (state.emailIndex.has(email)) {
        return json(res, 409, { detail: "This email is already registered" });
      }
      state.otps.set(`email:${email}`, OTP_CODE);
      return json(res, 200, { ok: true, expires_in_seconds: 300, debug_code: OTP_CODE });
    }

    if (path === "/auth/email/otp/verify" && method === "POST") {
      const body = await readBody(req);
      const email = normEmail(body?.email);
      const code = String(body?.code || "");
      if (!email || state.otps.get(`email:${email}`) !== code) {
        return json(res, 400, { detail: "That code is incorrect or has expired." });
      }
      state.otps.delete(`email:${email}`);
      const token = "evt_" + crypto.randomBytes(24).toString("hex");
      state.emailVerifyTokens.set(token, email);
      return json(res, 200, { ok: true, email, email_verify_token: token });
    }

    // ── Register & Login ─────────────────────────────────────────────────
    if (path === "/auth/register" && method === "POST") {
      const body = await readBody(req);
      if (!body) return json(res, 422, { detail: "Invalid JSON body" });
      state.registrations.push(body);

      const legal = body.legal_acceptance;
      if (!legal || typeof legal !== "object" || Array.isArray(legal)) {
        return json(res, 422, { detail: "legal_acceptance is required" });
      }
      const keys = Object.keys(legal).sort();
      if (JSON.stringify(keys) !== JSON.stringify(LEGAL_KEYS)) {
        return json(res, 422, { detail: "Extra or missing fields in legal_acceptance" });
      }
      if (legal.age_confirmed !== true || legal.terms_accepted !== true || legal.privacy_acknowledged !== true) {
        return json(res, 422, { detail: "All three declarations must be confirmed." });
      }
      if (legal.terms_version !== TERMS_VERSION || legal.privacy_version !== PRIVACY_VERSION) {
        return json(res, 422, { detail: "These documents are out of date. Please review the current Terms and Privacy Policy." });
      }

      if (typeof body.name !== "string" || body.name.trim().length < 2) {
        return json(res, 422, { detail: "Please enter your official name" });
      }
      if (typeof body.password !== "string" || body.password.length < 6) {
        return json(res, 422, { detail: "Use at least 6 characters for your password" });
      }
      if (typeof body.lat !== "number" || typeof body.lng !== "number") {
        return json(res, 422, { detail: "Location is required" });
      }

      let phone = "";
      let phoneVerified = false;
      if (body.phone_verify_token) {
        const decoded = state.phoneVerifyTokens.get(body.phone_verify_token);
        if (!decoded) {
          return json(res, 400, { detail: "Phone verification expired or invalid. Please verify your number again." });
        }
        phone = decoded;
        phoneVerified = true;
      } else if (typeof body.phone === "string" && body.phone.trim()) {
        phone = normPhone(body.phone);
      } else {
        return json(res, 400, { detail: "Enter a phone number, or verify it with an SMS code." });
      }

      if (state.phoneIndex.has(phone)) {
        return json(res, 409, { detail: "This phone number is already registered" });
      }

      let email = "";
      let emailVerified = false;
      if (body.email_verify_token) {
        const decodedEmail = state.emailVerifyTokens.get(body.email_verify_token);
        if (!decodedEmail) {
          return json(res, 400, { detail: "Email verification expired or invalid. Please verify your email again." });
        }
        email = decodedEmail;
        emailVerified = true;
      } else if (typeof body.email === "string" && body.email.trim()) {
        email = normEmail(body.email);
        if (!email) return json(res, 422, { detail: "Enter a valid email address" });
      }
      if (email && state.emailIndex.has(email)) {
        return json(res, 409, { detail: "This email is already registered" });
      }

      if (
        body.profile_photo &&
        typeof body.profile_photo === "string" &&
        !body.profile_photo.startsWith("data:image/") &&
        (body.profile_photo.includes(":") || body.profile_photo.length < 100)
      ) {
        return json(res, 400, { detail: "Profile photo must be an uploaded image, not a link." });
      }

      const accountType = body.account_type === "buyer_seller" ? "buyer_seller" : "buyer";
      const sellerTier = accountType === "buyer_seller"
        ? (body.seller_tier === "long_term" ? "long_term" : "short_term")
        : null;

      const user = makeUser({
        name: body.name.trim(),
        nickname: typeof body.nickname === "string" ? body.nickname.trim() || null : null,
        password: body.password,
        phone,
        phone_verified: phoneVerified,
        email: email || null,
        email_verified: emailVerified,
        account_type: accountType,
        seller_tier: sellerTier,
        business_name: body.business_name,
        business_category: body.business_category,
        business_location: body.business_location,
        business_description: body.business_description,
        profile_photo: body.profile_photo,
      });

      return json(res, 201, authResponse(user, { seller_tier: user.seller_tier }));
    }

    if (path === "/auth/login" && method === "POST") {
      const body = await readBody(req);
      const phone = normPhone(body?.phone);
      const id = state.phoneIndex.get(phone);
      const user = id ? state.users.get(id) : null;
      if (!user || user.password_hash !== `hash:${body?.password || ""}`) {
        return json(res, 401, { detail: "Invalid phone number or password" });
      }
      return json(res, 200, authResponse(user, { seller_tier: user.seller_tier }));
    }

    // ── Tokens ───────────────────────────────────────────────────────────
    if (path === "/auth/token/refresh" && method === "POST") {
      const body = await readBody(req);
      const token = String(body?.refresh_token || "");
      const entry = state.refreshTokens.get(token);
      if (!entry || entry.revoked) {
        return json(res, 401, { detail: { code: "INVALID_REFRESH_TOKEN", message: "Invalid or expired refresh token" } });
      }
      const tokens = issueTokens(entry.userId);
      let rotated = null;
      if (entry.rotateNext) {
        // Simulates the 7-day rotation path: old token revoked, new refresh returned.
        entry.revoked = true;
        entry.rotateNext = false;
        rotated = tokens.refresh_token;
      } else {
        // Standard non-rotating refresh keeps the presented refresh token.
        delete tokens.refresh_token;
      }
      if (rotated) tokens.refresh_token = rotated;
      return json(res, 200, tokens);
    }

    if (path === "/auth/token/revoke" && method === "POST") {
      const body = await readBody(req);
      const token = String(body?.refresh_token || "");
      const entry = state.refreshTokens.get(token);
      if (entry) entry.revoked = true;
      state.revokedRefreshTokens.push(token);
      return json(res, 200, { ok: true });
    }

    // ── Me / Profile ─────────────────────────────────────────────────────
    if (path === "/auth/me" && method === "GET") {
      const user = bearerUser(req);
      if (!user) return json(res, 401, { detail: "Not authenticated" });
      return json(res, 200, publicUser(user));
    }

    if (path === "/auth/profile" && method === "PATCH") {
      const user = bearerUser(req);
      if (!user) return json(res, 401, { detail: "Not authenticated" });
      const body = await readBody(req);
      if (typeof body?.nickname === "string") user.nickname = body.nickname.trim() || null;
      if (typeof body?.profile_photo === "string") saveProfilePhoto(user, body.profile_photo);
      return json(res, 200, publicUser(user));
    }

    // ── Password reset ───────────────────────────────────────────────────
    if (path === "/auth/password/forgot" && method === "POST") {
      const body = await readBody(req);
      const phone = normPhone(body?.phone);
      const id = state.phoneIndex.get(phone);
      if (!id) return json(res, 404, { detail: "No BROKA account uses this number." });
      state.otps.set(`sms:${phone}`, OTP_CODE);
      return json(res, 200, { ok: true, phone, expires_in_seconds: 300, debug_code: OTP_CODE });
    }

    if (path === "/auth/password/forgot/verify" && method === "POST") {
      const body = await readBody(req);
      const phone = normPhone(body?.phone);
      const code = String(body?.code || "");
      const id = state.phoneIndex.get(phone);
      const user = id ? state.users.get(id) : null;
      if (!user || state.otps.get(`sms:${phone}`) !== code) {
        return json(res, 400, { detail: "That code is incorrect or has expired." });
      }
      state.otps.delete(`sms:${phone}`);
      const token = "rst_" + crypto.randomBytes(24).toString("hex");
      state.resetTokens.set(token, { userId: user.id, passwordHash: user.password_hash });
      return json(res, 200, { ok: true, reset_token: token });
    }

    if (path === "/auth/password/reset" && method === "POST") {
      const body = await readBody(req);
      const token = String(body?.reset_token || "");
      const newPassword = String(body?.new_password || "");
      const claims = state.resetTokens.get(token);
      const user = claims ? state.users.get(claims.userId) : null;
      if (!user || claims.passwordHash !== user.password_hash) {
        return json(res, 400, { detail: "This reset was already used. Request a new code if you need to." });
      }
      if (newPassword.length < 6) {
        return json(res, 422, { detail: "Use at least 6 characters for your password" });
      }
      user.password_hash = `hash:${newPassword}`;
      user.phone_verified = true;
      user.is_guest = false;
      // Password change revokes every other session's refresh tokens.
      for (const entry of state.refreshTokens.values()) {
        if (entry.userId === user.id) entry.revoked = true;
      }
      state.resetTokens.delete(token);
      return json(res, 200, authResponse(user, { seller_tier: user.seller_tier }));
    }

    return json(res, 404, { detail: `Mock route not found: ${method} ${path}` });
  } catch (err) {
    return json(res, 500, { detail: err instanceof Error ? err.message : "Mock error" });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Mock BROKA API listening on http://${HOST}:${PORT}`);
});
