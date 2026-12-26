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
  if (!phone) {
    return respond(badRequest("PHONE_REQUIRED", "Enter the phone number you signed up with"), req);
  }

  const result = await callApi(req, "/auth/password/forgot", {
    method: "POST",
    body: { phone },
    auth: false,
    timeoutMs: 35_000,
  });
  return respond(result, (data) => {
    const d = (data ?? {}) as Record<string, unknown>;
    return {
      ok: true,
      phone: d.phone ?? phone,
      expires_in_seconds: d.expires_in_seconds,
      ...(typeof d.debug_code === "string" && process.env.VERCEL_ENV !== "production"
        ? { debug_code: d.debug_code }
        : {}),
    };
  }, req);
}
