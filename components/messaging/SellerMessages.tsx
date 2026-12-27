"use client";

// The store's conversations with its customers, answered from the website:
// /store-manage/messages, and one conversation with ?store=&buyer=&product=
// (the address a reminder text and a browser notification open). On a wide
// screen the conversations are down the side - customers waiting for a
// reply first - with the open one beside them; on a phone, the list, and a
// conversation as its own chat screen with the way back to the list.
//
// The open conversation is the same thread the app shows the store
// (MessagingThread with `me="seller"`): replies go through the chat engine
// as the store's - the API checks the caller owns the store and only lets
// it answer a customer who wrote to it - and reading it on screen marks it
// read. Ported from the web storefront's SellerMessages (broka/web).
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { MessageCircle, Store as StoreIcon } from "lucide-react";
import { useSessionUser } from "@/lib/auth/use-session-user";
import type { SessionUser } from "@/lib/auth/shared";
import { categoryVisual } from "@/lib/categories";
import { messagingFetch, notifySessionLost } from "@/lib/messaging/api";
import { listTime } from "@/lib/messaging/messages";
import { threadKey, sellerThreadPath, type StoreThread, type StoreThreads } from "@/lib/messaging/seller";
import { sellerMessagesPath } from "@/lib/notifications";

import { AppPromo } from "@/components/app-promo/AppPromo";
import { AccountTabs } from "./AccountTabs";
import { MessagingThread } from "./MessagingThread";
import { NotificationOptIn } from "./NotificationOptIn";
import { useNotificationSummary } from "./useNotificationSummary";
import { useWide } from "./useWide";

const POLL_MS = 30_000;

function useStoreThreads(storeId: string | null, version = 0) {
  const [threads, setThreads] = useState<StoreThreads | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!storeId) return;
    let live = true;
    const read = async () => {
      const r = await messagingFetch<StoreThreads>(`seller/conversations?store=${encodeURIComponent(storeId)}`);
      if (!live) return;
      if (r.ok) {
        setThreads(r.data);
        setError(null);
      } else if (r.status === 401 || r.status === 403) notifySessionLost();
      else setError(r.error.message);
    };
    void read();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void read();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void read();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      live = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [storeId, version]);
  return { threads, error };
}

function preview(t: StoreThread): string {
  const text = t.last.text || "Open the conversation";
  return t.last.role === "seller" ? `You: ${text}` : text;
}

function SellerThreadList({
  threads,
  error,
  activeKey,
}: {
  threads: StoreThreads | null;
  error: string | null;
  activeKey?: string | null;
}) {
  if (!threads) {
    if (error) {
      return (
        <p className="mh-error" role="alert">
          {error}
        </p>
      );
    }
    return (
      <div className="mh-thread-list" aria-busy="true">
        <span className="ld-sr-only">Loading your conversations…</span>
        {[0, 1, 2].map((i) => (
          <span key={i} className="mh-skel mh-skel-row" />
        ))}
      </div>
    );
  }
  if (threads.items.length === 0) {
    return (
      <div className="mh-empty" data-testid="no-store-conversations">
        <span className="mh-empty-icon" aria-hidden="true">
          <MessageCircle size={26} />
        </span>
        <p className="mh-empty-title">No conversations yet</p>
        <p className="mh-empty-text">
          When a customer writes to your store - about a product or anything else - the conversation shows here.
        </p>
      </div>
    );
  }
  return (
    <ul className="mh-thread-list" aria-label="Conversations with customers" data-testid="store-threads">
      {threads.items.map((t) => {
        const key = threadKey(t);
        const when = listTime(t.last.at);
        return (
          <li key={key}>
            <Link
              href={sellerThreadPath({ storeId: t.store_id, buyerId: t.buyer_id, listingId: t.listing_id })}
              prefetch={false}
              className={`mh-thread-row${t.awaiting_reply ? " mh-thread-waiting" : ""}`}
              aria-current={key === activeKey ? "true" : undefined}
              data-testid="store-thread"
            >
              <span className="mh-thread-main">
                <span className="mh-thread-name">{t.buyer_name}</span>{" "}
                <span className="mh-thread-about">
                  {t.listing_name ? `· About ${t.listing_name}` : "· Store conversation"}
                </span>
                <span className="mh-thread-preview">{preview(t)}</span>
              </span>
              <span className="mh-thread-meta">
                {when && <time dateTime={t.last.at ?? undefined}>{when}</time>}
                {t.unread > 0 && (
                  <span className="mh-unread" aria-label={`${t.unread} unread`}>
                    {t.unread > 99 ? "99+" : t.unread}
                  </span>
                )}
                {t.awaiting_reply && <span className="mh-waiting-tag">Waiting for your reply</span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function SellerMessages({
  initialUser,
  store,
  buyer,
  product,
}: {
  initialUser: SessionUser | null;
  store?: string;
  buyer?: string;
  product?: string;
}) {
  const { ready, user } = useSessionUser(initialUser);
  const summary = useNotificationSummary(user?.id ?? null);
  const wide = useWide();
  // Bumped when the open conversation moves, so the list catches up.
  const [version, setVersion] = useState(0);
  const ownStore = summary?.seller?.store ?? null;
  const storeId = store ?? ownStore?.id ?? null;
  const { threads, error } = useStoreThreads(ready && user ? storeId : null, version);
  const bump = useCallback(() => setVersion((v) => v + 1), []);

  if (!ready) {
    return (
      <p className="mh-muted" role="status">
        Loading…
      </p>
    );
  }

  if (!user) {
    return (
      <section className="mh-gate" data-testid="seller-signin-gate">
        <StoreIcon size={30} aria-hidden="true" />
        <h1>Sign in to answer your customers</h1>
        <p>Use the phone number your store is registered with. Your conversations are the same ones as in the BROKA app.</p>
        <Link
          href={`/account?next=${encodeURIComponent(sellerMessagesPath)}`}
          className="mh-btn-primary"
        >
          Sign in
        </Link>
      </section>
    );
  }

  if (!storeId) {
    if (!summary) {
      return (
        <p className="mh-muted" role="status">
          Loading your store…
        </p>
      );
    }
    return (
      <div className="mh-center" data-testid="seller-messages">
        <AccountTabs active="store" userId={user.id} showStore />
        <section className="mh-gate" data-testid="no-store">
          <StoreIcon size={30} aria-hidden="true" />
          <h1>There&apos;s no store on this account</h1>
          <p>Stores are opened in the BROKA app - then their conversations with customers are here too.</p>
          <Link href="/create-store" className="mh-btn-primary">
            Open a store
          </Link>
        </section>
      </div>
    );
  }

  const activeKey = buyer ? threadKey({ listing_id: product ?? null, store_id: storeId, buyer_id: buyer }) : null;
  const active = activeKey ? (threads?.items.find((t) => threadKey(t) === activeKey) ?? null) : null;
  const buyerName = active?.buyer_name ?? "Customer";
  const storeName = ownStore && ownStore.id === storeId ? ownStore.name : "Your store";
  const showList = wide || !activeKey;
  const showThread = Boolean(activeKey && buyer);
  const productName = active?.listing_name ?? null;

  const list = <SellerThreadList threads={threads} error={error} activeKey={activeKey} />;

  return (
    <div className="mh-center" data-testid="seller-messages">
      <AccountTabs active="store" userId={user.id} showStore />
      {!showThread && (
        <header className="mh-page-head">
          <div>
            <p className="mh-kicker">YOUR STORE</p>
            <h1>Conversations</h1>
            <p>
              {storeName}&apos;s customers -{" "}
              {threads?.awaiting_reply ? `${threads.awaiting_reply} waiting for a reply` : "none waiting for a reply"}.
            </p>
          </div>
          <Link href="/store-manage" className="mh-btn-secondary">
            Your store
          </Link>
        </header>
      )}
      {!showThread && (
        <div className="mh-section">
          <NotificationOptIn context="store" userId={user.id} />
        </div>
      )}
      {showList && !showThread && <div className="mh-section">{list}</div>}
      {!showThread && (
        <div className="mh-section">
          <AppPromo feature="calls" />
        </div>
      )}
      {showThread && (
        <div className={`mh-workspace${wide ? "" : " mh-workspace-solo"}`}>
          {wide && (
            <aside className="mh-list-panel" aria-labelledby="customers-title">
              <div className="mh-list-head">
                <h2 id="customers-title">Customers</h2>
                <p>Waiting for a reply first</p>
              </div>
              <div className="mh-list-scroll">{list}</div>
            </aside>
          )}
          <div className="mh-chat-panel">
            <MessagingThread
              key={activeKey!}
              storeId={storeId}
              storeName={storeName}
              listingId={product}
              product={
                product
                  ? {
                      id: product,
                      name: productName ?? "Listing",
                      image: null,
                      emoji: categoryVisual(null).emoji,
                      priceLabel: null,
                      href: `/listings/${encodeURIComponent(product)}`,
                    }
                  : null
              }
              otherName={buyerName}
              otherAvatar={null}
              heading={buyerName}
              backHref={sellerMessagesPath}
              user={{ id: user.id, name: user.nickname || user.name || "You" }}
              me="seller"
              buyerId={buyer}
              asPageHeading
              onRequireAuth={() => {
                window.location.href = `/account?next=${encodeURIComponent(sellerMessagesPath)}`;
              }}
              onActivity={bump}
            />
          </div>
        </div>
      )}
      <p className="mh-app-note">The same conversations are in the BROKA app, with photos and voice notes.</p>
    </div>
  );
}
