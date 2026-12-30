import { NextResponse } from "next/server";
import { callApi } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const result = await callApi(req, "/pricing/launch-offers", {
    method: "GET",
    auth: false,
    timeoutMs: 12_000,
  });

  return NextResponse.json(result.data ?? {}, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });
}
