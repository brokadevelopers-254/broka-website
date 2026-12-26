// Port of flutter_app/lib/utils/listing_details_text.dart and the field
// ordering rules in sell_details_screen.dart.

import { LandSize } from "./land-size";

const ACRONYMS: Record<string, string> = {
  ram: "RAM",
  tv: "TV",
  ssd: "SSD",
  hdd: "HDD",
  gb: "GB",
  tb: "TB",
  id: "ID",
  usb: "USB",
  cc: "cc",
};

const UNITS: Record<string, string> = {
  ml: "ml",
  kg: "kg",
  ft: "ft",
  km: "km",
  cm: "cm",
  gb: "GB",
  watts: "watts",
  years: "years",
  inches: "inches",
};

export function labelForField(fieldName: string): string {
  let words = fieldName.trim().toLowerCase().split("_").filter(Boolean);
  if (!words.length) return "";
  const unit = words.length > 1 ? UNITS[words[words.length - 1]!] : undefined;
  if (unit) words = words.slice(0, -1);
  const shown = words.map((w) => ACRONYMS[w] ?? w);
  let text = shown.join(" ");
  if (shown[0] === words[0]) text = `${text[0]!.toUpperCase()}${text.slice(1)}`;
  return unit ? `${text} (${unit})` : text;
}

export const ListingDetailsText = {
  label: labelForField,

  compose({
    condition,
    attributes,
    maxLength = 2000,
  }: {
    condition?: string | null;
    attributes: Record<string, string>;
    maxLength?: number;
  }): string {
    const lines: string[] = [];
    const c = (condition ?? "").trim();
    if (c) lines.push(`Condition: ${c[0]!.toUpperCase()}${c.slice(1)}`);
    const land = LandSize.describe(attributes);
    if (land != null) lines.push(`Size: ${land}`);
    for (const [key, value] of Object.entries(attributes)) {
      if (LandSize.fieldNames.has(key) || key === "acreage") continue;
      const name = labelForField(key);
      const text = (value ?? "").trim();
      if (name && text) lines.push(`${name}: ${text}`);
    }
    let out = "";
    for (const line of lines) {
      const next = out ? `${out}\n${line}` : line;
      if (next.length > maxLength) break;
      out = next;
    }
    return out;
  },
};

export interface CategoryFilterField {
  field_name: string;
  field_type: string;
  options: string[] | null;
}

export function filterFieldsFromJson(json: unknown): CategoryFilterField[] {
  if (!Array.isArray(json)) return [];
  const out: CategoryFilterField[] = [];
  for (const raw of json) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    if (typeof r.field_name !== "string") continue;
    out.push({
      field_name: r.field_name,
      field_type: typeof r.field_type === "string" ? r.field_type : "text",
      options: Array.isArray(r.options) ? r.options.map((o) => String(o)) : null,
    });
  }
  return out;
}

export function fieldSuggests(f: CategoryFilterField): boolean {
  return f.field_type === "text" && (f.options?.length ?? 0) > 0;
}

/** Same field order as sell_details_screen.dart: visible non-land fields, brand suggestions first. */
export function orderedFields(fields: CategoryFilterField[]): CategoryFilterField[] {
  return fields
    .filter((f) => !LandSize.fieldNames.has(f.field_name))
    .slice()
    .sort((a, b) => Number(fieldSuggests(b)) - Number(fieldSuggests(a)));
}
