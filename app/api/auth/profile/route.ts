import type { NextRequest } from "next/server";
import {
  badRequest,
  callApi,
  crossSite,
  readJson,
  respond,
  sessionUserFromMe,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest) {
  const refused = crossSite(req);
  if (refused) return refused;

  const body = await readJson(req, 2_500_000);
  if (!body || (typeof body.nickname !== "string" && typeof body.profile_photo !== "string")) {
    return respond(badRequest("NOTHING_TO_UPDATE", "Nothing to update."), req);
  }
  const payload: Record<string, string> = {};
  if (typeof body.nickname === "string") payload.nickname = body.nickname.trim().slice(0, 80);
  if (typeof body.profile_photo === "string") payload.profile_photo = body.profile_photo;

  const result = await callApi(req, "/auth/profile", {
    method: "PATCH",
    body: payload,
    auth: true,
    timeoutMs: 45_000,
  });
  return respond(result, (data) => {
    const user = sessionUserFromMe(data);
    return { ok: true, user };
  }, req);
}
