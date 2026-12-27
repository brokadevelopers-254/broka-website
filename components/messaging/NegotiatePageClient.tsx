"use client";

// The website's chat page: /negotiate?listing=<id> for a conversation about
// a product, or /negotiate?store=<id> for a store's general conversation.
// A signed-in buyer sees their other conversations down the side on a wide
// screen (the same list as the account's Messages page); a seller opening a
// buyer's conversation (?buyer_id=) answers as the store. Ported from the
// web storefront's MessagingWorkspace (broka/web).
import Link from "next/link";
import { useCallback, useState } from "react";
import { MessageSquare } from "lucide-react";
import { useRouter } from "next/navigation";
import { useSessionUser } from "@/lib/auth/use-session-user";
import type { SessionUser } from "@/lib/auth/shared";
import { categoryVisual } from "@/lib/categories";
import { formattedPrice, photoSources, priceLabel } from "@/lib/listing-detail/logic";
import type { DetailListing } from "@/lib/listing-detail/types";
import type { ChatStore } from "@/lib/store-detail/types";
import { accountMessagesPath } from "@/lib/notifications";
import { ConversationList } from "./ConversationList";
import { MessagingThread } from "./MessagingThread";
import { useWide } from "./useWide";

export function NegotiatePageClient({
  listing,
  store,
  initialUser,
  buyerId,
}: {
  listing: DetailListing | null;
  store: ChatStore | null;
  initialUser: SessionUser | null;
  buyerId?: string;
}) {
  const router = useRouter();
  const { ready, user } = useSessionUser(initialUser);
  const wide = useWide();
  // Bumped when the open conversation moves, so the list's last lines catch up.
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((v) => v + 1), []);

  const listingId = listing?.id ?? null;
  const storeId = listing?.store_id ?? store?.id ?? null;
  const nextTarget = listingId
    ? `/negotiate?listing=${encodeURIComponent(listingId)}`
    : store
      ? `/negotiate?store=${encodeURIComponent(store.id)}`
      : "/negotiate";
  const isOwner = Boolean(listing && user && listing.seller_id && user.id === listing.seller_id);
  const me = isOwner ? "seller" : "buyer";
  const otherName = listing
    ? isOwner
      ? "Buyer"
      : listing.store_name || listing.seller_name || "Seller"
    : store?.name ?? "Store";
  const otherAvatar = listing
    ? listing.seller_profile_photo || listing.seller_avatar_url || null
    : store?.logo ?? null;
  const backHref = listing
    ? `/listings/${encodeURIComponent(listing.id)}`
    : store
      ? `/stores/${encodeURIComponent(store.slug)}`
      : "/browse";
  const activeKey = listingId ? `product:${listingId}` : storeId ? `store:${storeId}` : null;
  const canReply = Boolean(listing || store);
  const showList = Boolean(wide && user && me === "buyer" && activeKey);

  return (
    <div className="neg-page-wrap">
      {!ready ? (
        <div className="neg-chat-frame" style={{ display: "grid", placeItems: "center" }} aria-busy="true">
          <div className="ld-spinner" role="status" aria-label="Checking your session" />
        </div>
      ) : !user ? (
        <section className="neg-gate-card" data-testid="negotiate-signin-gate">
          <MessageSquare size={32} aria-hidden="true" />
          <h1>Message {otherName}</h1>
          <p>
            Sign in to{" "}
            {listing ? (
              <>
                ask about <strong>{listing.name}</strong>
              </>
            ) : (
              <>
                write to <strong>{otherName}</strong>
              </>
            )}
            . Your conversation appears here and in the BROKA app.
          </p>
          <div className="neg-gate-actions">
            <Link
              href={`/account?next=${encodeURIComponent(nextTarget)}`}
              className="ld-primary-btn"
              style={{ textDecoration: "none" }}
            >
              Sign in to message
            </Link>
            <Link href={backHref} className="ld-outline-btn" style={{ textDecoration: "none" }}>
              Back
            </Link>
          </div>
        </section>
      ) : !canReply ? (
        <section className="neg-gate-card" data-testid="negotiate-empty">
          <MessageSquare size={32} aria-hidden="true" />
          <h1>Open a conversation</h1>
          <p>Choose a listing or a store to ask about availability, delivery or your offer.</p>
          <div className="neg-gate-actions">
            <Link href="/browse" className="ld-primary-btn" style={{ textDecoration: "none" }}>
              Browse listings
            </Link>
            <Link href={accountMessagesPath} className="ld-outline-btn" style={{ textDecoration: "none" }}>
              Your messages
            </Link>
          </div>
        </section>
      ) : isOwner && !buyerId ? (
        <section className="neg-gate-card" data-testid="negotiate-owner-note">
          <MessageSquare size={32} aria-hidden="true" />
          <h1>This is your listing</h1>
          <p>Open a specific buyer&apos;s conversation from your inbox to reply to them about this listing.</p>
          <div className="neg-gate-actions">
            <Link href={backHref} className="ld-outline-btn" style={{ textDecoration: "none" }}>
              Back
            </Link>
          </div>
        </section>
      ) : (
        <div className={`neg-chat-frame${showList ? " neg-chat-frame-wide" : ""}`}>
          {showList && (
            <aside className="neg-conv-panel" aria-labelledby="negotiate-conversations-title">
              <div className="neg-conv-head">
                <h2 id="negotiate-conversations-title">Your conversations</h2>
                <p>Newest replies first</p>
              </div>
              <div className="neg-conv-scroll">
                <ConversationList userId={user.id} activeKey={activeKey} version={version} compact />
              </div>
            </aside>
          )}
          <MessagingThread
            listingId={listingId ?? undefined}
            storeId={me === "buyer" ? storeId : null}
            storeName={listing ? listing.store_name ?? null : store?.name ?? null}
            storeSlug={listing ? listing.store_slug ?? null : store?.slug ?? null}
            whatsappPhone={listing ? listing.seller_phone ?? null : store?.whatsappPhone ?? null}
            responseMinutes={listing ? listing.seller_response_minutes ?? null : store?.responseMinutes ?? null}
            otherName={otherName}
            otherAvatar={otherAvatar}
            sellerId={listing ? listing.seller_id : null}
            verified={listing ? listing.seller_verified : Boolean(store?.verified)}
            product={
              listing
                ? {
                    id: listing.id,
                    name: listing.name,
                    image: photoSources(listing)[0]?.src ?? null,
                    emoji: categoryVisual(listing.category).emoji,
                    priceLabel: priceLabel(formattedPrice(listing), listing.price_unit),
                    href: `/listings/${encodeURIComponent(listing.id)}`,
                  }
                : null
            }
            backHref={me === "buyer" ? backHref : accountMessagesPath}
            user={{ id: user.id, name: user.nickname || user.name || "You" }}
            me={me}
            asPageHeading
            buyerId={isOwner ? buyerId : undefined}
            onRequireAuth={() => router.push(`/account?next=${encodeURIComponent(nextTarget)}`)}
            onActivity={bump}
          />
        </div>
      )}
    </div>
  );
}
