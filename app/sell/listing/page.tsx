import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { pageMetadata } from "@/lib/seo";
import {
  ACCESS_COOKIE,
  apiBaseUrl,
  sessionUserFromMe,
} from "@/lib/auth/session";
import { SellWizard } from "@/components/sell/SellWizard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Create a listing · Sell on BROKA",
  description: "Post a listing on BROKA step by step — verified photos, Zeno's help, pricing, cover image and Go live.",
  path: "/sell/listing",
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

export default async function CreateListingPage({
  searchParams,
}: {
  searchParams: Promise<{ store?: string }>;
}) {
  const params = await searchParams;
  const store = await cookies();
  const accessToken = store.get(ACCESS_COOKIE)?.value;
  const initialUser = await readInitialUser(accessToken);

  // Like the app's Sell flow: signing in returns straight to listing creation.
  if (!initialUser) {
    redirect("/account?next=/sell/listing");
  }

  const presetStoreId = typeof params.store === "string" && params.store.trim() ? params.store.trim() : null;

  return (
    <main className="sl-page" aria-label="Create a listing">
      <SellWizard user={initialUser} presetStoreId={presetStoreId} />
    </main>
  );
}
