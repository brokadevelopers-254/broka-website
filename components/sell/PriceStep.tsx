"use client";

import { useState } from "react";
import { Eye } from "lucide-react";
import { SellChoiceCard, SellLabel, SellZenoBoostCard } from "./SellPrimitives";
import { SellStepScaffold } from "./SellStepScaffold";
import { formatKes, formatKesInputDisplay, maxListingPriceKes, parseKesInput } from "@/lib/sell/format";
import { PriceUnits } from "@/lib/sell/price-unit";
import type { SellWizardData } from "@/lib/sell/types";

export function PriceStep({
  data,
  onDataChange,
  onNext,
  onBack,
  onPriceWithZeno,
  premiumBadge,
  pricingLocked,
  checksFootnote,
}: {
  data: SellWizardData;
  onDataChange: (next: SellWizardData) => void;
  onNext: () => void;
  onBack: () => void;
  onPriceWithZeno: () => void;
  premiumBadge: string | null;
  pricingLocked: boolean;
  checksFootnote: string | null;
}) {
  const suggestions = PriceUnits.suggestionsFor(data.category, data.subcategoryName);
  const initialCustom = data.priceUnit != null && !suggestions.includes(data.priceUnit);
  const [customUnit, setCustomUnit] = useState(initialCustom);
  const [unitRaw, setUnitRaw] = useState(() => (initialCustom ? data.priceUnit ?? "" : ""));
  const [error, setError] = useState<string | null>(null);

  const amount = parseKesInput(data.price);

  const setUnitChoice = (unit: string | null, custom = false, rawText?: string) => {
    setError(null);
    setCustomUnit(custom);
    const nextRaw = custom ? rawText ?? "" : "";
    setUnitRaw(nextRaw);
    onDataChange({ ...data, priceUnit: custom ? PriceUnits.clean(nextRaw) : unit });
  };

  const handleNext = () => {
    if (amount == null || amount <= 0) {
      setError("Enter a valid asking price.");
      return;
    }
    if (amount > maxListingPriceKes) {
      setError(`The price can't be more than ${formatKes(maxListingPriceKes)} on BROKA.`);
      return;
    }
    const unitProblem = customUnit ? PriceUnits.problem(unitRaw) : null;
    if (unitProblem) {
      setError(unitProblem);
      return;
    }
    if (data.priceNegotiable == null) {
      setError("Say whether the price is fixed or open to offers.");
      return;
    }
    setError(null);
    onNext();
  };

  return (
    <SellStepScaffold
      step={5}
      title="Price"
      subtitle="What you want for it - and what that price buys."
      error={error}
      onNext={handleNext}
      onBack={onBack}
    >
      <SellZenoBoostCard
        testId="sell-zeno-price"
        icon="insights"
        title="Price it to sell with Zeno"
        benefit="Listings priced right from the start sell faster."
        badge={premiumBadge}
        locked={pricingLocked}
        footnote={checksFootnote}
        cta={pricingLocked ? "Unlock" : "Price it"}
        onTap={onPriceWithZeno}
      />

      <div className="sl-space-section" />

      <SellLabel htmlFor="sell-price-input">ASKING PRICE (KES)</SellLabel>
      <div className="sl-space-label" />
      <div className="sl-kes-input-wrap">
        <span className="sl-kes-prefix" aria-hidden="true">KES</span>
        <input
          id="sell-price-input"
          data-testid="sell-price-field"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={formatKesInputDisplay(data.price)}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "").slice(0, 9).replace(/^0+(?=\d)/, "");
            setError(null);
            onDataChange({ ...data, price: digits });
          }}
          placeholder="e.g. 3,500"
          className="sl-kes-input"
        />
      </div>

      <div className="sl-space-section" />
      <SellLabel>THE PRICE IS FOR</SellLabel>
      <div className="sl-space-label" />
      <div className="sl-chip-wrap">
        <button
          type="button"
          data-testid="sell-unit-whole"
          aria-pressed={!customUnit && data.priceUnit == null}
          className={`sl-chip${!customUnit && data.priceUnit == null ? " sl-chip-selected" : ""}`}
          onClick={() => setUnitChoice(null)}
        >
          The whole item
        </button>
        {suggestions.map((unit) => {
          const sel = !customUnit && data.priceUnit === unit;
          return (
            <button
              key={unit}
              type="button"
              data-testid={`sell-unit-${unit}`}
              aria-pressed={sel}
              className={`sl-chip${sel ? " sl-chip-selected" : ""}`}
              onClick={() => setUnitChoice(unit)}
            >
              Per {unit}
            </button>
          );
        })}
        <button
          type="button"
          data-testid="sell-unit-other"
          aria-pressed={customUnit}
          className={`sl-chip${customUnit ? " sl-chip-selected" : ""}`}
          onClick={() => setUnitChoice(null, true, "")}
        >
          Other…
        </button>
      </div>

      {customUnit && (
        <div className="sl-custom-unit-wrap">
          <div className="sl-kes-input-wrap sl-unit-custom-wrap">
            <span className="sl-unit-prefix" aria-hidden="true">per</span>
            <input
              data-testid="sell-unit-field"
              type="text"
              aria-label="Custom price unit"
              maxLength={PriceUnits.maxLength}
              autoFocus
              value={unitRaw}
              onChange={(e) => setUnitChoice(null, true, e.target.value)}
              placeholder="e.g. crate, dozen, trip"
              className="sl-unit-input"
            />
          </div>
        </div>
      )}

      {amount != null && amount > 0 && !customUnit && (
        <div className="sl-price-preview" data-testid="price-unit-preview">
          <Eye size={17} color="#A78BFA" aria-hidden="true" />
          <span>
            Buyers see <strong>{PriceUnits.priceLabel(formatKes(amount), data.priceUnit)}</strong>
          </span>
        </div>
      )}
      {amount != null && amount > 0 && customUnit && !PriceUnits.problem(unitRaw) && (
        <div className="sl-price-preview" data-testid="price-unit-preview">
          <Eye size={17} color="#A78BFA" aria-hidden="true" />
          <span>
            Buyers see <strong>{PriceUnits.priceLabel(formatKes(amount), PriceUnits.clean(unitRaw))}</strong>
          </span>
        </div>
      )}

      <div className="sl-space-section" />
      <SellLabel>IS THE PRICE NEGOTIABLE?</SellLabel>
      <div className="sl-space-label" />
      <div className="sl-stack-12">
        <SellChoiceCard
          testId="sell-negotiable-yes"
          emoji="🤝"
          title="Open to offers"
          subtitle="Buyers can make offers - Zeno brings you each one to accept or counter."
          accent="#10B981"
          selected={data.priceNegotiable === true}
          onClick={() => {
            setError(null);
            onDataChange({ ...data, priceNegotiable: true });
          }}
        />
        <SellChoiceCard
          testId="sell-negotiable-no"
          emoji="🔒"
          title="Fixed price"
          subtitle="Zeno tells buyers the price is final - no haggling."
          accent="#3B82F6"
          selected={data.priceNegotiable === false}
          onClick={() => {
            setError(null);
            onDataChange({ ...data, priceNegotiable: false });
          }}
        />
      </div>
    </SellStepScaffold>
  );
}
