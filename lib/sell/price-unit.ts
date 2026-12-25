// Port of flutter_app/lib/utils/price_unit.dart.

import { PRICE_BY_CATEGORY, PRICE_BY_SUBCATEGORY } from "./reference-data";

export const MAX_PRICE_UNIT_LENGTH = 24;

const WHOLE_ITEM = new Set(["item", "each", "unit", "whole", "total", "lot"]);
const ALLOWED = /^[a-z0-9][a-z0-9 .()/x×-]*$/;
const INVARIANT = new Set(["kg", "g", "head", "ha", "m²", "ft²", "sq ft", "sq metre", "sheep", "fish"]);

export const PriceUnits = {
  maxLength: MAX_PRICE_UNIT_LENGTH,

  usuallyPerUnit(category: string, subcategory?: string | null): boolean {
    return Boolean(
      (subcategory != null && Object.prototype.hasOwnProperty.call(PRICE_BY_SUBCATEGORY, subcategory)) ||
        Object.prototype.hasOwnProperty.call(PRICE_BY_CATEGORY, category),
    );
  },

  suggestionsFor(category: string, subcategory?: string | null): readonly string[] {
    return (
      (subcategory ? PRICE_BY_SUBCATEGORY[subcategory] : undefined) ??
      PRICE_BY_CATEGORY[category] ??
      ["piece"]
    );
  },

  clean(raw?: string | null): string | null {
    let unit = (raw ?? "").trim().replace(/\s+/g, " ").toLowerCase();
    for (const prefix of ["per ", "/"]) {
      if (unit.startsWith(prefix)) unit = unit.slice(prefix.length).trim();
    }
    if (!unit || WHOLE_ITEM.has(unit)) return null;
    return unit;
  },

  problem(raw: string): string | null {
    const unit = PriceUnits.clean(raw);
    if (unit == null) return null;
    if (unit.length > MAX_PRICE_UNIT_LENGTH || !ALLOWED.test(unit)) {
      return 'Use a short unit like "bag", "kg" or "piece".';
    }
    return null;
  },

  plural(unit: string): string {
    const parts = unit.split(" per ");
    const head = parts[0] ?? "";
    if (INVARIANT.has(head)) return unit;
    const words = head.split(" ");
    const last = words[words.length - 1] ?? "";
    let pluralLast: string;
    if (!last || INVARIANT.has(last)) {
      pluralLast = last;
    } else if (/(s|sh|ch|x|z)$/.test(last)) {
      pluralLast = `${last}es`;
    } else if (/[^aeiou]y$/.test(last)) {
      pluralLast = `${last.slice(0, -1)}ies`;
    } else {
      pluralLast = `${last}s`;
    }
    words[words.length - 1] = pluralLast;
    return [words.join(" "), ...parts.slice(1)].join(" per ");
  },

  quantity(count: number, unit?: string | null): string {
    const grouped = Math.trunc(count).toLocaleString("en-US");
    const u = unit ?? "item";
    return `${grouped} ${count === 1 ? u : PriceUnits.plural(u)}`;
  },

  priceLabel(formattedPrice: string, unit?: string | null): string {
    return unit == null || unit === "" ? formattedPrice : `${formattedPrice} / ${unit}`;
  },
};
