// Port of zeno_selling.dart, applyZenoListing, ZenoSmsPrompts and maskedPhone.

import { formatKes, parseKesInput, maxListingPriceKes } from "./format";
import { locationText, SELL_LIMITS, type SellWizardData } from "./types";

export interface ZenoQuestion {
  label: string;
  question: string;
}

export interface ZenoAutoListing {
  name: string;
  category: string | null;
  categoryId: string | null;
  subcategory: string | null;
  subcategoryId: string | null;
  condition: string | null;
  attributes: Record<string, string>;
  description: string;
}

export interface ZenoAutoTurn {
  listing: ZenoAutoListing;
  reply: string;
  questions: ZenoQuestion[];
}

export interface ZenoDescribeTurn {
  description: string;
  reply: string;
  questions: ZenoQuestion[];
}

export interface ZenoComparables {
  count: number;
  low: number | null;
  median: number | null;
  high: number | null;
  listings: Record<string, unknown>[];
}

export interface ZenoPriceRange {
  reply: string;
  low: number;
  high: number;
  suggested: number;
  fromBroka: boolean;
  canCheckBroka: boolean;
  comparables: ZenoComparables | null;
}

export interface ZenoPriceTurn {
  reply: string;
  suggestedPrice: number | null;
  offerResearch: boolean;
  comparables: ZenoComparables | null;
}

export interface ChatHistoryItem {
  role: "user" | "assistant";
  content: string;
}

function str(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t : null;
}

function parseQuestions(raw: unknown): ZenoQuestion[] {
  if (!Array.isArray(raw)) return [];
  const out: ZenoQuestion[] = [];
  for (const q of raw) {
    if (!q || typeof q !== "object") continue;
    const j = q as Record<string, unknown>;
    const label = str(j.label);
    if (!label) continue;
    out.push({ label, question: str(j.question) ?? `${label}?` });
  }
  return out;
}

export function zenoAutoListingFromJson(raw: unknown): ZenoAutoListing {
  const j = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const attributes: Record<string, string> = {};
  if (j.attributes && typeof j.attributes === "object" && !Array.isArray(j.attributes)) {
    for (const [k, v] of Object.entries(j.attributes as Record<string, unknown>)) {
      if (v != null && String(v).trim()) attributes[k] = String(v).trim();
    }
  }
  return {
    name: str(j.name) ?? "",
    category: str(j.category),
    categoryId: str(j.category_id),
    subcategory: str(j.subcategory),
    subcategoryId: str(j.subcategory_id),
    condition: str(j.condition),
    attributes,
    description: str(j.description) ?? "",
  };
}

export function zenoAutoTurnFromJson(raw: unknown): ZenoAutoTurn {
  const j = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    listing: zenoAutoListingFromJson(j.listing),
    reply: typeof j.reply === "string" ? j.reply.trim() : "",
    questions: parseQuestions(j.questions),
  };
}

export function zenoAutoListingToJson(l: ZenoAutoListing): Record<string, unknown> {
  return {
    name: l.name,
    category: l.category ?? "",
    ...(l.subcategory != null ? { subcategory: l.subcategory } : {}),
    ...(l.condition != null ? { condition: l.condition } : {}),
    attributes: l.attributes,
    description: l.description,
  };
}

export function zenoDescribeTurnFromJson(raw: unknown): ZenoDescribeTurn {
  const j = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    description: typeof j.description === "string" ? j.description.trim() : "",
    reply: typeof j.reply === "string" ? j.reply.trim() : "",
    questions: parseQuestions(j.questions),
  };
}

export function describeTurnWithBlanks(turn: ZenoDescribeTurn): string {
  const parts: string[] = [];
  if (turn.description.trim()) parts.push(turn.description.trim());
  for (const q of turn.questions) parts.push(`${q.label}: `);
  return parts.join("\n");
}

export function autoTurnDescriptionWithBlanks(turn: ZenoAutoTurn): string {
  return describeTurnWithBlanks({
    description: turn.listing.description,
    reply: turn.reply,
    questions: turn.questions,
  });
}

function numOrNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

export function zenoComparablesFromJson(raw: unknown): ZenoComparables | null {
  if (!raw || typeof raw !== "object") return null;
  const j = raw as Record<string, unknown>;
  return {
    count: numOrNull(j.count) != null ? Math.trunc(j.count as number) : 0,
    low: numOrNull(j.low),
    median: numOrNull(j.median),
    high: numOrNull(j.high),
    listings: Array.isArray(j.listings)
      ? j.listings.filter((l): l is Record<string, unknown> => Boolean(l) && typeof l === "object")
      : [],
  };
}

export function zenoPriceRangeFromJson(raw: unknown): ZenoPriceRange | null {
  if (!raw || typeof raw !== "object") return null;
  const j = raw as Record<string, unknown>;
  const whole = (v: unknown) => {
    const n = numOrNull(v);
    return n != null && n > 0 && n <= maxListingPriceKes ? Math.round(n) : null;
  };
  const low = whole(j.low);
  const high = whole(j.high);
  const suggested = whole(j.suggested_price);
  if (low == null || high == null || suggested == null) return null;
  return {
    reply: typeof j.reply === "string" ? j.reply.trim() : "",
    low,
    high,
    suggested,
    fromBroka: j.basis === "broka",
    canCheckBroka: j.can_check_broka === true,
    comparables: zenoComparablesFromJson(j.comparables),
  };
}

export function zenoPriceTurnFromJson(raw: unknown): ZenoPriceTurn {
  const j = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const price = numOrNull(j.suggested_price);
  return {
    reply: typeof j.reply === "string" ? j.reply.trim() : "",
    suggestedPrice: price != null && price > 0 && price <= maxListingPriceKes ? Math.round(price) : null,
    offerResearch: j.offer_research === true,
    comparables: zenoComparablesFromJson(j.comparables),
  };
}

/** Server ListingDraftIn body, exact zenoListingDraft port. */
export function zenoListingDraft(d: SellWizardData): Record<string, unknown> {
  const price = parseKesInput(d.price);
  const place = locationText(d);
  const attributes: Record<string, string> = {};
  for (const [k, v] of Object.entries(d.attributes)) {
    if (v.trim()) attributes[k] = v.trim();
  }
  return {
    name: d.name.trim(),
    category: d.category,
    ...(d.subcategoryName != null ? { subcategory: d.subcategoryName } : {}),
    ...(d.condition != null ? { condition: d.condition } : {}),
    attributes,
    description: d.description.trim(),
    ...(price != null && price > 0 ? { asking_price: price } : {}),
    ...(d.priceUnit != null ? { price_unit: d.priceUnit } : {}),
    ...(d.priceNegotiable != null ? { price_negotiable: d.priceNegotiable } : {}),
    listing_type: "direct",
    ...(place ? { location: place } : {}),
  };
}

/** Exact applyZenoListing port (returns a new state object). */
export function applyZenoListing(data: SellWizardData, listing: ZenoAutoListing): SellWizardData {
  const next: SellWizardData = { ...data, attributes: { ...data.attributes } };
  const trimmedName = listing.name.trim();
  if (trimmedName.length >= 3) {
    next.name = trimmedName.slice(0, SELL_LIMITS.maxNameLength);
  }
  if (listing.category != null && listing.categoryId != null) {
    const moved = next.categoryId !== listing.categoryId || next.subcategoryId !== listing.subcategoryId;
    next.category = listing.category;
    next.categoryId = listing.categoryId;
    next.subcategoryId = listing.subcategoryId;
    next.subcategoryName = listing.subcategory;
    if (moved) next.attributes = {};
  }
  if (listing.condition != null) next.condition = listing.condition;
  Object.assign(next.attributes, listing.attributes);
  const description = listing.description.trim();
  if (description) next.description = description.slice(0, SELL_LIMITS.maxDescriptionLength);
  return next;
}

export function maskedPhone(phone?: string | null): string | null {
  const digits = (phone ?? "").replace(/[^0-9]/g, "");
  if (digits.length < 9) return null;
  const local = digits.startsWith("254") ? `0${digits.slice(3)}` : digits;
  return `${local.slice(0, 2)}•• ••• ${local.slice(-3)}`;
}

const ZENO_SMS_QUESTIONS = [
  "{greet} 👋 I'll look after buyers for {item}. When one shows up and you haven't replied yet, should I send you an SMS?",
  "{greet} {Item} is almost live. If a buyer messages while you're away from the app, want me to text you?",
  "{greet} Quick one before we go live: should I SMS you when someone asks about {item} and you haven't answered yet?",
  "{greet} I'll keep an eye out for buyers of {item}. Shall I drop you a text if one reaches out while you're offline?",
  "{greet} Buyers don't like waiting ⏳ If one asks about {item} and you haven't seen it, can I text you?",
  "{greet} Want a heads-up by SMS when a buyer shows interest in {item} and you haven't replied?",
  "{greet} Last thing before you go live! If a buyer contacts you about {item} and gets no reply, should I send you a text?",
  "{greet} I can nudge you with an SMS whenever a buyer is waiting on you about {item}. Should I?",
  "{greet} So you never miss a sale 💰 If a buyer messages about {item} and you're not around, may I text your phone?",
  "{greet} I'll be in the chat with buyers for {item}. If one is waiting on your reply, should I send you a quick SMS?",
];

const ZENO_GREETINGS = ["Hi", "Hey", "Habari", "Sasa", "Hello"];
const ZENO_SMS_LAST_KEY = "zeno_sms_prompt_last";

export function composeZenoSmsPrompt(questionIndex: number, greetingIndex: number, sellerName?: string | null, itemName?: string | null): string {
  const first = (sellerName ?? "").trim().split(/\s+/)[0] ?? "";
  const greeting = ZENO_GREETINGS[greetingIndex % ZENO_GREETINGS.length] ?? "Hi";
  const greet = first ? `${greeting} ${first}!` : `${greeting}!`;
  const name = (itemName ?? "").trim();
  const item = name ? `"${name}"` : "your listing";
  const capital = name ? item : "Your listing";
  return ZENO_SMS_QUESTIONS[questionIndex % ZENO_SMS_QUESTIONS.length]!
    .replaceAll("{greet}", greet)
    .replaceAll("{Item}", capital)
    .replaceAll("{item}", item);
}

export function nextZenoSmsPrompt(sellerName?: string | null, itemName?: string | null): string {
  let last = -1;
  try {
    last = Number(localStorage.getItem(ZENO_SMS_LAST_KEY) ?? -1);
  } catch {
    last = -1;
  }
  let index = Math.floor(Math.random() * ZENO_SMS_QUESTIONS.length);
  if (index === last) index = (index + 1 + Math.floor(Math.random() * (ZENO_SMS_QUESTIONS.length - 1))) % ZENO_SMS_QUESTIONS.length;
  try {
    localStorage.setItem(ZENO_SMS_LAST_KEY, String(index));
  } catch {
    // non-fatal
  }
  return composeZenoSmsPrompt(index, Math.floor(Math.random() * ZENO_GREETINGS.length), sellerName, itemName);
}

export function formatPriceOrFallback(amount: number | null | undefined): string {
  return amount != null ? formatKes(amount) : "";
}
