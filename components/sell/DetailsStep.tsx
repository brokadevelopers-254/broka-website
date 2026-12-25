"use client";

import { useEffect, useState } from "react";
import { SellCard, SellLabel } from "./SellPrimitives";
import { SellStepScaffold } from "./SellStepScaffold";
import { sellFetch } from "@/lib/sell/client";
import { LandSize } from "@/lib/sell/land-size";
import {
  fieldSuggests,
  filterFieldsFromJson,
  orderedFields,
  type CategoryFilterField,
} from "@/lib/sell/details-text";
import { isLandListing, SELL_LIMITS, type SellWizardData } from "@/lib/sell/types";

const NO_CONDITION = new Set(["land", "property", "services", "food and food stuffs"]);

export function nameHintFor(category: string, subcategoryName?: string | null): string {
  switch (category) {
    case "Automobiles":
      return "e.g. Toyota Probox 2014, well maintained";
    case "Land":
      return "e.g. ⅛ acre plot in Kitengela, ready title";
    case "Agriculture":
      return "e.g. Dry maize, 90kg bags";
    case "Fashion":
      return subcategoryName?.startsWith("Mtumba") ? "e.g. Grade 1 ladies tops bale, 45kg" : "e.g. Leather jacket, size M";
    case "Property":
      return "e.g. 2 bedroom apartment in Kilimani";
    case "Electronics":
      return "e.g. Samsung Galaxy A54, 128GB";
    case "Services":
      return "e.g. House cleaning, Nairobi";
    default:
      return "What are you selling?";
  }
}

function fieldPlainLabel(fieldName: string): string {
  const s = fieldName.replace(/_/g, " ");
  return s ? `${s[0]!.toUpperCase()}${s.slice(1)}` : s;
}

export function DetailsStep({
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
  const targetId = data.subcategoryId ?? data.categoryId;
  const [fields, setFields] = useState<CategoryFilterField[]>([]);
  const [loadingFields, setLoadingFields] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!targetId) {
      setFields([]);
      return;
    }
    let cancelled = false;
    setLoadingFields(true);
    sellFetch<unknown>(`/categories/${encodeURIComponent(targetId)}/filters`)
      .then((res) => {
        if (cancelled) return;
        setFields(orderedFields(filterFieldsFromJson(res)));
        setLoadingFields(false);
      })
      .catch(() => {
        if (cancelled) return;
        setFields([]);
        setLoadingFields(false);
      });
    return () => {
      cancelled = true;
    };
  }, [targetId]);

  const isLand = isLandListing(data);
  const askCondition = !NO_CONDITION.has(data.category.toLowerCase());
  const subOrCat = data.subcategoryName ?? data.category;
  const landDescribe = LandSize.describe(data.attributes);

  const setAttr = (key: string, value: string) => {
    const attrs = { ...data.attributes };
    if (value.trim().length === 0) delete attrs[key];
    else {
      attrs[key] = value;
      // Brand-first field order, matching _orderAttributes().
      const ordered: Record<string, string> = {};
      for (const f of fields) {
        if (Object.prototype.hasOwnProperty.call(attrs, f.field_name)) ordered[f.field_name] = attrs[f.field_name]!;
      }
      for (const k of Object.keys(attrs)) {
        if (!Object.prototype.hasOwnProperty.call(ordered, k)) ordered[k] = attrs[k]!;
      }
      onDataChange({ ...data, attributes: ordered });
      return;
    }
    onDataChange({ ...data, attributes: attrs });
  };

  // onNext advances once validation passes and the optional non-condition category
  // clears its condition.

  return (
    <SellStepScaffold
      step={3}
      title="Details"
      subtitle={data.subcategoryName ? `${data.category} › ${data.subcategoryName}` : data.category}
      error={error}
      onNext={() => {
        if (data.name.trim().length < 3) {
          setError("Give the item a name of at least 3 characters.");
          return;
        }
        if (isLand) {
          const problem = LandSize.problem(data.attributes);
          if (problem) {
            setError(problem);
            return;
          }
        }
        setError(null);
        onDataChange(askCondition ? data : { ...data, condition: null });
        onNext();
      }}
      onBack={onBack}
    >
      <SellLabel htmlFor="sell-name-input">NAME</SellLabel>
      <div className="sl-space-label" />
      <input
        id="sell-name-input"
        data-testid="sell-name-field"
        type="text"
        maxLength={SELL_LIMITS.maxNameLength}
        value={data.name}
        onChange={(e) => {
          setError(null);
          onDataChange({ ...data, name: e.target.value });
        }}
        placeholder={nameHintFor(data.category, data.subcategoryName)}
        className="sl-input"
      />

      {isLand && (
        <>
          <div className="sl-space-section" />
          <SellCard highlight>
            <div className="sl-land-head">
              <span className="sl-land-label">📐 LAND SIZE (REQUIRED)</span>
              {landDescribe && <span className="sl-land-live" data-testid="land-size-preview">{landDescribe}</span>}
            </div>
            <div className="sl-space-label" />
            <input
              type="text"
              inputMode="decimal"
              aria-label="Land size value"
              data-testid="sell-land-size"
              value={data.attributes.land_size ?? ""}
              onChange={(e) => {
                setError(null);
                setAttr("land_size", e.target.value);
              }}
              placeholder="e.g. 0.5, 1, 2.5"
              className="sl-input"
            />
            <div className="sl-chip-wrap sl-space-label-top">
              {LandSize.units.map((u) => (
                <button
                  key={u.key}
                  type="button"
                  aria-pressed={LandSize.canonicalUnit(data.attributes.land_size_unit) === u.key}
                  className={`sl-chip${LandSize.canonicalUnit(data.attributes.land_size_unit) === u.key ? " sl-chip-selected" : ""}`}
                  onClick={() => {
                    setError(null);
                    setAttr("land_size_unit", u.key);
                  }}
                >
                  {u.label}
                </button>
              ))}
            </div>
            <p className="sl-note-text">
              A standard 50×100 ft plot is about ⅛ of an acre. Buyers filter land by size, so give the real figure.
            </p>
          </SellCard>
        </>
      )}

      {loadingFields && fields.length === 0 && (
        <div className="sl-space-section" aria-label="Loading item details">
          <div className="sl-skeleton-row" />
          <div className="sl-skeleton-row sl-skeleton-short" />
        </div>
      )}

      {fields.length > 0 && (
        <>
          <div className="sl-space-section" />
          <SellLabel>{subOrCat.toUpperCase()} DETAILS</SellLabel>
          <p className="sl-hint-small">Optional, but they help buyers find exactly what they want.</p>
          <div className="sl-space-label" />
          {fields.map((field) => (
            <DynamicFieldControl
              key={field.field_name}
              field={field}
              value={data.attributes[field.field_name]}
              subOrCat={subOrCat}
              onChange={(v) => {
                setError(null);
                setAttr(field.field_name, v);
              }}
            />
          ))}
        </>
      )}

      {askCondition && (
        <>
          <div className="sl-space-section" />
          <SellLabel>CONDITION</SellLabel>
          <div className="sl-space-label" />
          <div className="sl-three-col" role="group" aria-label="Condition">
            {(["new", "used", "refurbished"] as const).map((c) => (
              <button
                key={c}
                type="button"
                data-testid={`sell-condition-${c}`}
                aria-pressed={data.condition === c}
                className={`sl-condition-btn${data.condition === c ? " sl-condition-btn-selected" : ""}`}
                onClick={() => onDataChange({ ...data, condition: c })}
              >
                {c === "new" ? "New" : c === "used" ? "Used" : "Refurbished"}
              </button>
            ))}
          </div>
        </>
      )}
    </SellStepScaffold>
  );
}

function DynamicFieldControl({
  field,
  value,
  subOrCat,
  onChange,
}: {
  field: CategoryFilterField;
  value?: string;
  subOrCat: string;
  onChange: (v: string) => void;
}) {
  const label = fieldPlainLabel(field.field_name);
  const options = field.options ?? [];
  const picked = (() => {
    const v = value?.trim().toLowerCase();
    if (!v) return null;
    return options.find((o) => o.toLowerCase() === v) ?? null;
  })();

  const [typing, setTyping] = useState<boolean>(() => {
    const v = value?.trim() ?? "";
    if (!v) return false;
    return !options.some((o) => o.toLowerCase() === v.toLowerCase());
  });
  const [expanded, setExpanded] = useState<boolean>(() => {
    if (!picked) return false;
    return options.indexOf(picked) >= 8;
  });
  const [otherText, setOtherText] = useState(() => (typing ? value ?? "" : ""));

  if (fieldSuggests(field)) {
    const visible = expanded || options.length <= 9 ? options : options.slice(0, 8);
    const hidden = options.length - visible.length;
    const activePicked = typing ? null : picked;
    return (
      <div className="sl-field-block">
        <SellLabel>{label.toUpperCase()}</SellLabel>
        <p className="sl-hint-field">
          Buyers browse {subOrCat} by {field.field_name.replace(/_/g, " ")}. Pick one, or tap Other to type it.
        </p>
        <div className="sl-chip-wrap sl-field-chips">
          {visible.map((opt) => (
            <button
              key={opt}
              type="button"
              aria-pressed={activePicked === opt}
              className={`sl-chip${activePicked === opt ? " sl-chip-selected" : ""}`}
              onClick={() => {
                setTyping(false);
                onChange(activePicked === opt ? "" : opt);
              }}
            >
              {opt}
            </button>
          ))}
          {hidden > 0 && (
            <button type="button" className="sl-chip sl-chip-quiet" onClick={() => setExpanded(true)}>
              +{hidden} more
            </button>
          )}
          <button
            type="button"
            aria-pressed={typing}
            className={`sl-chip${typing ? " sl-chip-selected" : ""}`}
            onClick={() => {
              setTyping(true);
              onChange(otherText.trim());
            }}
          >
            Other
          </button>
        </div>
        {typing && (
          <div className="sl-mt-10">
            <input
              type="text"
              aria-label={`Type the ${label.toLowerCase()}`}
              placeholder={`Type the ${label.toLowerCase()}`}
              value={otherText}
              autoFocus
              onChange={(e) => {
                setOtherText(e.target.value);
                onChange(e.target.value);
              }}
              className="sl-input"
            />
          </div>
        )}
      </div>
    );
  }

  if (field.field_type === "select") {
    return (
      <div className="sl-field-block">
        <SellLabel>{label.toUpperCase()}</SellLabel>
        <div className="sl-chip-wrap sl-field-chips">
          {options.map((opt) => (
            <button
              key={opt}
              type="button"
              aria-pressed={value === opt}
              className={`sl-chip${value === opt ? " sl-chip-selected" : ""}`}
              onClick={() => onChange(opt)}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (field.field_type === "number_range") {
    return (
      <div className="sl-field-block">
        <label className="sl-label" htmlFor={`attr-${field.field_name}`}>{label.toUpperCase()}</label>
        <div className="sl-space-label" />
        <input
          id={`attr-${field.field_name}`}
          type="text"
          inputMode="decimal"
          value={value ?? ""}
          placeholder={field.field_name === "year" ? "e.g. 2018" : "Enter a number"}
          onChange={(e) => onChange(e.target.value)}
          className="sl-input"
        />
      </div>
    );
  }

  return (
    <div className="sl-field-block">
      <label className="sl-label" htmlFor={`attr-${field.field_name}`}>{label.toUpperCase()}</label>
      <div className="sl-space-label" />
      <input
        id={`attr-${field.field_name}`}
        type="text"
        value={value ?? ""}
        placeholder={`Enter ${label}`.toLowerCase()}
        onChange={(e) => onChange(e.target.value)}
        className="sl-input"
      />
    </div>
  );
}
