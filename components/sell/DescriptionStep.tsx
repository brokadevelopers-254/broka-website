"use client";

import { useEffect, useRef } from "react";
import { CheckCircle2, Plus } from "lucide-react";
import { SellLabel, SellZenoBoostCard } from "./SellPrimitives";
import { SellStepScaffold } from "./SellStepScaffold";
import { ListingDetailsText } from "@/lib/sell/details-text";
import { SELL_LIMITS, type SellWizardData } from "@/lib/sell/types";

const PROMPTS_BY_CATEGORY: Record<string, string[]> = {
  Land: ["Title deed: ", "Distance from the main road: ", "Water and power: ", "Neighbourhood: "],
  Agriculture: ["Harvested / made: ", "Quality: ", "Minimum order: ", "Packaging: "],
  "Food and food stuffs": ["Harvested / made: ", "Quality: ", "Minimum order: ", "Packaging: "],
  Automobiles: ["Mileage and service history: ", "Known issues: ", "Logbook: ", "Why selling: "],
  Property: ["Rooms: ", "Amenities: ", "Nearby: ", "Available from: "],
  Services: ["What I do: ", "Experience: ", "Areas I cover: ", "Availability: "],
};

const DEFAULT_PROMPTS = ["Condition: ", "What's included: ", "Why I'm selling: ", "Age / how long used: "];

export function promptsFor(category: string, subcategoryName?: string | null): string[] {
  if (subcategoryName?.startsWith("Mtumba")) {
    return ["Grade: ", "What's in the bale: ", "Sizes: ", "Minimum order: "];
  }
  return PROMPTS_BY_CATEGORY[category] ?? DEFAULT_PROMPTS;
}

export function DescriptionStep({
  data,
  onDataChange,
  onNext,
  onBack,
  onZenoWrite,
  zenoWriting,
  premiumLocked,
  premiumBadge,
  premiumFreeTry,
  premiumFootnote,
  error = null,
}: {
  data: SellWizardData;
  onDataChange: (next: SellWizardData) => void;
  onNext: () => void;
  onBack: () => void;
  onZenoWrite: () => void;
  zenoWriting: boolean;
  premiumLocked: boolean;
  premiumBadge: string | null;
  premiumFreeTry: boolean;
  premiumFootnote: string | null;
  error?: string | null;
}) {
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const ranInit = useRef(false);

  useEffect(() => {
    if (ranInit.current) return;
    ranInit.current = true;
    const d = dataRef.current;
    const lines = ListingDetailsText.compose({
      condition: d.condition,
      attributes: d.attributes,
      maxLength: SELL_LIMITS.maxDescriptionLength,
    });
    let nextText = d.description;
    let nextAuto = d.autoDescription;
    if (d.description.trim().length === 0) {
      nextText = lines;
      nextAuto = lines;
    } else if (d.autoDescription && lines !== d.autoDescription && d.description.includes(d.autoDescription)) {
      const replaced = d.description.replaceAll(d.autoDescription, lines);
      if (replaced.length <= SELL_LIMITS.maxDescriptionLength) {
        nextText = replaced;
        nextAuto = lines;
      }
    }
    if (nextText !== d.description || nextAuto !== d.autoDescription) {
      onDataChange({ ...d, description: nextText, autoDescription: nextAuto });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const detailsIn = Boolean(data.autoDescription && data.description.includes(data.autoDescription));
  const prompts = promptsFor(data.category, data.subcategoryName);

  const addPrompt = (prompt: string) => {
    const cur = data.description;
    const sep = !cur || cur.endsWith("\n") ? "" : "\n";
    const next = cur + sep + prompt;
    if (next.length > SELL_LIMITS.maxDescriptionLength) return;
    onDataChange({ ...data, description: next });
    window.setTimeout(() => {
      const el = areaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    }, 0);
  };

  return (
    <SellStepScaffold
      step={4}
      title="Description"
      subtitle="Say what the photos can't. Honest detail gets serious buyers - and avoids disputes."
      error={error}
      onNext={onNext}
      onBack={onBack}
    >
      <SellZenoBoostCard
        testId="sell-zeno-describe"
        icon="sparkles"
        title={zenoWriting ? "Zeno is studying your photo…" : "Let Zeno write it from your photo"}
        benefit="Clear, detailed descriptions sell faster."
        badge={premiumBadge}
        locked={premiumLocked}
        busy={zenoWriting}
        footnote={premiumFootnote}
        ribbon={premiumFreeTry ? "FIRST ONE FREE" : undefined}
        cta={premiumLocked ? "Unlock" : premiumFreeTry ? "Try free" : "Write it"}
        onTap={onZenoWrite}
      />

      <div className="sl-space-section" />

      <div className="sl-row-between">
        <SellLabel htmlFor="sell-desc-textarea">DESCRIPTION  (OPTIONAL)</SellLabel>
        <span className="sl-label-side-hint">Helps buyers decide</span>
      </div>
      <div className="sl-space-label" />

      {detailsIn && (
        <div className="sl-details-in-note" data-testid="sell-description-details-in" role="status">
          <CheckCircle2 size={16} color="#34D399" aria-hidden="true" />
          <span>Your details are already in it. Add anything else buyers should know - or tap Next, it&apos;s ready to go.</span>
        </div>
      )}

      <textarea
        ref={areaRef}
        id="sell-desc-textarea"
        data-testid="sell-description-field"
        rows={7}
        maxLength={SELL_LIMITS.maxDescriptionLength}
        value={data.description}
        onChange={(e) => onDataChange({ ...data, description: e.target.value })}
        placeholder="Condition, features, what's included, why you're selling…"
        className="sl-textarea"
      />

      <div className="sl-space-section" />
      <SellLabel>TAP TO ADD</SellLabel>
      <div className="sl-space-label" />
      <div className="sl-chip-wrap">
        {prompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            className="sl-chip sl-prompt-chip"
            onClick={() => addPrompt(prompt)}
          >
            <Plus size={14} aria-hidden="true" />
            {prompt.replace(": ", "")}
          </button>
        ))}
      </div>
    </SellStepScaffold>
  );
}
