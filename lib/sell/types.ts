// SellWizardData for web, mirroring flutter_app/lib/services/sell_wizard_data.dart.
// Draft JSON uses the exact same keys as the app so behaviour and restore
// rules match 1:1. verifiedPhotoPaths holds local photo keys (IndexedDB ids
// on web, file paths on Flutter); photoAssetIds maps local key -> image id.

import { LandSize } from "./land-size";
import { ListingDetailsText } from "./details-text";
import { parseKesInput } from "./format";

export const SELL_LIMITS = {
  maxNameLength: 120,
  maxDescriptionLength: 2000,
  maxPriceUnitLength: 24,
  maxQuantity: 1_000_000,
  maxDeliveryNoteLength: 120,
  maxPhotos: 6,
} as const;

export const DEFAULT_LAT = -1.286389;
export const DEFAULT_LNG = 36.817223;

export interface SellWizardData {
  draftKey: string;
  resumeStep: number;
  name: string;
  category: string;
  categoryId: string | null;
  subcategoryId: string | null;
  subcategoryName: string | null;
  condition: string | null;
  attributes: Record<string, string>;
  type: "direct";
  price: string;
  priceUnit: string | null;
  priceNegotiable: boolean | null;
  quantity: string;
  deliveryAvailable: boolean | null;
  deliveryNote: string;
  smsAlerts: boolean | null;
  county: string;
  subcounty: string;
  description: string;
  autoDescription: string;
  verifiedPhotoIds: string[];
  showcaseImageSource: "gallery" | "ai" | null;
  showcaseAssetId: string | null;
  showcasePreviewUrl: string | null;
  /** Local key into IndexedDB for the cover's bytes (replaces showcaseLocalPath on web). */
  showcaseLocalPath: string | null;
  storeId: string | null;
}

export function newDraftKey(): string {
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 14)}`;
}

export function createInitialWizardData(): SellWizardData {
  return {
    draftKey: newDraftKey(),
    resumeStep: 1,
    name: "",
    category: "",
    categoryId: null,
    subcategoryId: null,
    subcategoryName: null,
    condition: null,
    attributes: {},
    type: "direct",
    price: "",
    priceUnit: null,
    priceNegotiable: null,
    quantity: "1",
    deliveryAvailable: null,
    deliveryNote: "",
    smsAlerts: null,
    county: "",
    subcounty: "",
    description: "",
    autoDescription: "",
    verifiedPhotoIds: [],
    showcaseImageSource: null,
    showcaseAssetId: null,
    showcasePreviewUrl: null,
    showcaseLocalPath: null,
    storeId: null,
  };
}

export function isLandListing(data: Pick<SellWizardData, "category">): boolean {
  return data.category.trim().toLowerCase() === "land";
}

export function isDeliverableCategory(category: string): boolean {
  const c = category.trim().toLowerCase();
  return c !== "land" && c !== "property";
}

export function hasShowcase(data: SellWizardData): boolean {
  // Exact SellWizardData.hasShowcase: showcaseAssetId != null || showcaseLocalPath != null.
  return data.showcaseAssetId != null || data.showcaseLocalPath != null;
}

export function locationText(data: Pick<SellWizardData, "subcounty" | "county">): string {
  return [data.subcounty.trim(), data.county.trim()].filter(Boolean).join(", ");
}

export function descriptionToPost(data: SellWizardData): string {
  const text = data.description.trim();
  if (text) return text;
  return ListingDetailsText.compose({
    condition: data.condition,
    attributes: data.attributes,
    maxLength: SELL_LIMITS.maxDescriptionLength,
  });
}

export function hasDraftContent(data: SellWizardData): boolean {
  return Boolean(data.name || data.price || data.verifiedPhotoIds.length || data.category);
}

const RENAMED_CATEGORIES: Record<string, string> = {
  vehicles: "Automobiles",
  "food & beverages": "Food and food stuffs",
};

function strMap(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v != null) out[k] = String(v);
  }
  return out;
}

/** Builds the exact app draft map (verifiedPhotoPaths = local ids on web). */
export function toDraftJson(data: SellWizardData, photoAssetIds: Record<string, string>): Record<string, unknown> {
  return {
    draftKey: data.draftKey,
    resumeStep: data.resumeStep,
    name: data.name,
    price: data.price,
    priceUnit: data.priceUnit,
    priceNegotiable: data.priceNegotiable,
    quantity: data.quantity,
    deliveryAvailable: data.deliveryAvailable,
    deliveryNote: data.deliveryNote,
    smsAlerts: data.smsAlerts,
    county: data.county,
    subcounty: data.subcounty,
    description: data.description,
    autoDescription: data.autoDescription,
    category: data.category,
    categoryId: data.categoryId,
    subcategoryId: data.subcategoryId,
    subcategoryName: data.subcategoryName,
    condition: data.condition,
    attributes: data.attributes,
    type: "direct",
    verifiedPhotoPaths: data.verifiedPhotoIds,
    photoAssetIds,
    showcaseImageSource: data.showcaseImageSource,
    showcaseAssetId: data.showcaseAssetId,
    showcasePreviewUrl: data.showcasePreviewUrl,
    showcaseLocalPath: data.showcaseLocalPath,
    storeId: data.storeId,
  };
}

/**
 * Restores a draft map. availablePhotoIds is the set of local photo ids whose
 * blobs were actually found in IndexedDB (mirrors File.existsSync() on Flutter).
 */
export function fromDraftJson(
  draft: Record<string, unknown>,
  availablePhotoIds: Set<string>,
  coverBlobExists: boolean,
): { data: SellWizardData; photoAssetIds: Record<string, string> } | null {
  const base = createInitialWizardData();
  const paths = Array.isArray(draft.verifiedPhotoPaths)
    ? draft.verifiedPhotoPaths.filter((p): p is string => typeof p === "string")
    : [];
  const verifiedPhotoIds = paths.filter((p) => availablePhotoIds.has(p));

  const rawCategory = typeof draft.category === "string" ? draft.category : "";
  const category = RENAMED_CATEGORIES[rawCategory.trim().toLowerCase()] ?? rawCategory;
  const coverLocal = typeof draft.showcaseLocalPath === "string" && coverBlobExists ? draft.showcaseLocalPath : null;

  const data: SellWizardData = {
    ...base,
    draftKey: typeof draft.draftKey === "string" && draft.draftKey ? draft.draftKey : base.draftKey,
    resumeStep: typeof draft.resumeStep === "number" ? Math.trunc(draft.resumeStep) : 1,
    name: typeof draft.name === "string" ? draft.name : "",
    price: typeof draft.price === "string" ? draft.price : "",
    priceUnit: typeof draft.priceUnit === "string" ? draft.priceUnit : null,
    priceNegotiable: typeof draft.priceNegotiable === "boolean" ? draft.priceNegotiable : null,
    quantity: typeof draft.quantity === "string" ? draft.quantity : "1",
    deliveryAvailable: typeof draft.deliveryAvailable === "boolean" ? draft.deliveryAvailable : null,
    deliveryNote: typeof draft.deliveryNote === "string" ? draft.deliveryNote : "",
    smsAlerts: typeof draft.smsAlerts === "boolean" ? draft.smsAlerts : null,
    county: typeof draft.county === "string" ? draft.county : "",
    subcounty: typeof draft.subcounty === "string" ? draft.subcounty : "",
    description: typeof draft.description === "string" ? draft.description : "",
    autoDescription: typeof draft.autoDescription === "string" ? draft.autoDescription : "",
    category,
    categoryId: typeof draft.categoryId === "string" ? draft.categoryId : null,
    subcategoryId: typeof draft.subcategoryId === "string" ? draft.subcategoryId : null,
    subcategoryName: typeof draft.subcategoryName === "string" ? draft.subcategoryName : null,
    condition: typeof draft.condition === "string" ? draft.condition : null,
    attributes: strMap(draft.attributes),
    type: "direct",
    showcaseImageSource:
      draft.showcaseImageSource === "gallery" || draft.showcaseImageSource === "ai" ? draft.showcaseImageSource : null,
    showcaseAssetId: typeof draft.showcaseAssetId === "string" ? draft.showcaseAssetId : null,
    showcasePreviewUrl: typeof draft.showcasePreviewUrl === "string" ? draft.showcasePreviewUrl : null,
    showcaseLocalPath: coverLocal,
    storeId: typeof draft.storeId === "string" ? draft.storeId : null,
    verifiedPhotoIds,
  };

  if (data.showcaseAssetId == null && data.showcaseLocalPath == null) {
    data.showcaseImageSource = null;
    data.showcasePreviewUrl = null;
  }

  if (!hasDraftContent(data)) return null;

  const rawIds = strMap(draft.photoAssetIds);
  const photoAssetIds: Record<string, string> = {};
  for (const localId of verifiedPhotoIds) {
    if (rawIds[localId]) photoAssetIds[localId] = rawIds[localId]!;
  }
  void LandSize;
  void parseKesInput;
  return { data, photoAssetIds };
}

export function listingPayloadFor(
  data: SellWizardData,
  photoIds: string[],
  showcaseId: string | null,
  lat = DEFAULT_LAT,
  lng = DEFAULT_LNG,
): Record<string, unknown> {
  const quantity = Number.parseInt(data.quantity, 10);
  const cleanAttrs = Object.fromEntries(
    Object.entries(data.attributes).filter(([k]) => !k.startsWith("__")),
  );
  return {
    name: data.name.trim(),
    category: data.category,
    subcategory_id: data.subcategoryId ?? data.categoryId,
    condition: data.condition,
    ...(Object.keys(cleanAttrs).length ? { attributes: cleanAttrs } : {}),
    price: parseKesInput(data.price),
    lat,
    lng,
    location_county: data.county.trim(),
    location_subcounty: data.subcounty.trim(),
    listing_type: "direct",
    description: descriptionToPost(data),
    photo_ids: photoIds,
    ...(data.priceUnit != null ? { price_unit: data.priceUnit } : {}),
    ...(quantity != null && quantity > 0 ? { quantity } : {}),
    price_negotiable: data.priceNegotiable !== false,
    ...(data.deliveryAvailable != null ? { delivery_available: data.deliveryAvailable } : {}),
    ...(data.deliveryAvailable === true && data.deliveryNote.trim()
      ? { delivery_note: data.deliveryNote.trim() }
      : {}),
    sms_alerts: data.smsAlerts !== false,
    ...(showcaseId != null
      ? { showcase_id: showcaseId, showcase_image_source: data.showcaseImageSource ?? "gallery" }
      : {}),
    ...(data.storeId != null ? { store_id: data.storeId } : {}),
  };
}
