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
