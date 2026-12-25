import { NextResponse } from "next/server";
import { DEFAULT_LEGAL_VERSIONS } from "@/lib/auth/shared";
import { callApi } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const result = await callApi(new Request("http://internal/api/auth/legal"), "/auth/legal/current", {
    method: "GET",
    auth: false,
  });
  const d = (result.data ?? {}) as {
    terms?: { version?: string };
    privacy?: { version?: string };
    age_declaration_version?: string;
  };
  return NextResponse.json(
    {
      terms_version:
        result.status === 200 && d.terms?.version
          ? d.terms.version
          : DEFAULT_LEGAL_VERSIONS.terms_version,
      privacy_version:
        result.status === 200 && d.privacy?.version
          ? d.privacy.version
          : DEFAULT_LEGAL_VERSIONS.privacy_version,
      age_declaration_version: d.age_declaration_version || DEFAULT_LEGAL_VERSIONS.age_declaration_version,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
