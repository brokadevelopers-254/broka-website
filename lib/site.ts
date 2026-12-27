/**
 * One place for facts that appear all over the site: the address, how to
 * reach BROKA, and where the app comes from. Pages read these instead of
 * repeating them, so a changed phone number or address is a one-line edit.
 */

export const SITE_URL = "https://www.broka.co.ke";
export const SITE_NAME = "BROKA";

/** The per-store storefront is served by BROKA's singular /store route. */
export const storeWebsiteUrl = (slug: string) => `${SITE_URL}/store/${encodeURIComponent(slug)}`;

/** Public contact details. Shown on the Contact page, the footer and in structured data. */
export const CONTACT = {
  adminEmail: "admin@broka.co.ke",
  /** International format, for tel: links and structured data. */
  phone: "+254706462869",
  /** How the number is written on the page. */
  phoneDisplay: "+254 706 462 869",
  /** wa.me wants digits only, no plus sign. */
  whatsapp: "https://wa.me/254706462869",
  country: "Kenya",
  city: "Nairobi",
} as const;

export const SOCIAL = {
  x: "https://x.com/_realBroka",
  instagram: "https://www.instagram.com/real.broka/",
  tiktok: "https://www.tiktok.com/@realbroka",
} as const;

/**
 * Android app download. Served by the /download/android route handler, which
 * streams the current release on our own domain - the release host and
 * repository are never shown to visitors.
 */
export const APP_DOWNLOAD_URL = "/download/android";

export const mailto = (address: string, subject?: string) =>
  `mailto:${address}${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`;
