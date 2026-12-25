// Port of listing_fee.dart, launch_offers.dart (shouldShow) and fee wording.

import { formatKes } from "./format";

export interface FeeOption {
  months: number;
  total: number;
  perMonth: number;
  savingPercent: number;
  recommended: boolean;
}

export interface StorePlanCover {
  storeName: string;
  places: number;
  inUse: number;
  free: number;
  covered: boolean;
  until: string | null;
}

export interface FeeState {
  status: string;
  live: boolean;
  paidUntil: string | null;
}

export interface LaunchOffer {
  limit: number;
  remaining: number;
  freeDays: number;
  eligible: boolean | null;
  alreadyClaimed: boolean | null;
  enabled: boolean | null;
}

export interface ListingFeeQuote {
  category: string;
  listPrice: number;
  monthlyFee: number;
  periodMonths: number;
  discountPercent: number;
  recordPercent: number;
  launchPercent: number;
  completionRate: number;
  categoryCompletionRate: number;
  completedDeals: number;
  ownRecordShare: number;
  options: FeeOption[];
  recommendedMonths: number;
  expectedDaysToSell: number;
  strength: string;
  feesEnabled: boolean;
  discountsApply: boolean;
  listingValue: number;
  pricedOn: number;
  quantity: number;
  multiUnitPercent: number;
  freeListing: boolean;
  storeCovered: boolean;
  storePlan: StorePlanCover | null;
  launchOffer: LaunchOffer | null;
  state: FeeState | null;
}

function num(v: unknown, d = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? v : d;
}

function serverDate(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw) return null;
  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw)) return raw;
  return `${raw}Z`;
}

export function feeStateFromJson(raw: unknown): FeeState | null {
  if (!raw || typeof raw !== "object") return null;
  const j = raw as Record<string, unknown>;
  return {
    status: typeof j.status === "string" ? j.status : "free",
    live: j.live === true,
    paidUntil: serverDate(j.paid_until),
  };
}

export function launchOfferFromJson(raw: unknown, fromQuote = false): LaunchOffer | null {
  if (!raw || typeof raw !== "object") return null;
  const j = raw as Record<string, unknown>;
  return {
    limit: num(j.limit),
    remaining: num(j.remaining),
    freeDays: num(j.free_days),
    eligible: typeof j.eligible === "boolean" ? j.eligible : null,
    alreadyClaimed: fromQuote ? null : typeof j.already_claimed === "boolean" ? j.already_claimed : null,
    enabled: typeof j.enabled === "boolean" ? j.enabled : null,
  };
}

export function launchOfferShouldShow(o: LaunchOffer): boolean {
  return o.limit > 0 && o.remaining > 0 && o.alreadyClaimed !== true;
}

export function listingFeeQuoteFromJson(raw: unknown): ListingFeeQuote | null {
  if (!raw || typeof raw !== "object") return null;
  const j = raw as Record<string, unknown>;
  const risk = (j.risk && typeof j.risk === "object" ? j.risk : {}) as Record<string, unknown>;
  const discounts = (j.discounts && typeof j.discounts === "object" ? j.discounts : {}) as Record<string, unknown>;
  const rec = (j.recommendation && typeof j.recommendation === "object" ? j.recommendation : {}) as Record<string, unknown>;
  const planRaw = (j.store_plan && typeof j.store_plan === "object" ? j.store_plan : null) as Record<string, unknown> | null;

  return {
    category: typeof j.category === "string" ? j.category : "",
    listPrice: num(j.list_price),
    monthlyFee: num(j.period_fee ?? j.monthly_fee),
    periodMonths: j.period_months == null ? 1 : num(j.period_months),
    discountPercent: num(j.discount_percent),
    recordPercent: num(discounts.record_percent),
    launchPercent: num(discounts.launch_percent),
    completionRate: num(risk.completion_rate),
    categoryCompletionRate: num(risk.category_completion_rate),
    completedDeals: num(risk.completed_deals),
    ownRecordShare: num(risk.own_record_share),
    options: (Array.isArray(j.options) ? j.options : []).map((o) => {
      const r = (o ?? {}) as Record<string, unknown>;
      return {
        months: num(r.months),
        total: num(r.total),
        perMonth: num(r.per_month),
        savingPercent: num(r.saving_percent),
        recommended: r.recommended === true,
      };
    }),
    recommendedMonths: num(rec.months),
    expectedDaysToSell: num(rec.expected_days_to_sell),
    strength: typeof rec.strength === "string" ? rec.strength : "none",
    feesEnabled: j.fees_enabled !== false,
    discountsApply: discounts.apply !== false,
    listingValue: num(j.listing_value),
    pricedOn: num(j.priced_on),
    quantity: j.quantity == null ? 1 : num(j.quantity, 1),
    multiUnitPercent: num(j.multi_unit_percent),
    freeListing: j.free_listing === true,
    storeCovered: j.store_covered === true,
    storePlan: planRaw
      ? {
          storeName: typeof planRaw.store_name === "string" ? planRaw.store_name : "your store",
          places: num(planRaw.places),
          inUse: num(planRaw.in_use),
          free: num(planRaw.free),
          covered: planRaw.covered === true,
          until: serverDate(planRaw.until),
        }
      : null,
    launchOffer: j.launch_offer && typeof j.launch_offer === "object" ? launchOfferFromJson(j.launch_offer, true) : null,
    state: feeStateFromJson(j.listing_fee),
  };
}

export function feeQuoteOption(q: ListingFeeQuote, months: number): FeeOption | undefined {
  return q.options.find((o) => o.months === months);
}

export function feeDefaultMonths(q: ListingFeeQuote): number {
  if (feeQuoteOption(q, q.recommendedMonths)) return q.recommendedMonths;
  return q.options.length ? q.options[q.options.length - 1]!.months : 0;
}

export function periodLabel(months: number): string {
  return months <= 1 ? "a month" : `${months} months`;
}

export function pricedOnText(q: ListingFeeQuote): string | null {
  if (q.pricedOn <= 0) return null;
  if (q.quantity > 1 && q.multiUnitPercent > 0) {
    return `Priced on one unit: ${formatKes(q.pricedOn)}, plus ${q.multiUnitPercent}% because you're listing ${q.quantity} - the same however many you list.`;
  }
  return `Priced on the item's price: ${formatKes(q.pricedOn)}.`;
}

function pct(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

export function feeReasons(q: ListingFeeQuote): string[] {
  const lines: string[] = [];
  const pricedOn = pricedOnText(q);
  if (!q.discountsApply) {
    if (pricedOn != null) lines.push(pricedOn);
    else if (q.listingValue > 0) lines.push(`Priced on what you're listing: ${formatKes(q.listingValue)} (price × units).`);
    lines.push("The rate falls as the price rises, so dearer items pay a smaller share.");
    if (q.launchPercent > 0) lines.push(`Founding seller: ${q.launchPercent}% off your first listing.`);
    return lines;
  }
  const ownRecord = q.completedDeals > 0 && q.ownRecordShare >= 0.5;
  if (ownRecord) {
    lines.push(`${pct(q.completionRate)} of your deals complete through BROKA${q.recordPercent > 0 ? ` - ${q.recordPercent}% off` : ""}.`);
  } else {
    lines.push(`New sellers start at the ${q.category} average: ${pct(q.categoryCompletionRate)} of deals there complete through BROKA${q.recordPercent > 0 ? ` - ${q.recordPercent}% off` : ""}.`);
  }
  if (q.launchPercent > 0) lines.push(`Launch offer: ${q.launchPercent}% off while ${q.category} gets going on BROKA.`);
  lines.push("The more of your deals complete through BROKA, the less you pay.");
  if (pricedOn != null && q.multiUnitPercent > 0 && q.quantity > 1) lines.push(pricedOn);
  return lines;
}

export function roughDuration(days: number): string {
  if (days < 10) return "about a week";
  if (days < 45) return `about ${Math.round(days / 7)} weeks`;
  return `about ${Math.round(days / 30)} months`;
}

export function recommendationText(q: ListingFeeQuote): string | null {
  if (q.strength === "none" || q.recommendedMonths <= q.periodMonths) return null;
  const option = feeQuoteOption(q, q.recommendedMonths);
  const every = q.periodMonths <= 1 ? "every month" : `every ${q.periodMonths} months`;
  const saving = option && option.savingPercent > 0 ? `, and costs ${option.savingPercent}% less than renewing ${every}` : "";
  return `${q.category} listings like this usually take ${roughDuration(q.expectedDaysToSell)} to find a buyer on BROKA. ${q.recommendedMonths} months keeps you in front of buyers that long${saving}.`;
}

export function formatFeeDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

export interface MpesaPaymentProgress {
  id: string;
  status: string;
  amount: number;
  months: number;
  failureReason: string | null;
  paidUntil: string | null;
}

export function mpesaPaymentFromJson(raw: unknown): MpesaPaymentProgress {
  const j = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    id: typeof j.payment_id === "string" ? j.payment_id : "",
    status: typeof j.status === "string" ? j.status : "pending",
    amount: num(j.amount),
    months: num(j.months),
    failureReason: typeof j.failure_reason === "string" ? j.failure_reason : null,
    paidUntil: serverDate(j.paid_until),
  };
}
