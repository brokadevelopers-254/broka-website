"use client";

import { CheckCircle2, Sparkles, Store, TrendingUp, Verified, X } from "lucide-react";
import { launchOfferShouldShow, type LaunchOffer } from "@/lib/sell/listing-fee";
import { BrandLabelValue } from "./SellPrimitives";
import { zenoExampleFor } from "@/lib/sell/premium";

/** Port of StoreCoveredBanner in launch_offer_widgets.dart. */
export function StoreCoveredBanner({
  storeName,
  planPlaces,
  planFree,
}: {
  storeName?: string | null;
  planPlaces?: number | null;
  planFree?: number | null;
}) {
  const body =
    planPlaces != null
      ? `Your ${storeName || "store"} plan pays for ${planPlaces} listings and ${
          (planFree ?? 0) === 1 ? "one place is" : `${planFree ?? 0} places are`
        } free - this one takes a place. No per-listing payment.`
      : `Listings in ${storeName || "your store"} are covered by the store plan — no per-listing payment, and no free-listing slot is used.`;

  return (
    <div className="sl-banner sl-banner-success" data-testid="store-covered-banner">
      <Store size={22} color="#10B981" aria-hidden="true" className="sl-banner-icon" />
      <div className="sl-banner-body">
        <div className="sl-banner-title">No listing fee for this one</div>
        <p className="sl-banner-text">{body}</p>
      </div>
    </div>
  );
}

/** Port of LaunchOfferBanner for LaunchOfferKind.listing. */
export function LaunchOfferBanner({ offer }: { offer: LaunchOffer }) {
  if (!launchOfferShouldShow(offer)) return null;
  return (
    <div className="sl-banner sl-banner-success" data-testid="launch-offer-listing">
      <Verified size={22} color="#10B981" aria-hidden="true" className="sl-banner-icon" />
      <div className="sl-banner-body">
        <div className="sl-banner-head-row">
          <span className="sl-banner-title">Post your first listing free</span>
          <span className="sl-banner-pill">{offer.remaining} left</span>
        </div>
        <p className="sl-banner-text">
          {offer.freeDays} days free, no M-Pesa prompt, no card. Only {offer.remaining} of {offer.limit} free listings left — one per person. When it is gone, listing is paid.
        </p>
      </div>
    </div>
  );
}

/** Port of _FreeListingNote on Go live. */
export function FreeListingNote() {
  return (
    <div className="sl-banner sl-banner-success sl-mt-12" data-testid="sell-free-listing-note">
      <Verified size={22} color="#10B981" aria-hidden="true" className="sl-banner-icon" />
      <div className="sl-banner-body">
        <div className="sl-free-note-text">This listing posts free — no listing fee, no payment step.</div>
      </div>
    </div>
  );
}

/** Port of _SellsFasterNote on Cover image. */
export function SellsFasterNote() {
  return (
    <div className="sl-sells-faster" data-testid="showcase-sells-faster">
      <TrendingUp size={18} color="#10B981" aria-hidden="true" />
      <span>A striking cover gets noticed first on Home - more taps, a faster sale.</span>
    </div>
  );
}

/** Port of ZenoBeforeAfter in sell_zeno_boost_card.dart (upsell preview). */
export function ZenoBeforeAfterPreview({ category, subcategory }: { category: string; subcategory?: string | null }) {
  const { before, after } = zenoExampleFor(category, subcategory);
  return (
    <div className="sl-upsell-preview" data-testid="zeno-before-after">
      <div className="sl-upsell-preview-kicker">FOR EXAMPLE</div>
      <div className="sl-upsell-before">
        <X size={14} color="#EF4444" aria-hidden="true" />
        <span>&quot;{before}&quot;</span>
      </div>
      <div className="sl-upsell-after">
        <Sparkles size={14} color="#10B981" aria-hidden="true" />
        <div>
          {after.map((line) => (
            <div key={line} className="sl-desc-line">
              <BrandLabelValue text={line} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Port of ZenoLockedRange in sell_zeno_boost_card.dart. */
export function ZenoLockedRangePreview() {
  return (
    <div className="sl-upsell-preview" data-testid="zeno-locked-range">
      <div className="sl-locked-range-head">
        <Verified size={13} color="#10B981" aria-hidden="true" />
        <span>SIMILAR LIVE LISTINGS ON BROKA</span>
      </div>
      <div className="sl-locked-range-values" aria-hidden="true">
        <span>KES </span><i className="sl-redact" style={{ width: 54 }} /><span> - KES </span><i className="sl-redact" style={{ width: 54 }} />
      </div>
      <div className="sl-range-track sl-mt-10" aria-hidden="true" />
      <div className="sl-locked-range-caption">Zeno&apos;s asking price for yours, and why</div>
    </div>
  );
}

export { CheckCircle2 };
