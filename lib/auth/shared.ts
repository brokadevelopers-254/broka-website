// Shared auth constants, types and pure helpers.
// Safe to import from both server code and client components (no secrets,
// no next/headers). Mirrors broka/flutter_app/lib/screens/auth_screen.dart,
// widgets/country_phone_field.dart, widgets/otp_code_field.dart,
// widgets/seller_setup.dart and core/legal/legal_documents.dart so the web
// flow asks the exact same questions in the exact same order.

export const STEP = {
  AccountType: 1,
  SellerHorizon: 2,
  Phone: 3,
  Verify: 4,
  Name: 5,
  Preferred: 6,
  Email: 7,
  Password: 8,
  BizName: 9,
  BizCategory: 10,
  BizLocation: 11,
  BizDescription: 12,
  BizPreview: 13,
  Photo: 14,
  Biometrics: 15,
  Confirm: 16,
} as const;

export type StepId = (typeof STEP)[keyof typeof STEP];
export type AccountType = "buyer" | "buyer_seller";
export type SellerTier = "short_term" | "long_term";
export type AuthMode = "login" | "register";

/** Same as auth_screen.dart: _biometricsOffered is false for now. */
export const BIOMETRICS_OFFERED = false;

export const STEP_TITLES: Record<number, string> = {
  [STEP.AccountType]: "How will you use BROKA?",
  [STEP.SellerHorizon]: "What kind of seller?",
  [STEP.Phone]: "Phone",
  [STEP.Verify]: "Verify Code",
  [STEP.Name]: "Your Name",
  [STEP.Preferred]: "Preferred Name",
  [STEP.Email]: "Email",
  [STEP.Password]: "Password",
  [STEP.BizName]: "Business Name",
  [STEP.BizCategory]: "What You Sell",
  [STEP.BizLocation]: "Location",
  [STEP.BizDescription]: "About the Business",
  [STEP.BizPreview]: "Your Business Name",
  [STEP.Photo]: "Your Photo",
  [STEP.Biometrics]: "Biometrics",
  [STEP.Confirm]: "Confirm",
};

/** Kebab-case keys exposed as data-step for tests and debugging. */
export const STEP_KEYS: Record<number, string> = {
  [STEP.AccountType]: "account-type",
  [STEP.SellerHorizon]: "seller-horizon",
  [STEP.Phone]: "phone",
  [STEP.Verify]: "verify",
  [STEP.Name]: "name",
  [STEP.Preferred]: "preferred",
  [STEP.Email]: "email",
  [STEP.Password]: "password",
  [STEP.BizName]: "biz-name",
  [STEP.BizCategory]: "biz-category",
  [STEP.BizLocation]: "biz-location",
  [STEP.BizDescription]: "biz-description",
  [STEP.BizPreview]: "biz-preview",
  [STEP.Photo]: "photo",
  [STEP.Biometrics]: "biometrics",
  [STEP.Confirm]: "confirm",
};

export function wantsToSell(accountType: AccountType): boolean {
  return accountType === "buyer_seller";
}

export function isLongTermSeller(accountType: AccountType, sellerTier: SellerTier): boolean {
  return wantsToSell(accountType) && sellerTier === "long_term";
}

/** Mirrors `_activeSteps` in auth_screen.dart. */
export function activeSteps(accountType: AccountType, sellerTier: SellerTier): StepId[] {
  const steps: number[] = [
    STEP.AccountType,
    ...(wantsToSell(accountType) ? [STEP.SellerHorizon] : []),
    STEP.Phone,
    STEP.Verify,
    STEP.Name,
    STEP.Preferred,
    STEP.Email,
    STEP.Password,
    ...(isLongTermSeller(accountType, sellerTier)
      ? [STEP.BizName, STEP.BizCategory, STEP.BizLocation, STEP.BizDescription, STEP.BizPreview]
      : []),
    STEP.Photo,
    ...(BIOMETRICS_OFFERED ? [STEP.Biometrics] : []),
    STEP.Confirm,
  ];
  return steps as StepId[];
}

export interface StepLabelContext {
  emailCodeSent: boolean;
  emailValue: string;
  bizDescription: string;
}

export function stepTitle(step: number, ctx: Pick<StepLabelContext, "emailCodeSent">): string {
  if (step === STEP.Email && ctx.emailCodeSent) return "Verify Email";
  return STEP_TITLES[step] ?? "";
}

export function stepSubtitle(
  step: number,
  ctx: Pick<StepLabelContext, "emailCodeSent">,
): string {
  switch (step) {
    case STEP.AccountType:
      return "You can always change this later from your profile";
    case STEP.SellerHorizon:
      return "This decides how much setup we ask for now";
    case STEP.Phone:
      return "We'll text you a code to confirm it's really you";
    case STEP.Verify:
      return "Enter the 6-digit code we sent you";
    case STEP.Name:
      return "The name on your ID";
    case STEP.Preferred:
      return "What should Zeno call you?";
    case STEP.Email:
      return ctx.emailCodeSent
        ? "Enter the 6-digit code we emailed you"
        : "Optional, but recommended — for receipts and account recovery";
    case STEP.Password:
      return "Choose something only you would guess";
    case STEP.BizName:
      return "What is your business called?";
    case STEP.BizCategory:
      return "Buyers use this to find you";
    case STEP.BizLocation:
      return "The area buyers would come to";
    case STEP.BizDescription:
      return "Optional, but recommended — Zeno uses this to represent you";
    case STEP.BizPreview:
      return "This is how buyers will see your business";
    case STEP.Photo:
      return "A selfie so buyers and sellers know they're dealing with a real person";
    case STEP.Biometrics:
      return "Set up BROKA-specific biometric security for payments";
    case STEP.Confirm:
      return "Review and activate your account";
    default:
      return "";
  }
}

/** Mirrors `_continueLabel()` in auth_screen.dart. */
export function continueLabel(step: number, ctx: StepLabelContext): string {
  switch (step) {
    case STEP.AccountType:
      return "Continue";
    case STEP.Phone:
      return "Send Code";
    case STEP.Verify:
      return "Verify";
    case STEP.Email:
      return ctx.emailCodeSent ? "Verify" : ctx.emailValue.trim().length === 0 ? "Skip" : "Send Code";
    case STEP.BizDescription:
      return ctx.bizDescription.trim().length === 0 ? "Skip" : "Continue";
    case STEP.BizPreview:
      return "Looks right";
    case STEP.Biometrics:
      return "Skip for now";
    default:
      return "Continue";
  }
}

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// ── Countries & phone composition (country_phone_field.dart) ──────────────────

export interface PhoneCountry {
  name: string;
  dialCode: string;
  flag: string;
  nsnLength: number;
}

export const PHONE_COUNTRIES: PhoneCountry[] = [
  { name: "Kenya", dialCode: "+254", flag: "🇰🇪", nsnLength: 9 },
  { name: "Uganda", dialCode: "+256", flag: "🇺🇬", nsnLength: 9 },
  { name: "Tanzania", dialCode: "+255", flag: "🇹🇿", nsnLength: 9 },
  { name: "Rwanda", dialCode: "+250", flag: "🇷🇼", nsnLength: 9 },
  { name: "Burundi", dialCode: "+257", flag: "🇧🇮", nsnLength: 8 },
  { name: "South Sudan", dialCode: "+211", flag: "🇸🇸", nsnLength: 9 },
  { name: "Ethiopia", dialCode: "+251", flag: "🇪🇹", nsnLength: 9 },
  { name: "Somalia", dialCode: "+252", flag: "🇸🇴", nsnLength: 8 },
  { name: "DR Congo", dialCode: "+243", flag: "🇨🇩", nsnLength: 9 },
];

export function countryForDialCode(dialCode: string): PhoneCountry {
  return PHONE_COUNTRIES.find((c) => c.dialCode === dialCode) ?? PHONE_COUNTRIES[0]!;
}

export function composeE164(dialCode: string, localNumber: string): string {
  let digits = localNumber.replace(/[^0-9]/g, "");
  while (digits.startsWith("0")) digits = digits.slice(1);
  return `${dialCode}${digits}`;
}

export function localDigits(localNumber: string): string {
  return localNumber.replace(/[^0-9]/g, "");
}

export function splitPhone(e164?: string | null): [string, string] {
  const p = (e164 ?? "").trim();
  for (const c of PHONE_COUNTRIES) {
    if (p.startsWith(c.dialCode)) return [c.dialCode, p.slice(c.dialCode.length)];
  }
  return [PHONE_COUNTRIES[0]!.dialCode, p.replace(/^\++/, "")];
}

/** Display E.164 as "+254 706 462 869" for Kenyan numbers, raw for others. */
export function displayPhone(e164: string): string {
  const d = e164.replace(/[^0-9]/g, "");
  if (d.length === 12 && d.startsWith("254")) {
    const local = d.slice(3);
    return `+254 ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
  }
  return e164;
}

// ── Seller setup (seller_setup.dart) ──────────────────────────────────────────

export const BUSINESS_CATEGORIES = [
  "Electronics",
  "Wholesale",
  "Clothing & Fashion",
  "Supermarket",
  "Property",
  "Automotive",
  "Food and food stuffs",
  "Services",
  "Other",
] as const;

/**
 * The BROKA API stores one `business_category` string per account, so several
 * selected categories travel as a comma-separated list ("Electronics,
 * Wholesale"). Readers split on commas to treat it as the list it really is.
 */
export function joinBusinessCategories(categories: readonly string[]): string {
  return categories.map((c) => c.trim()).filter(Boolean).join(", ");
}

export function businessDisplayName(name: string, category: string, location: string): string {
  return [name.trim(), category.trim(), location.trim()].filter(Boolean).join(" · ");
}

// ── Legal declarations (core/legal/legal_documents.dart) ──────────────────────

export const LEGAL_TEXT = {
  ageDeclaration:
    "I confirm that I am at least 18 years old and eligible to use BROKA under its Terms of Use and Service.",
  termsPrefix: "I agree to BROKA's ",
  termsLink: "Terms of Use and Service",
  termsSuffix: ".",
  privacyPrefix: "I acknowledge that I have read BROKA's ",
  privacyLink: "Privacy Policy",
  privacySuffix: ".",
  incompleteMessage: "Confirm all three declarations to create your account.",
} as const;

export const DEFAULT_LEGAL_VERSIONS = {
  terms_version: "2026-12-21",
  privacy_version: "unpublished",
  age_declaration_version: "1",
};

// ── Session user payload exposed to the browser (never tokens) ────────────────

export interface SessionUser {
  id: string;
  name: string;
  nickname: string | null;
  phone: string | null;
  email: string | null;
  phone_verified: boolean;
  email_verified: boolean;
  account_type: string;
  seller_tier: string | null;
  is_guest?: boolean;
  is_verified?: boolean;
  business_display_name?: string | null;
  business_name?: string | null;
  business_category?: string | null;
  business_location?: string | null;
  business_description?: string | null;
  profile_photo?: string | null;
  avatar_url?: string | null;
  created_at?: string | null;
  trust_score?: number;
  completed_deals?: number;
}

/** Only internal relative paths are allowed as post-auth redirects. */
export function safeNextPath(next?: string | null): string | null {
  if (!next) return null;
  const n = next.trim();
  if (!n.startsWith("/") || n.startsWith("//") || n.includes("\\") || n.includes("://")) return null;
  return n.slice(0, 512);
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function formatCooldown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s >= 60) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  return `${s}s`;
}
