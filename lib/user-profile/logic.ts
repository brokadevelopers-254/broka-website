// Pure helpers and shapes for the standalone user profile page, ported from
// flutter_app/lib/screens/user_profile_screen.dart and its reviews models.

import type { SellerProfile } from "@/lib/listing-detail/types";
import { parseBackendDate } from "@/lib/messaging/messages";

export const PROFILE_LISTING_LIMIT = 40;
export const REVIEW_PAGE_SIZE = 10;
export const MAX_REVIEW_COMMENT = 500;
export const RATING_LABELS = ["", "Poor", "Fair", "Good", "Great", "Excellent"] as const;
export const RATING_EMOJIS = ["", "😞", "😐", "🙂", "😊", "🤩"] as const;

export interface ReviewSummary {
  /** 1-5 stars, null when nobody has reviewed the seller. */
  average: number | null;
  count: number;
  distribution: Record<number, number>;
}

export interface SellerReviewItem {
  id: string;
  rating: number;
  comment: string;
  reviewerName: string;
  createdAt: string | null;
}

export interface ReviewableItem {
  dealId: string;
  listingName: string;
  shopName: string | null;
  status: string;
  statusLabel: string;
  agreedPrice: number | null;
  createdAt: string | null;
  alreadyReviewed: boolean;
}

export function parseReviewSummary(data: unknown): ReviewSummary {
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const rawDist = (d.distribution && typeof d.distribution === "object" ? d.distribution : {}) as Record<string, unknown>;
  const distribution: Record<number, number> = {};
  for (let star = 1; star <= 5; star++) {
    const n = Number(rawDist[String(star)] ?? 0);
    distribution[star] = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }
  const avg = typeof d.avg === "number" && Number.isFinite(d.avg) ? d.avg : null;
  const countRaw = typeof d.count === "number" && Number.isFinite(d.count) ? Math.floor(d.count) : 0;
  return { average: avg, count: Math.max(0, countRaw), distribution };
}

export function parseSellerReviews(data: unknown): SellerReviewItem[] {
  if (!Array.isArray(data)) return [];
  const out: SellerReviewItem[] = [];
  for (const raw of data) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const rating = typeof r.rating === "number" ? Math.round(r.rating) : 0;
    if (rating < 1 || rating > 5) continue;
    out.push({
      id: typeof r.id === "string" && r.id ? r.id : `rev-${out.length}`,
      rating,
      comment: typeof r.comment === "string" ? r.comment : "",
      reviewerName:
        typeof r.reviewer_name === "string" && r.reviewer_name.trim() ? r.reviewer_name.trim() : "BROKA buyer",
      createdAt: typeof r.created_at === "string" ? r.created_at : null,
    });
  }
  return out;
}

export function reviewStatusLabel(status: string): string {
  switch (status) {
    case "released":
      return "Deal done";
    case "paid":
      return "Paid into escrow";
    case "disputed":
    case "awaiting_resolution":
    case "awaiting_replacement":
    case "goods_not_arrived":
      return "Deal in dispute";
    case "awaiting_condition_check":
      return "Goods arrived";
    case "agreed":
      return "Deal agreed";
    case "negotiating":
      return "Still agreeing";
    case "conversation":
      return "Talked in chat";
    default:
      return "Deal";
  }
}

export function parseReviewableDeals(data: unknown): ReviewableItem[] {
  const deals = (data as { deals?: unknown } | null)?.deals;
  if (!Array.isArray(deals)) return [];
  const out: ReviewableItem[] = [];
  for (const raw of deals) {
    if (!raw || typeof raw !== "object") continue;
    const d = raw as Record<string, unknown>;
    if (typeof d.deal_id !== "string" || !d.deal_id) continue;
    const status = typeof d.status === "string" ? d.status : "";
    out.push({
      dealId: d.deal_id,
      listingName: typeof d.listing_name === "string" && d.listing_name.trim() ? d.listing_name : "Listing",
      shopName: typeof d.store_name === "string" && d.store_name.trim() ? d.store_name : null,
      status,
      statusLabel: reviewStatusLabel(status),
      agreedPrice: typeof d.agreed_price === "number" && Number.isFinite(d.agreed_price) ? d.agreed_price : null,
      createdAt: typeof d.created_at === "string" ? d.created_at : null,
      alreadyReviewed: d.already_reviewed === true,
    });
  }
  return out;
}

export function profileDisplayName(p: SellerProfile | null | undefined): string {
  const nick = p?.nickname?.trim();
  if (nick) return nick;
  const name = p?.name?.trim();
  return name || "BROKA user";
}

export function profileOfficialName(p: SellerProfile | null | undefined): string | null {
  const name = p?.name?.trim();
  return name && name !== profileDisplayName(p) ? name : null;
}

export function profileBusinessName(p: SellerProfile | null | undefined): string | null {
  for (const candidate of [p?.business_display_name, p?.business_name]) {
    const v = candidate?.trim();
    if (v && v !== profileDisplayName(p)) return v;
  }
  return null;
}

export function profileInitials(displayName: string): string {
  const parts = displayName.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${Array.from(parts[0]!)[0] ?? ""}${Array.from(parts[1]!)[0] ?? ""}`.toUpperCase();
  return Array.from(parts[0] ?? "B")[0]?.toUpperCase() ?? "B";
}

export function profileIsSeller(
  p: SellerProfile | null | undefined,
  completedDeals: number,
  listingsCount: number,
): boolean {
  return (
    p?.account_type === "buyer_seller" ||
    completedDeals > 0 ||
    Boolean(p?.seller_standing) ||
    listingsCount > 0
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function memberSinceLabel(createdAt: string | null | undefined): string | null {
  const d = parseBackendDate(createdAt);
  if (!d) return null;
  // Month in Kenya time (consistent with the rest of the site).
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", month: "numeric", year: "numeric" }).formatToParts(d);
  const month = Number(parts.find((p) => p.type === "month")?.value ?? 1);
  const year = parts.find((p) => p.type === "year")?.value ?? "";
  return `${MONTHS[month - 1] ?? "Jan"} ${year}`;
}

export function reviewDateLabel(iso: string | null | undefined): string | null {
  const d = parseBackendDate(iso);
  if (!d) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    day: "numeric",
    month: "numeric",
    year: "numeric",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")}`;
}

export function reviewCountLabel(count: number): string {
  return `${count} review${count === 1 ? "" : "s"}`;
}

export function reviewStatusLine(item: ReviewableItem): string {
  const price = item.agreedPrice != null && item.agreedPrice > 0 ? `KES ${Math.round(item.agreedPrice).toLocaleString("en-KE")} · ` : "";
  return `${price}${item.statusLabel}`;
}
