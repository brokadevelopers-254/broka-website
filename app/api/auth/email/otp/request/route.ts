import type { NextRequest } from "next/server";
import { EMAIL_RE } from "@/lib/auth/shared";
import {
  badRequest,
  callApi,
  crossSite,
  readJson,
  respond,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const refused = crossSite(req);
  if (refused) return refused;

  const body = await readJson(req);
  const email = typeof body?.email === "string" ? body.email.trim().slice(0, 200) : "";
  if (!EMAIL_RE.test(email)) {
    return respond(badRequest("EMAIL_INVALID", "Please enter a valid email address"), req);
  }

  const result = await callApi(req, "/auth/email/otp/request", {
    method: "POST",
    body: { email },
    auth: false,
    timeoutMs: 35_000,
  });
  return respond(result, (data) => {
    const d = (data ?? {}) as Record<string, unknown>;
    return {
      ok: true,
      expires_in_seconds: d.expires_in_seconds,
      ...(typeof d.debug_code === "string" && process.env.VERCEL_ENV !== "production"
        ? { debug_code: d.debug_code }
        : {}),
    };
  }, req);
}
