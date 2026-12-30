import { type NextRequest } from "next/server";
import { callApi, respond, ACCESS_COOKIE, REFRESH_COOKIE } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** Public live counts for visitors, personalised eligibility for signed-in users. */
export async function GET(req: NextRequest) {
  const hasSession = Boolean(req.cookies.get(ACCESS_COOKIE)?.value || req.cookies.get(REFRESH_COOKIE)?.value);
  const result = await callApi(req, "/pricing/launch-offers", { auth: hasSession });
  // Never downgrade a broken/expired session into a public offer: that could
  // advertise a second free slot to someone who already used theirs.
  return respond(result, req);
}
