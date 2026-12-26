"use client";

import Link from "next/link";
import { MessageSquare } from "lucide-react";
import { useRouter } from "next/navigation";
import { useSessionUser } from "@/lib/auth/use-session-user";
import type { SessionUser } from "@/lib/auth/shared";
import { categoryVisual } from "@/lib/categories";
import { formattedPrice, photoSources, priceLabel } from "@/lib/listing-detail/logic";
import type { DetailListing } from "@/lib/listing-detail/types";
import { MessagingThread } from "./MessagingThread";

export function NegotiatePageClient({
  listing,
  initialUser,
  buyerId,
}: {
  listing: DetailListing;
  initialUser: SessionUser | null;
  buyerId?: string;
}) {
  const router = useRouter();
  const { ready, user } = useSessionUser(initialUser);
  const nextTarget = `/negotiate?listing=${encodeURIComponent(listing.id)}`;
  const isOwner = Boolean(user && listing.seller_id && user.id === listing.seller_id);
  const me = isOwner ? "seller" : "buyer";

  const otherName = isOwner
    ? "Buyer"
    : listing.store_name || listing.seller_name || "Seller";
  const otherAvatar = listing.seller_profile_photo || listing.seller_avatar_url || null;

  return (
    <div className="neg-page-wrap">
      {!ready ? (
        <div className="neg-chat-frame" style={{ display: "grid", placeItems: "center" }} aria-busy="true">
          <div className="ld-spinner" role="status" aria-label="Checking your session" />
        </div>
      ) : !user ? (
        <section className="neg-gate-card" data-testid="negotiate-signin-gate">
          <MessageSquare size={32} aria-hidden="true" />
          <h1>Message {listing.store_name || listing.seller_name || "the seller"}</h1>
          <p>
            Sign in to ask about <strong>{listing.name}</strong>. Your conversation appears here and in the BROKA app.
          </p>
          <div className="neg-gate-actions">
            <Link href={`/account?next=${encodeURIComponent(nextTarget)}`} className="ld-primary-btn" style={{ textDecoration: "none" }}>
              Sign in to message
            </Link>
            <Link href={`/listings/${encodeURIComponent(listing.id)}`} className="ld-outline-btn" style={{ textDecoration: "none" }}>
              Back to listing
            </Link>
          </div>
        </section>
      ) : isOwner && !buyerId ? (
        <section className="neg-gate-card" data-testid="negotiate-owner-note">
          <MessageSquare size={32} aria-hidden="true" />
          <h1>This is your listing</h1>
          <p>Open a specific buyer&apos;s conversation from your inbox to reply to them about this listing.</p>
          <div className="neg-gate-actions">
            <Link href={`/listings/${encodeURIComponent(listing.id)}`} className="ld-outline-btn" style={{ textDecoration: "none" }}>
              Back to listing
            </Link>
          </div>
        </section>
      ) : (
        <div className="neg-chat-frame">
          <MessagingThread
            listingId={listing.id}
            storeId={me === "buyer" ? listing.store_id : null}
            otherName={otherName}
            otherAvatar={otherAvatar}
            sellerId={listing.seller_id}
            verified={listing.seller_verified}
            product={{
              id: listing.id,
              name: listing.name,
              image: photoSources(listing)[0]?.src ?? null,
              emoji: categoryVisual(listing.category).emoji,
              priceLabel: priceLabel(formattedPrice(listing), listing.price_unit),
              href: `/listings/${encodeURIComponent(listing.id)}`,
            }}
            backHref={`/listings/${encodeURIComponent(listing.id)}`}
            user={{ id: user.id, name: user.nickname || user.name || "You" }}
            me={me}
            asPageHeading
            buyerId={isOwner ? buyerId : undefined}
            onRequireAuth={() => router.push(`/account?next=${encodeURIComponent(nextTarget)}`)}
          />
        </div>
      )}
    </div>
  );
}
