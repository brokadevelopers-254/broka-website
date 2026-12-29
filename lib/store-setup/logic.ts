// Pure domain logic ported from store_setup_controller.dart,
// store_setup_steps.dart and store_categories.dart.

import { canonicalCategoryNames, resolveCategoryVisual } from "@/lib/sell/category-visuals";
import { canonicalSubcounty } from "@/lib/sell/kenya-locations";
import type { LaunchOffer } from "@/lib/sell/listing-fee";
import {
  OPENING_DAY_KEYS,
  OPENING_DAY_LABELS,
  isDayClosed,
  hasAnyHours,
  openingHoursToJson,
  type LinkStatus,
  type OpeningHoursDay,
  type StoreOpeningHours,
  type StoreOwnerProfile,
  type StoreSetupStep,
  type StoreType,
  type DraftImage,
  stepsForType,
} from "./types";

export const MAX_PHOTOS = 6;
export const MAX_NAME_LENGTH = 60;
export const MAX_DESCRIPTION_LENGTH = 1000;
export const MIN_LINK_LENGTH = 3;
export const MAX_LINK_LENGTH = 30;
export const MIN_PHONE_DIGITS = 9;
export const MAX_PHONE_DIGITS = 15;
export const DEFAULT_LINK_PREFIX = "broka.co.ke/store/";
export const WHOLESALE_FACET = "Wholesale and General";

const LINK_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE_FORMATTING = /[\s\-().]/g;

const LEGACY_CATEGORIES: Record<string, string> = {
  wholesale: "Business & Industrial",
  "clothing & fashion": "Fashion",
  furniture: "Home & Furniture",
  appliances: "Home & Furniture",
  automotive: "Automobiles",
  vehicles: "Automobiles",
  "food & beverages": "Food and food stuffs",
  "building materials": "Construction",
  "phones & accessories": "Electronics",
  "general merchandise": "Other",
  supermarket: "Other",
};

const ONLINE_EXCLUDED = new Set(["Property", "Automobiles", "Land", "Services", "Other"]);
const ONLINE_RAIL = [
  "Electronics",
  "Fashion",
  "Home & Furniture",
  "Agriculture",
  "Food and food stuffs",
  "Beauty & Personal Care",
  "Health & Medical",
  "Baby & Kids",
  "Gaming",
  "Construction",
  "Sports & Fitness",
  "Business & Industrial",
  "Books & Education",
  "Music & Instruments",
  "Arts & Crafts",
  "Pets & Animals",
];

/** Exact StoreCategories.onlineChoices (onlineRail minus Wholesale facet). */
export const STORE_ONLINE_CHOICES: readonly string[] = ONLINE_RAIL.filter(
  (name) => !ONLINE_EXCLUDED.has(name) && name !== WHOLESALE_FACET,
);

export function storeCategoryFromAny(value?: string | null): string | null {
  // Signup can pick several categories, stored as "Electronics, Wholesale".
  // Use the first one that maps to a store category; unknown free text
  // still falls back to "Other".
  const keys = (value ?? "")
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
  if (keys.length === 0) return null;
  const canonical = canonicalCategoryNames();
  for (const key of keys) {
    const exact = canonical.find((name) => name.toLowerCase() === key);
    if (exact) return exact;
    const legacy = LEGACY_CATEGORIES[key];
    if (legacy && legacy !== "Other") return legacy;
  }
  return "Other";
}

export function storeCategoryVisual(name: string) {
  return resolveCategoryVisual(name);
}

// ── Phone normalization ────────────────────────────────────────────────────

export function normalizePublicPhone(raw?: string | null): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  const plus = value.startsWith("+");
  const digits = (plus ? value.slice(1) : value).replace(PHONE_FORMATTING, "");
  if (!/^\d+$/.test(digits) || digits.length < MIN_PHONE_DIGITS || digits.length > MAX_PHONE_DIGITS) return null;
  return `${plus ? "+" : ""}${digits}`;
}

export function publicPhoneProblemOf(raw?: string | null): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  return normalizePublicPhone(value) == null
    ? "Enter a phone number with 9 to 15 digits, e.g. +254 700 123 456."
    : null;
}

export function normalizeWhatsappPhone(raw?: string | null): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  let plus = value.startsWith("+");
  let body = plus ? value.slice(1) : value;
  if (body.startsWith("00")) {
    plus = true;
    body = body.slice(2);
  }
  const digits = body.replace(PHONE_FORMATTING, "");
  if (!/^\d+$/.test(digits)) return null;
  let national = digits;
  if (!plus && national.length === 10 && national.startsWith("0")) {
    national = `254${national.slice(1)}`;
  } else if (!plus && national.length === 9 && (national.startsWith("7") || national.startsWith("1"))) {
    national = `254${national}`;
  }
  if (national.length < MIN_PHONE_DIGITS || national.length > MAX_PHONE_DIGITS) return null;
  return `+${national}`;
}

export function whatsappPhoneProblemOf(raw?: string | null): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  return normalizeWhatsappPhone(value) == null
    ? "Enter a WhatsApp phone number with 9 to 15 digits, e.g. +254 700 123 456."
    : null;
}

// ── Name & link ────────────────────────────────────────────────────────────

export function suggestLink(storeName: string): string {
  let s = storeName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (s.length > MAX_LINK_LENGTH) s = s.slice(0, MAX_LINK_LENGTH).replace(/-+$/, "");
  return s.length >= MIN_LINK_LENGTH ? s : "";
}

export function linkProblem(link: string): string | null {
  if (!link) return "Choose the name for your link.";
  if (link.length < MIN_LINK_LENGTH) return `Use at least ${MIN_LINK_LENGTH} characters.`;
  if (link.length > MAX_LINK_LENGTH) return `Use at most ${MAX_LINK_LENGTH} characters.`;
  if (!LINK_PATTERN.test(link)) {
    if (link.startsWith("-") || link.endsWith("-")) return "It can't start or end with a hyphen.";
    if (link.includes("--")) return "Use one hyphen at a time.";
    return "Use only letters, numbers and hyphens - no spaces.";
  }
  return null;
}

// ── Form state & validation ────────────────────────────────────────────────

export interface StoreFormState {
  name: string;
  slug: string;
  slugEdited: boolean;
  categories: string[];
  description: string;
  county: string | null;
  subcounty: string | null;
  landmark: string;
  storeType: StoreType;
  openingHours: StoreOpeningHours;
  serviceAreas: string[];
  deliveryNote: string;
  storeLat: number | null;
  storeLng: number | null;
  logo: DraftImage | null;
  cover: DraftImage | null;
  photos: DraftImage[];
  email: string;
  emailVerified: boolean;
  emailToken: string | null;
  publicPhone: string;
  whatsappPhone: string;
  linkStatus: LinkStatus;
  linkMessage: string | null;
  checkedSlug: string | null;
  linkPrefix: string;
  owner: StoreOwnerProfile | null;
  isEditing: boolean;
  savedEmail?: string | null;
  existingEmailVerified?: boolean;
}

export function initialFormState(): StoreFormState {
  const hours: StoreOpeningHours = {};
  for (const d of OPENING_DAY_KEYS) hours[d] = null;
  return {
    name: "",
    slug: "",
    slugEdited: false,
    categories: [],
    description: "",
    county: null,
    subcounty: null,
    landmark: "",
    storeType: "physical",
    openingHours: hours,
    serviceAreas: [],
    deliveryNote: "",
    storeLat: null,
    storeLng: null,
    logo: null,
    cover: null,
    photos: [],
    email: "",
    emailVerified: false,
    emailToken: null,
    publicPhone: "",
    whatsappPhone: "",
    linkStatus: "idle",
    linkMessage: null,
    checkedSlug: null,
    linkPrefix: DEFAULT_LINK_PREFIX,
    owner: null,
    isEditing: false,
  };
}

export function sameEmail(a?: string | null, b?: string | null): boolean {
  return (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();
}

export function linkReady(state: StoreFormState): boolean {
  return state.linkStatus === "available" && state.checkedSlug === state.slug;
}

export function hasOpeningHours(state: Pick<StoreFormState, "openingHours">): boolean {
  return hasAnyHours(state.openingHours);
}

export function deliversNationwide(state: Pick<StoreFormState, "serviceAreas">): boolean {
  return state.serviceAreas.length === 1 && state.serviceAreas[0]!.toLowerCase() === "nationwide";
}

export function canUseAccountEmail(state: StoreFormState): boolean {
  const o = state.owner;
  return Boolean(o && o.emailVerified && o.email && !sameEmail(state.email, o.email));
}

export function emailLooksValid(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim());
}

export function setEmailInState(state: StoreFormState, v: string): StoreFormState {
  if (sameEmail(v, state.email)) return { ...state, email: v };
  const ownerVerified = state.owner != null && state.owner.emailVerified && sameEmail(v, state.owner.email);
  const existingVerified = Boolean(state.isEditing && state.existingEmailVerified && sameEmail(v, state.savedEmail));
  return {
    ...state,
    email: v,
    emailVerified: ownerVerified || existingVerified,
    emailToken: null,
  };
}

export function validateStoreStep(step: StoreSetupStep, state: StoreFormState): string | null {
  switch (step) {
    case "type":
      return null;
    case "name": {
      const n = state.name.trim();
      if (n.length < 2) return "Give your store a name.";
      if (n.length > MAX_NAME_LENGTH) return `Keep the name under ${MAX_NAME_LENGTH} characters.`;
      return null;
    }
    case "link":
      if (state.isEditing) return null;
      if (linkReady(state)) return null;
      if (state.linkStatus === "checking") return "Checking your link...";
      if (state.linkStatus === "error") return state.linkMessage ?? "Couldn't check the link. Tap Retry.";
      return state.linkMessage ?? linkProblem(state.slug) ?? "Choose an available link.";
    case "category":
      if (state.categories.length === 0) return "Choose what your store sells.";
      if (state.description.trim().length > MAX_DESCRIPTION_LENGTH) return `Keep the description under ${MAX_DESCRIPTION_LENGTH} characters.`;
      return null;
    case "location":
      if (state.storeType === "virtual") return null;
      if (!state.county) return "Choose your county.";
      if (!state.subcounty || !state.subcounty.trim()) return "Choose or type your area.";
      return null;
    case "hours":
      for (const day of OPENING_DAY_KEYS) {
        const value = state.openingHours[day];
        if (value == null) continue;
        if (isDayClosed(value)) return `Choose times for ${OPENING_DAY_LABELS[day]}, or mark it closed.`;
        if (value.open === value.close) return `${OPENING_DAY_LABELS[day]}: opening and closing times cannot be the same.`;
      }
      return null;
    case "coverage":
      if (state.deliveryNote.trim().length > 200) return "Keep the delivery note under 200 characters.";
      return null;
    case "logo":
      return null;
    case "photos":
      if (state.storeType === "virtual") return null;
      if (state.photos.length === 0) return "Add at least one photo of your shop.";
      return null;
    case "email":
      if (state.email.trim()) {
        if (!emailLooksValid(state.email)) return "Enter a valid email address, or clear it to skip.";
        if (!state.emailVerified) return "Verify the email with the code we send, or clear it to skip.";
      }
      return publicPhoneProblemOf(state.publicPhone) ?? whatsappPhoneProblemOf(state.whatsappPhone);
    case "review":
      for (const s of stepsForType(state.storeType)) {
        if (s === "review") continue;
        const problem = validateStoreStep(s, state);
        if (problem != null) return problem;
      }
      return null;
  }
}

export function firstIncompleteStoreStep(state: StoreFormState): StoreSetupStep | null {
  for (const s of stepsForType(state.storeType)) {
    if (s !== "review" && validateStoreStep(s, state) != null) return s;
  }
  return null;
}

export function nextLabelForStep(
  step: StoreSetupStep,
  state: StoreFormState,
  offer: LaunchOffer | null,
): string {
  switch (step) {
    case "logo": return state.logo == null ? "Skip for now" : "Continue";
    case "photos": return "Continue";
    case "hours": return hasOpeningHours(state) ? "Continue" : "Skip for now";
    case "coverage": return state.serviceAreas.length === 0 && !state.deliveryNote.trim() ? "Skip for now" : "Continue";
    case "email": return state.email.trim().length === 0 ? "Skip" : "Continue";
    case "review":
      return offer && offer.limit > 0 && offer.remaining > 0 && offer.alreadyClaimed !== true
        ? "Open my store — free"
        : "Open my store";
    default: return "Continue";
  }
}

// ── Payloads & problems ────────────────────────────────────────────────────

export interface ResolvedImageIds {
  logoId: string | null;
  coverId: string | null;
  photoIds: string[];
}

function clean(v: string): string | null {
  const t = v.trim();
  return t ? t : null;
}

function emailPayload(state: StoreFormState): Record<string, unknown> {
  const e = state.email.trim();
  if (!e) return { business_email: "" };
  return {
    business_email: e,
    ...(state.emailToken != null ? { business_email_token: state.emailToken } : {}),
  };
}

export function buildCreatePayload(state: StoreFormState, imgs: ResolvedImageIds): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    name: state.name.trim(),
    slug: state.slug,
    category: state.categories[0],
    categories: [...state.categories],
    description: clean(state.description),
    county: state.county,
    subcounty: clean(state.subcounty ?? ""),
    location_description: clean(state.landmark),
    lat: state.storeLat,
    lng: state.storeLng,
    store_type: state.storeType,
  };
  if (state.storeType === "physical") {
    payload.opening_hours = hasOpeningHours(state) ? openingHoursToJson(state.openingHours) : null;
  }
  payload.service_areas = [...state.serviceAreas];
  payload.delivery_note = clean(state.deliveryNote);
  payload.logo_id = imgs.logoId;
  payload.cover_id = imgs.coverId;
  payload.photo_ids = [...imgs.photoIds];
  if (state.email.trim()) Object.assign(payload, emailPayload(state));
  const pub = normalizePublicPhone(state.publicPhone);
  if (pub != null) payload.public_phone = pub;
  const wa = normalizeWhatsappPhone(state.whatsappPhone);
  if (wa != null) payload.whatsapp_phone = wa;
  return payload;
}

export function buildSectionPayload(
  step: StoreSetupStep,
  state: StoreFormState,
  imgs: ResolvedImageIds,
): Record<string, unknown> {
  switch (step) {
    case "type":
      return {
        store_type: state.storeType,
        opening_hours: hasOpeningHours(state) ? openingHoursToJson(state.openingHours) : null,
        service_areas: [...state.serviceAreas],
        delivery_note: clean(state.deliveryNote),
      };
    case "name":
      return { name: state.name.trim() };
    case "category":
      return {
        category: state.categories[0],
        categories: [...state.categories],
        description: clean(state.description) ?? "",
      };
    case "location":
      return {
        county: state.county,
        subcounty: clean(state.subcounty ?? ""),
        location_description: clean(state.landmark) ?? "",
        lat: state.storeLat,
        lng: state.storeLng,
      };
    case "logo":
      return { logo_id: imgs.logoId };
    case "photos":
      return { cover_id: imgs.coverId, photo_ids: [...imgs.photoIds] };
    case "hours":
      return { opening_hours: hasOpeningHours(state) ? openingHoursToJson(state.openingHours) : null };
    case "coverage":
      return { service_areas: [...state.serviceAreas], delivery_note: clean(state.deliveryNote) ?? "" };
    case "email":
      return {
        ...emailPayload(state),
        public_phone: normalizePublicPhone(state.publicPhone),
        whatsapp_phone: normalizeWhatsappPhone(state.whatsappPhone),
      };
    default:
      return {};
  }
}

export interface SetupProblem {
  message: string;
  step: StoreSetupStep | null;
  needsBusiness?: boolean;
  linkUnavailable?: boolean;
  clearEmailVerification?: boolean;
}

export function mapLaunchProblem(status: number | undefined, message: string, storeType: StoreType): SetupProblem {
  const lower = message.toLowerCase();
  if (status === 403) return { message, step: null, needsBusiness: true };
  if (status === 409 && lower.includes("link")) {
    return { message, step: "link", linkUnavailable: true };
  }
  if (status === 400 && lower.includes("verify")) {
    return { message, step: "email", clearEmailVerification: true };
  }
  if ((status === 400 || status === 422) && lower.includes("phone")) {
    return { message, step: "email" };
  }
  if (status === 400 && lower.includes("photo")) {
    return { message, step: storeType === "virtual" ? null : "photos" };
  }
  if (status === 400 && (lower.includes("county") || lower.includes("location"))) {
    return { message, step: storeType === "virtual" ? null : "location" };
  }
  return { message, step: null };
}

// ── Launch offers ──────────────────────────────────────────────────────────

export function storeOfferHasSlots(o: LaunchOffer | null): boolean {
  return Boolean(o && o.limit > 0 && o.remaining > 0);
}

export function storeOfferShouldShow(o: LaunchOffer | null): o is LaunchOffer {
  return Boolean(o && storeOfferHasSlots(o) && o.alreadyClaimed !== true);
}

export function isCustomArea(county: string | null, subcounty: string | null): boolean {
  return subcounty != null && canonicalSubcounty(county, subcounty) == null;
}

export function setDayHours(hours: StoreOpeningHours, day: string, value: OpeningHoursDay | null): StoreOpeningHours {
  return { ...hours, [day]: value };
}

export type { OpeningHoursDay };
