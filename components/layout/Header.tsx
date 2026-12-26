"use client";
import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { useMyStore } from "@/lib/store-setup/use-my-store";
import { navLinks, navUtility } from "@/data/navigation";
import {
  ChevronDown,
  ChevronRight,
  Compass,
  Cpu,
  LayoutGrid,
  Menu,
  Milestone,
  Route,
  Search,
  Store,
  Telescope,
  UserPlus,
  PlusCircle,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";

/** The icon beside each item in the desktop menus, by destination. */
const MENU_ICONS: Record<string, LucideIcon> = {
  "/browse": LayoutGrid,
  "/stores": Store,
  "/what-is-broka": Compass,
  "/how-it-works": Route,
  "/technology": Cpu,
  "/vision": Telescope,
  "/founders": Users,
  "/roadmap": Milestone,
};

/**
 * The site header.
 *
 * Structure rules it follows, so the bar stays readable as pages are added:
 *  - Four primary entries. A page is never reachable from two labels, and no
 *    two labels point at the same page (the old "Browse" + "Explore > All
 *    products" pair did both).
 *  - Primary call to action: create an account on the web. Opening your own
 *    online store is a first-class nav entry; downloading the app stays a
 *    secondary option in the menu, footer and /download page.
 *  - Exactly one nav entry is marked current, and it is the most specific
 *    match — /browse used to light up two entries at once.
 *  - Menus open on hover as well as click, and every item says what it is.
 */
export function Header() {
  const pathname = usePathname();
  const { ready, user, hasStore } = useMyStore(null);
  const offerSignup = ready && !user;
  const reduceMotion = useReducedMotion() ?? false;
  const [menuOpen, setMenuOpen] = useState(false);
  // Which dropdown is open (by its label), if any. One at a time.
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const dropOpen = openGroup !== null;
  const [scrolled, setScrolled] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const suppressFocusOpen = useRef(false);
  const closeMenu = () => setMenuOpen(false);

  // Clear header at the top of the page, glass once content scrolls under it.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setOpenGroup(null);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Close mobile menu on route change
  useEffect(() => { setMenuOpen(false); setOpenGroup(null); }, [pathname]);

  // Escape closes whichever of the dropdown / mobile nav is open
  useEffect(() => {
    if (!dropOpen && !menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const activeTrigger = navRef.current?.querySelector<HTMLAnchorElement>('.hdr-dropdown-btn[aria-expanded="true"]');
      if (activeTrigger) {
        suppressFocusOpen.current = true;
        activeTrigger.focus();
        requestAnimationFrame(() => { suppressFocusOpen.current = false; });
      }
      setOpenGroup(null);
      setMenuOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [dropOpen, menuOpen]);

  // Prevent the page behind the mobile nav from scrolling while it's open
  useEffect(() => {
    if (!menuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [menuOpen]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  const storeHref = hasStore ? "/store-manage" : "/store-entry";
  const storeActive = ["/store-entry", "/store-setup", "/store-manage", "/store-explainer", "/create-store"].some((p) => isActive(p));
  // A group is current when the page is one of its children. Its own link is
  // one of those children, so a group never double-marks with a sibling entry.
  const isGroupActive = (item: { href: string; children?: { href: string }[] }) =>
    item.children?.length ? Boolean(item.children.some((c) => isActive(c.href))) : isActive(item.href);

  return (
    <>
      <header className="hdr" data-scrolled={scrolled || menuOpen ? "" : undefined}>
        <div className="wrap hdr-inner">
          {/* Logo */}
          <Link href="/" className="hdr-brand" aria-label="BROKA — Home">
            <Image src="/assets/broka-mark.png" alt="" width={40} height={40} className="hdr-mark" priority />
            <span className="hdr-word" aria-hidden="true">
              <span className="hdr-word-name">BROKA</span>
              <span className="hdr-word-tag">The future of intelligent commerce</span>
            </span>
          </Link>
          <span className="hdr-status" aria-label="BROKA website is in development">
            <span className="hdr-status-dot" aria-hidden="true" />
            <span>In development</span>
          </span>
          {/* Desktop nav */}
          <nav className="hdr-nav" aria-label="Primary navigation" ref={navRef}>
            {navLinks.map((item) =>
              item.children ? (
                <div
                  className="hdr-dropdown"
                  key={item.label}
                  onMouseEnter={() => setOpenGroup(item.label)}
                  onMouseLeave={() => setOpenGroup((g) => (g === item.label ? null : g))}
                  onFocus={() => {
                    if (!suppressFocusOpen.current) setOpenGroup(item.label);
                  }}
                  onBlur={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                      setOpenGroup((g) => (g === item.label ? null : g));
                    }
                  }}
                >
                  <Link
                    href={item.href}
                    className={`hdr-dropdown-btn${isGroupActive(item) ? " active" : ""}`}
                    aria-expanded={openGroup === item.label}
                    aria-controls={`nav-${item.label.toLowerCase().replace(/\s+/g, "-")}-links`}
                    aria-current={isGroupActive(item) ? "page" : undefined}
                    onClick={() => setOpenGroup(null)}
                    onKeyDown={(event) => {
                      if (event.key === "ArrowDown") {
                        event.preventDefault();
                        setOpenGroup(item.label);
                        requestAnimationFrame(() => {
                          document.getElementById(`nav-${item.label.toLowerCase().replace(/\s+/g, "-")}-links`)
                            ?.querySelector<HTMLAnchorElement>("a")?.focus();
                        });
                      }
                    }}
                  >
                    {item.label}
                    <ChevronDown className="hdr-dropdown-chevron" size={14} aria-hidden="true" />
                  </Link>
                  <div id={`nav-${item.label.toLowerCase().replace(/\s+/g, "-")}-links`} className={`hdr-dropdown-menu${openGroup === item.label ? " open" : ""}`}>
                    {item.children.map((child) => {
                      const Icon = MENU_ICONS[child.href];
                      return (
                        <Link
                          key={child.href}
                          href={child.href}
                          className={isActive(child.href) ? "active" : ""}
                          aria-current={isActive(child.href) ? "page" : undefined}
                        >
                          {Icon && (
                            <span className="hdr-menu-icon" aria-hidden="true">
                              <Icon size={17} />
                            </span>
                          )}
                          <span className="hdr-menu-text">
                            <span className="hdr-menu-label">{child.label}</span>
                            {child.description && <span className="hdr-menu-desc">{child.description}</span>}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <Link
                  key={item.href}
                  href={item.href === "/store-entry" ? storeHref : item.href}
                  className={`hdr-link${item.href === "/store-entry" ? " hdr-store-link" : ""}${isActive(item.href) || (item.href === "/store-entry" && storeActive) ? " active" : ""}`}
                  aria-current={isActive(item.href) || (item.href === "/store-entry" && storeActive) ? "page" : undefined}
                >
                  {item.href === "/store-entry" && <Store size={15} aria-hidden="true" />}
                  {item.href === "/store-entry" && hasStore ? "My store" : item.label}
                </Link>
              )
            )}
          </nav>
          {/* Actions */}
          <div className="hdr-actions">
            <Link href="/browse" className="hdr-search" aria-label="Search BROKA">
              <Search size={17} aria-hidden="true" />
              <span className="hdr-search-text">Search</span>
            </Link>
            <Link
              href="/account"
              className={`hdr-account${isActive("/account") ? " active" : ""}`}
              aria-label="Sign in or manage your BROKA account"
            >
              <UserRound size={17} aria-hidden="true" />
              <span className="hdr-account-text">{user ? "Account" : "Sign in"}</span>
            </Link>
            {pathname !== "/account" && (
              <Link href={offerSignup ? "/account?mode=register" : "/sell/listing"} className="hdr-cta" data-testid={offerSignup ? "hdr-signup" : "hdr-post-listing"}>
                {offerSignup ? <UserPlus size={16} aria-hidden="true" /> : <PlusCircle size={16} aria-hidden="true" />} {offerSignup ? "Sign up" : "Post a listing"}
              </Link>
            )}
            <button
              className="hdr-burger"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              onClick={() => setMenuOpen((v) => !v)}
            >
              <motion.span
                initial={false}
                animate={{ rotate: reduceMotion ? 0 : menuOpen ? 90 : 0 }}
                transition={{ duration: reduceMotion ? 0.12 : 0.18, ease: [0.2, 0.8, 0.2, 1] }}
                style={{ display: "inline-flex" }}
              >
                {menuOpen ? <X size={20} /> : <Menu size={20} />}
              </motion.span>
            </button>
          </div>
        </div>
      </header>
      {/* Mobile nav: the same groups as the desktop menu, labelled. */}
      {/* data-lenis-prevent: the menu scrolls on its own (site.css), and the smooth-scroll
          layer would otherwise turn wheel scrolling over it into scrolling the page behind. */}
      <nav
        id="mobile-nav"
        className={`mobile-nav${menuOpen ? " open" : ""}`}
        aria-label="Mobile navigation"
        aria-hidden={!menuOpen}
        data-lenis-prevent=""
      >
        {/* Account and online store come first: signing in/up and opening a
            store are things visitors do right here on the web. */}
        <div className="mobile-nav-quick">
          <div className="mobile-nav-auth-row">
            <Link href={offerSignup ? "/account?mode=register" : "/sell/listing"} className="btn btn-primary mobile-nav-create" onClick={closeMenu}>
              {offerSignup ? <UserPlus size={17} aria-hidden="true" /> : <PlusCircle size={17} aria-hidden="true" />} {offerSignup ? "Create account" : "Post a listing"}
            </Link>
            <Link href="/account" className="mobile-nav-signin" aria-label={user ? "Your account" : "Sign in / Account"} onClick={closeMenu}>
              <UserRound size={17} aria-hidden="true" /> {user ? "Account" : "Sign in"}
            </Link>
          </div>
          <Link href={storeHref} className="mobile-nav-store" onClick={closeMenu}>
            <span className="mobile-nav-store-icon" aria-hidden="true">
              <Store size={20} />
            </span>
            <span className="mobile-nav-store-copy">
              <strong>{hasStore ? "My store" : "Open your online store"}</strong>
              <small>{hasStore ? "Manage your shop link, products and details" : "Create a store link, or manage your shop"}</small>
            </span>
            <ChevronRight size={18} aria-hidden="true" className="mobile-nav-store-chevron" />
          </Link>
        </div>

        <div className="mobile-nav-group">
          <p className="mobile-nav-title">Marketplace</p>
          <Link href="/browse" className={`mobile-nav-direct${isActive("/browse") ? " active" : ""}`} onClick={closeMenu}>
            Browse all products
          </Link>
          <Link href="/stores" className={`mobile-nav-direct${isActive("/stores") ? " active" : ""}`} onClick={closeMenu}>
            Online stores
          </Link>
        </div>

        {navLinks
          .filter((item) => !item.children && item.href !== "/store-entry")
          .map((item) => (
            <div className="mobile-nav-group mobile-nav-single" key={item.label}>
              <Link
                href={item.href}
                className={isActive(item.href) ? "active" : ""}
                onClick={closeMenu}
              >
                {item.label}
              </Link>
            </div>
          ))}

        <details className="mobile-nav-about">
          <summary>
            <span>About BROKA</span>
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <div className="mobile-nav-about-links">
            {(navLinks.find((item) => item.label === "About")?.children ?? []).map((child) => (
              <Link
                key={child.href}
                href={child.href}
                className={isActive(child.href) ? "active" : ""}
                onClick={closeMenu}
              >
                {child.label}
              </Link>
            ))}
          </div>
        </details>

        <div className="mobile-nav-group mobile-nav-utility">
          {navUtility.map((link) => (
            <Link key={link.href} href={link.href} onClick={closeMenu}>
              {link.label}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
