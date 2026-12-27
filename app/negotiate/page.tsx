import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { ACCESS_COOKIE } from "@/lib/auth/session";
import { readSessionUserFromAccessToken } from "@/lib/auth/page-user";
import type { SessionUser } from "@/lib/auth/shared";
import { loadListing, LISTING_ID_RE } from "@/lib/listing-detail/load";
import { loadStoreById, STORE_ID_RE } from "@/lib/store-detail/load";
import { NegotiatePageClient } from "@/components/messaging/NegotiatePageClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Chat with seller — BROKA",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#05060d",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstParam(v: string | string[] | undefined): string | null {
  if (Array.isArray(v)) return v[0] ?? null;
  return typeof v === "string" ? v : null;
}

export default async function NegotiatePage({ searchParams }: Props) {
  const query = await searchParams;
  const rawId = firstParam(query.listing) ?? firstParam(query.listing_id) ?? firstParam(query.id);
  const listingId = rawId && LISTING_ID_RE.test(rawId) ? rawId : null;
  const rawStore = firstParam(query.store) ?? firstParam(query.store_id);
  const storeId = rawStore && STORE_ID_RE.test(rawStore) ? rawStore : null;
  const rawBuyer = firstParam(query.buyer_id);
  const buyerId = rawBuyer && LISTING_ID_RE.test(rawBuyer) ? rawBuyer : undefined;

  const [listing, store] = await Promise.all([
    listingId ? loadListing(listingId) : Promise.resolve(null),
    !listingId && storeId ? loadStoreById(storeId) : Promise.resolve(null),
  ]);
  if (listingId && !listing) notFound();
  if (!listingId && storeId && !store) notFound();

  const cookieStore = await cookies();
  const sessionUser = await readSessionUserFromAccessToken(cookieStore.get(ACCESS_COOKIE)?.value);

  return (
    <div className="ld-page neg-page" data-testid="negotiate-page">
      <NegotiatePageClient
        listing={listing}
        store={store}
        initialUser={sessionUser as SessionUser | null}
        buyerId={buyerId}
      />
    </div>
  );
}
