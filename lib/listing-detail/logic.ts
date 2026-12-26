// Pure helpers for the listing detail screen — ported from
// product_screen.dart, seller_standing.dart, seller_names.dart,
// seller_standing_tiles.dart, phone_format.dart, handover.dart and price_unit.dart.

import { LandSize } from "@/lib/sell/land-size";
import { categoryVisual } from "@/lib/categories";
import type {
  DetailListing,
  EngagementState,
  SellerProfile,
  SellerStandingJson,
} from "./types";

export const BROKA_COLORS = {
  bg: "#03040A",
  bgMid: "#070B16",
  bgCard: "#111D35",
  cardLast: "#0A1220",
  gold: "#8B5CF6",
  neonBlue: "#3B82F6",
  neonGreen: "#10B981",
  neonPurple: "#8B5CF6",
  neonPink: "#F472B6",
  neonCyan: "#22D3EE",
  danger: "#EF4444",
  warning: "#F59E0B",
  textHigh: "#E3D9F7",
  textMid: "#8A9BBF",
  border: "#1E2D47",
} as const;

const NOT_DELIVERABLE = new Set(["land", "property"]);
export const inPlaceTitle = "Viewed on site";
export const inPlaceBody =
  "Not delivered - it stays where it is. View it on site; ownership passes by a title transfer.";

export function isDeliverableCategory(category: string | null | undefined): boolean {
  return category == null || !NOT_DELIVERABLE.has(category.trim().toLowerCase());
}

export function formatKes(price: number): string {
  return `KES ${Math.round(price).toLocaleString("en-US")}`;
}

export function formattedPrice(l: Pick<DetailListing, "price">): string {
  return formatKes(Number(l.price) || 0);
}

export function priceLabel(formatted: string, unit?: string | null): string {
  return unit == null || unit === "" ? formatted : `${formatted} / ${unit}`;
}

const INVARIANT_UNITS = new Set(["kg", "g", "head", "ha", "m²", "ft²", "sq ft", "sq metre", "sheep", "fish"]);

function pluralUnit(unit: string): string {
  const parts = unit.split(" per ");
  const head = parts[0] ?? "";
  if (INVARIANT_UNITS.has(head)) return unit;
  const words = head.split(" ");
  const last = words[words.length - 1] ?? "";
  let nextLast = last;
  if (last && !INVARIANT_UNITS.has(last)) {
    if (/(s|sh|ch|x|z)$/.test(last)) nextLast = `${last}es`;
    else if (/[^aeiou]y$/.test(last)) nextLast = `${last.slice(0, -1)}ies`;
    else nextLast = `${last}s`;
  }
  words[words.length - 1] = nextLast;
  return [words.join(" "), ...parts.slice(1)].join(" per ");
}

export function quantityLabel(count: number, unit?: string | null): string {
  const grouped = Math.trunc(count).toLocaleString("en-US");
  const u = unit ?? "item";
  return `${grouped} ${count === 1 ? u : pluralUnit(u)}`;
}

export function isAuctionListing(l: DetailListing): boolean {
  return l.listing_type === "auction";
}

export function isRemovedListing(l: DetailListing): boolean {
  return l.status === "cancelled";
}

export function isUnavailableListing(l: DetailListing): boolean {
  return isRemovedListing(l) || l.sold_out === true;
}

export function isReportedSoldOut(l: DetailListing): boolean {
  return l.reported_sold_out === true || l.sold_out_reported_at != null;
}

export function sellsFromStore(l: DetailListing): boolean {
  return l.store_id != null && !isAuctionListing(l);
}

export interface PhotoSource {
  src: string;
  fallbacks: string[];
}

/** `_photos` in product_screen.dart: medium first, large/thumb fallbacks, else legacy verified_photos. */
export function photoSources(l: DetailListing): PhotoSource[] {
  const stored = (l.photos ?? []).filter((p) => p && (p.medium || p.thumb || p.large));
  if (stored.length) {
    return stored.map((p) => {
      const main = p.medium || p.large || p.thumb || "";
      const fallbacks = [p.large, p.thumb].filter((u): u is string => Boolean(u && u !== main));
      return { src: main, fallbacks };
    });
  }
  const raw = (l.verified_photos ?? "").trim();
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((src) => ({ src, fallbacks: [] }));
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = 6371.0;
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLng = (lng2 - lng1) * toRad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng / 2) ** 2;
  return r * 2 * Math.asin(Math.sqrt(a));
}

export function distanceFromViewerKm(
  viewerLat: number | null | undefined,
  viewerLng: number | null | undefined,
  l: DetailListing,
  profile?: SellerProfile | null,
): number | null {
  const sLat = l.seller_lat ?? (typeof profile?.lat === "number" ? profile.lat : null);
  const sLng = l.seller_lng ?? (typeof profile?.lng === "number" ? profile.lng : null);
  if (viewerLat == null || viewerLng == null || sLat == null || sLng == null) return null;
  // Reject "null island" — (0,0) means GPS was never acquired.
  if (Math.abs(viewerLat) < 0.05 && Math.abs(viewerLng) < 0.05) return null;
  if (Math.abs(sLat) < 0.05 && Math.abs(sLng) < 0.05) return null;
  return haversineKm(viewerLat, viewerLng, sLat, sLng);
}

export function travelFareEstimate(distanceKm: number | null): string | null {
  if (distanceKm == null) return null;
  return (30 + distanceKm * 6.5).toFixed(0);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** parseBackendUtc: backend naive timestamps are UTC. */
export function parseBackendDate(raw: string | null | undefined): Date | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  const d = new Date(hasTz ? trimmed : `${trimmed}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function listingDateLabel(createdAt: string | null | undefined): string {
  const dt = parseBackendDate(createdAt) ?? new Date();
  return `${MONTHS[dt.getMonth()]} ${dt.getDate()}, ${dt.getFullYear()}`;
}

export function memberSinceLabel(createdAt: string | null | undefined): string {
  const joined = parseBackendDate(createdAt);
  if (!joined) return "";
  return `Since ${MONTHS[joined.getMonth()]} ${joined.getFullYear()}`;
}

export function humanizeLabel(raw: string): string {
  const t = raw.replace(/_/g, " ").trim();
  return t.length ? `${t[0]!.toUpperCase()}${t.slice(1)}` : t;
}

/** `_detailRows` in product_screen.dart. */
export function detailRows(l: DetailListing): [string, string][] {
  const rows: [string, string][] = [];
  const condition = (l.condition ?? "").trim();
  if (condition) rows.push(["Condition", humanizeLabel(condition)]);
  const land = LandSize.describe(l.attributes);
  if (land != null) rows.push(["Size", land]);
  if (l.attributes) {
    for (const [key, value] of Object.entries(l.attributes)) {
      if (LandSize.fieldNames.has(key) || key === "acreage") continue;
      let text = "";
      if (value == null) text = "";
      else if (typeof value === "boolean") text = value ? "Yes" : "No";
      else if (Array.isArray(value)) {
        text = value
          .map((e) => String(e))
          .filter((e) => e.trim().length > 0)
          .join(", ");
      } else if (typeof value === "object") text = "";
      else text = String(value).trim();
      if (text) rows.push([humanizeLabel(key), text]);
    }
  }
  return rows;
}

export interface TermTileData {
  label: "PRICE" | "DELIVERY";
  title: string;
  body: string;
  tone: "green" | "pink" | "danger" | "blue" | "warning" | "muted";
}

export function dealTermTiles(l: DetailListing): [TermTileData, TermTileData] {
  const priceTile: TermTileData = isAuctionListing(l)
    ? { label: "PRICE", title: "Auction", body: "Bids decide the price", tone: "danger" }
    : l.price_negotiable
      ? { label: "PRICE", title: "Negotiable", body: "Make an offer - Zeno negotiates it for you", tone: "green" }
      : { label: "PRICE", title: "Fixed price", body: "The seller takes the asking price, no offers", tone: "pink" };

  const note = (l.delivery_note ?? "").trim();
  let deliveryTile: TermTileData;
  if (!isDeliverableCategory(l.category)) {
    deliveryTile = { label: "DELIVERY", title: inPlaceTitle, body: inPlaceBody, tone: "blue" };
  } else if (l.delivery_available === true) {
    deliveryTile = {
      label: "DELIVERY",
      title: "Seller delivers",
      body: note || "The seller can arrange delivery",
      tone: "blue",
    };
  } else if (l.delivery_available === false) {
    deliveryTile = { label: "DELIVERY", title: "Pickup only", body: "You collect it from the seller", tone: "warning" };
  } else {
    deliveryTile = {
      label: "DELIVERY",
      title: "Delivery not stated",
      body: "Ask the seller before you pay",
      tone: "muted",
    };
  }
  return [priceTile, deliveryTile];
}

export interface StockInfo {
  label: string;
  fraction: number | null;
  low: boolean;
}

/** `_unitsLabel` + `_stockPanel` in product_screen.dart. */
export function stockInfo(l: DetailListing): StockInfo | null {
  if (isUnavailableListing(l) || isAuctionListing(l)) return null;
  const total = l.quantity ?? 1;
  const left = l.units_left ?? null;
  if (total <= 1) {
    return l.price_unit == null
      ? { label: "Only 1 available", fraction: null, low: false }
      : null;
  }
  const label =
    left == null || left >= total
      ? `${quantityLabel(total, l.price_unit)} available`
      : `${left} of ${quantityLabel(total, l.price_unit)} left`;
  const fraction = total > 1 && left != null && left < total ? Math.min(1, Math.max(0, left / total)) : null;
  const low = fraction != null && (fraction <= 0.1 || left === 1);
  return { label, fraction, low };
}

// ── Seller standing ─────────────────────────────────────────────────────────

export interface StandingData {
  overallRating: number | null;
  /** Which identity the headline rating belongs to: the shop or the seller. */
  ratingKind?: "store" | "seller";
  dcr: number | null;
  dcrProvisional: boolean;
  responseMinutes: number | null;
  dealTimeMinutes: number | null;
  timedDeals: number;
}

function numOrNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function fromStandingJson(s?: SellerStandingJson | null): StandingData {
  return {
    overallRating: numOrNull(s?.overall_rating),
    dcr: numOrNull(s?.dcr),
    dcrProvisional: s?.dcr_provisional === true,
    responseMinutes: numOrNull(s?.median_response_minutes),
    dealTimeMinutes: null,
    timedDeals: 0,
  };
}

export function standingFromProfile(profile: SellerProfile): StandingData {
  const s = fromStandingJson(profile.seller_standing);
  return {
    ...s,
    ratingKind: "seller",
    dealTimeMinutes: numOrNull(profile.avg_deal_time_minutes),
    timedDeals: typeof profile.timed_deals === "number" ? profile.timed_deals : 0,
  };
}

/** Fallback map passed to SellerStanding.fromListing in `_standing`. */
export function standingFromListing(l: DetailListing): StandingData {
  const nested = fromStandingJson(l.seller_standing);
  const storeRating = numOrNull(l.store_rating);
  // The headline is the shop's rating whenever the listing carries one
  // (its own store, or the seller's sole shop), the same number its card
  // shows; otherwise the seller's composite.
  const overallRating = storeRating ?? nested.overallRating ?? numOrNull(l.seller_overall_rating);
  return {
    overallRating,
    ratingKind: storeRating != null ? "store" : "seller",
    dcr: numOrNull(l.seller_dcr) ?? nested.dcr,
    dcrProvisional: l.seller_dcr_provisional === true || nested.dcrProvisional,
    responseMinutes: numOrNull(l.seller_response_minutes) ?? nested.responseMinutes,
    dealTimeMinutes: numOrNull(l.seller_avg_deal_time_minutes),
    timedDeals: typeof l.seller_timed_deals === "number" ? l.seller_timed_deals : 0,
  };
}

export type StandingBand = "good" | "fair" | "poor" | "unknown";

function thresholdBand(v: number | null, good: number, poor: number): StandingBand {
  if (v == null) return "unknown";
  if (v >= good) return "good";
  return v < poor ? "poor" : "fair";
}

export function standingBands(s: StandingData): {
  rating: StandingBand;
  dcr: StandingBand;
  response: StandingBand;
  dealTime: StandingBand;
} {
  const responseBand: StandingBand =
    s.responseMinutes == null
      ? "unknown"
      : s.responseMinutes <= 30
        ? "good"
        : s.responseMinutes >= 180
          ? "poor"
          : "fair";
  const dealBand: StandingBand =
    s.dealTimeMinutes == null
      ? "unknown"
      : s.dealTimeMinutes <= 2880
        ? "good"
        : s.dealTimeMinutes >= 10080
          ? "poor"
          : "fair";
  return {
    rating: thresholdBand(s.overallRating, 8.0, 6.0),
    dcr: thresholdBand(s.dcr, 90.0, 70.0),
    response: responseBand,
    dealTime: dealBand,
  };
}

export const BAND_COLORS: Record<StandingBand, string> = {
  good: "#10B981",
  fair: "#F59E0B",
  poor: "#EF4444",
  unknown: "#8A9BBF",
};

export function formatMinutes(v: number): string {
  return v < 60 ? `${Math.round(v)}m` : v < 1440 ? `${(v / 60).toFixed(1)}h` : `${(v / 1440).toFixed(1)}d`;
}

// ── Seller names & phone ────────────────────────────────────────────────────

function cleanStr(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

export function sellerNames(listingName: string | null, profile?: SellerProfile | null): {
  headline: string;
  officialName: string | null;
} {
  const business = cleanStr(profile?.business_name);
  const official = cleanStr(profile?.name);
  if (business != null) {
    const same = official != null && official.toLowerCase() === business.toLowerCase();
    return { headline: business, officialName: same ? null : official };
  }
  return { headline: cleanStr(listingName) ?? official ?? "Seller", officialName: null };
}

function kenyanLocal(raw: string): string | null {
  const d = raw.replace(/[^0-9]/g, "");
  if (d.length === 12 && d.startsWith("254")) return d.slice(3);
  if (d.length === 10 && d.startsWith("0")) return d.slice(1);
  if (d.length === 9 && (d.startsWith("7") || d.startsWith("1"))) return d;
  return null;
}

export function formatPhoneDisplay(raw: string): string {
  const local = kenyanLocal(raw);
  if (!local) return raw.trim();
  return `+254 ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
}

export function dialablePhone(raw: string): string {
  const local = kenyanLocal(raw);
  if (local) return `+254${local}`;
  const d = raw.replace(/[^0-9]/g, "");
  return raw.trim().startsWith("+") ? `+${d}` : d;
}

// ── Feedback constants (feedback_screen.dart / feedback.dart) ───────────────

export const FEEDBACK_CATEGORIES: Record<string, string> = {
  general: "General",
  bug: "Something is broken",
  suggestion: "Suggestion",
  compliment: "Compliment",
  account: "My account",
  payments: "Payments",
  listing: "A listing",
  seller_conduct: "A seller",
  buyer_conduct: "A buyer",
  delivery: "Delivery",
  safety: "Safety concern",
  other: "Other",
};

export const FEEDBACK_CATEGORY_KEYS = new Set(Object.keys(FEEDBACK_CATEGORIES));

export const FEEDBACK_SEVERITIES = ["low", "normal", "high", "urgent"] as const;

export const FEEDBACK_SEVERITY_HINTS: Record<string, string> = {
  low: "Whenever you can - a reply within 5 days",
  normal: "A reply within 3 days",
  high: "Costing me money or a sale - a reply within a day",
  urgent: "Happening now, or someone is at risk - a reply within 4 hours",
};

export function feedbackSeverityLabel(value: string): string {
  if (value === "low") return "Low";
  if (value === "high") return "High";
  if (value === "urgent") return "Urgent";
  return "Normal";
}

export function feedbackReference(id: string): string {
  const compact = id.replace(/-/g, "").toUpperCase();
  return `#${compact.length > 6 ? compact.slice(0, 6) : compact}`;
}

// ── Misc UI helpers ─────────────────────────────────────────────────────────

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const n = Number.parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function luminance(hex: string): number {
  const clean = hex.replace("#", "");
  const ch = [0, 2, 4].map((i) => {
    const v = Number.parseInt(clean.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}

/** Bright enough for WCAG AA normal text on #03040A. */
export function readableOnDark(hex: string): string {
  const l = luminance(hex);
  return (l + 0.05) / 0.052 >= 4.5 ? hex : "#E3D9F7";
}

export function categoryHeaderGradient(category: string): string[] {
  const grad = categoryVisual(category).gradient;
  return [readableOnDark(grad[0] ?? "#22D3EE"), grad[1] ?? "#3B82F6"];
}

export function engagementFromJson(data: unknown): EngagementState | null {
  if (!data || typeof data !== "object") return null;
  const j = data as Record<string, unknown>;
  return {
    liked: j.liked === true,
    saved: j.saved === true,
    likes: typeof j.likes === "number" ? j.likes : null,
    saves: typeof j.saves === "number" ? j.saves : null,
  };
}

export function sellerAvatarUrl(l: DetailListing, profile?: SellerProfile | null): string | null {
  const candidates = [profile?.profile_photo, l.seller_profile_photo, l.seller_avatar_url];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) return c.trim();
  }
  return null;
}

export function sellerDealsCompleted(l: DetailListing, profile?: SellerProfile | null): number {
  return l.seller_completed_deals ?? (typeof profile?.completed_deals === "number" ? profile.completed_deals : 0);
}
