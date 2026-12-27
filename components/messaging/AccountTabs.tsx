"use client";

// The account's sections as tabs, each with what is waiting in it: store
// conversations with a reply not yet read, order updates not yet read, and -
// for a store's owner - customers waiting for an answer. Mirrors the web
// storefront's AccountTabs, with the website's own addresses.
import Link from "next/link";
import { Mail, MessageCircle, Store, UserRound } from "lucide-react";
import { useSessionUser } from "@/lib/auth/use-session-user";
import { accountMessagesPath, notificationsPath, sellerMessagesPath } from "@/lib/notifications";

import { useNotificationSummary } from "./useNotificationSummary";

export type AccountSection = "account" | "messages" | "notifications" | "store";

function Badge({ count, label, quiet = false }: { count: number; label: string; quiet?: boolean }) {
  if (!count) return null;
  return (
    <span
      className={`mh-badge${quiet ? " mh-badge-quiet" : ""}`}
      aria-label={label}
      data-testid="account-tab-badge"
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

export function AccountTabs({
  active,
  userId,
  showStore = false,
}: {
  active: AccountSection;
  /** Known by the page, or left for the tab bar to read from the session. */
  userId?: string | null;
  /** Render the store tab even before the summary answers (the store page knows). */
  showStore?: boolean;
}) {
  const session = useSessionUser(null);
  const summary = useNotificationSummary(userId ?? session.user?.id ?? null);
  const seller = summary?.seller ?? null;
  const sellerAttention = seller ? seller.orders_needs_action + seller.conversations_awaiting_reply : 0;
  const hasStore = showStore || Boolean(seller);
  const current = (section: AccountSection) => (active === section ? "page" : undefined);
  return (
    <nav className="mh-tabs" aria-label="Your account" data-testid="account-tabs">
      <Link href="/account" className="mh-tab" aria-current={current("account")}>
        <UserRound size={17} aria-hidden="true" /> Account
      </Link>
      <Link href={accountMessagesPath} className="mh-tab" aria-current={current("messages")}>
        <MessageCircle size={17} aria-hidden="true" /> Messages
        <Badge
          count={summary?.conversations_unread ?? 0}
          label={`${summary?.conversations_unread ?? 0} with new replies`}
        />
      </Link>
      <Link href={notificationsPath} className="mh-tab" aria-current={current("notifications")}>
        <Mail size={17} aria-hidden="true" /> Updates
        <Badge
          count={summary?.order_updates_unread ?? 0}
          label={`${summary?.order_updates_unread ?? 0} unread updates`}
          quiet
        />
      </Link>
      {hasStore && (
        <Link href={sellerMessagesPath} className="mh-tab" aria-current={current("store")}>
          <Store size={17} aria-hidden="true" /> My store
          <Badge count={sellerAttention} label={`${sellerAttention} waiting for you`} />
        </Link>
      )}
    </nav>
  );
}
