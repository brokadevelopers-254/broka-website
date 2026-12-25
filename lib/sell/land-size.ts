// Port of flutter_app/lib/utils/land_size.dart.

export interface LandUnit {
  key: string;
  label: string;
  short: string;
}

export const LAND_UNITS: readonly LandUnit[] = [
  { key: "acres", label: "Acres", short: "acre" },
  { key: "50x100 plots", label: "50×100 plots", short: "plot" },
  { key: "hectares", label: "Hectares", short: "ha" },
  { key: "square metres", label: "Square metres", short: "m²" },
  { key: "square feet", label: "Square feet", short: "ft²" },
];

export const LAND_SIZE_KEY = "land_size";
export const LAND_UNIT_KEY = "land_size_unit";
export const LAND_FIELD_NAMES = new Set([LAND_SIZE_KEY, LAND_UNIT_KEY, "land_size_acres"]);

const FRACTIONS: Record<number, string> = { 125: "⅛", 250: "¼", 500: "½", 750: "¾" };

export const LandSize = {
  units: LAND_UNITS,
  fieldNames: LAND_FIELD_NAMES,

  canonicalUnit(raw?: string | null): string | null {
    const key = (raw ?? "").trim().toLowerCase().replace(/×/g, "x");
    for (const u of LAND_UNITS) {
      if (u.key === key || u.label.toLowerCase().replace(/×/g, "x") === key) return u.key;
    }
    return null;
  },

  parse(raw?: string | null): number | null {
    const cleaned = (raw ?? "").replace(/,/g, "").trim();
    if (!cleaned || !/^[+-]?(\d+\.?\d*|\.\d+)$/.test(cleaned)) return null;
    const value = Number(cleaned);
    if (!Number.isFinite(value) || value <= 0 || value > 1_000_000) return null;
    return value;
  },

  problem(attributes: Record<string, string>): string | null {
    if (LandSize.parse(attributes[LAND_SIZE_KEY]) == null) return "Enter the size of the land.";
    if (LandSize.canonicalUnit(attributes[LAND_UNIT_KEY]) == null) {
      return "Choose what the size is measured in - acres, plots, hectares…";
    }
    return null;
  },

  describe(attributes?: Record<string, unknown> | null): string | null {
    if (!attributes) return null;
    const size = LandSize.parse(attributes[LAND_SIZE_KEY]?.toString());
    const unit = LandSize.canonicalUnit(attributes[LAND_UNIT_KEY]?.toString());
    if (size != null && unit != null) return formatLand(size, unit);
    const acreage = LandSize.parse(attributes["acreage"]?.toString());
    return acreage == null ? null : formatLand(acreage, "acres");
  },
};

function trimNumber(v: number): string {
  if (v === Math.round(v)) return Math.round(v).toLocaleString("en-US");
  const fixed = v.toFixed(v < 10 ? 2 : 1).replace(/0+$/, "");
  return fixed;
}

function formatLand(size: number, unit: string): string {
  const whole = Math.trunc(size);
  const fraction = FRACTIONS[Math.round((size - whole) * 1000)];
  const number = fraction != null ? (whole === 0 ? fraction : `${whole}${fraction}`) : trimNumber(size);
  const one = size <= 1;
  switch (unit) {
    case "acres":
      return `${number} ${one ? "acre" : "acres"}`;
    case "hectares":
      return `${number} ha`;
    case "50x100 plots":
      return `${number} ${one ? "plot" : "plots"} (50×100)`;
    case "square metres":
      return `${number} m²`;
    case "square feet":
      return `${number} ft²`;
  }
  return `${number} ${unit}`;
}
