import type { NextRequest } from "next/server";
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
  const code = typeof body?.code === "string" ? body.code.replace(/\s+/g, "").slice(0, 12) : "";
  if (!email || code.length < 4) {
    return respond(badRequest("CODE_REQUIRED", "Enter the code we emailed you"), req);
  }

  const result = await callApi(req, "/auth/email/otp/verify", {
    method: "POST",
    body: { email, code },
    auth: false,
  });
  return respond(result, (data) => {
    const d = (data ?? {}) as Record<string, unknown>;
    return { ok: true, email_verify_token: d.email_verify_token };
  }, req);
}
