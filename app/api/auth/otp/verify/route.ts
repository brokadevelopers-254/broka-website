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
  const phone = typeof body?.phone === "string" ? body.phone.trim().slice(0, 32) : "";
  const code = typeof body?.code === "string" ? body.code.replace(/\s+/g, "").slice(0, 12) : "";
  if (!phone || code.length < 4) {
    return respond(badRequest("CODE_REQUIRED", "Enter the code we texted you"), req);
  }

  const result = await callApi(req, "/auth/otp/verify", {
    method: "POST",
    body: { phone, code },
    auth: false,
  });
  return respond(result, (data) => {
    const d = (data ?? {}) as Record<string, unknown>;
    return { ok: true, phone_verify_token: d.phone_verify_token };
  }, req);
}
