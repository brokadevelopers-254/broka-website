import type { NextRequest } from "next/server";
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

export async function POST(req: NextRequest) {
  const refused = crossSite(req);
  if (refused) return refused;

  const body = await readJson(req);
  const resetToken = typeof body?.reset_token === "string" ? body.reset_token.slice(0, 2048) : "";
  const newPassword = typeof body?.new_password === "string" ? body.new_password.slice(0, 256) : "";
  if (!resetToken || newPassword.length < 6) {
    return respond(badRequest("PASSWORD_SHORT", "Password must be at least 6 characters"), req);
  }

  const result = await callApi(req, "/auth/password/reset", {
    method: "POST",
    body: { reset_token: resetToken, new_password: newPassword },
    auth: false,
  });

  if (
    result.status === 200 &&
    typeof (result.data as { access_token?: unknown })?.access_token === "string"
  ) {
    // End the browser's previous session too if one existed.
    const previousRefresh = req.cookies.get(REFRESH_COOKIE)?.value;
    const tokens = result.data as { access_token: string; refresh_token?: string };
    if (previousRefresh && previousRefresh !== tokens.refresh_token) {
      await callApi(req, "/auth/token/revoke", {
        method: "POST",
        body: { refresh_token: previousRefresh },
        auth: false,
      });
    }
    const user = await fetchUserAfterAuth(req, tokens.access_token, result.data);
    return respond({
      status: 200,
      data: { signed_in: true, user },
      cookies: signedInCookies(result.data as Record<string, unknown>),
    }, req);
  }

  return respond(result, req);
}
