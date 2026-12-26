// Port of flutter_app/lib/features/premium/domain/premium.dart
// and UpsellPitch from premium_upsell.dart.

export const PREMIUM_FEATURE = {
  voice: "voice_requests",
  sms: "sms_alerts",
  watches: "agent_watches",
  negotiations: "auto_negotiations",
  aiCovers: "ai_covers",
  aiDescriptions: "ai_descriptions",
  priceChecks: "price_checks",
} as const;

export const PREMIUM_ALL_FEATURES = [
  PREMIUM_FEATURE.aiDescriptions,
  PREMIUM_FEATURE.aiCovers,
  PREMIUM_FEATURE.priceChecks,
  PREMIUM_FEATURE.voice,
  PREMIUM_FEATURE.sms,
  PREMIUM_FEATURE.watches,
  PREMIUM_FEATURE.negotiations,
] as const;

export function describeFeature(feature: string, n: number): string {
  switch (feature) {
    case PREMIUM_FEATURE.aiCovers:
      return `${n} AI cover tries`;
    case PREMIUM_FEATURE.voice:
      return `${n} voice requests to Zeno every day`;
    case PREMIUM_FEATURE.sms:
      return `${n} texts from Zeno`;
    case PREMIUM_FEATURE.watches:
      return n === 1 ? "1 Buying Agent watch" : `${n} Buying Agent watches`;
    case PREMIUM_FEATURE.negotiations:
      return `${n} negotiations by Zeno`;
    case PREMIUM_FEATURE.aiDescriptions:
      return `${n} descriptions written by Zeno from your photos`;
    case PREMIUM_FEATURE.priceChecks:
      return `${n} price checks against similar BROKA listings`;
    default:
      return `${n} ${feature}`;
  }
}

export interface AllowanceInfo {
  allowance: number;
  used: number;
  left: number;
  per: string | null;
}

export interface PremiumStatus {
  enabled: boolean;
  planId: string | null;
  planName: string | null;
  monthlyPrice: number;
  usage: Record<string, AllowanceInfo>;
  trial: Record<string, number>;
}

export function premiumStatusFromJson(raw: unknown): PremiumStatus | null {
  if (!raw || typeof raw !== "object") return null;
  const j = raw as Record<string, unknown>;
  const plan = (j.plan && typeof j.plan === "object" ? j.plan : {}) as Record<string, unknown>;
  const usageRaw = (j.usage && typeof j.usage === "object" ? j.usage : {}) as Record<string, unknown>;
  const trialRaw = (j.trial && typeof j.trial === "object" ? j.trial : {}) as Record<string, number>;
  const usage: Record<string, AllowanceInfo> = {};
  for (const [k, v] of Object.entries(usageRaw)) {
    if (v && typeof v === "object") {
      const u = v as Record<string, unknown>;
      usage[k] = {
        allowance: Number(u.allowance ?? 0) || 0,
        used: Number(u.used ?? 0) || 0,
        left: Number(u.left ?? 0) || 0,
        per: typeof u.per === "string" ? u.per : null,
      };
    }
  }
  const trial: Record<string, number> = {};
  for (const [k, v] of Object.entries(trialRaw)) trial[k] = Number(v) || 0;

  return {
    enabled: j.enabled === true,
    planId: typeof plan.id === "string" ? plan.id : null,
    planName: typeof plan.name === "string" ? plan.name : null,
    monthlyPrice: Number(plan.monthly_price ?? 0) || 0,
    usage,
    trial,
  };
}

export function premiumHasPlan(p: PremiumStatus): boolean {
  return p.planId != null;
}
export function premiumLeft(p: PremiumStatus, feature: string): number {
  return p.usage[feature]?.left ?? 0;
}
export function premiumCanUse(p: PremiumStatus, feature: string): boolean {
  return !p.enabled || premiumLeft(p, feature) > 0;
}
export function premiumIncludes(p: PremiumStatus, feature: string): boolean {
  return !p.enabled || (p.usage[feature]?.allowance ?? 0) > 0;
}

export function isPlanRefusal(status: number): boolean {
  return status === 402;
}

export interface PremiumPlanPeriod {
  months: number;
  total: number;
  perMonth: number;
  savingPercent: number;
}

export interface PremiumPlan {
  id: string;
  name: string;
  pitch: string;
  monthlyPrice: number;
  periods: PremiumPlanPeriod[];
  allowances: Record<string, number>;
}

export function premiumPlansFromJson(raw: unknown): PremiumPlan[] {
  const list = (raw as { premium?: unknown[] } | null)?.premium;
  if (!Array.isArray(list)) return [];
  return list
    .filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === "object")
    .map((p) => {
      const a = (p.allowances && typeof p.allowances === "object" ? p.allowances : {}) as Record<string, unknown>;
      const allowances: Record<string, number> = {};
      for (const f of PREMIUM_ALL_FEATURES) allowances[f] = Number(a[f] ?? 0) || 0;
      return {
        id: String(p.id ?? ""),
        name: String(p.name ?? ""),
        pitch: String(p.pitch ?? ""),
        monthlyPrice: Number(p.monthly_price ?? 0) || 0,
        periods: (Array.isArray(p.periods) ? p.periods : []).map((pr) => {
          const r = (pr ?? {}) as Record<string, unknown>;
          return {
            months: Number(r.months ?? 0) || 0,
            total: Number(r.total ?? 0) || 0,
            perMonth: Number(r.per_month ?? 0) || 0,
            savingPercent: Number(r.saving_percent ?? 0) || 0,
          };
        }),
        allowances,
      };
    });
}

export function planAllowance(plan: PremiumPlan, feature: string): number {
  return plan.allowances[feature] ?? 0;
}

export interface UpsellPitch {
  headline: string;
  icon: "auto_awesome" | "insights";
  points: string[];
}

export function upsellPitchFor(feature?: string | null): UpsellPitch | null {
  if (feature === PREMIUM_FEATURE.aiDescriptions) {
    return {
      icon: "auto_awesome",
      headline: "Let Zeno write listings that sell",
      points: [
        "Zeno reads your photo and writes the facts buyers look for - brand, model, specs, condition.",
        "It asks you only what a photo can't show, so buyers get answers without messaging first.",
        "Or hand Zeno the whole listing: category, description, a price and a cover, from one photo.",
      ],
    };
  }
  if (feature === PREMIUM_FEATURE.priceChecks) {
    return {
      icon: "insights",
      headline: "Price it right the first time",
      points: [
        "Zeno checks what similar items live on BROKA ask right now.",
        "You get a fair range and one clear number to ask - with the reason.",
        "Too high and a listing sits; too low and you lose money. Know before buyers do.",
      ],
    };
  }
  if (feature === PREMIUM_FEATURE.aiCovers) {
    return {
      icon: "auto_awesome",
      headline: "Stand out on Home",
      points: [
        "A studio-quality cover made from your own photo, in the look you pick.",
        "Your item stays exactly as it is - only the setting changes.",
        "The cover is the first thing buyers see, before your price.",
      ],
    };
  }
  if (feature === PREMIUM_FEATURE.sms) {
    return {
      icon: "auto_awesome",
      headline: "Never miss a buyer",
      points: [
        "Zeno texts you the moment a buyer is waiting - even with the app closed and no data.",
        "Buyers ask several sellers at once. The one who answers first is the one they deal with.",
        "One text per buyer, only when you haven't replied, and never at night.",
      ],
    };
  }
  return null;
}

/** Exact ZenoBeforeAfter.exampleFor from sell_zeno_boost_card.dart. */
export function zenoExampleFor(category: string, subcategory?: string | null): { before: string; after: string[] } {
  void subcategory;
  switch (category) {
    case "Automobiles":
      return {
        before: "Clean car, well maintained. Call me.",
        after: ["Make: Toyota", "Model: Axio", "Year: 2015", "Mileage: 85,000 km", "Logbook: Yes, in my name"],
      };
    case "Land":
      return {
        before: "Plot for sale, good area.",
        after: ["Size: 50x100", "Title deed: Ready", "Road: 300 m from tarmac", "Water and power: On site"],
      };
    case "Fashion":
      return {
        before: "Nice shoes, worn twice.",
        after: ["Brand: Nike Air Force 1", "Size: 42", "Colour: White", "Condition: Worn twice, no creases"],
      };
    case "Home & Furniture":
      return {
        before: "Sofa for sale, still good.",
        after: ["Type: 3-seater sofa", "Material: Fabric, grey", "Size: 2.1 m wide", "Condition: No tears or stains"],
      };
    case "Agriculture":
    case "Food and food stuffs":
      return {
        before: "Maize available.",
        after: ["Type: Dry white maize", "Harvested: August 2026", "Moisture: Dry, ready to store", "Packed: 90 kg bags"],
      };
    default:
      return {
        before: "Phone for sale, very clean. Call me.",
        after: ["Brand: Samsung", "Model: Galaxy A54", "Storage: 128 GB", "Battery health: 91%", "Included: Charger and box"],
      };
  }
}

export function findUpgradePlan(
  plans: PremiumPlan[],
  feature: string | undefined,
  upgradeTo: string | null | undefined,
): PremiumPlan | undefined {
  if (upgradeTo) {
    const exact = plans.find((p) => p.id === upgradeTo);
    if (exact) return exact;
  }
  return plans.find((p) => planAllowance(p, feature ?? PREMIUM_FEATURE.aiDescriptions) > 0) ?? plans[0];
}
