"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { ArrowUpRight, Gift, Store, Tag } from "lucide-react";
import { launchOfferFromJson, launchOfferShouldShow, type LaunchOffer } from "@/lib/sell/listing-fee";

type Offers = { listing: LaunchOffer | null; store: LaunchOffer | null };

/** One minute, only while visible. Never keep an old quota after a failed read. */
export function LaunchOffers({ contained = false }: { contained?: boolean }) {
  const [offers, setOffers] = useState<Offers | null>(null);
  const heading = useId();
  useEffect(() => {
    let stopped = false;
    let inFlight = false;
    let controller: AbortController | null = null;
    async function refresh() {
      if (stopped || inFlight || document.visibilityState === "hidden") return;
      inFlight = true;
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller?.abort(), 15_000);
      try {
        const response = await fetch("/api/launch-offers", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Launch offers unavailable");
        const data = await response.json();
        if (!stopped) setOffers({ listing: launchOfferFromJson(data.listing_free), store: launchOfferFromJson(data.store_free) });
      } catch {
        if (!stopped) setOffers(null);
      } finally {
        window.clearTimeout(timeout);
        inFlight = false;
      }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 60_000);
    const onRefresh = () => void refresh();
    window.addEventListener("focus", onRefresh);
    window.addEventListener("online", onRefresh);
    document.addEventListener("visibilitychange", onRefresh);
    return () => {
      stopped = true;
      controller?.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", onRefresh);
      window.removeEventListener("online", onRefresh);
      document.removeEventListener("visibilitychange", onRefresh);
    };
  }, []);

  const listing = offers?.listing;
  const store = offers?.store;
  const showListing = listing && launchOfferShouldShow(listing);
  const showStore = store && launchOfferShouldShow(store);
  if (!showListing && !showStore) return null;
  const low = Boolean((showListing && listing.remaining <= 5) || (showStore && store.remaining <= 5));
  return (
    <section className={`lo-wrap ${contained ? "lo-contained" : "wrap"}`} aria-labelledby={heading} data-testid="launch-offers">
      <div className={`lo-card ${low ? "lo-low" : ""}`}>
        <div className="lo-heading">
          <Gift size={22} aria-hidden="true" />
          <div>
            <h2 id={heading}>Launch offers — free to start</h2>
            <p>For first-time sellers. One of each per person, while slots last.</p>
          </div>
          {low && <span className="lo-scarcity">Almost gone</span>}
        </div>
        <div className="lo-grid">
          {showListing && <OfferRow offer={listing} kind="listing" />}
          {showStore && <OfferRow offer={store} kind="store" />}
        </div>
        <p className="lo-note">Live availability. Your slot is claimed when you publish a qualifying listing or create your first store, not by clicking here.</p>
      </div>
    </section>
  );
}

function OfferRow({ offer, kind }: { offer: LaunchOffer; kind: "listing" | "store" }) {
  const listing = kind === "listing";
  const claimed = Math.max(0, Math.min(offer.limit, offer.limit - offer.remaining));
  return (
    <div className="lo-offer" data-testid={`launch-offer-${kind}-row`}>
      <div className="lo-offer-top">
        {listing ? <Tag size={20} aria-hidden="true" /> : <Store size={20} aria-hidden="true" />}
        <h3>{listing ? `First ${offer.limit} listings free` : `First ${offer.limit} online stores free`}</h3>
        <span className="lo-count">{offer.remaining} left</span>
      </div>
      <p>{listing ? `${offer.freeDays} days free for your first personal listing.` : `Free setup + ${offer.freeDays} days for your first online store.`}</p>
      <div className="lo-progress" role="progressbar" aria-label={`${listing ? "Listing" : "Store"} launch slots claimed`} aria-valuemin={0} aria-valuemax={offer.limit} aria-valuenow={claimed}>
        <span style={{ width: `${Math.min(100, claimed / offer.limit * 100)}%` }} />
      </div>
      <div className="lo-offer-bottom">
        <span>{claimed} of {offer.limit} claimed</span>
        <Link href={listing ? "/sell/listing" : "/store-explainer"} className="lo-action" data-testid={`launch-offer-${kind}-cta`}>
          {listing ? "Post free" : "Open free"}<ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
