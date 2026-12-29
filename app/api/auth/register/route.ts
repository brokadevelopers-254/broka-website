import type { NextRequest } from "next/server";
import {
  DEFAULT_LEGAL_VERSIONS,
  EMAIL_RE,
  type AccountType,
  type SellerTier,
} from "@/lib/auth/shared";
import {
  REFRESH_COOKIE,
  badRequest,
  callApi,
  crossSite,
  fetchUserAfterAuth,
  readJson,
  respond,
  signedInCookies,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

function cleanStr(v: unknown, max = 200): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined;
}

export async function POST(req: NextRequest) {
  const refused = crossSite(req);
  if (refused) return refused;

  // Generous limit for an inline base64 JPEG selfie (~100-300 KB).
  const body = await readJson(req, 2_500_000);
  if (!body) return respond(badRequest("INVALID_BODY", "Invalid request body."), req);

  const name = cleanStr(body.name, 120);
  const password = typeof body.password === "string" ? body.password : "";
  const phone = cleanStr(body.phone, 32);
  const phoneVerifyToken = cleanStr(body.phone_verify_token, 2048);
  const legal = (body.legal_acceptance ?? {}) as Record<string, unknown>;

  if (!name) return respond(badRequest("NAME_REQUIRED", "Please enter your official name."), req);
  if (password.length < 6) {
    return respond(badRequest("PASSWORD_SHORT", "Password must be at least 6 characters"), req);
  }
  if (!phone && !phoneVerifyToken) {
    return respond(badRequest("PHONE_REQUIRED", "Enter your phone number."), req);
  }
  if (
    legal.age_confirmed !== true ||
    legal.terms_accepted !== true ||
    legal.privacy_acknowledged !== true
  ) {
    return respond(badRequest("LEGAL_REQUIRED", "Confirm all three declarations to create your account."), req);
  }

  const accountType: AccountType = body.account_type === "buyer_seller" ? "buyer_seller" : "buyer";
  const sellerTier: SellerTier = body.seller_tier === "long_term" ? "long_term" : "short_term";
  const isLongTerm = accountType === "buyer_seller" && sellerTier === "long_term";

  const email = cleanStr(body.email, 200);
  const emailVerifyToken = cleanStr(body.email_verify_token, 2048);
  if (!emailVerifyToken && email && !EMAIL_RE.test(email)) {
    return respond(badRequest("EMAIL_INVALID", "Please enter a valid email address"), req);
  }

  const profilePhoto = cleanStr(body.profile_photo, 2_200_000);
  if (
    profilePhoto &&
    !profilePhoto.startsWith("data:image/") &&
    (profilePhoto.includes(":") || profilePhoto.length < 100)
  ) {
    return respond(badRequest("PHOTO_INVALID", "Take your selfie again and try once more."), req);
  }

  // Always submit the document revisions the live server currently requires.
  const legalRes = await callApi(req, "/auth/legal/current", { method: "GET", auth: false });
  const legalData = (legalRes.data ?? {}) as {
    terms?: { version?: string };
    privacy?: { version?: string };
  };
  const termsVersion =
    legalRes.status === 200 && legalData.terms?.version
      ? legalData.terms.version
      : DEFAULT_LEGAL_VERSIONS.terms_version;
  const privacyVersion =
    legalRes.status === 200 && legalData.privacy?.version
      ? legalData.privacy.version
      : DEFAULT_LEGAL_VERSIONS.privacy_version;

  const lat = typeof body.lat === "number" && Number.isFinite(body.lat) ? body.lat : -1.286389;
  const lng = typeof body.lng === "number" && Number.isFinite(body.lng) ? body.lng : 36.817223;

  const payload: Record<string, unknown> = {
    name,
    password,
    lat,
    lng,
    account_type: accountType,
    legal_acceptance: {
      age_confirmed: true,
      terms_accepted: true,
      privacy_acknowledged: true,
      terms_version: termsVersion,
      privacy_version: privacyVersion,
    },
  };
  if (phoneVerifyToken) payload.phone_verify_token = phoneVerifyToken;
  if (phone) payload.phone = phone;
  const nickname = cleanStr(body.nickname, 80);
  if (nickname) payload.nickname = nickname;
  if (emailVerifyToken) {
    payload.email_verify_token = emailVerifyToken;
  } else if (email) {
    payload.email = email;
  }
  if (profilePhoto) payload.profile_photo = profilePhoto;
  if (accountType === "buyer_seller") {
    payload.seller_tier = sellerTier;
    if (isLongTerm) {
      const bn = cleanStr(body.business_name, 120);
      // Several categories arrive comma-separated ("Electronics, Wholesale").
      const bc = cleanStr(body.business_category, 240);
      const bl = cleanStr(body.business_location, 120);
      const bd = cleanStr(body.business_description, 1000);
      if (bn) payload.business_name = bn;
      if (bc) payload.business_category = bc;
      if (bl) payload.business_location = bl;
      if (bd) payload.business_description = bd;
    }
  }

  const previousRefresh = req.cookies.get(REFRESH_COOKIE)?.value;
  if (previousRefresh) {
    await callApi(req, "/auth/token/revoke", {
      method: "POST",
      body: { refresh_token: previousRefresh },
      auth: false,
    });
  }

  const result = await callApi(req, "/auth/register", {
    method: "POST",
    body: payload,
    auth: false,
    timeoutMs: 45_000,
  });

  if (
    (result.status === 201 || result.status === 200) &&
    typeof (result.data as { access_token?: unknown })?.access_token === "string"
  ) {
    const tokens = result.data as { access_token: string };
    const user = await fetchUserAfterAuth(req, tokens.access_token, result.data, { phone, name });
    return respond({
      status: result.status,
      data: { signed_in: true, user },
      cookies: signedInCookies(result.data as Record<string, unknown>),
    }, req);
  }

  return respond(result, req);
}
