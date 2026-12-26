"use client";

import { useState } from "react";
import { SellCard, SellChoiceCard, SellLabel } from "./SellPrimitives";
import { SellStepScaffold } from "./SellStepScaffold";
import { PriceUnits } from "@/lib/sell/price-unit";
import { isDeliverableCategory, type SellWizardData } from "@/lib/sell/types";

export function StockStep({
  data,
  onDataChange,
  onNext,
  onBack,
}: {
  data: SellWizardData;
  onDataChange: (next: SellWizardData) => void;
  onNext: () => void;
  onBack: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const deliverable = isDeliverableCategory(data.category);
  const unitWord = data.priceUnit == null ? "items" : PriceUnits.plural(data.priceUnit);
  const qty = Number.parseInt(data.quantity, 10);

  const handleNext = () => {
    if (!Number.isFinite(qty) || qty < 1 || qty > 1_000_000) {
      setError("Enter how many you have - at least 1.");
      return;
    }
    if (deliverable && data.deliveryAvailable == null) {
      setError("Say whether you can arrange delivery.");
      return;
    }
    setError(null);
    onDataChange({
      ...data,
      deliveryAvailable: deliverable ? data.deliveryAvailable : null,
      deliveryNote: deliverable && data.deliveryAvailable === true ? data.deliveryNote.trim() : "",
    });
    onNext();
  };

  return (
    <SellStepScaffold
      step={6}
      title="Stock & delivery"
      subtitle="How many you have, and how the buyer gets it."
      error={error}
      onNext={handleNext}
      onBack={onBack}
    >
      <SellLabel htmlFor="sell-qty-input">HOW MANY {unitWord.toUpperCase()} DO YOU HAVE?</SellLabel>
      <div className="sl-space-label" />
      <div className="sl-kes-input-wrap">
        <input
          id="sell-qty-input"
          data-testid="sell-quantity-field"
          type="text"
          inputMode="numeric"
          maxLength={7}
          value={data.quantity}
          onFocus={(e) => e.target.select()}
          onClick={(e) => e.currentTarget.select()}
          onChange={(e) => {
            setError(null);
            onDataChange({ ...data, quantity: e.target.value.replace(/\D/g, "").slice(0, 7) });
          }}
          placeholder="e.g. 50"
          className="sl-kes-input sl-qty-input"
        />
        <span className="sl-unit-suffix">{unitWord}</span>
      </div>
      <p className="sl-qty-helper" data-testid="quantity-helper">
        {Number.isFinite(qty) && qty >= 1
          ? `Buyers will see ${PriceUnits.quantity(qty, data.priceUnit)} available`
          : "Enter the total you have - at least 1."}
      </p>

      {data.priceUnit == null && Number.isFinite(qty) && qty > 1 && (
        <div className="sl-warning-note" role="note">
          Selling several? If your price is for one of them, set &quot;The price is for&quot; on the Price step - so buyers see &quot;KES 3,500 / bag&quot;, not one price for the lot.
        </div>
      )}

      <div className="sl-space-section" />
      <SellLabel>
        {deliverable ? "CAN YOU ARRANGE DELIVERY IF A BUYER NEEDS IT?" : "HOW THE BUYER GETS IT"}
      </SellLabel>
      <div className="sl-space-label" />

      {!deliverable ? (
        <SellCard testId="sell-delivery-in-place">
          <div className="sl-inplace-card">
            <span className="sl-inplace-emoji" aria-hidden="true">📍</span>
            <p className="sl-note-text-block">
              Land and property aren&apos;t delivered. Buyers view it where it is, and ownership passes by a title transfer - BROKA asks the buyer about the documents before your money is released.
            </p>
          </div>
        </SellCard>
      ) : (
        <div className="sl-stack-12">
          <SellChoiceCard
            testId="sell-delivery-yes"
            emoji="🚚"
            title="Yes, I can arrange delivery"
            subtitle="You and the buyer agree the cost and the date in the chat."
            accent="#10B981"
            selected={data.deliveryAvailable === true}
            onClick={() => {
              setError(null);
              onDataChange({ ...data, deliveryAvailable: true });
            }}
          />
          <SellChoiceCard
            testId="sell-delivery-no"
            emoji="📍"
            title="No, the buyer picks it up"
            subtitle="Buyers see the area it's in and collect it there."
            accent="#3B82F6"
            selected={data.deliveryAvailable === false}
            onClick={() => {
              setError(null);
              onDataChange({ ...data, deliveryAvailable: false, deliveryNote: "" });
            }}
          />
          {data.deliveryAvailable === true && (
            <div className="sl-mt-14">
              <SellLabel htmlFor="sell-delivery-note">WHERE CAN YOU DELIVER?  (OPTIONAL)</SellLabel>
              <div className="sl-space-label" />
              <input
                id="sell-delivery-note"
                data-testid="sell-delivery-note"
                type="text"
                maxLength={120}
                value={data.deliveryNote}
                onChange={(e) => onDataChange({ ...data, deliveryNote: e.target.value })}
                placeholder="e.g. Within Nairobi, or countrywide by courier"
                className="sl-input"
              />
            </div>
          )}
        </div>
      )}
    </SellStepScaffold>
  );
}
