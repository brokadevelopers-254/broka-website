import { NextResponse, type NextRequest } from "next/server";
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
  const phone = typeof body?.phone === "string" ? body.phone.trim().slice(0, 32) : "";
  const password = typeof body?.password === "string" ? body.password.slice(0, 256) : "";
  if (!phone || !password) {
    return respond(badRequest("MISSING_CREDENTIALS", "Enter your phone number and password."), req);
  }

  // Signing in as a new account ends any session this browser already held.
  const previousRefresh = req.cookies.get(REFRESH_COOKIE)?.value;
  if (previousRefresh) {
    await callApi(req, "/auth/token/revoke", {
      method: "POST",
      body: { refresh_token: previousRefresh },
      auth: false,
    });
  }

  const result = await callApi(req, "/auth/login", {
    method: "POST",
    body: { phone, password },
    auth: false,
  });

  if (result.status === 200 && typeof (result.data as { access_token?: unknown })?.access_token === "string") {
    const tokens = result.data as { access_token: string };
    const user = await fetchUserAfterAuth(req, tokens.access_token, result.data, { phone });
    return respond(
      {
        status: 200,
        data: { signed_in: true, user },
        cookies: signedInCookies(result.data as Record<string, unknown>),
      },
      req,
    );
  }

  return respond(result, req);
}

// Never cached by a shared CDN.
export async function GET() {
  return NextResponse.json({ error: { code: "METHOD_NOT_ALLOWED", message: "Use POST." } }, { status: 405 });
}
