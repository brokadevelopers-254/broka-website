"use client";

import { useEffect, useMemo, useState } from "react";
import { Store } from "lucide-react";
import { SellCard, SellLabel } from "./SellPrimitives";
import { SellStepScaffold } from "./SellStepScaffold";
import { LaunchOfferBanner, StoreCoveredBanner } from "./SellBanners";
import { sellFetch } from "@/lib/sell/client";
import { isStepComplete, SELL_STEP, sellStepTitle } from "@/lib/sell/flow";
import { formatKes, parseKesInput } from "@/lib/sell/format";
import { LandSize } from "@/lib/sell/land-size";
import { launchOfferFromJson, type LaunchOffer } from "@/lib/sell/listing-fee";
import { PriceUnits } from "@/lib/sell/price-unit";
import { storeFromJson, storeMayHold, type StoreSummary } from "@/lib/sell/store";
import {
  descriptionToPost,
  hasShowcase,
  isDeliverableCategory,
  isLandListing,
  locationText,
  type SellWizardData,
} from "@/lib/sell/types";

/** Exact inPlaceTitle from utils/handover.dart. */
export const IN_PLACE_TITLE = "Viewed on site";

function capFirst(s: string): string {
  return s ? `${s[0]!.toUpperCase()}${s.slice(1)}` : s;
}

export function ReviewStep({
  data,
  onDataChange,
  photoUrls,
  coverUrl,
  onNext,
  onBack,
  presetStoreId,
}: {
  data: SellWizardData;
  onDataChange: (next: SellWizardData) => void;
  photoUrls: Record<string, string>;
  coverUrl?: string | null;
  onNext: () => void;
  onBack: () => void;
  presetStoreId?: string | null;
}) {
  const [error, setError] = useState<string | null>(null);
  const [myStore, setMyStore] = useState<StoreSummary | null>(null);
  const [listingOffer, setListingOffer] = useState<LaunchOffer | null>(null);

  useEffect(() => {
    let cancelled = false;
    sellFetch<unknown>("stores/mine")
      .then((res) => {
        if (cancelled) return;
        const store = storeFromJson(res);
        setMyStore(store);
        if (data.storeId != null && (store == null || store.id !== data.storeId || !storeMayHold(store, data.category))) {
          onDataChange({ ...data, storeId: null });
        } else if (presetStoreId && store && store.id === presetStoreId && data.storeId !== presetStoreId && storeMayHold(store, data.category)) {
          onDataChange({ ...data, storeId: presetStoreId });
        }
      })
      .catch(() => {
        // A failed lookup just means no selector shows, as on Flutter.
      });
    sellFetch<Record<string, unknown>>("pricing/launch-offers")
      .then((res) => {
        if (cancelled || !res) return;
        setListingOffer(launchOfferFromJson(res.listing_free, false));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const storeCanHold = myStore != null && storeMayHold(myStore, data.category);
  const amount = parseKesInput(data.price);
  const quantity = Number.parseInt(data.quantity, 10) || 1;
  const land = isLandListing(data) ? LandSize.describe(data.attributes) : null;

  const rows: Array<[string, string]> = useMemo(() => {
    const out: Array<[string, string]> = [
      ["Name", data.name],
      ["Category", data.subcategoryName != null ? `${data.category} → ${data.subcategoryName}` : data.category],
    ];
    if (land != null) out.push(["Land size", land]);
    if (data.condition != null) out.push(["Condition", capFirst(data.condition)]);
    for (const [k, v] of Object.entries(data.attributes)) {
      if (v.trim().length > 0 && !LandSize.fieldNames.has(k)) {
        out.push([capFirst(k.replace(/_/g, " ")), v]);
      }
    }
    out.push(["Type", "Direct sale"]);
    out.push(["Price", amount == null ? data.price : PriceUnits.priceLabel(formatKes(amount), data.priceUnit)]);
    out.push(["Negotiable", data.priceNegotiable === false ? "No - fixed price" : "Yes - open to offers"]);
    out.push(["Available", PriceUnits.quantity(quantity, data.priceUnit)]);
    out.push([
      "Delivery",
      !isDeliverableCategory(data.category)
        ? IN_PLACE_TITLE
        : data.deliveryAvailable === true
          ? data.deliveryNote.length === 0
            ? "Can arrange"
            : `Can arrange - ${data.deliveryNote}`
          : "Buyer picks up",
    ]);
    out.push(["Location", locationText(data)]);
    const desc = descriptionToPost(data);
    if (desc) out.push(["Description", desc]);
    return out;
  }, [data, land, amount, quantity]);

  const handleNext = () => {
    for (let step = SELL_STEP.photos; step < SELL_STEP.review; step++) {
      if (!isStepComplete(step, data)) {
        setError(`Go back to ${sellStepTitle(step)} - something there still needs an answer.`);
        return;
      }
    }
    setError(null);
    onNext();
  };

  const coverSrc = data.showcaseLocalPath != null ? coverUrl : data.showcasePreviewUrl;

  return (
    <SellStepScaffold
      step={9}
      title="Review"
      subtitle="Check everything. Tap Back to fix any step."
      error={error}
      onNext={handleNext}
      onBack={onBack}
      nextLabel="LOOKS GOOD"
    >
      {hasShowcase(data) && coverSrc && (
        <>
          <SellLabel>{data.showcaseImageSource === "ai" ? "✨ AI COVER" : "COVER"}</SellLabel>
          <div className="sl-space-label" />
          <div className="sl-review-cover">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={coverSrc} alt="Listing cover" className="sl-holo-img" />
          </div>
          <div className="sl-space-section" />
        </>
      )}

      <SellLabel>PHOTOS</SellLabel>
      <div className="sl-space-label" />
      <div className="sl-review-photos" aria-label="Listing photos">
        {data.verifiedPhotoIds.map((id, i) => (
          <div key={id} className="sl-review-thumb">
            {photoUrls[id] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoUrls[id]} alt={`Listing photo ${i + 1}`} className="sl-photo-img" />
            ) : null}
          </div>
        ))}
      </div>
      <div className="sl-space-section" />

      {myStore != null && storeCanHold ? (
        <>
          <SellLabel>LIST UNDER</SellLabel>
          <div className="sl-space-label" />
          <div className="sl-store-toggle" role="group" aria-label="List under">
            <button
              type="button"
              data-testid="sell-store-none"
              className={`sl-store-chip${data.storeId == null ? " sl-store-chip-on" : ""}`}
              aria-pressed={data.storeId == null}
              onClick={() => onDataChange({ ...data, storeId: null })}
            >
              No Store
            </button>
            <button
              type="button"
              data-testid="sell-store-mine"
              className={`sl-store-chip${data.storeId === myStore.id ? " sl-store-chip-on" : ""}`}
              aria-pressed={data.storeId === myStore.id}
              onClick={() => onDataChange({ ...data, storeId: myStore.id })}
            >
              {myStore.name}
            </button>
          </div>
          <div className="sl-space-section" />
        </>
      ) : myStore != null ? (
        <>
          <div className="sl-store-note" data-testid="sell-store-not-for-category">
            <Store size={18} color="#8A9BBF" aria-hidden="true" />
            <p>{`${data.category} listings can't go in ${myStore.name}, so this one posts as your own listing.`}</p>
          </div>
          <div className="sl-space-section" />
        </>
      ) : null}

      {data.storeId != null ? (
        <StoreCoveredBanner storeName={myStore?.name} />
      ) : listingOffer ? (
        <LaunchOfferBanner offer={listingOffer} />
      ) : null}
      {(data.storeId != null || (listingOffer != null && listingOffer.limit > 0 && listingOffer.remaining > 0 && listingOffer.alreadyClaimed !== true)) && (
        <div className="sl-space-section" />
      )}

      <SellCard>
        <dl className="sl-review-rows" data-testid="sell-review-card">
          {rows.map(([label, value]) => (
            <div key={label} className="sl-review-row">
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </SellCard>
    </SellStepScaffold>
  );
}
