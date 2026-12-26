// Port of flutter_app/lib/features/stores/domain/kenya_locations.dart.

import { KENYA_SUBCOUNTIES } from "./reference-data";

export const counties: readonly string[] = Object.keys(KENYA_SUBCOUNTIES);

function key(value?: string | null): string {
  return (value ?? "").toLowerCase().replace(/[^a-z]/g, "");
}

export function canonicalCounty(value?: string | null): string | null {
  const k = key(value);
  if (!k) return null;
  for (const c of counties) {
    if (key(c) === k) return c;
  }
  return null;
}

export function subcountiesOf(county?: string | null): readonly string[] {
  const canonical = canonicalCounty(county);
  return canonical ? (KENYA_SUBCOUNTIES[canonical] ?? []) : [];
}

export function canonicalSubcounty(county?: string | null, value?: string | null): string | null {
  const k = key(value);
  if (!k) return null;
  for (const s of subcountiesOf(county)) {
    if (key(s) === k) return s;
  }
  return null;
}

/** Mirrors KenyaLocations.guessCounty: county substring first, then subcounty keys >= 5 chars. */
export function guessCounty(text?: string | null): string | null {
  const words = key(text);
  if (!words) return null;
  for (const c of counties) {
    if (words.includes(key(c))) return c;
  }
  for (const c of counties) {
    for (const s of subcountiesOf(c)) {
      const k = key(s);
      if (k.length >= 5 && words.includes(k)) return c;
    }
  }
  return null;
}
