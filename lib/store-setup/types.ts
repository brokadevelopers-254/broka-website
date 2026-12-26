// Port of flutter_app store models, opening hours and wizard steps.

export type StoreType = "physical" | "virtual";

export const STORE_TYPE_LABEL: Record<StoreType, string> = {
  physical: "Physical store",
  virtual: "Virtual store",
};

export const STORE_TYPE_DESCRIPTION: Record<StoreType, string> = {
  physical: "Customers can visit your business location.",
  virtual: "You sell online without a customer-facing shop.",
};

export function parseStoreType(value: unknown): StoreType {
  return value === "virtual" ? "virtual" : "physical";
}

export type StoreSetupStep =
  | "type"
  | "name"
  | "link"
  | "category"
  | "location"
  | "hours"
  | "coverage"
  | "logo"
  | "photos"
  | "email"
  | "review";

export function isPhysicalOnlyStep(step: StoreSetupStep): boolean {
  return step === "location" || step === "hours";
}

export function stepsForType(type: StoreType): StoreSetupStep[] {
  return [
    "type",
    "name",
    "link",
    "category",
    ...(type === "physical" ? (["location", "hours"] as StoreSetupStep[]) : []),
    "coverage",
    "logo",
    "photos",
    "email",
    "review",
  ];
}

export function stepTitle(step: StoreSetupStep): string {
  switch (step) {
    case "type": return "What kind of business?";
    case "name": return "Name your store";
    case "link": return "Choose your link";
    case "category": return "What you sell";
    case "location": return "Where you are";
    case "hours": return "When you are open";
    case "coverage": return "Where you deliver";
    case "logo": return "Your logo";
    case "photos": return "Store photos";
    case "email": return "Business email";
    case "review": return "Ready to open";
  }
}

export function stepSubtitle(step: StoreSetupStep): string {
  switch (step) {
    case "type": return "This decides what buyers are shown and what you need to fill in";
    case "name": return "Buyers see this at the top of your store";
    case "link": return "Share it on WhatsApp, TikTok, Instagram and flyers";
    case "category": return "Buyers find your store under this category";
    case "location": return "So nearby buyers can find you";
    case "hours": return "Optional - buyers see when you are open";
    case "coverage": return "Where you deliver to, and how";
    case "logo": return "Optional - a square image works best";
    case "photos": return "Show buyers your store";
    case "email": return "Optional - where order updates go";
    case "review": return "Check everything, then open your store";
  }
}

// ── Opening hours ──────────────────────────────────────────────────────────

export interface OpeningHoursDay {
  allDay?: boolean;
  open?: string | null;
  close?: string | null;
}

export type StoreOpeningHours = Record<string, OpeningHoursDay | null>;

export const OPENING_DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export const OPENING_DAY_LABELS: Record<string, string> = {
  mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday",
  fri: "Friday", sat: "Saturday", sun: "Sunday",
};
export const OPENING_DAY_SHORT: Record<string, string> = {
  mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun",
};

function minutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function isDayClosed(day: OpeningHoursDay | null | undefined): boolean {
  if (!day) return true;
  return day.allDay !== true && (day.open == null || day.close == null);
}

export function crossesMidnight(day: OpeningHoursDay | null | undefined): boolean {
  if (!day || isDayClosed(day) || day.allDay || !day.open || !day.close) return false;
  return minutes(day.close) <= minutes(day.open);
}

export function dayHoursLabel(day: OpeningHoursDay | null | undefined): string {
  if (!day) return "Closed";
  if (day.allDay) return "Open 24 hours";
  if (isDayClosed(day)) return "Closed";
  return `${day.open} – ${day.close}`;
}

export function dayHoursToJson(day: OpeningHoursDay | null | undefined): Record<string, unknown> | null {
  if (!day || isDayClosed(day)) return null;
  if (day.allDay) return { all_day: true };
  return { open: day.open, close: day.close };
}

export function dayHoursFromJson(value: unknown): OpeningHoursDay | null {
  if (!value || typeof value !== "object") return null;
  const j = value as Record<string, unknown>;
  if (j.all_day === true) return { allDay: true };
  if (typeof j.open === "string" && typeof j.close === "string") return { open: j.open, close: j.close };
  return null;
}

export function openingHoursFromJson(value: unknown): StoreOpeningHours {
  const map: StoreOpeningHours = {};
  const obj = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  for (const d of OPENING_DAY_KEYS) map[d] = dayHoursFromJson(obj[d]);
  return map;
}

export function openingHoursToJson(hours: StoreOpeningHours): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const d of OPENING_DAY_KEYS) out[d] = dayHoursToJson(hours[d]);
  return out;
}

export function hasAnyHours(hours: StoreOpeningHours): boolean {
  return OPENING_DAY_KEYS.some((d) => hours[d] != null);
}

export function hoursSummary(hours: StoreOpeningHours): string {
  const parts: string[] = [];
  for (const d of OPENING_DAY_KEYS) {
    const value = hours[d];
    if (value == null) continue;
    parts.push(`${OPENING_DAY_SHORT[d]} ${dayHoursLabel(value)}`);
  }
  if (parts.length === 0) return "Not provided";
  return parts.length > 4 ? `${parts.slice(0, 3).join(", ")} and more` : parts.join(", ");
}

export interface StoreOpenStatus {
  state: "open" | "closed" | "unknown";
  label: string;
}

/** Nairobi local time is UTC+3 with no DST; mirrors computeStoreOpenStatus. */
export function computeStoreOpenStatus(hours: StoreOpeningHours | null | undefined): StoreOpenStatus {
  if (!hours || !hasAnyHours(hours)) return { state: "unknown", label: "Opening hours unavailable" };
  const nairobi = new Date(Date.now() + 3 * 3600_000);
  const dayIndex = (nairobi.getUTCDay() + 6) % 7;
  const today = OPENING_DAY_KEYS[dayIndex]!;
  const yesterday = OPENING_DAY_KEYS[(dayIndex + 6) % 7]!;
  const nowMin = nairobi.getUTCHours() * 60 + nairobi.getUTCMinutes();

  const prev = hours[yesterday];
  if (prev && !prev.allDay && crossesMidnight(prev) && nowMin < minutes(prev.close!)) {
    return { state: "open", label: `Open now · closes ${prev.close}` };
  }
  const value = hours[today];
  if (value) {
    if (value.allDay) return { state: "open", label: "Open now · 24 hours" };
    if (!isDayClosed(value)) {
      const openM = minutes(value.open!);
      const closeM = minutes(value.close!);
      if ((crossesMidnight(value) && nowMin >= openM) || (!crossesMidnight(value) && nowMin >= openM && nowMin < closeM)) {
        return { state: "open", label: `Open now · closes ${value.close}` };
      }
      if (nowMin < openM) return { state: "closed", label: `Closed now · opens ${value.open}` };
    }
  }
  for (let step = 1; step <= 7; step++) {
    const day = OPENING_DAY_KEYS[(dayIndex + step) % 7]!;
    const next = hours[day];
    if (next == null) continue;
    const opens = next.allDay ? "24 hours" : next.open!;
    return { state: "closed", label: `Closed now · opens ${OPENING_DAY_SHORT[day]} ${opens}` };
  }
  return { state: "closed", label: "Closed now" };
}

// ── Images & Store ─────────────────────────────────────────────────────────

export interface ListingPhoto {
  id: string;
  thumb: string;
  medium: string;
  large: string;
}

export function listingPhotoFromJson(raw: unknown): ListingPhoto | null {
  if (!raw || typeof raw !== "object") return null;
  const j = raw as Record<string, unknown>;
  if (typeof j.id !== "string" || !j.id) return null;
  const url = typeof j.url === "string" ? j.url : "";
  const thumb = (typeof j.thumb === "string" && j.thumb) || (typeof j.thumbnail === "string" && j.thumbnail) || url;
  const medium = (typeof j.medium === "string" && j.medium) || thumb;
  const large = (typeof j.large === "string" && j.large) || medium;
  return { id: j.id, thumb, medium, large };
}

export interface DraftImage {
  /** Local key of the picked Blob in memory / IndexedDB (replaces File path on web). */
  localId?: string;
  id?: string | null;
  url?: string | null;
}

export interface TimeLeft {
  label: string;
  isUnlimited: boolean;
  isExpiringSoon: boolean;
}

function timeLeftFromPayload(j: Record<string, unknown>): TimeLeft | null {
  const label = typeof j.time_left_label === "string" ? j.time_left_label : "";
  const sec = typeof j.time_left_seconds === "number" ? j.time_left_seconds : null;
  if (!label && sec == null) return null;
  const unlimited = j.unlimited === true || sec === -1;
  return {
    label: label || (sec != null ? `${Math.ceil(sec / 3600)} hours left` : ""),
    isUnlimited: unlimited,
    isExpiringSoon: j.expiring_soon === true || (sec != null && sec > 0 && sec < 2 * 86400),
  };
}

export interface StoreBilling {
  active: boolean;
  planId: string | null;
  listings: number | null;
  monthlyPrice: number | null;
  paidUntil: string | null;
  setupFeePaid: boolean;
  timeLeft: TimeLeft | null;
}

export function storeBillingFromJson(raw: unknown): StoreBilling | null {
  if (!raw || typeof raw !== "object") return null;
  const m = raw as Record<string, unknown>;
  return {
    active: m.active === true,
    planId: typeof m.plan_id === "string" ? m.plan_id : null,
    listings: typeof m.listings === "number" ? m.listings : null,
    monthlyPrice: typeof m.monthly_price === "number" ? m.monthly_price : null,
    paidUntil: typeof m.paid_until === "string" && m.paid_until ? m.paid_until : null,
    setupFeePaid: m.setup_fee_paid === true,
    timeLeft: timeLeftFromPayload(m),
  };
}

export interface Store {
  id: string;
  name: string;
  slug: string;
  url: string;
  category: string | null;
  categories: string[];
  description: string | null;
  county: string | null;
  subcounty: string | null;
  locationDescription: string | null;
  businessEmail: string | null;
  businessEmailVerified: boolean;
  publicPhone: string | null;
  whatsappPhone: string | null;
  logo: ListingPhoto | null;
  cover: ListingPhoto | null;
  photoImages: ListingPhoto[];
  logoUrl: string | null;
  photos: string[];
  isActive: boolean;
  storeType: StoreType;
  openingHours: StoreOpeningHours | null;
  serverOpenStatus: StoreOpenStatus | null;
  serviceAreas: string[];
  deliveryNote: string | null;
  billing: StoreBilling | null;
  listingCount: number;
  lat: number | null;
  lng: number | null;
  ordersEnabled: boolean;
  acceptingOrders: boolean;
  ordersPauseNote: string | null;
}

function strOrNull(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v : null;
}

function numOrNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

export function storeFromJson(raw: unknown): Store | null {
  if (!raw || typeof raw !== "object") return null;
  const json = raw as Record<string, unknown>;
  if (typeof json.id !== "string" || !json.id || typeof json.name !== "string") return null;
  const slug = typeof json.slug === "string" ? json.slug : "";
  const category = strOrNull(json.category) ?? strOrNull(json.specialization);
  const categories = Array.isArray(json.categories)
    ? json.categories.filter((c): c is string => typeof c === "string")
    : category
      ? [category]
      : [];
  const photoImages = Array.isArray(json.photo_images)
    ? json.photo_images.map(listingPhotoFromJson).filter((p): p is ListingPhoto => p != null)
    : [];
  const openStatus = (json.open_status && typeof json.open_status === "object" ? json.open_status : null) as Record<string, unknown> | null;
  const rawPhone = strOrNull(json.phone) ?? strOrNull(json.public_phone);
  const wa = strOrNull(json.whatsapp_phone);
  return {
    id: json.id,
    name: json.name,
    slug,
    url: typeof json.url === "string" && json.url ? json.url : `https://broka.co.ke/store/${slug}`,
    category,
    categories,
    description: strOrNull(json.description),
    county: strOrNull(json.county),
    subcounty: strOrNull(json.subcounty),
    locationDescription: strOrNull(json.location_description),
    businessEmail: strOrNull(json.business_email),
    businessEmailVerified: json.business_email_verified === true,
    publicPhone: rawPhone ? rawPhone.trim() : null,
    whatsappPhone: wa ? wa.trim() : null,
    logo: listingPhotoFromJson(json.logo),
    cover: listingPhotoFromJson(json.cover),
    photoImages,
    logoUrl: strOrNull(json.logo_url),
    photos: Array.isArray(json.photos) ? json.photos.filter((p): p is string => typeof p === "string") : [],
    isActive: json.is_active !== false,
    storeType: parseStoreType(json.store_type),
    openingHours: json.opening_hours ? openingHoursFromJson(json.opening_hours) : null,
    serverOpenStatus:
      openStatus && typeof openStatus.label === "string"
        ? {
            state: openStatus.state === "open" || openStatus.state === "closed" ? openStatus.state : "unknown",
            label: openStatus.label,
          }
        : null,
    serviceAreas: Array.isArray(json.service_areas) ? json.service_areas.filter((s): s is string => typeof s === "string") : [],
    deliveryNote: strOrNull(json.delivery_note),
    billing: storeBillingFromJson(json.billing),
    listingCount: numOrNull(json.listing_count) ?? 0,
    lat: numOrNull(json.lat),
    lng: numOrNull(json.lng),
    ordersEnabled: json.orders_enabled === true,
    acceptingOrders: json.accepting_orders !== false,
    ordersPauseNote: strOrNull(json.orders_pause_note),
  };
}

export function storeDisplayUrl(store: Store): string {
  return store.url.replace(/^https?:\/\//, "");
}

export function storeShareUrl(store: Store, via: string): string {
  try {
    const u = new URL(store.url);
    u.searchParams.set("via", via);
    return u.toString();
  } catch {
    return `${store.url}?via=${encodeURIComponent(via)}`;
  }
}

export function storeLogoSource(store: Store): string | null {
  return store.logo?.thumb || store.logoUrl || null;
}

export function storeCoverSource(store: Store): string | null {
  return (
    store.cover?.medium ||
    (store.photoImages.length ? store.photoImages[0]!.medium : null) ||
    (store.photos.length ? store.photos[0]! : null) ||
    null
  );
}

export function storeDeliveryCoverageLabel(store: Store): string | null {
  if (!store.serviceAreas.length) return null;
  if (store.serviceAreas.length === 1 && store.serviceAreas[0]!.toLowerCase() === "nationwide") return "Delivers nationwide";
  const areas = store.serviceAreas;
  const text = areas.length <= 3 ? areas.join(", ") : `${areas.slice(0, 2).join(", ")} and ${areas.length - 2} more counties`;
  return `Delivers to ${text}`;
}

// ── Owner profile ──────────────────────────────────────────────────────────

export interface StoreOwnerProfile {
  name: string | null;
  accountType: string;
  sellerTier: string | null;
  businessName: string | null;
  businessCategory: string | null;
  businessLocation: string | null;
  businessDescription: string | null;
  email: string | null;
  emailVerified: boolean;
}

export function ownerProfileFromJson(j: Record<string, unknown>): StoreOwnerProfile {
  return {
    name: strOrNull(j.name),
    accountType: typeof j.account_type === "string" ? j.account_type : "buyer",
    sellerTier: strOrNull(j.seller_tier),
    businessName: strOrNull(j.business_name),
    businessCategory: strOrNull(j.business_category),
    businessLocation: strOrNull(j.business_location),
    businessDescription: strOrNull(j.business_description),
    email: strOrNull(j.email),
    emailVerified: j.email_verified === true,
  };
}

export function ownerCanOpenStore(o: StoreOwnerProfile | null): boolean {
  return o != null && o.accountType === "buyer_seller" && o.sellerTier === "long_term";
}

// ── Store billing quotes & payments ────────────────────────────────────────

export interface StorePlanPeriod {
  months: number;
  total: number;
  perMonth: number;
  savingPercent: number;
  setupFee: number;
  amount: number;
}

export interface StorePlanQuote {
  id: string;
  name: string;
  monthlyPrice: number;
  listings: number;
  periods: StorePlanPeriod[];
}

export interface StoreRateCard {
  id: string;
  name: string;
  includedListings: number;
  basePrice: number;
  minListings: number;
  maxListings: number;
}

export interface StoreBillingQuote {
  rateCard: StoreRateCard;
  setupFee: number;
  setupFeeWaivedFromMonths: number;
  minListings: number;
  liveListings: number;
  current: StoreBilling;
  monthsOptions: number[];
  plan: StorePlanQuote | null;
  launchOfferClaimed: boolean;
}

export function storeBillingQuoteFromJson(raw: unknown): StoreBillingQuote | null {
  if (!raw || typeof raw !== "object") return null;
  const j = raw as Record<string, unknown>;
  const rc = (j.rate_card && typeof j.rate_card === "object" ? j.rate_card : null) as Record<string, unknown> | null;
  if (!rc) return null;
  const planRaw = (j.plan && typeof j.plan === "object" ? j.plan : null) as Record<string, unknown> | null;
  return {
    rateCard: {
      id: typeof rc.id === "string" ? rc.id : "",
      name: typeof rc.name === "string" ? rc.name : "Store",
      includedListings: Number(rc.included_listings ?? 20),
      basePrice: Number(rc.base_price ?? 0),
      minListings: Number(rc.min_listings ?? 1),
      maxListings: Number(rc.max_listings ?? 1000),
    },
    setupFee: Number(j.setup_fee ?? 0),
    setupFeeWaivedFromMonths: Number(j.setup_fee_waived_from_months ?? 6),
    minListings: Number(j.min_listings ?? 1),
    liveListings: Number(j.live_listings ?? 0),
    current: storeBillingFromJson(j.current) ?? { active: false, planId: null, listings: null, monthlyPrice: null, paidUntil: null, setupFeePaid: false, timeLeft: null },
    monthsOptions: Array.isArray(j.months_options) ? j.months_options.map(Number).filter((n) => Number.isFinite(n)) : [2, 4, 6, 12],
    plan: planRaw
      ? {
          id: typeof planRaw.id === "string" ? planRaw.id : "",
          name: typeof planRaw.name === "string" ? planRaw.name : "",
          monthlyPrice: Number(planRaw.monthly_price ?? 0),
          listings: Number(planRaw.listings ?? 0),
          periods: Array.isArray(planRaw.periods)
            ? planRaw.periods.map((p) => {
                const r = (p ?? {}) as Record<string, unknown>;
                return {
                  months: Number(r.months ?? 1),
                  total: Number(r.total ?? 0),
                  perMonth: Number(r.per_month ?? 0),
                  savingPercent: Number(r.saving_percent ?? 0),
                  setupFee: Number(r.setup_fee ?? 0),
                  amount: Number(r.amount ?? r.total ?? 0),
                };
              })
            : [],
        }
      : null,
    launchOfferClaimed: j.launch_offer_claimed === true,
  };
}

export function planPeriod(q: StoreBillingQuote | null, months: number): StorePlanPeriod | null {
  return q?.plan?.periods.find((p) => p.months === months) ?? null;
}

export interface StorePlanPayment {
  id: string;
  status: string;
  amount: number;
  months: number;
  listings: number;
  paidUntil: string | null;
  failureReason: string | null;
}

export function storePlanPaymentFromJson(raw: unknown): StorePlanPayment {
  const j = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    id: typeof j.payment_id === "string" ? j.payment_id : "",
    status: typeof j.status === "string" ? j.status : "pending",
    amount: Number(j.amount ?? 0),
    months: Number(j.months ?? 1),
    listings: Number(j.listings ?? 0),
    paidUntil: typeof j.paid_until === "string" ? j.paid_until : null,
    failureReason: typeof j.failure_reason === "string" ? j.failure_reason : null,
  };
}

export function formatPaidDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`);
  if (Number.isNaN(d.getTime())) return "";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

export type LinkStatus = "idle" | "invalid" | "checking" | "available" | "unavailable" | "error";
