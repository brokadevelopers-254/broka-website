"use client";

import { useEffect, useState } from "react";
import { ChevronDown, List, Lock, MapPin, Pencil } from "lucide-react";
import { SellCard, SellLabel } from "./SellPrimitives";
import { SellStepScaffold } from "./SellStepScaffold";
import { ListPickerModal } from "./ListPickerModal";
import { canonicalCounty, canonicalSubcounty, counties, subcountiesOf } from "@/lib/sell/kenya-locations";
import type { SellWizardData } from "@/lib/sell/types";

const AREA_NOT_LISTED = "My area isn't listed";
const POPULAR_COUNTIES = ["Nairobi", "Mombasa", "Kiambu", "Nakuru", "Kisumu", "Machakos", "Kajiado", "Uasin Gishu"];

export function LocationStep({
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
  const initialCanonicalCounty = canonicalCounty(data.county);
  const initialAreaRaw = data.subcounty.trim();
  const initialListed = canonicalSubcounty(initialCanonicalCounty, initialAreaRaw);

  const [county, setCounty] = useState<string | null>(initialCanonicalCounty);
  const [areaText, setAreaText] = useState(initialListed ?? initialAreaRaw);
  const [typingArea, setTypingArea] = useState(Boolean(initialAreaRaw && !initialListed));
  const [picker, setPicker] = useState<"county" | "area" | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Mirror normalized county/area back into wizard data once on mount.
  useEffect(() => {
    const nextCounty = initialCanonicalCounty ?? "";
    const nextArea = (initialListed ?? initialAreaRaw).trim();
    if (data.county !== nextCounty || data.subcounty !== nextArea) {
      onDataChange({ ...data, county: nextCounty, subcounty: nextArea });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chooseCounty = (c: string) => {
    const changed = c !== county;
    const nextArea = changed ? "" : areaText;
    setCounty(c);
    if (changed) {
      setAreaText("");
      setTypingArea(false);
    }
    setError(null);
    onDataChange({ ...data, county: c, subcounty: nextArea.trim() });
  };

  const area = areaText.trim();
  const countyOptions = Array.from(counties);
  const areaOptions = [...subcountiesOf(county), AREA_NOT_LISTED];

  return (
    <SellStepScaffold
      step={7}
      title="Location"
      subtitle="Where the item is. Buyers see the area, never your address."
      error={error}
      onNext={() => {
        if (!county) {
          setError("Choose the county the item is in.");
          return;
        }
        if (!areaText.trim()) {
          setError(`Choose or type the area within ${county}.`);
          return;
        }
        setError(null);
        onDataChange({ ...data, county, subcounty: areaText.trim() });
        onNext();
      }}
      onBack={onBack}
    >
      <SellCard>
        <div className="sl-loc-intro">
          <span className="sl-loc-pin-orb" aria-hidden="true">📍</span>
          <span className="sl-loc-intro-text">
            <span className="sl-loc-intro-title">Where is it?</span>
            <span className="sl-loc-intro-sub">Buyers near it find it first.</span>
          </span>
          <span className="sl-country-pill">🇰🇪 Kenya</span>
        </div>
      </SellCard>

      <div className="sl-space-section" />
      <SellLabel>COUNTY</SellLabel>
      <div className="sl-space-label" />
      <button
        type="button"
        data-testid="sell-county-picker"
        className={`sl-loc-tile${county ? " sl-loc-tile-chosen" : ""}`}
        onClick={() => setPicker("county")}
      >
        <span className="sl-loc-tile-emoji" aria-hidden="true">🗺️</span>
        <span className={`sl-loc-tile-value${county ? " sl-loc-tile-value-on" : ""}`}>{county ?? "Choose a county"}</span>
        {county ? <Pencil size={18} color="#A78BFA" aria-hidden="true" /> : <ChevronDown size={20} color="#8A9BBF" aria-hidden="true" />}
      </button>

      {county == null && (
        <div className="sl-chip-wrap sl-space-label-top">
          {POPULAR_COUNTIES.map((c) => (
            <button
              key={c}
              type="button"
              data-testid={`sell-county-quick-${c}`}
              className="sl-chip"
              onClick={() => chooseCounty(c)}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      <div className="sl-space-section" />
      <SellLabel>AREA / SUBCOUNTY</SellLabel>
      <div className="sl-space-label" />
      {typingArea ? (
        <div className="sl-area-input-wrap">
          <span className="sl-area-pin" aria-hidden="true">📌</span>
          <input
            data-testid="sell-area-field"
            type="text"
            aria-label="Area"
            autoFocus
            maxLength={80}
            value={areaText}
            onChange={(e) => {
              setAreaText(e.target.value);
              setError(null);
              onDataChange({ ...data, county: county ?? "", subcounty: e.target.value.trim() });
            }}
            placeholder="e.g. Kilimani"
            className="sl-area-input"
          />
          <button type="button" className="sl-area-list-btn" aria-label="Choose from the list" title="Choose from the list" onClick={() => county && setPicker("area")}>
            <List size={20} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          data-testid="sell-area-picker"
          disabled={!county}
          aria-disabled={!county}
          className={`sl-loc-tile${area ? " sl-loc-tile-chosen" : ""}`}
          style={{ opacity: county ? 1 : 0.45 }}
          onClick={() => county && setPicker("area")}
        >
          <span className="sl-loc-tile-emoji" aria-hidden="true">📌</span>
          <span className={`sl-loc-tile-value${area ? " sl-loc-tile-value-on" : ""}`}>
            {area ? area : county ? "Choose the area" : "Choose a county first"}
          </span>
          {area ? <Pencil size={18} color="#A78BFA" aria-hidden="true" /> : <ChevronDown size={20} color="#8A9BBF" aria-hidden="true" />}
        </button>
      )}

      <div className="sl-space-section" />

      {county && area ? (
        <SellCard highlight className="sl-buyers-see-card">
          <span className="sl-pulsing-pin" aria-hidden="true"><MapPin size={20} color="#22D3EE" /></span>
          <div className="sl-buyers-see-text">
            <div className="sl-buyers-see-kicker">BUYERS SEE</div>
            <div className="sl-buyers-see-value" data-testid="buyers-see-location">{area}, {county}</div>
          </div>
        </SellCard>
      ) : null}

      <div className="sl-lock-row">
        <Lock size={14} color="#9aa8c7" aria-hidden="true" />
        <span>Your exact address is never shown - agree where to meet once you have a deal.</span>
      </div>

      <ListPickerModal
        key={picker ?? "closed"}
        open={picker !== null}
        title={picker === "county" ? "Where is the item?" : "Choose the area"}
        options={picker === "county" ? countyOptions : areaOptions}
        selected={picker === "county" ? county : typingArea ? null : areaText}
        onClose={() => setPicker(null)}
        onPick={(val) => {
          if (picker === "county") {
            chooseCounty(val);
          } else {
            const isNotListed = val === AREA_NOT_LISTED;
            setTypingArea(isNotListed);
            const nextArea = isNotListed ? "" : val;
            setAreaText(nextArea);
            setError(null);
            onDataChange({ ...data, county: county ?? "", subcounty: nextArea });
          }
          setPicker(null);
        }}
      />
    </SellStepScaffold>
  );
}
