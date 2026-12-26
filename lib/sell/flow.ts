// Port of SellFlow in flutter_app/lib/screens/sell_flow.dart.

import { LandSize } from "./land-size";
import { parseKesInput, maxListingPriceKes } from "./format";
import { PriceUnits } from "./price-unit";
import {
  isDeliverableCategory,
  isLandListing,
  type SellWizardData,
} from "./types";

export const SELL_STEP = {
  photos: 1,
  category: 2,
  details: 3,
  description: 4,
  price: 5,
  stock: 6,
  location: 7,
  showcase: 8,
  review: 9,
  goLive: 10,
} as const;

export const SELL_TOTAL_STEPS = 10;
export const SELL_RESUME_WINDOW_MS = 30 * 60 * 1000;

export const SELL_TITLES: Record<number, string> = {
  [SELL_STEP.photos]: "Photos",
  [SELL_STEP.category]: "Category",
  [SELL_STEP.details]: "Details",
  [SELL_STEP.description]: "Description",
  [SELL_STEP.price]: "Price",
  [SELL_STEP.stock]: "Stock & delivery",
  [SELL_STEP.location]: "Location",
  [SELL_STEP.showcase]: "Cover image",
  [SELL_STEP.review]: "Review",
  [SELL_STEP.goLive]: "Go live",
};

export function sellStepTitle(step: number): string {
  return SELL_TITLES[step] ?? "";
}

export function isStepComplete(step: number, data: SellWizardData): boolean {
  switch (step) {
    case SELL_STEP.photos:
      return data.verifiedPhotoIds.length > 0;
    case SELL_STEP.category:
      return (
        data.categoryId != null &&
        (data.subcategoryId != null || data.category.toLowerCase() === "other")
      );
    case SELL_STEP.details:
      return data.name.trim().length >= 3 && (!isLandListing(data) || LandSize.problem(data.attributes) == null);
    case SELL_STEP.description:
      return true;
    case SELL_STEP.price: {
      const amount = parseKesInput(data.price);
      return (
        amount != null &&
        amount > 0 &&
        amount <= maxListingPriceKes &&
        data.priceNegotiable != null
      );
    }
    case SELL_STEP.stock: {
      const count = Number.parseInt(data.quantity, 10);
      return (
        (count != null && !Number.isNaN(count) && count >= 1) &&
        (data.deliveryAvailable != null || !isDeliverableCategory(data.category))
      );
    }
    case SELL_STEP.location:
      return data.county.trim().length > 0 && data.subcounty.trim().length > 0;
    default:
      return true;
  }
}

export function clampResumeStep(step: number): number {
  return Math.max(1, Math.min(SELL_TOTAL_STEPS, Math.trunc(step)));
}

export function resumableStep(data: SellWizardData): number {
  const wanted = clampResumeStep(data.resumeStep || 1);
  for (let step = 1; step < wanted; step++) {
    if (!isStepComplete(step, data)) return step;
  }
  return wanted;
}

export function stepAfterZeno(data: SellWizardData): number {
  let target: number = SELL_STEP.review;
  for (let step = SELL_STEP.category; step < SELL_STEP.review; step++) {
    if (!isStepComplete(step, data)) {
      target = step;
      break;
    }
  }
  if (target > SELL_STEP.price && PriceUnits.usuallyPerUnit(data.category, data.subcategoryName)) {
    target = SELL_STEP.price;
  }
  return target;
}
