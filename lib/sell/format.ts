// Port of flutter_app/lib/utils/price_format.dart.

export const maxListingPriceKes = 20_000_000;

export function formatKesAmount(v: number): string {
  if (!Number.isFinite(v)) return "0";
  const rounded = Math.round(v);
  const negative = rounded < 0;
  const digits = String(Math.abs(rounded));
  let out = "";
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ",";
    out += digits[i];
  }
  return negative ? `-${out}` : out;
}

export function formatKes(v: number): string {
  return `KES ${formatKesAmount(v)}`;
}

export function parseKesInput(text: string): number | null {
  const cleaned = (text || "").replace(/[,\s]/g, "");
  if (!cleaned || !/^[+-]?(\d+\.?\d*|\.\d+)$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

/** KesInputFormatter: digits only, max 9, leading zeros stripped, comma-grouped. */
export function formatKesInputDisplay(raw: string): string {
  let digits = raw.replace(/\D/g, "").slice(0, 9);
  digits = digits.replace(/^0+(?=\d)/, "");
  if (!digits) return "";
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
