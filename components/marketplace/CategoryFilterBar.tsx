"use client";

import Link from "next/link";
import { X } from "lucide-react";
import type { CategoryFilterField, CategoryNode } from "@/lib/api/categories";
import { withQuery } from "@/lib/params";
import {
  MARKETPLACE_CONDITIONS,
  attributeParam,
  fieldLabel,
  rangeAttribute,
  sortParam,
  type AttributeValue,
  type MarketplaceCondition,
  type MarketplaceSort,
} from "@/lib/marketplace-filters";
import { MobileFilterDrawer } from "./MobileFilterDrawer";

/**
 * The category page's browsing controls, reduced to one compact row:
 *
 *   subcategory rail (when the category has quick subcategories)
 *   [ Filters (n) ]  [Diesel ×] [Used ×] …  Clear all
 *
 * Every filter the API offers for the category - condition, price, location,
 * brand/make and the category's own fields - lives in the filter sheet the
 * button opens (MobileFilterDrawer), the same sheet the search bar's filter
 * button opens and the same one the app's filter button opens. Previously
 * each field was its own full-width chip row above the results, which on a
 * phone pushed the listings off the screen. Applied filters stay visible as
 * removable chips so nothing is hidden.
 */
export function CategoryFilterBar({
  route,
  category,
  subcategories,
  filters,
  q,
  subcategoryId,
  condition,
  minPrice,
  maxPrice,
  location,
  sort,
  attributes,
  showSubcategories = true,
}: {
  route: string;
  category: CategoryNode | null;
  subcategories: CategoryNode[];
  filters: CategoryFilterField[];
  q?: string;
  subcategoryId?: string;
  condition?: MarketplaceCondition;
  minPrice?: number;
  maxPrice?: number;
  location?: string;
  sort: MarketplaceSort;
  attributes: Record<string, AttributeValue>;
  showSubcategories?: boolean;
}) {
  const keep: Record<string, string | undefined> = {
    q,
    condition,
    min_price: minPrice?.toString(),
    max_price: maxPrice?.toString(),
    location,
    sort: sortParam(sort),
    subcategory_id: subcategoryId,
  };
  const attributeQuery: Record<string, string | undefined> = {};
  for (const [name, value] of Object.entries(attributes)) {
    if (typeof value === "string") {
      attributeQuery[attributeParam(name)] = value;
      continue;
    }
    const { min, max } = rangeAttribute(value);
    if (min != null) attributeQuery[`${attributeParam(name)}_min`] = String(min);
    if (max != null) attributeQuery[`${attributeParam(name)}_max`] = String(max);
  }
  const allQuery = { ...keep, ...attributeQuery };
  const kes = (value: number) => `KES ${Math.round(value).toLocaleString("en-KE")}`;

  type Chip = { key: string; label: string; clear: Record<string, string | undefined> };
  const chips: Chip[] = [];
  if (condition) {
    const label = MARKETPLACE_CONDITIONS.find((option) => option.value === condition)?.label ?? condition;
    chips.push({ key: "condition", label, clear: { condition: undefined } });
  }
  if (minPrice != null || maxPrice != null) {
    const label =
      minPrice != null && maxPrice != null
        ? `${kes(minPrice)} – ${kes(maxPrice)}`
        : minPrice != null
          ? `From ${kes(minPrice)}`
          : `Up to ${kes(maxPrice!)}`;
    chips.push({ key: "price", label, clear: { min_price: undefined, max_price: undefined } });
  }
  if (location) {
    chips.push({ key: "location", label: `Location: ${location}`, clear: { location: undefined } });
  }
  for (const [name, value] of Object.entries(attributes)) {
    const label = fieldLabel(name);
    if (typeof value === "string") {
      if (!value) continue;
      chips.push({ key: `attr-${name}`, label: `${label}: ${value}`, clear: { [attributeParam(name)]: undefined } });
      continue;
    }
    const { min, max } = rangeAttribute(value);
    if (min == null && max == null) continue;
    chips.push({
      key: `attr-${name}`,
      label: `${label}: ${min != null ? min.toLocaleString("en-KE") : "Any"} – ${max != null ? max.toLocaleString("en-KE") : "Any"}`,
      clear: { [`${attributeParam(name)}_min`]: undefined, [`${attributeParam(name)}_max`]: undefined },
    });
  }

  const clearHref = withQuery(route, { q, sort: sortParam(sort), subcategory_id: subcategoryId });
  const hasSheetFields = filters.length > 0;

  return (
    <div className="category-filter-bar-wrap">
      {showSubcategories && subcategories.length > 0 && (
        <nav className="subcategory-rail" aria-label={`${category?.name ?? "Category"} subcategories`}>
          <Link className={`subcategory-chip${!subcategoryId ? " active" : ""}`} href={withQuery(route, { ...keep, ...attributeQuery })}>
            All
          </Link>
          {subcategories.map((sub) => (
            <Link
              key={sub.id}
              className={`subcategory-chip${subcategoryId === sub.id ? " active" : ""}`}
              href={withQuery(route, { ...keep, ...attributeQuery, subcategory_id: sub.id })}
            >
              {sub.name}
            </Link>
          ))}
        </nav>
      )}

      <div className="category-filter-bar" role="group" aria-label={`${category?.name ?? "Category"} filters`}>
        <MobileFilterDrawer
          variant="bar"
          action={route}
          category={category?.name}
          condition={condition}
          minPrice={minPrice}
          maxPrice={maxPrice}
          location={location}
          sort={sort}
          fields={filters}
          attributes={attributes}
          subcategoryId={subcategoryId}
          q={q}
        />
        {chips.length > 0 ? (
          <div className="category-active-filters" aria-label="Active filters">
            {chips.map((chip) => (
              <Link
                key={chip.key}
                href={withQuery(route, { ...allQuery, ...chip.clear })}
                className="category-active-chip"
                aria-label={`Remove filter: ${chip.label}`}
                data-testid={`active-filter-${chip.key}`}
              >
                <span>{chip.label}</span>
                <X size={13} aria-hidden="true" />
              </Link>
            ))}
          </div>
        ) : (
          <p className="category-filter-hint">
            {hasSheetFields ? "Condition, price, location and more" : "Condition, price and location"}
          </p>
        )}
        {chips.length > 0 && (
          <Link href={clearHref} className="category-filter-clear" data-testid="category-clear-filters">
            Clear all
          </Link>
        )}
      </div>
    </div>
  );
}
