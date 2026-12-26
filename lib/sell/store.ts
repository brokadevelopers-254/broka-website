// Port of Store.mayHold and StoreCategories.onlineExcluded.

import { canonicalCategoryNames } from "./category-visuals";

export interface StoreSummary {
  id: string;
  name: string;
  slug: string;
  category: string | null;
  categories: string[];
  excludedListingCategories: string[] | null;
}

export const ONLINE_EXCLUDED_STORE_CATEGORIES = new Set([
  "Property",
  "Automobiles",
  "Land",
  "Services",
  "Other",
]);

const CANONICAL = canonicalCategoryNames();

export function storeFromJson(raw: unknown): StoreSummary | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const j = raw as Record<string, unknown>;
  if (typeof j.id !== "string" || typeof j.name !== "string" || typeof j.slug !== "string") return null;
  const category =
    typeof j.category === "string" ? j.category : typeof j.specialization === "string" ? j.specialization : null;
  const categories = Array.isArray(j.categories)
    ? j.categories.filter((c): c is string => typeof c === "string")
    : category
      ? [category]
      : [];
  const excludedListingCategories = Array.isArray(j.excluded_listing_categories)
    ? j.excluded_listing_categories.filter((c): c is string => typeof c === "string")
    : null;
  return { id: j.id, name: j.name, slug: j.slug, category, categories, excludedListingCategories };
}

function filedUnder(listingCategory: string): string {
  const name = listingCategory.trim().toLowerCase();
  if (name === "vehicles") return "Automobiles";
  if (name === "food & beverages") return "Food and food stuffs";
  for (const canonical of CANONICAL) {
    if (canonical.toLowerCase() === name) return canonical;
  }
  return "Other";
}

export function storeMayHold(store: StoreSummary, listingCategory: string): boolean {
  const excluded = new Set(
    store.excludedListingCategories ??
      Array.from(ONLINE_EXCLUDED_STORE_CATEGORIES).filter((c) => c !== store.category),
  );
  return !excluded.has(filedUnder(listingCategory));
}
