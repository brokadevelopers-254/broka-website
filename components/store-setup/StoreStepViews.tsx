"use client";

import { useEffect, useRef, useState } from "react";
import {
  AtSign,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Globe,
  Link2,
  LocateFixed,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  PenLine,
  Phone,
  RefreshCw,
  Store as StoreIcon,
  Truck,
  Verified,
  WifiOff,
  XCircle,
} from "lucide-react";
import { ListPickerModal } from "@/components/sell/ListPickerModal";
import { ModalShell } from "@/components/sell/SellPrimitives";
import { counties, subcountiesOf, canonicalSubcounty } from "@/lib/sell/kenya-locations";
import {
  MAX_DESCRIPTION_LENGTH,
  MAX_NAME_LENGTH,
  MAX_PHOTOS,
  deliversNationwide,
  emailLooksValid,
  hasOpeningHours,
  storeCategoryVisual,
} from "@/lib/store-setup/logic";
import {
  OPENING_DAY_KEYS,
  OPENING_DAY_LABELS,
  STORE_TYPE_DESCRIPTION,
  STORE_TYPE_LABEL,
  crossesMidnight,
  hoursSummary,
  type StoreSetupStep,
  type StoreType,
} from "@/lib/store-setup/types";
import { Hint, FieldLabel, InitialBadge, TextField } from "./StoreWizardScaffold";
import { AddImageTile, StoreImageTile, tileUploadState, useStoreImagePicker } from "./StoreImagePicker";
import type { StoreFormController } from "./useStoreFormController";

// ── Type ───────────────────────────────────────────────────────────────────

export function TypeStepView({ c }: { c: StoreFormController }) {
  const option = (type: StoreType, icon: React.ReactNode, example: string) => {
    const selected = c.state.storeType === type;
    return (
      <button
        type="button"
        key={type}
        data-testid={`store-type-${type}`}
        aria-pressed={selected}
        className={`ss-type-card${selected ? " ss-selected" : ""}`}
        onClick={() => c.actions.setStoreType(type)}
      >
        <span className="ss-type-icon" style={!selected ? { background: "rgba(165,180,212,0.1)", color: "#A5B4D4" } : undefined} aria-hidden="true">{icon}</span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span className="ss-type-title" style={{ display: "block" }}>{STORE_TYPE_LABEL[type]}</span>
          <span className="ss-type-desc" style={{ display: "block" }}>{STORE_TYPE_DESCRIPTION[type]}</span>
          <span className="ss-type-example" style={{ display: "block" }}>{example}</span>
        </span>
        <span aria-hidden="true" style={{ color: selected ? "#A78BFA" : "#7C8DB0", flexShrink: 0, marginTop: 2 }}>
          <span
            style={{
              width: 20,
              height: 20,
              borderRadius: "50%",
              border: `2px solid ${selected ? "#8B5CF6" : "#7C8DB0"}`,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {selected ? <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#8B5CF6" }} /> : null}
          </span>
        </span>
      </button>
    );
  };

  return (
    <div>
      {option("physical", <StoreIcon size={22} />, "You will add your county, area, opening hours and a photo of the premises.")}
      {option("virtual", <Globe size={22} />, "You will add where you deliver, plus a cover and store photos. No shop address or map pin needed.")}
      <div style={{ height: 4 }} />
      <Hint text="You can change this before opening your store, and later in Settings. Changing it never deletes what you already entered." />
    </div>
  );
}

// ── Name ───────────────────────────────────────────────────────────────────

export function NameStepView({ c }: { c: StoreFormController }) {
  const name = c.state.name.trim();
  return (
    <div>
      <TextField
        fieldTestId="store-name-field"
        label="Store name"
        hint="e.g. Clanix Electronics"
        value={c.state.name}
        onChange={c.actions.setName}
        maxLength={MAX_NAME_LENGTH}
        icon={<StoreIcon size={18} />}
        autoFocus={!c.state.name}
      />
      <div style={{ height: 18 }} />
      <FieldLabel>Preview</FieldLabel>
      <div className="ss-preview-card" data-testid="store-name-preview">
        <InitialBadge name={name} size={48} />
        <div className="ss-preview-name" style={{ color: name ? "#E3D9F7" : "#96A6C8" }}>{name || "Your store"}</div>
      </div>
      <div style={{ height: 14 }} />
      <Hint text="You can change the name later. Your link is chosen next and can't change, so pick a name you're happy to build on." />
    </div>
  );
}

// ── Link ───────────────────────────────────────────────────────────────────

export function LinkStepView({ c }: { c: StoreFormController }) {
  const s = c.state;
  return (
    <div>
      <TextField
        fieldTestId="store-link-field"
        label="Store link"
        value={s.slug}
        onChange={c.actions.setSlug}
        prefixText={s.linkPrefix}
        maxLength={30}
        type="text"
        inputFilter={(v) => v.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 30)}
      />
      <div data-testid="link-status-region" aria-live="polite">
        {s.linkStatus === "invalid" && s.linkMessage ? (
          <div className="ss-link-status ss-warn"><CircleAlert size={18} aria-hidden="true" /><span>{s.linkMessage}</span></div>
        ) : s.linkStatus === "checking" ? (
          <div className="ss-link-status ss-mid"><span className="ss-spinner ss-spinner-violet" style={{ width: 16, height: 16 }} /><span>Checking...</span></div>
        ) : s.linkStatus === "available" ? (
          <div className="ss-link-status ss-ok"><CheckCircle2 size={18} aria-hidden="true" /><span>{s.linkPrefix}{s.slug} is available</span></div>
        ) : s.linkStatus === "unavailable" ? (
          <div style={{ paddingTop: 4 }}>
            <div className="ss-link-status ss-err">
              <XCircle size={18} aria-hidden="true" />
              <span>{s.linkMessage || "That link can't be used."}</span>
            </div>
            {c.linkSuggestion ? (
              <div style={{ marginTop: 10 }}>
                <button type="button" className="ss-chip" data-testid="use-suggested-link" onClick={c.actions.useSuggestedLink}>
                  <PenLine size={16} color="#A78BFA" aria-hidden="true" />
                  <span>Use {c.linkSuggestion}</span>
                </button>
              </div>
            ) : null}
          </div>
        ) : s.linkStatus === "error" ? (
          <div className="ss-link-status ss-warn" style={{ justifyContent: "space-between" }}>
            <span style={{ display: "flex", alignItems: "center", gap: 8, flex: 1 }}>
              <WifiOff size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
              <span>{s.linkMessage || "Couldn't check the link."}</span>
            </span>
            <button type="button" className="ss-text-btn" data-testid="link-retry" onClick={c.actions.retryLinkCheck}>Retry</button>
          </div>
        ) : null}
      </div>
      <div style={{ height: 14 }} />
      <Hint
        text="Choose carefully: your link can't be changed after your store opens. It goes on your posts, your flyers and your store's QR code. Letters, numbers and hyphens only."
        tone="warning"
        icon="lock"
      />
    </div>
  );
}

// ── Category ───────────────────────────────────────────────────────────────

export function CategoryStepView({ c }: { c: StoreFormController }) {
  const choices = [
    "Electronics", "Fashion", "Home & Furniture", "Agriculture", "Food and food stuffs",
    "Beauty & Personal Care", "Health & Medical", "Baby & Kids", "Gaming", "Construction",
    "Sports & Fitness", "Business & Industrial", "Books & Education", "Music & Instruments",
    "Arts & Crafts", "Pets & Animals",
  ];
  return (
    <div>
      <FieldLabel>What your store sells</FieldLabel>
      <div className="ss-chip-wrap" role="group" aria-label="What your store sells">
        {choices.map((name) => {
          const visual = storeCategoryVisual(name);
          const selected = c.state.categories.includes(name);
          return (
            <button
              key={name}
              type="button"
              data-testid={`store-category-chip-${name}`}
              aria-pressed={selected}
              className={`ss-cat-chip${selected ? " ss-selected" : ""}`}
              style={selected ? { background: `${visual.gradient[0]}38` } : undefined}
              onClick={() => c.actions.toggleCategory(name)}
            >
              <span style={{ fontSize: 16 }} aria-hidden="true">{visual.emoji}</span>
              <span>{name}</span>
              {selected && <Check size={14} color="#C4B5FD" strokeWidth={3} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <div style={{ height: 24 }} />
      <TextField
        fieldTestId="store-description-field"
        label="About your store (optional)"
        hint="What you sell, brands you stock, delivery, opening hours..."
        value={c.state.description}
        onChange={c.actions.setDescription}
        multiline
        rows={5}
        maxLength={MAX_DESCRIPTION_LENGTH}
      />
      <div style={{ height: 10 }} />
      <Hint text="Choose every category your store sells in - one or more. Shops selling across several are listed as Wholesale and General. Cars, land and property are sold through their own BROKA areas, not online stores." />
    </div>
  );
}

// ── Location ───────────────────────────────────────────────────────────────

export function LocationStepView({ c }: { c: StoreFormController }) {
  const s = c.state;
  const [typingArea, setTypingArea] = useState(() => s.subcounty != null && canonicalSubcounty(s.county, s.subcounty) == null);
  const [countyOpen, setCountyOpen] = useState(false);
  const [areaOpen, setAreaOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  useEffect(() => {
    if (s.subcounty == null) return;
    if (canonicalSubcounty(s.county, s.subcounty) != null) setTypingArea(false);
  }, [s.county, s.subcounty]);

  const useMyLocation = () => {
    setPinError(null);
    if (!navigator.geolocation) {
      setPinError("Could not get your location. Stand at your shop and try again.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        c.actions.setStorePin(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        setLocating(false);
        setPinError("Could not get your location. Stand at your shop and try again.");
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };

  return (
    <div>
      <PickerField label="County" value={s.county} icon={<Globe size={18} />} onClick={() => setCountyOpen(true)} testId="county-picker" />
      <div style={{ height: 14 }} />
      {typingArea ? (
        <TextField label="Area / subcounty" value={s.subcounty ?? ""} onChange={(v) => c.actions.setSubcounty(v)} icon={<MapPin size={18} />} maxLength={80} autoFocus fieldTestId="area-text-field" />
      ) : (
        <PickerField
          label="Area / subcounty"
          value={s.subcounty}
          icon={<MapPin size={18} />}
          enabled={s.county != null}
          onClick={() => setAreaOpen(true)}
          testId="area-picker"
        />
      )}
      <div style={{ height: 14 }} />
      <TextField
        fieldTestId="landmark-field"
        label="Street, building or landmark (optional)"
        hint={s.owner?.businessLocation ? `e.g. ${s.owner.businessLocation}` : "e.g. Moi Avenue, Imenti House"}
        value={s.landmark}
        onChange={c.actions.setLandmark}
        maxLength={160}
        icon={<MapPin size={18} />}
      />
      <div style={{ height: 20 }} />
      <FieldLabel>Shop pin for Near you</FieldLabel>
      <div className="ss-pin-card" data-testid="store-pin-card">
        <div className="ss-pin-head">
          <MapPin size={20} color={c.computed.hasStorePin ? "#34D399" : "#A78BFA"} aria-hidden="true" style={{ flexShrink: 0 }} />
          <div className="ss-pin-title">{c.computed.hasStorePin ? "Pin set - buyers nearby will find this shop" : "No pin yet - Near you will guess from your area"}</div>
        </div>
        <p className="ss-pin-body">Stand at your shop and tap below. Buyers only ever see an approximate area (about 1 km), never the exact spot.</p>
        {pinError ? <p role="alert" data-testid="store-pin-error" className="ss-err" style={{ fontSize: 12.5, margin: "8px 0 0" }}>{pinError}</p> : null}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12 }}>
          <button type="button" className="ss-btn-outline" style={{ flex: 1 }} data-testid="store-pin-use-location" onClick={useMyLocation} disabled={locating}>
            {locating ? <span className="ss-spinner" style={{ width: 16, height: 16 }} /> : <LocateFixed size={17} aria-hidden="true" />}
            <span>{c.computed.hasStorePin ? "Update pin" : "Use my location"}</span>
          </button>
          {c.computed.hasStorePin && (
            <button type="button" className="ss-text-btn" data-testid="store-pin-remove" onClick={c.actions.clearStorePin}>Remove</button>
          )}
        </div>
      </div>

      <ListPickerModal
        open={countyOpen}
        title="Choose your county"
        options={[...counties]}
        selected={s.county}
        onClose={() => setCountyOpen(false)}
        onPick={(v) => { setTypingArea(false); c.actions.setCounty(v); setCountyOpen(false); }}
      />
      <ListPickerModal
        open={areaOpen}
        title="Choose your area"
        options={[...subcountiesOf(s.county), "My area isn't listed"]}
        selected={s.subcounty}
        onClose={() => setAreaOpen(false)}
        onPick={(v) => {
          setAreaOpen(false);
          if (v === "My area isn't listed") {
            setTypingArea(true);
            c.actions.setSubcounty(null);
          } else {
            setTypingArea(false);
            c.actions.setSubcounty(v);
          }
        }}
      />
    </div>
  );
}

function PickerField({
  label,
  value,
  icon,
  enabled = true,
  onClick,
  testId,
}: {
  label: string;
  value: string | null;
  icon: React.ReactNode;
  enabled?: boolean;
  onClick: () => void;
  testId: string;
}) {
  return (
    <button type="button" data-testid={testId} className="ss-picker-btn" onClick={onClick} disabled={!enabled} aria-label={label}>
      <span style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
        <span className="ss-input-label">{label}</span>
        <span className={`ss-picker-val${value ? "" : " ss-placeholder"}`}>{value || ""}</span>
      </span>
      <span style={{ display: "flex", alignItems: "center", gap: 8, color: "#96A6C8" }} aria-hidden="true">
        {icon}
        <ChevronDown size={20} />
      </span>
    </button>
  );
}

// ── Opening hours ──────────────────────────────────────────────────────────

export function HoursStepView({ c }: { c: StoreFormController }) {
  const s = c.state;
  const [menuDay, setMenuDay] = useState<string | null>(null);
  const [timeDay, setTimeDay] = useState<string | null>(null);

  useEffect(() => {
    if (!menuDay) return;
    const close = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest(".ss-day-menu") && !target?.closest("[data-hours-menu-btn]")) setMenuDay(null);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuDay(null); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [menuDay]);

  return (
    <div>
      {!hasOpeningHours(s) ? (
        <div className="ss-card" data-testid="hours-empty-card">
          <div style={{ fontSize: 15, fontWeight: 700, color: "#E3D9F7" }}>No opening hours yet</div>
          <p style={{ fontSize: 13, lineHeight: 1.4, color: "#A5B4D4", margin: "6px 0 14px" }}>
            Buyers will see &quot;Opening hours unavailable&quot; rather than a guess. You can add them now or later in Settings.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <button type="button" className="ss-btn-solid" data-testid="hours-use-typical" onClick={c.actions.applyTypicalHours}>
              <span>Mon-Sat, 8am-6pm</span>
            </button>
            <button type="button" className="ss-btn-outline" data-testid="hours-use-24h" onClick={c.actions.applyAllDayHours}>
              <span>Open 24 hours</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {OPENING_DAY_KEYS.map((day) => {
            const value = s.openingHours[day];
            const open = value != null;
            const label = OPENING_DAY_LABELS[day]!;
            return (
              <div key={day} className="ss-day-row" data-testid={`hours-${day}`}>
                <span className="ss-day-name">{label}</span>
                <span className="ss-day-val">
                  {open ? (
                    value!.allDay ? (
                      <span>Open 24 hours</span>
                    ) : (
                      <button type="button" className="ss-day-time-btn" onClick={() => setTimeDay(day)}>
                        {`${value!.open} – ${value!.close}${crossesMidnight(value) ? " (next day)" : ""}`}
                      </button>
                    )
                  ) : (
                    <span>Closed</span>
                  )}
                </span>
                <button
                  type="button"
                  className="ss-menu-btn"
                  data-hours-menu-btn
                  aria-label={`Change ${label}`}
                  title={`Change ${label}`}
                  aria-expanded={menuDay === day}
                  onClick={() => setMenuDay(menuDay === day ? null : day)}
                >
                  <MoreHorizontal size={20} aria-hidden="true" />
                </button>
                {menuDay === day && (
                  <div className="ss-day-menu" role="menu" aria-label={`Options for ${label}`}>
                    <button type="button" role="menuitem" onClick={() => { setMenuDay(null); setTimeDay(day); }}>Set opening and closing times</button>
                    <button type="button" role="menuitem" onClick={() => { setMenuDay(null); c.actions.setDayHours(day, { allDay: true }); }}>Open 24 hours</button>
                    <button type="button" role="menuitem" onClick={() => { setMenuDay(null); c.actions.setDayHours(day, null); }}>Closed all day</button>
                  </div>
                )}
              </div>
            );
          })}
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 2 }}>
            <button type="button" className="ss-text-btn ss-mid" data-testid="hours-clear" onClick={c.actions.clearOpeningHours}>Clear all hours</button>
          </div>
        </>
      )}
      <div style={{ height: 14 }} />
      <Hint text="Times are East Africa Time (Africa/Nairobi). A closing time earlier than the opening time means you close after midnight, such as 20:00 to 02:00." />

      <TimeModal
        day={timeDay}
        initialOpen={timeDay ? s.openingHours[timeDay]?.open || "08:00" : "08:00"}
        initialClose={timeDay ? s.openingHours[timeDay]?.close || "18:00" : "18:00"}
        onClose={() => setTimeDay(null)}
        onSave={(open, close) => {
          if (timeDay) c.actions.setDayHours(timeDay, { open, close });
          setTimeDay(null);
        }}
      />
    </div>
  );
}

function TimeModal({
  day,
  initialOpen,
  initialClose,
  onClose,
  onSave,
}: {
  day: string | null;
  initialOpen: string;
  initialClose: string;
  onClose: () => void;
  onSave: (open: string, close: string) => void;
}) {
  const [open, setOpen] = useState(initialOpen);
  const [close, setClose] = useState(initialClose);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setOpen(initialOpen);
    setClose(initialClose);
    setErr(null);
  }, [day, initialOpen, initialClose]);

  const label = day ? OPENING_DAY_LABELS[day]! : "";

  return (
    <ModalShell open={day != null} onClose={onClose} label={day ? `${label} hours` : "Hours"} variant="dialog" testId="hours-time-modal">
      <div style={{ padding: 20 }}>
        <h2 className="ss-title" style={{ marginTop: 0 }}>{label} hours</h2>
        <p className="ss-subtitle">Set the opening and closing time, or choose Open 24 hours.</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 16 }}>
          <label style={{ color: "#A5B4D4", fontSize: 12.5 }}>
            <span style={{ display: "block", marginBottom: 4 }}>{label} - opens</span>
            <input
              type="time"
              aria-label={`${label} - opens`}
              data-testid="hours-open-input"
              value={open}
              onChange={(e) => { setOpen(e.target.value); setErr(null); }}
              style={{ width: "100%", background: "#111D35", color: "#E3D9F7", border: "1px solid #2A3B5E", borderRadius: 10, padding: "10px 12px", fontSize: 16 }}
            />
          </label>
          <label style={{ color: "#A5B4D4", fontSize: 12.5 }}>
            <span style={{ display: "block", marginBottom: 4 }}>{label} - closes</span>
            <input
              type="time"
              aria-label={`${label} - closes`}
              data-testid="hours-close-input"
              value={close}
              onChange={(e) => { setClose(e.target.value); setErr(null); }}
              style={{ width: "100%", background: "#111D35", color: "#E3D9F7", border: "1px solid #2A3B5E", borderRadius: 10, padding: "10px 12px", fontSize: 16 }}
            />
          </label>
        </div>
        {err ? <p role="alert" className="ss-err" style={{ fontSize: 12.5, marginTop: 12 }}>{err}</p> : null}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 20 }}>
          <button type="button" className="ss-text-btn ss-mid" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="ss-btn-solid"
            data-testid="hours-save-times"
            onClick={() => {
              if (!open || !close) return;
              if (open === close) {
                setErr('Opening and closing times cannot be the same. Tick "Open 24 hours" for a shop that never closes.');
                return;
              }
              onSave(open, close);
            }}
          >
            Save times
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

// ── Coverage ───────────────────────────────────────────────────────────────

export function CoverageStepView({ c }: { c: StoreFormController }) {
  const s = c.state;
  const nat = deliversNationwide(s);
  return (
    <div>
      <div className="ss-switch-card">
        <div>
          <div style={{ fontSize: 14.5, fontWeight: 700, color: "#E3D9F7" }}>Deliver nationwide</div>
          <div style={{ fontSize: 12.5, color: "#A5B4D4", marginTop: 2 }}>Buyers anywhere in Kenya can order</div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={nat}
          aria-label="Deliver nationwide"
          data-testid="coverage-nationwide"
          className="ss-switch"
          onClick={() => c.actions.setNationwide(!nat)}
        >
          <span className="ss-switch-knob" />
        </button>
      </div>

      {!nat && (
        <>
          <div style={{ height: 16 }} />
          <FieldLabel>Counties you deliver to</FieldLabel>
          {s.serviceAreas.length > 0 && (
            <p style={{ fontSize: 12.5, color: "#A5B4D4", margin: "0 0 10px" }}>
              {s.serviceAreas.length === 1 ? s.serviceAreas[0] : `${s.serviceAreas.length} counties selected`}
            </p>
          )}
          <div className="ss-chip-wrap" role="group" aria-label="Counties you deliver to">
            {counties.map((county) => {
              const selected = s.serviceAreas.includes(county);
              return (
                <button
                  key={county}
                  type="button"
                  data-testid={`coverage-${county.toLowerCase().replace(/ /g, "-")}`}
                  aria-pressed={selected}
                  className={`ss-filter-chip${selected ? " ss-selected" : ""}`}
                  onClick={() => c.actions.toggleServiceArea(county)}
                >
                  {county}
                </button>
              );
            })}
          </div>
        </>
      )}

      <div style={{ height: 20 }} />
      <FieldLabel>Delivery or pickup</FieldLabel>
      <TextField
        fieldTestId="delivery-note-field"
        label="How buyers get their order (optional)"
        hint="e.g. Same-day delivery in Kisumu, 2-3 days elsewhere. Pickup at our shop in Kondele."
        value={s.deliveryNote}
        onChange={c.actions.setDeliveryNote}
        maxLength={200}
        multiline
        rows={3}
        icon={<Truck size={18} />}
      />
      <div style={{ height: 12 }} />
      <Hint text="Delivery coverage is separate from a shop address. A virtual store can serve one county or the whole country." />
    </div>
  );
}

// ── Logo & Photos ──────────────────────────────────────────────────────────

export function LogoStepView({ c }: { c: StoreFormController }) {
  const picker = useStoreImagePicker();
  const logo = c.state.logo;
  const src = c.imageSrc(logo);
  return (
    <div>
      <div style={{ height: 8 }} />
      <div className="ss-center">
        <div className="ss-logo-box">
          {logo == null ? (
            <AddImageTile label="Add logo" onClick={picker.requestLogo} icon="photo" testId="add-logo" ariaLabel="Add logo" />
          ) : (
            <StoreImageTile
              image={logo}
              src={src}
              entry={tileUploadState(c.tracker, logo)}
              onRemove={c.actions.removeLogo}
              onRetry={() => logo.localId && c.actions.retryImageUpload(logo.localId)}
              testId="store-logo-tile"
            />
          )}
        </div>
      </div>
      {logo != null && (
        <div style={{ display: "flex", justifyContent: "center", marginTop: 12 }}>
          <button type="button" className="ss-text-btn" data-testid="change-logo" onClick={picker.requestLogo} style={{ color: "#C4B5FD" }}>
            <RefreshCw size={16} aria-hidden="true" />
            <span>Change logo</span>
          </button>
        </div>
      )}
      <div style={{ height: 22 }} />
      <Hint text="Your logo shows on your store, next to your products and on your store's share page. No logo? Skip this - BROKA's logo is used until you add one." />
    </div>
  );
}

export function PhotosStepView({ c }: { c: StoreFormController }) {
  const picker = useStoreImagePicker();
  const physical = c.state.storeType === "physical";
  const cover = c.state.cover;
  const photos = c.state.photos;
  return (
    <div>
      <FieldLabel>Cover photo</FieldLabel>
      <div className="ss-cover-wrap">
        {cover == null ? (
          <AddImageTile label="Add a wide photo for the top of your store" onClick={picker.requestCover} icon="panorama" testId="add-cover" />
        ) : (
          <StoreImageTile
            image={cover}
            src={c.imageSrc(cover)}
            entry={tileUploadState(c.tracker, cover)}
            onRemove={c.actions.removeCover}
            onRetry={() => cover.localId && c.actions.retryImageUpload(cover.localId)}
            onReplace={picker.requestCover}
            testId="store-cover-tile"
          />
        )}
      </div>

      <div style={{ height: 24 }} />
      <FieldLabel>{physical ? `Shop photos (${photos.length} of ${MAX_PHOTOS})` : `Store photos (${photos.length} of ${MAX_PHOTOS})`}</FieldLabel>
      <div className="ss-photo-grid" data-testid="store-photo-grid">
        {photos.map((p, i) => (
          <StoreImageTile
            key={p.localId || p.id || i}
            image={p}
            src={c.imageSrc(p)}
            entry={tileUploadState(c.tracker, p)}
            onRemove={() => c.actions.removePhoto(i)}
            onRetry={() => p.localId && c.actions.retryImageUpload(p.localId)}
            onReplace={() => picker.requestReplacePhoto(i)}
            testId={`store-photo-${i}`}
          />
        ))}
        {photos.length < MAX_PHOTOS && (
          <AddImageTile label="Add photo" onClick={picker.requestAddPhotos} testId="add-photo" />
        )}
      </div>
      <div style={{ height: 18 }} />
      {physical ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Hint text="Use actual photos of your store - your storefront, signboard and entrance - so customers can easily find your physical store." icon="store" />
          <Hint text="Your shop front, shelves, team - photos of a real place build trust with buyers who have never visited. At least one photo is needed to open your store." />
        </div>
      ) : (
        <Hint text="Real photos of your products, packaging or workspace build trust with buyers who have never ordered from you. Photos are optional for online stores - add them any time." />
      )}
    </div>
  );
}

// ── Email & phones ─────────────────────────────────────────────────────────

export function EmailStepView({
  c,
  onError,
}: {
  c: StoreFormController;
  onError: (msg: string | null) => void;
}) {
  const s = c.state;
  const [code, setCode] = useState("");
  const autoSentForRef = useRef<string | null>(null);

  useEffect(() => {
    setCode("");
  }, [s.email, c.emailCodeSent]);

  const send = async () => {
    const err = await c.sendEmailCode();
    onError(err);
    if (!err) setCode("");
  };

  const verify = async (value: string) => {
    const err = await c.verifyEmailCode(value);
    onError(err);
    if (err) setCode("");
  };

  useEffect(() => {
    if (c.emailCodeSent && code.length === 6 && autoSentForRef.current !== `${s.email}:${code}`) {
      autoSentForRef.current = `${s.email}:${code}`;
      void verify(code);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, c.emailCodeSent]);

  return (
    <div>
      <TextField
        fieldTestId="business-email-field"
        label="Business email"
        hint="e.g. sales@yourbusiness.co.ke"
        value={s.email}
        onChange={(v) => { c.actions.setEmail(v); onError(null); }}
        icon={<AtSign size={18} />}
        maxLength={254}
        type="email"
      />

      {c.computed.canUseAccountEmail && (
        <div style={{ marginTop: 10, marginBottom: 12 }}>
          <button type="button" className="ss-chip" style={{ borderColor: "#1E2D47" }} data-testid="use-account-email" onClick={c.actions.useAccountEmail}>
            <Verified size={16} color="#34D399" aria-hidden="true" />
            <span>Use {s.owner!.email}</span>
          </button>
        </div>
      )}

      {s.email.trim().length > 0 && (
        <div style={{ marginTop: 12 }}>
          {s.emailVerified ? (
            <div className="ss-verified-row" data-testid="email-verified">
              <Verified size={20} aria-hidden="true" />
              <span>Verified</span>
            </div>
          ) : !c.emailCodeSent ? (
            <button type="button" className="ss-btn-outline" style={{ width: "100%", padding: "14px 16px" }} data-testid="send-email-code" disabled={c.busy || !emailLooksValid(s.email)} onClick={() => void send()}>
              <span style={{ fontSize: 14 }}>Send verification code</span>
            </button>
          ) : (
            <div>
              <p style={{ fontSize: 13, color: "#A5B4D4", margin: 0 }}>Enter the code we sent to {s.email.trim()}</p>
              {c.debugEmailCode != null && (
                <p style={{ fontSize: 11, color: "#96A6C8", margin: "4px 0 0" }} data-testid="debug-email-code">Test server code: {c.debugEmailCode}</p>
              )}
              <div className="ss-otp-row" role="group" aria-label="Verification code" data-testid="email-otp-group">
                {Array.from({ length: 6 }, (_, i) => (
                  <input
                    key={i}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    aria-label={`Code digit ${i + 1}`}
                    data-testid={`email-code-cell-${i}`}
                    className="ss-otp-cell"
                    value={code[i] || ""}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, "");
                      if (!digits) {
                        setCode((prev) => prev.slice(0, i) + prev.slice(i + 1));
                        return;
                      }
                      const chars = code.padEnd(6, " ").split("");
                      for (let k = 0; k < digits.length && i + k < 6; k++) chars[i + k] = digits[k]!;
                      setCode(chars.join("").replace(/\s/g, "").slice(0, 6));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Backspace" && !code[i] && i > 0) {
                        const prevInput = e.currentTarget.parentElement?.querySelectorAll<HTMLInputElement>("input")[i - 1];
                        prevInput?.focus();
                      }
                    }}
                  />
                ))}
              </div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 10 }}>
                <button type="button" className="ss-text-btn ss-mid" disabled={c.busy} onClick={() => void send()}>Resend code</button>
                <button type="button" className="ss-btn-solid" data-testid="verify-email-code" disabled={c.busy} onClick={() => void verify(code)}>
                  {c.busy ? <span className="ss-spinner" style={{ width: 16, height: 16 }} /> : "Verify"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div style={{ height: 18 }} />
      <Hint text="Order updates and receipts go here, and buyers see it on your store once it's verified. Your personal account number is never shown. Skip this if you do not have one - you can add it later." />
      <div style={{ height: 24 }} />

      <TextField
        fieldTestId="public-phone-field"
        label="Public store phone (shown on your store page)"
        hint="e.g. +254 700 123 456"
        value={s.publicPhone}
        onChange={(v) => { c.actions.setPublicPhone(v); onError(null); }}
        icon={<Phone size={18} />}
        maxLength={25}
        type="tel"
      />
      {c.computed.publicPhoneProblem && (
        <p className="ss-err" data-testid="public-phone-error" style={{ fontSize: 12.5, margin: "6px 0 0 2px" }}>{c.computed.publicPhoneProblem}</p>
      )}
      <div style={{ height: 10 }} />
      <Hint text="Optional. Buyers see this number on your web store page as a call button. It is private by default - leave it empty to hide it." />

      <div style={{ height: 24 }} />
      <TextField
        fieldTestId="whatsapp-phone-field"
        label="WhatsApp number (optional)"
        hint="e.g. 0712 345 678 or +254 700 123 456"
        value={s.whatsappPhone}
        onChange={(v) => { c.actions.setWhatsappPhone(v); onError(null); }}
        icon={<MessageCircle size={18} />}
        maxLength={25}
        type="tel"
      />
      {c.computed.whatsappPhoneProblem && (
        <p className="ss-err" data-testid="whatsapp-phone-error" style={{ fontSize: 12.5, margin: "6px 0 0 2px" }}>{c.computed.whatsappPhoneProblem}</p>
      )}
      {c.computed.normalizedPublicPhone != null && !s.whatsappPhone.trim() && (
        <div style={{ marginTop: 8 }}>
          <button type="button" className="ss-chip" style={{ borderColor: "#1E2D47" }} data-testid="whatsapp-use-public-phone" onClick={c.actions.usePublicPhoneAsWhatsapp}>
            <Link2 size={16} color="#34D399" aria-hidden="true" />
            <span>Use my public phone number</span>
          </button>
        </div>
      )}
      <div style={{ height: 10 }} />
      <Hint text="Optional. Adds a WhatsApp chat button on your web store and chat page so buyers can message you directly on WhatsApp. Local numbers like 0712… get +254 added automatically. Leave empty to hide it." />
    </div>
  );
}

// ── Review ─────────────────────────────────────────────────────────────────

export function ReviewStepView({ c, onEdit }: { c: StoreFormController; onEdit: (step: StoreSetupStep) => void }) {
  const s = c.state;
  const coverSrc = c.imageSrc(s.cover);
  const logoSrc = c.imageSrc(s.logo);
  const catGrad = storeCategoryVisual(s.categories[0]).gradient;
  const physical = s.storeType === "physical";

  const locationVal = physical
    ? [s.landmark.trim(), s.subcounty ?? "", s.county ?? ""].filter(Boolean).join(", ")
    : "Online store - no shop address";
  const deliveryParts = [s.serviceAreas.length ? (deliversNationwide(s) ? "Nationwide" : s.serviceAreas.join(", ")) : "Not set"];
  if (s.deliveryNote.trim()) deliveryParts.push(s.deliveryNote.trim());

  const imagesVal = [
    s.logo != null ? "Logo" : "No logo",
    s.cover != null ? "cover photo" : "no cover",
    physical
      ? `${s.photos.length} shop photo${s.photos.length === 1 ? "" : "s"}`
      : s.photos.length
        ? `${s.photos.length} store photo${s.photos.length === 1 ? "" : "s"}`
        : "no store photos",
  ].join(", ");

  const subtitleParts: string[] = [];
  if (s.categories.length) subtitleParts.push(s.categories.join(", "));
  if (s.subcounty) subtitleParts.push(s.subcounty);
  if (s.county) subtitleParts.push(s.county);

  const rows: Array<{ label: string; value: string; step: StoreSetupStep; locked?: boolean }> = [
    { label: "Store type", value: STORE_TYPE_LABEL[s.storeType], step: "type" },
    { label: "Name", value: s.name.trim(), step: "name" },
    { label: "Link", value: `${s.linkPrefix}${s.slug}`, step: "link", locked: true },
    { label: s.categories.length > 1 ? "Categories" : "Category", value: s.categories.length ? s.categories.join(", ") : "-", step: "category" },
  ];
  if (s.description.trim()) rows.push({ label: "About", value: s.description.trim(), step: "category" });
  rows.push({ label: "Location", value: locationVal || "-", step: physical ? "location" : "type" });
  if (physical) rows.push({ label: "Opening hours", value: hasOpeningHours(s) ? hoursSummary(s.openingHours) : "Not provided", step: "hours" });
  rows.push({ label: "Delivery", value: deliveryParts.join(" · "), step: "coverage" });
  rows.push({ label: "Images", value: imagesVal, step: "logo" });
  rows.push({ label: "Business email", value: !s.email.trim() ? "None" : `${s.email.trim()}${s.emailVerified ? " (verified)" : ""}`, step: "email" });
  rows.push({ label: "Public phone", value: c.computed.normalizedPublicPhone ?? "Hidden (not shown to buyers)", step: "email" });
  rows.push({ label: "WhatsApp", value: c.computed.normalizedWhatsappPhone ?? "Hidden (no WhatsApp button)", step: "email" });

  return (
    <div data-testid="store-review">
      <div className="ss-review-hero">
        <div className="ss-review-cover" style={!coverSrc ? { background: `linear-gradient(135deg, ${catGrad[0]}99, ${catGrad[1] || catGrad[0]}99)` } : undefined}>
          {coverSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={coverSrc} alt="Store cover" />
          ) : null}
        </div>
        <div className="ss-review-head">
          {logoSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoSrc} alt="Store logo" style={{ width: 54, height: 54, borderRadius: 15, objectFit: "cover", flexShrink: 0 }} />
          ) : (
            <InitialBadge name={s.name.trim()} size={54} />
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="ss-review-name">{s.name.trim()}</div>
            <div className="ss-review-sub">{subtitleParts.join(" · ")}</div>
          </div>
        </div>
      </div>

      <div style={{ height: 16 }} />
      {c.computed.hasAnyImageFailed && (
        <div style={{ marginBottom: 12 }}>
          <Hint text="Some images didn't upload. Tap them to retry, or open the store and we'll try once more." tone="warning" icon="warn" />
        </div>
      )}

      {rows.map((r) => (
        <div key={r.label} className="ss-review-row" data-testid={`review-row-${r.label.toLowerCase().replace(/\s+/g, "-")}`}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="ss-review-label">{r.label.toUpperCase()}</div>
            <div className="ss-review-val">{r.value}</div>
            {r.locked && <div className="ss-review-lock">Can&apos;t be changed after opening</div>}
          </div>
          <button type="button" className="ss-text-btn" onClick={() => onEdit(r.step)} aria-label={`Edit ${r.label}`}>Edit</button>
        </div>
      ))}
    </div>
  );
}

export function StoreStepContent({
  c,
  step,
  onEdit,
  onError,
}: {
  c: StoreFormController;
  step: StoreSetupStep;
  onEdit: (step: StoreSetupStep) => void;
  onError: (msg: string | null) => void;
}) {
  switch (step) {
    case "type": return <TypeStepView c={c} />;
    case "name": return <NameStepView c={c} />;
    case "link": return <LinkStepView c={c} />;
    case "category": return <CategoryStepView c={c} />;
    case "location": return <LocationStepView c={c} />;
    case "hours": return <HoursStepView c={c} />;
    case "coverage": return <CoverageStepView c={c} />;
    case "logo": return <LogoStepView c={c} />;
    case "photos": return <PhotosStepView c={c} />;
    case "email": return <EmailStepView c={c} onError={onError} />;
    case "review": return <ReviewStepView c={c} onEdit={onEdit} />;
  }
}
