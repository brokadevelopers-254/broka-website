// Port of category_visual.dart and subcategory_visual.dart lookups using
// tables generated straight from the Dart sources.

import {
  CANONICAL_VISUALS,
  SUBCATEGORY_ARTWORK,
  VISUAL_ALIASES,
  type CategoryVisualDef,
} from "./reference-data";

const BY_KEY = new Map<string, CategoryVisualDef>();
for (const v of CANONICAL_VISUALS) BY_KEY.set(v.name.toLowerCase(), v);
for (const [alias, target] of Object.entries(VISUAL_ALIASES)) {
  const targetDef = CANONICAL_VISUALS.find((v) => v.name === target);
  if (targetDef) BY_KEY.set(alias.toLowerCase(), targetDef);
}
const FALLBACK = BY_KEY.get("other")!;

export function resolveCategoryVisual(name?: string | null): CategoryVisualDef {
  if (!name) return FALLBACK;
  return BY_KEY.get(name.trim().toLowerCase()) ?? FALLBACK;
}

/** Subcategory artwork URL, or the parent's artwork (exact SubcategoryVisuals.resolve fallback). */
export function subcategoryArtwork(parentName?: string | null, subName?: string | null): string | null {
  const parent = resolveCategoryVisual(parentName);
  if (subName) {
    const own = SUBCATEGORY_ARTWORK[parent.name.toLowerCase()]?.[subName.toLowerCase()];
    if (own) return own;
  }
  return parent.assetPath;
}

export function canonicalCategoryNames(): readonly string[] {
  return CANONICAL_VISUALS.map((v) => v.name);
}
