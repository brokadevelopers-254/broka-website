import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { ACCESS_COOKIE } from "@/lib/auth/session";
import { readSessionUserFromAccessToken } from "@/lib/auth/page-user";
import type { SessionUser } from "@/lib/auth/shared";
import { loadListing, LISTING_ID_RE } from "@/lib/listing-detail/load";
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
  const rawBuyer = firstParam(query.buyer_id);
  const buyerId = rawBuyer && LISTING_ID_RE.test(rawBuyer) ? rawBuyer : undefined;

  const listing = listingId ? await loadListing(listingId) : null;
  if (listingId && !listing) notFound();

  const cookieStore = await cookies();
  const sessionUser = await readSessionUserFromAccessToken(cookieStore.get(ACCESS_COOKIE)?.value);

  return (
    <div className="ld-page neg-page" data-testid="negotiate-page">
      {listing ? (
        <NegotiatePageClient
          listing={listing}
          initialUser={sessionUser as SessionUser | null}
          buyerId={buyerId}
        />
      ) : (
        <div className="neg-page-wrap">
          <section className="neg-gate-card" style={{ margin: "64px auto" }}>
            <MessageSquare size={32} aria-hidden="true" />
            <h1>Open a conversation</h1>
            <p>Choose a listing to ask the seller about availability, delivery or your offer.</p>
            <div className="neg-gate-actions">
              <Link href="/browse" className="ld-primary-btn" style={{ textDecoration: "none" }}>
                Browse listings
              </Link>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
