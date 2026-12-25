import { NextResponse, type NextRequest } from "next/server";
import {
  REFRESH_COOKIE,
  callApi,
  crossSite,
  sessionUserFromMe,
  signedOutCookies,
  withCookies,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const hasCookie = Boolean(req.cookies.get("broka_at") || req.cookies.get(REFRESH_COOKIE));
  if (!hasCookie) return withCookies(NextResponse.json({ signed_in: false }), [], req);

  const result = await callApi(req, "/auth/me", { method: "GET", auth: true });
  if (result.status === 200) {
    const user = sessionUserFromMe(result.data);
    if (user) {
      return withCookies(NextResponse.json({ signed_in: true, user }), result.cookies, req);
    }
  }
  if (result.status === 401) {
    return withCookies(NextResponse.json({ signed_in: false }), result.cookies, req);
  }
  return withCookies(
    NextResponse.json({
      signed_in: false,
      error: { code: "API_UNREACHABLE", message: "Couldn't check your sign-in just now." },
    }),
    result.cookies,
    req,
  );
}

export async function DELETE(req: NextRequest) {
  const refused = crossSite(req);
  if (refused) return refused;

  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
  if (refreshToken) {
    // Revoke on the API too, so a copied refresh cookie stops working.
    await callApi(req, "/auth/token/revoke", {
      method: "POST",
      body: { refresh_token: refreshToken },
      auth: false,
    });
  }
  return withCookies(NextResponse.json({ signed_in: false }), signedOutCookies, req);
}
