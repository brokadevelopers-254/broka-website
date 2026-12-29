"use client";

import { useState } from "react";
import { Edit3, Store as StoreIcon } from "lucide-react";
import { BUSINESS_CATEGORIES, businessDisplayName, joinBusinessCategories } from "@/lib/auth/shared";
import { CategoryMultiSelect } from "@/components/ui/CategoryMultiSelect";
import { friendlyStoreError, storeFetch } from "@/lib/store-setup/api";
import { Hint, StoreWizardScaffold, TextField } from "./StoreWizardScaffold";

type BizStep = "name" | "category" | "location" | "description" | "preview";
const STEPS: BizStep[] = ["name", "category", "location", "description", "preview"];

const TITLES: Record<BizStep, string> = {
  name: "Business Name",
  category: "What You Sell",
  location: "Location",
  description: "About the Business",
  preview: "Your Business Name",
};

const SUBTITLES: Record<BizStep, string> = {
  name: "What is your business called?",
  category: "Buyers use this to find you",
  location: "The area buyers would come to",
  description: "Optional, but recommended — Zeno uses this to represent you",
  preview: "This is how buyers will see your business",
};

/** Port of StartSellingScreen(forStore: true). */
export function BusinessSetupFlow({ onDone }: { onDone: (completed: boolean) => void }) {
  const [index, setIndex] = useState(0);
  const [name, setName] = useState("");
  const [categories, setCategories] = useState<string[]>(["Electronics"]);
  const [otherCategory, setOtherCategory] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const step = STEPS[index]!;
  const effectiveCategories = categories
    .map((c) => (c === "Other" ? otherCategory.trim() : c.trim()))
    .filter(Boolean);
  const effectiveCategory = joinBusinessCategories(effectiveCategories);
  const displayName = businessDisplayName(name, effectiveCategory, location);

  async function submit() {
    setSubmitting(true);
    setError(null);
    try {
      await storeFetch("auth/upgrade-to-seller", {
        method: "POST",
        body: {
          seller_tier: "long_term",
          business_name: name.trim(),
          business_category: effectiveCategory,
          business_location: location.trim(),
          business_description: description.trim(),
        },
      });
      onDone(true);
    } catch (err) {
      setSubmitting(false);
      setError(friendlyStoreError(err, "Couldn't finish setting up. Please try again."));
    }
  }

  const next = () => {
    const problem =
      step === "name" && !name.trim() ? "Please enter your business name" :
      step === "category" && categories.length === 0
        ? "Select at least one category for what you sell"
        : step === "category" && categories.includes("Other") && !otherCategory.trim()
          ? "Describe what you sell in the Other category" :
      step === "location" && !location.trim() ? "Please enter your immediate location" : null;
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    if (index === STEPS.length - 1) {
      void submit();
    } else {
      setIndex((i) => i + 1);
    }
  };

  const back = index > 0 ? () => { setIndex((i) => i - 1); setError(null); } : undefined;

  return (
    <StoreWizardScaffold
      flowTitle="Set up your business"
      position={index}
      total={STEPS.length}
      title={TITLES[step]}
      subtitle={SUBTITLES[step]}
      onClose={() => onDone(false)}
      onBack={back}
      onNext={next}
      nextLabel={index === STEPS.length - 1 ? "On to my store" : "Continue"}
      nextIcon={index === STEPS.length - 1 ? "store" : "arrow"}
      loading={submitting}
      error={error}
      stepKey={`biz-${step}`}
    >
      {step === "name" && (
        <div data-testid="business-step-name">
          <TextField label="Business name" value={name} onChange={setName} icon={<StoreIcon size={18} />} autoFocus fieldTestId="business-name-field" />
          <div style={{ height: 10 }} />
          <Hint tone="plain" text="Online stores are for businesses, so your business comes first. Buying stays exactly the same." />
        </div>
      )}

      {step === "category" && (
        <div data-testid="business-step-category">
          <div className="ss-input-box ss-select-box">
            <span className="ss-input-label" id="biz-category-label">Business category</span>
            <CategoryMultiSelect
              options={BUSINESS_CATEGORIES}
              selected={categories}
              onChange={setCategories}
              label="Business category"
              variant="store"
              testIdPrefix="business-category"
            />
          </div>
          {categories.includes("Other") && (
            <div style={{ marginTop: 14 }}>
              <TextField label="Describe what you sell" value={otherCategory} onChange={setOtherCategory} icon={<Edit3 size={18} />} autoFocus fieldTestId="business-other-category-field" />
            </div>
          )}
          <div style={{ height: 10 }} />
          <Hint tone="plain" text="Pick every category you sell in — one or more. These become part of your business name, and they are how buyers filter for what you sell." />
        </div>
      )}

      {step === "location" && (
        <div data-testid="business-step-location">
          <TextField label="Immediate location" value={location} onChange={setLocation} icon={<StoreIcon size={18} />} autoFocus fieldTestId="business-location-field" />
          <div style={{ height: 10 }} />
          <Hint tone="plain" text="The estate, street or town buyers would come to — not the whole county. Specific beats broad here." />
        </div>
      )}

      {step === "description" && (
        <div data-testid="business-step-description">
          <TextField label="About the business (optional)" value={description} onChange={setDescription} multiline rows={4} fieldTestId="business-description-field" />
          <div style={{ display: "flex", justifyContent: "center", marginTop: 12 }}>
            <button type="button" className="ss-text-btn ss-mid" data-testid="business-skip-description" onClick={() => { setIndex(4); setError(null); }}>Skip — add it later</button>
          </div>
        </div>
      )}

      {step === "preview" && (
        <div data-testid="business-step-preview">
          <div className="ss-biz-preview">
            <div className="ss-biz-preview-label">Your business will appear as</div>
            <div className="ss-biz-preview-val">{displayName || "—"}</div>
          </div>
          <p style={{ fontSize: 12.5, color: "#A5B4D4", margin: "14px 0 12px" }}>Not quite right? Tap any part to change it.</p>
          {(
            [
              ["Business name", name, 0],
              ["What you sell", effectiveCategory, 1],
              ["Location", location, 2],
              ["Description", description || "Not added", 3],
            ] as Array<[string, string, number]>
          ).map(([label, val, targetIdx]) => (
            <button key={label} type="button" className="ss-biz-edit-row" onClick={() => { setIndex(targetIdx); setError(null); }}>
              <span className="ss-biz-edit-label">{label}</span>
              <span style={{ flex: 1 }}>{val || "—"}</span>
              <Edit3 size={15} color="#A5B4D4" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </StoreWizardScaffold>
  );
}
