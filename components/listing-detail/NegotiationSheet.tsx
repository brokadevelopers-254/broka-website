"use client";

// Start Negotiation / Contact Seller sheet on the listing page. Uses the
// direct buyer-seller messaging thread modelled on the web storefront
// (broka/web EnquiryThread), not the Zeno broker chat.
import { categoryVisual } from "@/lib/categories";
import { formattedPrice, photoSources, priceLabel, sellerAvatarUrl } from "@/lib/listing-detail/logic";
import type { DetailListing, ListingDetailUser, SellerProfile } from "@/lib/listing-detail/types";
import { MessagingThread } from "@/components/messaging/MessagingThread";
import { ModalShell } from "./ModalShell";

export function NegotiationSheet({
  listing,
  user,
  sellerInfo = null,
  onClose,
  onRequireAuth,
}: {
  listing: DetailListing;
  user: ListingDetailUser;
  sellerInfo?: SellerProfile | null;
  onClose: () => void;
  onRequireAuth: () => void;
}) {
  const price = priceLabel(formattedPrice(listing), listing.price_unit);
  const photo = photoSources(listing)[0]?.src ?? null;
  const avatar = sellerAvatarUrl(listing, sellerInfo);
  const otherName =
    sellerInfo?.business_display_name?.trim() ||
    sellerInfo?.nickname?.trim() ||
    sellerInfo?.business_name?.trim() ||
    sellerInfo?.name?.trim() ||
    listing.store_name ||
    listing.seller_name ||
    "Seller";
  const responseMinutes =
    typeof sellerInfo?.seller_standing?.median_response_minutes === "number"
      ? sellerInfo.seller_standing.median_response_minutes
      : listing.seller_standing?.median_response_minutes ?? listing.seller_response_minutes ?? null;

  return (
    <ModalShell
      titleId="ld-neg-title"
      onClose={onClose}
      testId="negotiation-sheet"
      className="msg-modal-sheet"
      backdropClassName="msg-modal-backdrop"
      closeOnBackdrop={false}
      hideTopbar
    >
      <MessagingThread
        listingId={listing.id}
        storeId={listing.store_id}
        otherName={otherName}
        otherAvatar={avatar}
        sellerId={listing.seller_id}
        verified={sellerInfo?.is_verified ?? listing.seller_verified}
        initialOnline={sellerInfo?.is_online ?? false}
        initialLastSeenLabel={sellerInfo?.last_seen_label ?? null}
        responseMinutes={responseMinutes}
        product={{
          id: listing.id,
          name: listing.name,
          image: photo,
          emoji: categoryVisual(listing.category).emoji,
          priceLabel: price,
          href: `/listings/${encodeURIComponent(listing.id)}`,
        }}
        fullPageHref={`/negotiate?listing=${encodeURIComponent(listing.id)}`}
        titleId="ld-neg-title"
        user={{ id: user.id, name: user.name }}
        onClose={onClose}
        onRequireAuth={onRequireAuth}
      />
    </ModalShell>
  );
}
