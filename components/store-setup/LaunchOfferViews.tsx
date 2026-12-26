"use client";

import { BadgeCheck, Info, PartyPopper } from "lucide-react";
import type { LaunchOffer } from "@/lib/sell/listing-fee";
import { storeOfferHasSlots, storeOfferShouldShow } from "@/lib/store-setup/logic";

export function LaunchOfferBanner({ offer }: { offer: LaunchOffer | null }) {
  if (!storeOfferShouldShow(offer)) return null;
  const body = `${offer.freeDays} days free, no M-Pesa prompt, no card. Only ${offer.remaining} of ${offer.limit} free stores left — one per person. When they are gone, store setup is paid.`;
  return (
    <div className="ss-offer-banner" data-testid="launch-offer-store">
      <BadgeCheck size={22} color="#34D399" aria-hidden="true" style={{ flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="ss-offer-title-row">
          <span className="ss-offer-title">Open your online store free</span>
          <span className="ss-offer-pill">{offer.remaining} left</span>
        </div>
        <p className="ss-offer-body">{body}</p>
      </div>
    </div>
  );
}

export function OfferStateLine({
  offer,
  existingStore = false,
}: {
  offer: LaunchOffer | null;
  existingStore?: boolean;
}) {
  if (!offer || offer.limit <= 0 || offer.alreadyClaimed === true) return null;
  const hasSlots = storeOfferHasSlots(offer);
  let text: string;
  let cls = "ss-mid-bg";
  let icon: React.ReactNode = <Info size={18} aria-hidden="true" style={{ flexShrink: 0 }} />;
  if (hasSlots && existingStore) {
    cls = "ss-mid-bg";
    text = `The launch offer is claimed when a store is created — this store opened without one, so its plan is paid. (${offer.remaining} free stores left.)`;
  } else if (hasSlots) {
    cls = "ss-ok-bg";
    icon = <PartyPopper size={18} aria-hidden="true" style={{ flexShrink: 0 }} />;
    text = `First ${offer.limit} online stores free — only ${offer.remaining} left. Open yours now and setup is free, with ${offer.freeDays} days on BROKA.`;
  } else {
    cls = "ss-warn-bg";
    text = `All ${offer.limit} free stores have been claimed — the launch offer has ended.`;
  }
  return (
    <div className={`ss-offer-line ${cls}`} data-testid="offer-state-line" role="status">
      {icon}
      <span>{text}</span>
    </div>
  );
}
