import type { Metadata } from "next";
import { cookies } from "next/headers";
import { pageMetadata } from "@/lib/seo";
import { safeNextPath } from "@/lib/auth/shared";
import {
  ACCESS_COOKIE,
  apiBaseUrl,
  sessionUserFromMe,
} from "@/lib/auth/session";
import { AccountExperience } from "@/components/auth/AccountExperience";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Sign in or create your BROKA account",
  description:
    "Sign in to your BROKA account or create one with your phone number, OTP verification, selfie and preferred name — the same account as the BROKA app.",
  path: "/account",
  noIndex: true,
});

async function readInitialUser(accessToken: string | undefined) {
  if (!accessToken) return null;
  try {
    const res = await fetch(`${apiBaseUrl()}/auth/me`, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    return sessionUserFromMe(await res.json());
  } catch {
    return null;
  }
}

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; next?: string; phone?: string }>;
}) {
  const params = await searchParams;
  const store = await cookies();
  const accessToken = store.get(ACCESS_COOKIE)?.value;
  const initialUser = await readInitialUser(accessToken);

  const modeParam = params.mode?.toLowerCase();
  const initialMode: "login" | "register" =
    modeParam === "register" || modeParam === "signup" ? "register" : "login";
  const nextPath = safeNextPath(params.next);
  const initialPhone = typeof params.phone === "string" ? params.phone : undefined;

  return (
    <AccountExperience
      initialUser={initialUser}
      initialMode={initialMode}
      nextPath={nextPath}
      initialPhone={initialPhone}
    />
  );
}
