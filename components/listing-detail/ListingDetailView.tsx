"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  Bookmark,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Copy,
  Flag,
  Handshake,
  Heart,
  HelpCircle,
  LayoutGrid,
  Lock,
  MapPin,
  Navigation,
  Package,
  Phone,
  Ruler,
  ShoppingCart,
  Store,
  Truck,
  User,
  Eye,
  Gavel,
  Map as MapIcon,
} from "lucide-react";
import { categoryVisual } from "@/lib/categories";
import { LandSize } from "@/lib/sell/land-size";
import { storeWebsiteUrl } from "@/lib/site";
import { EscrowExplainerVideo } from "@/components/sections/EscrowExplainerVideo";
import { listingFetch } from "@/lib/listing-detail/client";
import {
  BROKA_COLORS,
  categoryHeaderGradient,
  dealTermTiles,
  detailRows,
  dialablePhone,
  distanceFromViewerKm,
  formatPhoneDisplay,
  formattedPrice,
  hexToRgba,
  isAuctionListing,
  isRemovedListing,
  isReportedSoldOut,
  isUnavailableListing,
  listingDateLabel,
  memberSinceLabel,
  photoSources,
  priceLabel,
  sellerAvatarUrl,
  sellerDealsCompleted,
  sellerNames,
  sellsFromStore,
  standingFromListing,
  standingFromProfile,
  stockInfo,
  travelFareEstimate,
} from "@/lib/listing-detail/logic";
import type {
  DetailListing,
  EngagementState,
  ListingDetailUser,
  SellerProfile,
} from "@/lib/listing-detail/types";
import { SellerStandingTiles } from "./SellerStandingTiles";
import { AuthPromptModal } from "./AuthPromptModal";
import { ReportProblemModal } from "./ReportProblemModal";
import { NegotiationSheet } from "./NegotiationSheet";
import { ModalShell } from "./ModalShell";

// Avoid lucide version-specific icon name issues with tiny local icons.
const LandmarkPinIcon = MapPin;
const REPORT_UNAVAILABLE_SHOWN = false;

type PendingAction = "chat" | "like" | "save" | "phone" | "report" | "sold-out" | null;

function GalleryImage({
  photo,
  emoji,
  alt,
}: {
  photo: { src: string; fallbacks: string[] };
  emoji: string;
  alt: string;
}) {
  const candidates = [photo.src, ...photo.fallbacks];
  const [attempt, setAttempt] = useState(0);
  if (attempt >= candidates.length) {
    return (
      <div className="ld-photo-fallback" role="img" aria-label={alt}>
        <span aria-hidden="true">{emoji}</span>
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={candidates[attempt]}
      alt={alt}
      className="ld-photo-img"
      draggable={false}
      onError={() => setAttempt((n) => n + 1)}
    />
  );
}

export function ListingDetailView({
  initialListing,
  user,
  autoChat = false,
  autoReport = false,
  initialLat = null,
  initialLng = null,
}: {
  initialListing: DetailListing;
  user: ListingDetailUser | null;
  autoChat?: boolean;
  autoReport?: boolean;
  initialLat?: number | null;
  initialLng?: number | null;
}) {
  const router = useRouter();
  const [listing, setListing] = useState<DetailListing>(initialListing);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [sellerInfo, setSellerInfo] = useState<SellerProfile | null>(null);
  const [sellerLoaded, setSellerLoaded] = useState(!user);
  const [engagement, setEngagement] = useState<EngagementState | null>(null);
  const [liking, setLiking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reportingSoldOut, setReportingSoldOut] = useState(false);
  const [confirmSoldOut, setConfirmSoldOut] = useState(false);
  const [viewerCoords, setViewerCoords] = useState<{ lat: number; lng: number } | null>(
    initialLat != null && initialLng != null ? { lat: initialLat, lng: initialLng } : null,
  );
  const [snack, setSnack] = useState<string | null>(null);
  const snackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [authReason, setAuthReason] = useState<string | null>(null);
  const pendingAction = useRef<PendingAction>(null);
  const [showReport, setShowReport] = useState(Boolean(autoReport && user));
  const [showNegotiation, setShowNegotiation] = useState(Boolean(autoChat && user));
  const [showSellerSheet, setShowSellerSheet] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const l = listing;
  const auction = isAuctionListing(l);
  const isMine = Boolean(user && l.seller_id && user.id === l.seller_id);
  const removed = isRemovedListing(l);
  const unavailable = isUnavailableListing(l);
  const reportedSoldOut = isReportedSoldOut(l);
  const photos = photoSources(l);
  const emoji = categoryVisual(l.category).emoji;
  const gradient = categoryVisual(l.category).gradient;
  const headerGradient = categoryHeaderGradient(l.category);
  const tint = gradient[0] ?? "#8B5CF6";

  const showSnack = useCallback((text: string) => {
    setSnack(text);
    if (snackTimer.current) clearTimeout(snackTimer.current);
    snackTimer.current = setTimeout(() => setSnack(null), 2800);
  }, []);

  const refreshListing = useCallback(async () => {
    try {
      const fresh = await listingFetch<DetailListing>(`listings/${encodeURIComponent(l.id)}`);
      if (fresh && fresh.id === l.id) setListing(fresh);
    } catch {
      // Best effort — keep the card's data on screen (same as Flutter).
    }
  }, [l.id]);

  useEffect(() => {
    void refreshListing();
  }, [refreshListing]);

  const coordsKey = viewerCoords ? `${viewerCoords.lat},${viewerCoords.lng}` : "";

  // Seller profile and engagement — both require sign-in upstream.
  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!user) {
        setSellerLoaded(true);
        return;
      }
      setSellerLoaded(false);
      if (l.seller_id) {
        const qs = viewerCoords ? `?lat=${encodeURIComponent(String(viewerCoords.lat))}&lng=${encodeURIComponent(String(viewerCoords.lng))}` : "";
        try {
          const info = await listingFetch<SellerProfile>(`auth/user/${encodeURIComponent(l.seller_id)}${qs}`);
          if (!cancelled && info) setSellerInfo(info);
        } catch {
          // Fallback to the listing's embedded standing snapshot.
        }
      }
      try {
        const e = await listingFetch<EngagementState>(`listings/${encodeURIComponent(l.id)}/engagement`);
        if (!cancelled && e) setEngagement(e);
      } catch {
        // Ignore — buttons default to off.
      }
      if (!cancelled) setSellerLoaded(true);
    }
    void load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, l.seller_id, l.id, coordsKey]);

  // Use browser location only when permission is already granted (no surprise prompt).
  useEffect(() => {
    if (viewerCoords || typeof navigator === "undefined" || !navigator.geolocation) return;
    let cancelled = false;
    async function init() {
      try {
        const perm = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
        if (perm && perm.state !== "granted") return;
      } catch {
        // Safari may not support permissions.query for geolocation — do not prompt unprompted.
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (!cancelled) setViewerCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        },
        () => undefined,
        { maximumAge: 300_000, timeout: 8_000 },
      );
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [viewerCoords]);

  const nextPathFor = (action: PendingAction): string => {
    const base = `/listings/${encodeURIComponent(l.id)}`;
    if (action === "chat") return `${base}?chat=1`;
    if (action === "report") return `${base}?report=1`;
    return base;
  };

  const requireAuth = (reason: string, action: PendingAction): boolean => {
    if (user) return true;
    pendingAction.current = action;
    setAuthReason(reason);
    return false;
  };

  const continueAfterAuth = () => {
    const action = pendingAction.current;
    pendingAction.current = null;
    setAuthReason(null);
    router.push(`/account?next=${encodeURIComponent(nextPathFor(action))}`);
  };

  async function toggleLike() {
    if (!l || liking || isMine) return;
    if (!requireAuth("to like listings", "like")) return;
    const before = engagement ?? { liked: false, saved: false, likes: null, saves: null };
    const next = !before.liked;
    setEngagement({ ...before, liked: next });
    setLiking(true);
    try {
      const res = await listingFetch<{ liked?: boolean }>(`listings/${encodeURIComponent(l.id)}/like`, {
        method: next ? "POST" : "DELETE",
      });
      setEngagement((cur) => ({ ...(cur ?? before), liked: typeof res?.liked === "boolean" ? res.liked : next }));
    } catch (err) {
      setEngagement((cur) => ({ ...(cur ?? before), liked: !next }));
      showSnack((err as Error).message || "Couldn't update that right now.");
    } finally {
      setLiking(false);
    }
  }

  async function toggleSave() {
    if (!l || saving || isMine) return;
    if (!requireAuth("to save listings", "save")) return;
    const before = engagement ?? { liked: false, saved: false, likes: null, saves: null };
    const next = !before.saved;
    setEngagement({ ...before, saved: next });
    setSaving(true);
    try {
      const res = await listingFetch<{ saved?: boolean }>(`listings/${encodeURIComponent(l.id)}/save`, {
        method: next ? "POST" : "DELETE",
      });
      setEngagement((cur) => ({ ...(cur ?? before), saved: typeof res?.saved === "boolean" ? res.saved : next }));
      // Web has no side-drawer "Menu" label — point to saved listings plainly.
      showSnack(next ? "Saved - find it in your saved listings" : "Removed from your saved items");
    } catch (err) {
      setEngagement((cur) => ({ ...(cur ?? before), saved: !next }));
      showSnack((err as Error).message || "Couldn't update that right now.");
    } finally {
      setSaving(false);
    }
  }

  async function copyNumber(phone: string) {
    const text = dialablePhone(phone);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    showSnack("Number copied");
  }

  function handleReport() {
    if (!requireAuth("to report a problem with this listing", "report")) return;
    setShowReport(true);
  }

  function handleCta() {
    if (!requireAuth("to start negotiating", "chat")) return;
    setShowNegotiation(true);
  }

  function handleReportSoldOut() {
    if (!requireAuth("to report this listing", "sold-out")) return;
    setConfirmSoldOut(true);
  }

  async function markSoldOutConfirmed() {
    setConfirmSoldOut(false);
    setReportingSoldOut(true);
    let message = "Thanks - marked unavailable. The seller has been told and can undo it.";
    try {
      await listingFetch(`listings/${encodeURIComponent(l.id)}/sold-out`, { method: "POST", body: {} });
      await refreshListing();
    } catch (err) {
      message = (err as Error).message || "Couldn't send that. Check your connection and try again.";
    }
    setReportingSoldOut(false);
    showSnack(message);
  }

  async function revokeSoldOut() {
    setReportingSoldOut(true);
    let message = "Back on sale - buyers can see it again.";
    try {
      await listingFetch(`listings/${encodeURIComponent(l.id)}/sold-out`, { method: "DELETE" });
      await refreshListing();
    } catch (err) {
      message = (err as Error).message || "Couldn't send that. Check your connection and try again.";
    }
    setReportingSoldOut(false);
    showSnack(message);
  }

  const distanceKm = viewerCoords ? distanceFromViewerKm(viewerCoords.lat, viewerCoords.lng, l, sellerInfo) : null;
  const fare = travelFareEstimate(distanceKm);
  const stock = stockInfo(l);
  const rows = detailRows(l);
  const [priceTerm, deliveryTerm] = dealTermTiles(l);
  const names = sellerNames(l.seller_name, sellerInfo);
  const deals = sellerDealsCompleted(l, sellerInfo);
  const verified = sellerInfo?.is_verified ?? l.seller_verified;
  const photo = sellerAvatarUrl(l, sellerInfo);
  const sellerLocation = sellerInfo?.location_name ?? l.location_name;
  const memberLabel = memberSinceLabel(sellerInfo?.created_at);
  const online = sellerInfo?.is_online === true;
  const lastSeenLabel = online ? "Online now" : sellerInfo?.last_seen_label ?? "Unknown";
  const sellerPhone = ((sellerInfo?.phone ?? l.seller_phone) ?? "").trim();
  const listingStanding = sellerInfo?.seller_standing ? standingFromProfile(sellerInfo) : standingFromListing(l);
  // The headline is the shop's composite whenever the listing carries one
  // (a store listing, or a personal listing by a one-shop seller), so the
  // same seller never shows two different ratings on two screens.
  const storeRating = typeof l.store_rating === "number" && Number.isFinite(l.store_rating) ? l.store_rating : null;
  const standing = storeRating != null
    ? { ...listingStanding, overallRating: storeRating, ratingKind: "store" as const }
    : listingStanding;
  const hasMapData = l.seller_lat != null && l.seller_lng != null;

  const termColors: Record<string, string> = {
    green: "#10B981",
    pink: "#F472B6",
    danger: "#EF4444",
    blue: "#3B82F6",
    warning: "#F59E0B",
    muted: "#8A9BBF",
  };

  const ctaLabel = auction || l.price_negotiable ? "Start Negotiation" : "Contact Seller";
  const storeHref = l.store_slug ? storeWebsiteUrl(l.store_slug) : l.store_id ? `/stores` : "/stores";

  const phoneRow = sellerPhone ? (
    <div className="ld-phone-row" data-testid="seller-card-phone">
      <a className="ld-phone-main" href={`tel:${dialablePhone(sellerPhone)}`}>
        <Phone size={16} color="#10B981" aria-hidden="true" />
        <span>{formatPhoneDisplay(sellerPhone)}</span>
      </a>
      <button
        type="button"
        className="ld-icon-btn"
        onClick={() => void copyNumber(sellerPhone)}
        aria-label="Copy number"
        title="Copy number"
        data-testid="seller-card-phone-copy"
      >
        <Copy size={16} aria-hidden="true" />
      </button>
      <a className="ld-phone-call-label" href={`tel:${dialablePhone(sellerPhone)}`}>Call</a>
    </div>
  ) : !user ? (
    <button
      type="button"
      className="ld-signin-phone"
      data-testid="seller-card-phone-sign-in"
      onClick={() => requireAuth("to see the seller's number", "phone")}
    >
      <Lock size={15} aria-hidden="true" />
      <span>Sign in to see the seller&apos;s number</span>
    </button>
  ) : null;

  const mapsUrl = hasMapData
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${l.seller_lat},${l.seller_lng}`)}${viewerCoords ? `&origin=${encodeURIComponent(`${viewerCoords.lat},${viewerCoords.lng}`)}` : ""}`
    : "#";

  return (
    <div className="ld-screen" data-testid="product-screen" data-listing-id={l.id} style={{ "--ld-tint": tint } as React.CSSProperties}>
      <div className="ld-constellation" aria-hidden="true" />
      <div
        className="ld-tint-wash"
        aria-hidden="true"
        style={{ background: `radial-gradient(circle at 50% 0%, ${hexToRgba(tint, 0.14)} 0%, transparent 58%)` }}
      />

      {/* Fixed app-style header under the site's global header */}
      <header className="ld-app-header" data-testid="product-header">
        <div className="ld-header-inner">
          <button
            type="button"
            className="ld-icon-btn ld-back-btn"
            onClick={() => router.back()}
            aria-label="Back"
            title="Back"
            data-testid="product-back"
          >
            <ChevronLeft size={23} aria-hidden="true" />
          </button>
          <span
            className="ld-cat-badge"
            aria-hidden="true"
            style={{
              background: `linear-gradient(135deg, ${hexToRgba(gradient[0] ?? tint, 0.28)}, ${hexToRgba(gradient[1] ?? tint, 0.14)})`,
              borderColor: hexToRgba(gradient[0] ?? tint, 0.5),
            }}
          >
            {emoji}
          </span>
          <span
            className="ld-cat-title"
            style={{
              color: headerGradient[0],
              fontSize: "clamp(17px, 4.8vw, 19px)",
              textShadow: `0 0 18px ${hexToRgba(gradient[0] ?? tint, 0.55)}, 0 0 34px ${hexToRgba(gradient[1] ?? tint, 0.35)}`,
            }}
          >
            {l.category.toUpperCase()}
          </span>
          <span className={`ld-sale-badge${auction ? " auction" : ""}`} data-testid="product-sale-badge">
            {auction ? "⬤ LIVE AUCTION" : "DIRECT SALE"}
          </span>
        </div>
      </header>

      <div className="ld-scroll-body">
        {/* 1. Media */}
        <section className="ld-sec ld-media-sec" aria-label="Listing photos">
          <div className="ld-edged ld-media-card">
            {photos.length > 0 ? (
              <div
                className="ld-gallery"
                data-testid="product-gallery"
                onTouchStart={(e) => {
                  touchStartX.current = e.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                  if (touchStartX.current == null || photos.length <= 1) return;
                  const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
                  const dx = endX - touchStartX.current;
                  if (Math.abs(dx) > 40) {
                    setPhotoIndex((i) => (dx < 0 ? Math.min(photos.length - 1, i + 1) : Math.max(0, i - 1)));
                  }
                  touchStartX.current = null;
                }}
              >
                <div className="ld-gallery-track" style={{ transform: `translateX(-${photoIndex * 100}%)` }}>
                  {photos.map((p, i) => (
                    <div className="ld-gallery-slide" key={`${p.src}-${i}`} aria-hidden={i !== photoIndex}>
                      <GalleryImage photo={p} emoji={emoji} alt={`${l.name} photo ${i + 1} of ${photos.length}`} />
                    </div>
                  ))}
                </div>
                {photos.length > 1 && (
                  <>
                    {photoIndex > 0 && (
                      <button
                        type="button"
                        className="ld-gallery-arrow prev"
                        onClick={() => setPhotoIndex((i) => Math.max(0, i - 1))}
                        aria-label="Previous photo"
                      >
                        <ChevronLeft size={20} aria-hidden="true" />
                      </button>
                    )}
                    {photoIndex < photos.length - 1 && (
                      <button
                        type="button"
                        className="ld-gallery-arrow next"
                        onClick={() => setPhotoIndex((i) => Math.min(photos.length - 1, i + 1))}
                        aria-label="Next photo"
                      >
                        <ChevronRight size={20} aria-hidden="true" />
                      </button>
                    )}
                    <div className="ld-gallery-dots" role="group" aria-label="Choose photo">
                      {photos.map((p, i) => (
                        <button
                          key={i}
                          type="button"
                          className={`ld-gallery-dot${i === photoIndex ? " active" : ""}`}
                          onClick={() => setPhotoIndex(i)}
                          aria-label={`Photo ${i + 1}`}
                          aria-current={i === photoIndex ? "true" : undefined}
                        />
                      ))}
                    </div>
                  </>
                )}
                <span className="ld-photo-counter" data-testid="product-photo-counter">{photoIndex + 1}/{photos.length}</span>
              </div>
            ) : (
              <div className="ld-no-media">
                <span className="ld-no-media-emoji" aria-hidden="true">{emoji}</span>
                <span>No media available</span>
              </div>
            )}
            <div className="ld-date-badge" data-testid="product-date-badge">
              <CalendarDays size={10} aria-hidden="true" />
              <span>Listed {listingDateLabel(l.created_at)}</span>
            </div>
          </div>
        </section>

        {/* 2. Like / Save */}
        <div className="ld-engagement" data-testid="product-engagement">
          {isMine ? (
            engagement?.likes != null ? (
              <div className="ld-my-counts" data-testid="product-my-counts" aria-label={`${engagement.likes} likes, ${engagement.saves ?? 0} saves`}>
                <span><Heart size={19} fill={BROKA_COLORS.danger} color={BROKA_COLORS.danger} aria-hidden="true" /> {engagement.likes} {engagement.likes === 1 ? "like" : "likes"}</span>
                <span><Bookmark size={19} fill={BROKA_COLORS.gold} color={BROKA_COLORS.gold} aria-hidden="true" /> {engagement.saves ?? 0} {(engagement.saves ?? 0) === 1 ? "save" : "saves"}</span>
              </div>
            ) : null
          ) : (
            <>
              <button
                type="button"
                className={`ld-pill${engagement?.liked ? " liked" : ""}`}
                aria-pressed={Boolean(engagement?.liked)}
                aria-label={engagement?.liked ? "Unlike" : "Like"}
                title={engagement?.liked ? "Unlike" : "Like"}
                onClick={() => void toggleLike()}
                data-testid="product-like"
              >
                <Heart size={18} fill={engagement?.liked ? "currentColor" : "none"} aria-hidden="true" />
                <span>{engagement?.liked ? "Liked" : "Like"}</span>
              </button>
              <button
                type="button"
                className={`ld-pill save${engagement?.saved ? " saved" : ""}`}
                aria-pressed={Boolean(engagement?.saved)}
                aria-label={engagement?.saved ? "Remove from saved" : "Save"}
                title={engagement?.saved ? "Remove from saved" : "Save"}
                onClick={() => void toggleSave()}
                data-testid="product-save"
              >
                <Bookmark size={18} fill={engagement?.saved ? "currentColor" : "none"} aria-hidden="true" />
                <span>{engagement?.saved ? "Saved" : "Save"}</span>
              </button>
            </>
          )}
        </div>

        {/* 3. Info */}
        <section className="ld-info" aria-labelledby="ld-title">
          <div className="ld-title-row">
            <div className="ld-title-block">
              <h1 className="ld-title" id="ld-title" data-testid="product-title">{l.name}</h1>
              <p className="ld-price-main" data-testid="product-price">{priceLabel(formattedPrice(l), l.price_unit)}</p>
            </div>
            <span className="ld-views-pill" data-testid="product-views">
              <Eye size={13} aria-hidden="true" />
              <span>{l.views} views</span>
            </span>
          </div>

          {stock && (
            <div
              className={`ld-stock-panel${stock.low ? " low" : ""}`}
              data-testid="units-left-panel"
              data-stock-tone={stock.low ? "low" : "normal"}
            >
              <div className="ld-stock-top">
                <Package size={16} aria-hidden="true" />
                <strong data-testid="units-left">{stock.label}</strong>
                {stock.low && <span className="ld-selling-fast">Selling fast</span>}
              </div>
              {stock.fraction != null && (
                <div className="ld-stock-bar" role="progressbar" aria-valuenow={Math.round(stock.fraction * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Stock remaining">
                  <span style={{ width: `${stock.fraction * 100}%` }} />
                </div>
              )}
            </div>
          )}

          <div className="ld-chips" data-testid="product-chips">
            <span className="ld-chip blue" data-testid="chip-category">
              <LayoutGrid size={11} aria-hidden="true" /> {l.category}
            </span>
            {LandSize.describe(l.attributes) != null && (
              <span className="ld-chip green">
                <Ruler size={11} aria-hidden="true" /> {LandSize.describe(l.attributes)}
              </span>
            )}
            {l.location_name != null && (
              <span className="ld-chip violet" data-testid="chip-location">
                <MapPin size={11} aria-hidden="true" /> {l.location_name}
              </span>
            )}
            {distanceKm != null && (
              <span className="ld-chip violet" data-testid="chip-distance">
                <Navigation size={11} aria-hidden="true" /> ~{distanceKm.toFixed(1)} km from you (±1km)
              </span>
            )}
          </div>

          {/* Off by default in the app (ProductScreen.reportUnavailableShown = false since 2026-12-14). */}
          {REPORT_UNAVAILABLE_SHOWN && !isMine && !unavailable && !auction && (
            <div className="ld-availability-strip" data-testid="product-availability">
              <ShoppingCart size={18} color="#F59E0B" aria-hidden="true" />
              <div>
                <strong>Sold already?</strong>
                <p>Let other buyers know. The seller is texted and can undo it.</p>
              </div>
              <button type="button" className="ld-outline-btn warn" disabled={reportingSoldOut} onClick={handleReportSoldOut} data-testid="product-report-sold-out">
                Mark as unavailable
              </button>
            </div>
          )}
        </section>

        {/* 4. Details */}
        {rows.length > 0 && (
          <section className="ld-sec" aria-labelledby="ld-details-heading" data-testid="listing-details-card">
            <h2 className="ld-sec-label" id="ld-details-heading">DETAILS</h2>
            <div className="ld-edged ld-details-card">
              {rows.map(([label, value], i) => (
                <div className={`ld-detail-row${i > 0 ? " with-border" : ""}`} key={`${label}-${i}`}>
                  <span className="ld-detail-key">{label}</span>
                  <span className="ld-detail-val">{value}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 5. Deal terms */}
        <section className="ld-sec" aria-labelledby="ld-terms-heading" data-testid="deal-terms">
          <h2 className="ld-sec-label" id="ld-terms-heading">DEAL TERMS</h2>
          <div className="ld-terms-grid">
            {[
              { t: priceTerm, testId: "deal-term-price", Icon: auction ? Gavel : l.price_negotiable ? Handshake : Lock },
              { t: deliveryTerm, testId: "deal-term-delivery", Icon: deliveryTerm.title === "Viewed on site" ? MapPin : deliveryTerm.title === "Seller delivers" ? Truck : deliveryTerm.title === "Pickup only" ? Store : deliveryTerm.title === "Delivery not stated" ? HelpCircle : Truck },
            ].map(({ t, testId, Icon }) => {
              const color = termColors[t.tone] ?? "#8A9BBF";
              const titleColor = t.tone === "muted" ? BROKA_COLORS.textHigh : color === "#3B82F6" ? "#60A5FA" : color;
              return (
                <div
                  key={testId}
                  className="ld-term-tile"
                  data-testid={testId}
                  aria-label={`${t.label}: ${t.title}. ${t.body}`}
                  style={{
                    borderColor: `${color}BF`,
                    background: `linear-gradient(135deg, ${hexToRgba(color, 0.12)}, #0A1220)`,
                    boxShadow: `0 0 14px ${hexToRgba(color, 0.14)}`,
                  }}
                >
                  <div className="ld-term-top">
                    <span className="ld-term-icon" style={{ background: hexToRgba(color, 0.18), borderColor: hexToRgba(color, 0.6), color: titleColor }}>
                      <Icon size={16} aria-hidden="true" />
                    </span>
                    <span className="ld-term-label">{t.label}</span>
                  </div>
                  <strong className="ld-term-title" style={{ color: titleColor }}>{t.title}</strong>
                  <p className="ld-term-body">{t.body}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 6. Escrow explainer video (PAYMENTS_SHOWN=false hides EscrowCallout, not this card). */}
        {!isMine && (
          <section className="ld-sec" aria-label="Escrow explainer">
            <div className="ld-edged ld-escrow-wrap">
              <EscrowExplainerVideo />
            </div>
          </section>
        )}

        {/* 7. Seller + standing */}
        <section className="ld-sec" aria-labelledby="ld-seller-heading" data-testid="seller-section">
          <h2 className="ld-sec-label" id="ld-seller-heading">SELLER</h2>
          <div className="ld-edged ld-seller-card" data-testid="seller-card">
            <button
              type="button"
              className="ld-seller-main-btn"
              onClick={() => {
                if (l.seller_id) router.push(`/users/${encodeURIComponent(l.seller_id)}`);
                else setShowSellerSheet(true);
              }}
              aria-label={`View seller ${names.headline}`}
              data-testid="seller-profile-link"
            >
              <span
                className="ld-seller-avatar"
                style={{ borderColor: verified ? "#A78BFA" : "rgba(139,92,246,0.4)" }}
              >
                {photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photo} alt="" width={52} height={52} />
                ) : (
                  <span aria-hidden="true">{names.headline ? names.headline[0]!.toUpperCase() : "?"}</span>
                )}
              </span>
              <span className="ld-seller-lines">
                <span className="ld-seller-name-line">
                  {names.officialName != null && <Store size={16} color="#A78BFA" aria-hidden="true" />}
                  <strong className="ld-seller-name" data-testid="seller-card-name">{names.headline}</strong>
                  {verified && <BadgeCheck size={18} color="#A78BFA" aria-label="Verified seller" />}
                </span>
                {names.officialName != null && (
                  <span className="ld-seller-official" data-testid="seller-card-official-name">
                    <User size={14} aria-hidden="true" /> {names.officialName}
                  </span>
                )}
                <span className="ld-seller-deals">{deals === 1 ? "1 deal completed" : `${deals} deals completed`}</span>
                <span className={`ld-seller-presence${online ? " online" : ""}`}>
                  <span className="ld-presence-dot" aria-hidden="true" />
                  {lastSeenLabel}
                </span>
              </span>
              <ChevronRight size={20} className="ld-seller-chev" aria-hidden="true" />
            </button>
            {(sellerLocation != null || memberLabel) && (
              <div className="ld-seller-meta-row">
                {sellerLocation != null ? (
                  <span className="ld-seller-meta"><LandmarkPinIcon size={12} color="#60A5FA" aria-hidden="true" /> {sellerLocation}</span>
                ) : <span />}
                {memberLabel && (
                  <span className="ld-seller-meta"><CalendarDays size={12} color="#A78BFA" aria-hidden="true" /> {memberLabel}</span>
                )}
              </div>
            )}
            {phoneRow}
          </div>

          <div className="ld-standing-wrap">
            {!sellerLoaded ? (
              <div className="ld-shimmer" data-testid="standing-shimmer" role="status" aria-label="Loading seller standing" />
            ) : (
              <SellerStandingTiles standing={standing} />
            )}
          </div>
        </section>

        {/* 8. Map preview (only when listing carries lat/lng, as in app) */}
        {hasMapData && (
          <section className="ld-sec" aria-labelledby="ld-location-heading" data-testid="product-map-section">
            <div className="ld-location-head">
              <h2 className="ld-sec-label" id="ld-location-heading">LOCATION</h2>
              <span className="ld-accuracy-badge">±1 km accuracy</span>
            </div>
            <a className="ld-edged ld-map-card" href={mapsUrl} target="_blank" rel="noopener noreferrer">
              <div className="ld-map-stage" aria-hidden="true">
                <svg className="ld-map-svg" viewBox="0 0 360 168" preserveAspectRatio="none">
                  <defs>
                    <pattern id="ld-grid" width="28" height="28" patternUnits="userSpaceOnUse">
                      <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#1E2D47" strokeWidth="0.8" />
                    </pattern>
                  </defs>
                  <rect width="360" height="168" fill="#0A0820" />
                  <rect width="360" height="168" fill="url(#ld-grid)" />
                  <path d="M 36 92 L 325 75" stroke="#2A1F5A" strokeWidth="5" strokeLinecap="round" />
                  <path d="M 180 0 L 180 168" stroke="#2A1F5A" strokeWidth="5" strokeLinecap="round" />
                </svg>
                <div className="ld-map-pin ld-map-pin-seller">
                  <span className="ld-pin-dot"><Store size={16} /></span>
                  <span className="ld-pin-tag">Seller</span>
                </div>
                {viewerCoords?.lat != null && (
                  <>
                    <div className="ld-map-pin ld-map-pin-buyer">
                      <span className="ld-pin-dot"><User size={13} /></span>
                      <span className="ld-pin-tag">You</span>
                    </div>
                    <svg className="ld-map-dash" viewBox="0 0 360 168" preserveAspectRatio="none">
                      <line x1="79" y1="121" x2="180" y2="59" stroke="rgba(56,189,248,0.65)" strokeWidth="1.8" strokeDasharray="7 5" />
                    </svg>
                  </>
                )}
                <span className="ld-view-route-badge"><MapIcon size={10} /> View Route</span>
              </div>
              <div className="ld-map-footer">
                <MapPin size={14} color="#A78BFA" aria-hidden="true" />
                <div className="ld-map-footer-text">
                  <strong>{l.location_name != null ? `Seller in ${l.location_name}` : "Seller location available"}</strong>
                  <span>{fare == null ? "Approximate location · ±1 km radius" : `±1 km · ~KES ${fare} by matatu, one way`}</span>
                </div>
                {distanceKm != null && <span className="ld-map-dist">~{distanceKm.toFixed(1)} km</span>}
                <ChevronRight size={16} color="#8A9BBF" aria-hidden="true" />
              </div>
            </a>
          </section>
        )}

        {/* 9. About this listing (Zeno Insight card intentionally omitted) */}
        <section className="ld-sec" aria-labelledby="ld-about-heading" data-testid="about-section">
          <h2 className="ld-sec-label" id="ld-about-heading">ABOUT THIS LISTING</h2>
          <div className="ld-edged ld-about-card">
            <p className={l.description && l.description.trim() ? "has-desc" : "no-desc"} data-testid="product-description">
              {l.description && l.description.trim()
                ? l.description.trim()
                : "The seller hasn't written a description. Ask the seller what to check when you start the conversation."}
            </p>
          </div>
        </section>

        {/* 10. Report a problem */}
        {!isMine && (
          <div className="ld-report-wrap">
            <button type="button" className="ld-report-link" onClick={handleReport} data-testid="product-report">
              <Flag size={16} aria-hidden="true" />
              <span>Report a problem</span>
            </button>
          </div>
        )}
      </div>

      {/* Bottom CTA / state bars */}
      {isMine ? (
        reportedSoldOut ? (
          <div className="ld-bottom-state" data-testid="product-reported-sold-out">
            <Package size={22} color="#F59E0B" aria-hidden="true" />
            <p>A buyer marked this unavailable, so buyers can&apos;t see it. Still have it?</p>
            <button type="button" className="ld-primary-btn ld-btn-sm" disabled={reportingSoldOut} onClick={() => void revokeSoldOut()} data-testid="product-still-available">
              Still available
            </button>
          </div>
        ) : null
      ) : unavailable ? (
        <div className="ld-bottom-state unavailable" data-testid="product-unavailable">
          {removed ? <ShoppingCart size={22} color="#F59E0B" aria-hidden="true" /> : <Package size={22} color="#F59E0B" aria-hidden="true" />}
          <div>
            <strong>{removed ? "Removed by the seller" : reportedSoldOut ? "Marked unavailable" : "Sold out"}</strong>
            <p>
              {removed
                ? "This listing is no longer on BROKA."
                : reportedSoldOut
                  ? "A buyer said it's no longer available. The seller has been texted - it comes back if they say it's still for sale."
                  : "Every unit is sold. It comes back if a sale falls through."}
            </p>
          </div>
        </div>
      ) : (
        <div className={`ld-cta-bar${sellsFromStore(l) ? " store-layout" : ""}`} data-testid="product-cta-bar">
          <div className="ld-cta-inner">
            <div className="ld-cta-price">
              <strong>{formattedPrice(l)}</strong>
              <span>{auction ? "Auction · Pay with escrow" : `${l.price_negotiable ? "Negotiable" : "Fixed price"} · Pay with escrow`}</span>
            </div>
            <div className="ld-cta-actions">
              {sellsFromStore(l) && (
                <a className="ld-visit-store-btn" href={storeHref} data-testid="product-visit-store">
                  <Store size={19} aria-hidden="true" />
                  <span>Visit Store</span>
                </a>
              )}
              <button
                type="button"
                className="ld-cta-btn"
                onClick={handleCta}
                data-testid="product-cta"
                data-autofocus={undefined}
              >
                {ctaLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {snack && (
        <div className="ld-snackbar" role="status" aria-live="polite" data-testid="product-snackbar">
          {snack}
        </div>
      )}

      {authReason && (
        <AuthPromptModal reason={authReason} onClose={() => setAuthReason(null)} onContinue={continueAfterAuth} />
      )}
      {showReport && user && (
        <ReportProblemModal listing={l} onClose={() => setShowReport(false)} />
      )}
      {showNegotiation && user && (
        <NegotiationSheet
          listing={l}
          user={user}
          sellerInfo={sellerInfo}
          onClose={() => setShowNegotiation(false)}
          onRequireAuth={() => {
            setShowNegotiation(false);
            pendingAction.current = "chat";
            setAuthReason("to start negotiating");
          }}
        />
      )}
      {confirmSoldOut && (
        <ModalShell titleId="ld-soldout-title" onClose={() => setConfirmSoldOut(false)} testId="sold-out-confirm-modal">
          <div className="ld-modal-body">
            <h2 id="ld-soldout-title">Mark as unavailable?</h2>
            <p className="ld-modal-copy">
              Only if the seller told you it&apos;s sold or gone. It will be hidden from buyers, and the seller gets a text so they can undo it if it&apos;s still for sale.
            </p>
            <div className="ld-modal-actions">
              <button type="button" className="ld-outline-btn" onClick={() => setConfirmSoldOut(false)}>Cancel</button>
              <button type="button" className="ld-primary-btn" onClick={() => void markSoldOutConfirmed()} data-testid="confirm-mark-unavailable">Mark unavailable</button>
            </div>
          </div>
        </ModalShell>
      )}
      {showSellerSheet && (
        <ModalShell titleId="ld-seller-sheet-title" onClose={() => setShowSellerSheet(false)} testId="seller-profile-sheet">
          <div className="ld-modal-body">
            <h2 id="ld-seller-sheet-title">Seller</h2>
            <div className="ld-edged ld-seller-card">
              <div className="ld-seller-top-static">
                <span className="ld-seller-avatar">{photo ? (// eslint-disable-next-line @next/next/no-img-element
 <img src={photo} alt="" width={52} height={52} />) : <span>{names.headline[0]?.toUpperCase()}</span>}</span>
                <div>
                  <strong className="ld-seller-name">{names.headline}</strong>
                  {names.officialName && <p className="ld-modal-sub">{names.officialName}</p>}
                  <p className="ld-modal-sub">{deals} {deals === 1 ? "deal completed" : "deals completed"} · {lastSeenLabel}</p>
                </div>
              </div>
              {sellerLocation && <p className="ld-modal-sub">Location: {sellerLocation}</p>}
              {memberLabel && <p className="ld-modal-sub">{memberLabel}</p>}
              {phoneRow}
            </div>
            <SellerStandingTiles standing={standing} />
          </div>
        </ModalShell>
      )}
    </div>
  );
}
