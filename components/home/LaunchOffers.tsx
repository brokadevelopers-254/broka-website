"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Gift, Store, Tag } from "lucide-react";
import { launchOfferFromJson, launchOfferShouldShow, type LaunchOffer } from "@/lib/sell/listing-fee";

type Offers = { listing: LaunchOffer | null; store: LaunchOffer | null };

function offerFromJson(raw: unknown): LaunchOffer | null {
  const offer = launchOfferFromJson(raw);
  return offer?.enabled === false || !offer || !launchOfferShouldShow(offer) ? null : offer;
}

/** Public launch offer availability, refreshed when visitors return online or revisit the tab. */
export function LaunchOffers() {
  const [offers, setOffers] = useState<Offers | null>(null);

  useEffect(() => {
    let disposed = false;
    let loading = false;
    let controller: AbortController | null = null;

    async function refresh() {
      if (disposed || loading || document.visibilityState === "hidden") return;
      loading = true;
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller?.abort(), 12_000);
      try {
        const response = await fetch("/api/launch-offers", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Launch offers unavailable");
        const data: unknown = await response.json();
        if (!data || typeof data !== "object") throw new Error("Invalid launch offers response");
        const payload = data as Record<string, unknown>;
        if (!disposed) {
          setOffers({ listing: offerFromJson(payload.listing_free), store: offerFromJson(payload.store_free) });
        }
      } catch {
        // Keep any previously loaded availability visible during a brief API/network interruption.
      } finally {
        window.clearTimeout(timeout);
        loading = false;
        controller = null;
      }
    }

    void refresh();
    const interval = window.setInterval(() => void refresh(), 60_000);
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    window.addEventListener("focus", onVisible);
    window.addEventListener("online", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      disposed = true;
      controller?.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("online", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const listing = offers?.listing ?? null;
  const store = offers?.store ?? null;
  if (!listing && !store) return null;

  const lowSlots = Boolean(
    (listing && listing.remaining <= 5) || (store && store.remaining <= 5),
  );

  return (
    <section className="lo-wrap wrap" aria-labelledby="lo-title" data-testid="launch-offers">
      <div className={`lo-card${lowSlots ? " lo-low" : ""}`}>
        <div className="lo-heading">
          <span className="lo-heading-icon" aria-hidden="true"><Gift size={21} /></span>
          <div>
            <h2 id="lo-title">Launch offers — free to start</h2>
            <p>For first-time sellers. One of each per person, while slots last.</p>
          </div>
          {lowSlots && <span className="lo-scarcity">Almost gone</span>}
        </div>

        <div className="lo-grid">
          {listing && <OfferRow offer={listing} kind="listing" />}
          {store && <OfferRow offer={store} kind="store" />}
        </div>

        <p className="lo-note">
          Live availability. Your slot is claimed when you publish a qualifying listing or create your first store, not by clicking here.
        </p>
      </div>
    </section>
  );
}

function OfferRow({ offer, kind }: { offer: LaunchOffer; kind: "listing" | "store" }) {
  const isListing = kind === "listing";
  const Icon = isListing ? Tag : Store;
  const claimed = Math.max(0, Math.min(offer.limit, offer.limit - offer.remaining));
  const title = isListing ? `First ${offer.limit} listings free` : `First ${offer.limit} online stores free`;
  const detail = isListing
    ? `${offer.freeDays} days free for your first personal listing.`
    : `Free setup + ${offer.freeDays} days for your first online store.`;
  const href = isListing ? "/sell/listing" : "/store-entry";
  const action = isListing ? "Post free" : "Open free";

  return (
    <article className={`lo-offer lo-${kind}`} data-testid={`launch-offer-${kind}-row`}>
      <div className="lo-offer-top">
        <Icon size={20} aria-hidden="true" />
        <h3>{title}</h3>
        <span className="lo-count">{offer.remaining} left</span>
      </div>
      <p>{detail}</p>
      <div
        className="lo-progress"
        role="progressbar"
        aria-label={`${claimed} of ${offer.limit} claimed`}
        aria-valuemin={0}
        aria-valuemax={offer.limit}
        aria-valuenow={claimed}
      >
        <span style={{ width: `${offer.limit > 0 ? (claimed / offer.limit) * 100 : 0}%` }} />
      </div>
      <div className="lo-offer-bottom">
        <span>{claimed} of {offer.limit} claimed</span>
        <Link href={href} className="lo-action">
          {action}<ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
