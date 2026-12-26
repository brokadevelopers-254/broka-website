/**
 * One taxonomy for the whole site.
 *
 * Before this file there were two: the header offered "Browse" and an
 * "Explore" menu whose first item was also /browse, while the footer filed
 * Roadmap under Product and Vision under Company. The same page could be
 * reached by two labels, and two labels pointed at the same page.
 *
 * Now there is one shared taxonomy for navigation — Marketplace, Open a store,
 * and the header, the mobile menu and the footer all read from it. A page is
 * added or moved in exactly one place.
 */

export interface NavLink {
  label: string;
  href: string;
  /** The one line under the label in the desktop menu. Omitted for plain links. */
  description?: string;
}

export interface NavGroup {
  label: string;
  /** Where the group label itself goes — the most useful page in the group. */
  href: string;
  children?: NavLink[];
}

/** The header's primary navigation: browsing, opening your own store, Zeno, selling and company info. */
export const navLinks: NavGroup[] = [
  {
    label: "Marketplace",
    href: "/browse",
    children: [
      { label: "Browse all products", href: "/browse", description: "Every listing on BROKA, by category" },
      { label: "Online stores", href: "/stores", description: "Explore storefronts opened by BROKA sellers" },
    ],
  },
  { label: "Open a store", href: "/store-entry" },
  { label: "Zeno", href: "/zeno" },
  { label: "Sell", href: "/sell" },
  {
    label: "About",
    href: "/what-is-broka",
    children: [
      { label: "What is BROKA", href: "/what-is-broka", description: "The platform in one page" },
      { label: "How it works", href: "/how-it-works", description: "From intent to outcome, step by step" },
      { label: "Escrow guide", href: "/escrow", description: "Understand independent escrow before you pay" },
      { label: "Technology", href: "/technology", description: "The systems underneath" },
      { label: "Vision", href: "/vision", description: "Kenya, East Africa, then the world" },
      { label: "Founders", href: "/founders", description: "Who is building BROKA" },
      { label: "Roadmap", href: "/roadmap", description: "What has shipped, what comes next" },
    ],
  },
];

/** Pages that belong in the footer and the mobile menu but not the top bar. */
export const navUtility: NavLink[] = [
  { label: "FAQ", href: "/faq" },
  { label: "Contact", href: "/contact" },
  { label: "Get the app", href: "/download" },
];

/**
 * The footer's columns. Built from the same groups as the header, so a
 * visitor who learns the site from the top bar can find the same things at
 * the bottom of every page.
 */
export const footerNav: { title: string; links: NavLink[] }[] = [
  {
    title: "Marketplace",
    links: [
      { label: "Browse all products", href: "/browse" },
      { label: "Online stores", href: "/stores" },
      { label: "Open your online store", href: "/store-entry" },
      { label: "Create a listing", href: "/sell/listing" },
    ],
  },
  {
    title: "Product",
    links: [
      { label: "What is BROKA", href: "/what-is-broka" },
      { label: "How it works", href: "/how-it-works" },
      { label: "Escrow guide", href: "/escrow" },
      { label: "Meet Zeno", href: "/zeno" },
      { label: "Technology", href: "/technology" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "Vision", href: "/vision" },
      { label: "Founders", href: "/founders" },
      { label: "Roadmap", href: "/roadmap" },
      { label: "FAQ", href: "/faq" },
    ],
  },
  {
    title: "Get started",
    links: [
      { label: "Create an account", href: "/account?mode=register" },
      { label: "Sign in", href: "/account?mode=login" },
      { label: "Open an online store", href: "/store-entry" },
      { label: "Sell on BROKA", href: "/sell" },
      { label: "Get the app", href: "/download" },
      { label: "Contact us", href: "/contact" },
    ],
  },
];

/** Legal links, kept out of the columns so they never compete with the rest. */
export const navLegal: NavLink[] = [
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
];
