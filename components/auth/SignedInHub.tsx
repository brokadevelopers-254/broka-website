"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  Building2,
  CheckCircle2,
  Heart,
  LogOut,
  Mail,
  MessageCircle,
  Package,
  Phone,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
} from "lucide-react";
import { authFetch } from "@/lib/auth/client";
import { releaseBeforeSignOut } from "@/lib/push-client";
import { useMyStore } from "@/lib/store-setup/use-my-store";
import { displayPhone, type SessionUser } from "@/lib/auth/shared";
import { useNotificationSummary } from "@/components/messaging/useNotificationSummary";
import { AccountTabs } from "@/components/messaging/AccountTabs";
import { LaunchOffers } from "@/components/launch-offers/LaunchOffers";
import { accountMessagesPath, notificationsPath, sellerMessagesPath } from "@/lib/notifications";

interface SignedInHubProps {
  user: SessionUser;
  justRegistered?: boolean;
  nextPath?: string | null;
  onSignedOut: () => void;
}

/** Signed-in account space on /account. */
export function SignedInHub({
  user,
  justRegistered = false,
  nextPath = null,
  onSignedOut,
}: SignedInHubProps) {
  const router = useRouter();
  const { hasStore } = useMyStore(user);
  const summary = useNotificationSummary(user.id);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const initial = (user.name.trim()[0] ?? "B").toUpperCase();
  const displayName = user.nickname?.trim() || user.name;
  const isSeller = user.account_type === "buyer_seller";
  const unreadMessages = summary?.conversations_unread ?? 0;
  const unreadUpdates = summary?.order_updates_unread ?? 0;
  const sellerWaiting = summary?.seller
    ? summary.seller.conversations_awaiting_reply + summary.seller.orders_needs_action
    : 0;

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    setError(null);
    try {
      // While the session can still say so: this browser stops getting this
      // account's notifications (the API also ends them with the session).
      await releaseBeforeSignOut().catch(() => undefined);
      await authFetch("/session", { method: "DELETE" });
      onSignedOut();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't sign out. Try again.");
      setSigningOut(false);
    }
  }

  return (
    <section className="account-signed-in" aria-labelledby="signed-in-heading" data-testid="signed-in-hub">
      <AccountTabs active="account" userId={user.id} showStore={hasStore} />
      <LaunchOffers contained />
      {justRegistered && (
        <div className="account-celebrate" role="status" data-testid="account-created-banner">
          <span className="account-celebrate-icon" aria-hidden="true">
            <Sparkles size={22} />
          </span>
          <div>
            <p className="account-celebrate-title">Account created — welcome to BROKA, {displayName}!</p>
            <p className="account-celebrate-body">
              You&apos;re signed in on this browser.
              {!user.phone_verified && user.phone
                ? " Your phone number is unverified for now; you can finish verifying it from your profile later."
                : " Your session is synced with the BROKA app."}
            </p>
          </div>
        </div>
      )}

      {nextPath && nextPath !== "/account" && (
        <div className="account-next-banner" role="status">
          <span>You signed in successfully. Continue to your original destination when you&apos;re ready.</span>
          <Link href={nextPath} className="btn btn-primary btn-sm">
            Continue <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      )}

      <div className="account-profile-card">
        <div className="account-profile-glow" aria-hidden="true" />
        <div className="account-profile-top">
          <div className="account-profile-avatar">
            {user.avatar_url && !avatarFailed ? (
              // Plain img: data URIs and API-hosted images need no optimizer config.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.avatar_url}
                alt={`${user.name}'s profile`}
                width={96}
                height={96}
                onError={() => setAvatarFailed(true)}
              />
            ) : (
              <span className="account-profile-initial" aria-hidden="true">
                {initial}
              </span>
            )}
            {user.is_verified && (
              <span className="account-verified-dot" role="img" title="Verified account" aria-label="Verified account">
                <BadgeCheck size={20} aria-hidden="true" />
              </span>
            )}
          </div>
          <div className="account-profile-identity">
            <p className="auth-flow-kicker">BROKA ACCOUNT · ACTIVE SESSION</p>
            <h2 id="signed-in-heading">{user.name}</h2>
            {user.nickname && <p className="account-profile-nick">aka {user.nickname}</p>}
            {user.business_display_name && (
              <p className="account-biz-chip">
                <Building2 size={15} aria-hidden="true" /> {user.business_display_name}
              </p>
            )}
            <div className="account-badges">
              <span className="account-badge accent">
                {isSeller ? <Store size={13} aria-hidden="true" /> : <ShoppingBag size={13} aria-hidden="true" />}
                {isSeller ? "Buyer & Seller" : "Buyer account"}
              </span>
              {isSeller && user.seller_tier && (
                <span className="account-badge">
                  <Briefcase size={13} aria-hidden="true" />
                  {user.seller_tier === "long_term" ? "Business seller" : "Individual seller"}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            className="account-signout-btn"
            onClick={() => void signOut()}
            disabled={signingOut}
          >
            <LogOut size={16} aria-hidden="true" />
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>

        <div className="account-detail-grid">
          <div className="account-detail">
            <Phone size={16} aria-hidden="true" />
            <div>
              <span className="account-detail-label">Phone number</span>
              <span className="account-detail-value">
                {user.phone ? displayPhone(user.phone) : "Not set"}
              </span>
            </div>
            <span className={`account-status-pill${user.phone_verified ? " ok" : " pending"}`}>
              {user.phone_verified ? "Verified" : "Unverified"}
            </span>
          </div>
          <div className="account-detail">
            <Mail size={16} aria-hidden="true" />
            <div>
              <span className="account-detail-label">Email</span>
              <span className="account-detail-value">{user.email || "Not added"}</span>
            </div>
            {user.email && (
              <span className={`account-status-pill${user.email_verified ? " ok" : " pending"}`}>
                {user.email_verified ? "Verified" : "Unverified"}
              </span>
            )}
          </div>
          <div className="account-detail">
            <ShieldCheck size={16} aria-hidden="true" />
            <div>
              <span className="account-detail-label">Security</span>
              <span className="account-detail-value">Password protected</span>
            </div>
            <CheckCircle2 size={17} className="auth-success-icon" aria-hidden="true" />
          </div>
        </div>
        {error && <p className="auth-inline-error" role="alert">{error}</p>}
      </div>

      {nextPath && nextPath !== "/account" ? (
        <div className="account-hub-primary-cta">
          <Link href={nextPath} className="btn btn-primary btn-lg">
            {nextPath.startsWith("/sell") ? "Continue to listing setup" : "Continue to store setup"}{" "}
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
      ) : null}

      <div className="account-hub-grid">
        <Link href={accountMessagesPath} className="account-hub-tile" data-testid="account-messages-tile">
          <MessageCircle size={21} aria-hidden="true" />
          <h3>
            Messages
            {unreadMessages > 0 && (
              <span className="account-hub-badge" aria-label={`${unreadMessages} unread`}>
                {unreadMessages > 99 ? "99+" : unreadMessages}
              </span>
            )}
          </h3>
          <p>Your conversations with sellers and stores — and every reply.</p>
          <span className="preview-link">Open messages <ArrowRight size={14} aria-hidden="true" /></span>
        </Link>
        <Link href={notificationsPath} className="account-hub-tile" data-testid="account-updates-tile">
          <Mail size={21} aria-hidden="true" />
          <h3>
            Updates
            {unreadUpdates > 0 && (
              <span className="account-hub-badge account-hub-badge-quiet" aria-label={`${unreadUpdates} unread`}>
                {unreadUpdates > 99 ? "99+" : unreadUpdates}
              </span>
            )}
          </h3>
          <p>What happened with your orders, and how BROKA tells you.</p>
          <span className="preview-link">Open updates <ArrowRight size={14} aria-hidden="true" /></span>
        </Link>
        {hasStore && (
          <Link href={sellerMessagesPath} className="account-hub-tile" data-testid="account-seller-messages-tile">
            <Store size={21} aria-hidden="true" />
            <h3>
              Customer messages
              {sellerWaiting > 0 && (
                <span className="account-hub-badge" aria-label={`${sellerWaiting} waiting for you`}>
                  {sellerWaiting > 99 ? "99+" : sellerWaiting}
                </span>
              )}
            </h3>
            <p>Answer customers who wrote to your store — waiting for a reply first.</p>
            <span className="preview-link">Open conversations <ArrowRight size={14} aria-hidden="true" /></span>
          </Link>
        )}
        <Link href="/sell/listing" className="account-hub-tile">
          <Tag size={21} aria-hidden="true" />
          <h3>Create a listing</h3>
          <p>Post an item for sale on BROKA using your seller account.</p>
          <span className="preview-link">Open listing tool <ArrowRight size={14} aria-hidden="true" /></span>
        </Link>
        <Link href="/browse" className="account-hub-tile">
          <Package size={21} aria-hidden="true" />
          <h3>Browse marketplace</h3>
          <p>Explore products and deals from sellers across Kenya.</p>
          <span className="preview-link">Explore products <ArrowRight size={14} aria-hidden="true" /></span>
        </Link>
        <Link
          href={hasStore ? "/store-manage" : "/store-entry"}
          className="account-hub-tile"
          data-testid="account-open-my-store"
        >
          <Store size={21} aria-hidden="true" />
          <h3>My Store</h3>
          <p>
            {hasStore
              ? "Your online store is live. Manage your shop link, products and details."
              : "Open your own online store, or manage your shop link, photos and details."}
          </p>
          <span className="preview-link">
            {hasStore ? "Manage my store" : "Open My Store"} <ArrowRight size={14} aria-hidden="true" />
          </span>
        </Link>
        <Link href="/stores" className="account-hub-tile">
          <Heart size={21} aria-hidden="true" />
          <h3>Online stores</h3>
          <p>Visit seller storefronts and discover what they stock.</p>
          <span className="preview-link">View stores <ArrowRight size={14} aria-hidden="true" /></span>
        </Link>
        <Link href="/zeno" className="account-hub-tile">
          <MessageCircle size={21} aria-hidden="true" />
          <h3>Meet Zeno</h3>
          <p>Your AI assistant for comparing options and negotiating.</p>
          <span className="preview-link">About Zeno <ArrowRight size={14} aria-hidden="true" /></span>
        </Link>
      </div>
    </section>
  );
}
