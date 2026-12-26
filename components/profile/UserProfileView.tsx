"use client";

// Standalone user profile page, ported from Flutter's UserProfileScreen
// (flutter_app/lib/screens/user_profile_screen.dart):
// - Identity (nickname/name, official & business name, avatar/initials, verified
//   badge, server presence label, business location, distance when shared,
//   member-since, phone), never invented "85% response" or "5.0/10" numbers.
// - Four SellerStandingTiles, track record (deals done, listings, disputed %;
//   escrow success omitted while PAYMENTS_SHOWN is false), buyer reviews
//   (1-5 scale summary + distribution + cards + Write a review by eligibility),
//   and the seller's active listings grid.
import {
  BadgeCheck,
  Briefcase,
  CalendarDays,
  ChevronLeft,
  Copy,
  Info,
  LayoutGrid,
  MapPin,
  Phone,
  ShoppingBag,
  Star,
  Store,
  AlertTriangle,
  CloudOff,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSessionUser } from "@/lib/auth/use-session-user";
import type { SessionUser } from "@/lib/auth/shared";
import { categoryVisual } from "@/lib/categories";
import { ListingApiError } from "@/lib/listing-detail/client";
import {
  dialablePhone,
  formattedPrice,
  formatPhoneDisplay,
  standingFromListing,
  standingFromProfile,
} from "@/lib/listing-detail/logic";
import type { DetailListing, SellerProfile } from "@/lib/listing-detail/types";
import { SellerStandingTiles } from "@/components/listing-detail/SellerStandingTiles";
import { profileFetch } from "@/lib/user-profile/client";
import {
  PROFILE_LISTING_LIMIT,
  REVIEW_PAGE_SIZE,
  parseReviewSummary,
  parseReviewableDeals,
  parseSellerReviews,
  profileBusinessName,
  profileDisplayName,
  profileInitials,
  profileIsSeller,
  profileOfficialName,
  memberSinceLabel,
  reviewCountLabel,
  reviewDateLabel,
  type ReviewSummary,
  type SellerReviewItem,
  type ReviewableItem,
} from "@/lib/user-profile/logic";
import { ReviewModal } from "./ReviewModal";

function StarsVisual({ value, label, size = 14 }: { value: number; label: string; size?: number }) {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100));
  const row = (filled: boolean) => (
    <span className="up-stars-row" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <Star key={i} size={size} fill={filled ? "#F59E0B" : "none"} color={filled ? "#F59E0B" : "#6b7a9e"} strokeWidth={1.8} />
      ))}
    </span>
  );
  return (
    <span className="up-stars-visual" role="img" aria-label={label} style={{ width: size * 5 + 8 }}>
      {row(false)}
      <span className="up-stars-fill" style={{ width: `${pct}%` }} aria-hidden="true">
        {row(true)}
      </span>
    </span>
  );
}

function listingThumb(l: DetailListing): string | null {
  const t = l.cover?.thumb || l.cover?.medium || l.photos?.[0]?.thumb || l.photos?.[0]?.medium;
  if (t) return t;
  const raw = (l.verified_photos ?? "").split(",").map((s) => s.trim()).find(Boolean);
  if (raw && !raw.startsWith("data:")) return raw;
  return null;
}

export function UserProfileView({
  userId,
  initialListings,
  initialListingsFailed,
  initialSummary,
  initialReviews,
  initialReviewsFailed,
  fallbackName,
  fallbackAvatar,
  initialSessionUser,
}: {
  userId: string;
  initialListings: DetailListing[];
  initialListingsFailed: boolean;
  initialSummary: ReviewSummary | null;
  initialReviews: SellerReviewItem[];
  initialReviewsFailed: boolean;
  fallbackName: string;
  fallbackAvatar: string | null;
  initialSessionUser: SessionUser | null;
}) {
  const router = useRouter();
  const session = useSessionUser(initialSessionUser);
  const viewer = session.user;
  const isSelf = Boolean(viewer && viewer.id === userId);

  const [profile, setProfile] = useState<SellerProfile | null>(null);
  const [profileFailed, setProfileFailed] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [listings, setListings] = useState<DetailListing[]>(initialListings);
  const [listingsFailed, setListingsFailed] = useState(initialListingsFailed);
  const [loadingListings, setLoadingListings] = useState(false);
  const [viewerCoords, setViewerCoords] = useState<{ lat: number; lng: number } | null>(null);

  const [summary, setSummary] = useState<ReviewSummary | null>(initialSummary);
  const [reviews, setReviews] = useState<SellerReviewItem[]>(initialReviews);
  const [reviewsFailed, setReviewsFailed] = useState(initialReviewsFailed);
  const [reviewsErrorText, setReviewsErrorText] = useState("Couldn't load reviews. Check your connection.");
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(
    Boolean(initialSummary && initialSummary.count > initialReviews.length && !initialReviewsFailed),
  );

  const [reviewable, setReviewable] = useState<ReviewableItem[] | null>(null);
  const [eligibilityFailed, setEligibilityFailed] = useState(false);
  const [reviewDeals, setReviewDeals] = useState<ReviewableItem[] | null>(null);
  const [snack, setSnack] = useState<string | null>(null);

  const showSnack = useCallback((text: string) => {
    setSnack(text);
    setTimeout(() => setSnack((cur) => (cur === text ? null : cur)), 3000);
  }, []);

  // Optional coordinates: only when permission was already granted (never prompt unprompted).
  useEffect(() => {
    if (!viewer || typeof navigator === "undefined" || !navigator.geolocation) return;
    let cancelled = false;
    async function init() {
      try {
        const perm = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
        if (perm && perm.state !== "granted") return;
      } catch {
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
  }, [viewer]);

  const loadProfile = useCallback(async () => {
    if (!viewer) return;
    const qs = viewerCoords
      ? `?lat=${encodeURIComponent(String(viewerCoords.lat))}&lng=${encodeURIComponent(String(viewerCoords.lng))}`
      : "";
    try {
      const p = await profileFetch<SellerProfile>(`users/${encodeURIComponent(userId)}${qs}`);
      setProfileFailed(false);
      if (p && typeof p.id === "string" && p.id) {
        setProfile(p);
      } else {
        setNotFound(true);
      }
    } catch (err) {
      if (err instanceof ListingApiError && err.status === 404) {
        setNotFound(true);
      } else {
        setProfileFailed(true);
      }
    }
  }, [userId, viewer, viewerCoords]);

  const loadListings = useCallback(async () => {
    setLoadingListings(true);
    try {
      const res = await fetch(`/api/listing/listings-by-seller/${encodeURIComponent(userId)}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed");
      const data = (await res.json()) as { items?: DetailListing[] } | DetailListing[];
      const next = Array.isArray(data) ? data : Array.isArray(data.items) ? data.items : [];
      setListings(next);
      setListingsFailed(false);
    } catch {
      setListingsFailed(true);
    } finally {
      setLoadingListings(false);
    }
  }, [userId]);

  const loadReviews = useCallback(async (afterPost = false) => {
    setLoadingReviews(true);
    setReviewsFailed(false);
    const [summaryRes, listRes] = await Promise.all([
      profileFetch<unknown>(`reviews/summary/${encodeURIComponent(userId)}`).then(
        (d) => ({ ok: true as const, data: parseReviewSummary(d) }),
        () => ({ ok: false as const }),
      ),
      profileFetch<unknown>(`reviews/seller/${encodeURIComponent(userId)}?limit=${REVIEW_PAGE_SIZE}&offset=0`).then(
        (d) => ({ ok: true as const, data: parseSellerReviews(d) }),
        () => ({ ok: false as const }),
      ),
    ]);
    if (summaryRes.ok) setSummary(summaryRes.data);
    else setSummary(null);
    if (listRes.ok) setReviews(listRes.data);
    else setReviews([]);

    const failed = !summaryRes.ok || !listRes.ok;
    setReviewsFailed(failed);
    setReviewsErrorText(
      afterPost && !failed
        ? ""
        : afterPost
          ? "Review posted, but the latest reviews could not be loaded. Please retry."
          : "Couldn't load reviews. Check your connection.",
    );
    if (!failed && summaryRes.ok) {
      setHasMore(summaryRes.data.count > listRes.data.length);
    }
    setLoadingReviews(false);
  }, [userId]);

  const loadMoreReviews = useCallback(async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const data = await profileFetch<unknown>(
        `reviews/seller/${encodeURIComponent(userId)}?limit=${REVIEW_PAGE_SIZE}&offset=${reviews.length}`,
      );
      const page = parseSellerReviews(data);
      setReviews((prev) => {
        const ids = new Set(prev.map((r) => r.id));
        return [...prev, ...page.filter((r) => !ids.has(r.id))];
      });
      setHasMore(page.length >= REVIEW_PAGE_SIZE && (!summary || summary.count > reviews.length + page.length));
      setReviewsFailed(false);
    } catch {
      setReviewsFailed(true);
      setReviewsErrorText("Couldn't load more reviews. Check your connection.");
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, reviews.length, summary, userId]);

  const loadEligibility = useCallback(async () => {
    if (!viewer || isSelf) {
      setReviewable(null);
      setEligibilityFailed(false);
      return;
    }
    try {
      const data = await profileFetch<unknown>(`reviews/my-deals?seller_id=${encodeURIComponent(userId)}`);
      setReviewable(parseReviewableDeals(data));
      setEligibilityFailed(false);
    } catch {
      setReviewable(null);
      setEligibilityFailed(true);
    }
  }, [isSelf, userId, viewer]);

  useEffect(() => {
    if (!session.ready || !viewer) return;
    void loadProfile();
  }, [loadProfile, session.ready, viewer]);

  useEffect(() => {
    if (!session.ready) return;
    void loadEligibility();
  }, [loadEligibility, session.ready]);

  // Presence refresh every 30s for the profile's online / last-seen line.
  useEffect(() => {
    if (!viewer || notFound) return;
    let cancelled = false;
    const t = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const p = await profileFetch<{ is_online?: boolean; last_seen_label?: string | null }>(
          `presence/${encodeURIComponent(userId)}`,
        );
        if (!cancelled && p) {
          setProfile((prev) =>
            prev
              ? { ...prev, is_online: p.is_online === true, last_seen_label: p.last_seen_label ?? prev.last_seen_label }
              : prev,
          );
        }
      } catch {
        // Keep last known presence on a transient failure.
      }
    }, 30_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [notFound, userId, viewer]);

  const firstListing = listings[0] ?? null;
  const displayName = profile ? profileDisplayName(profile) : fallbackName || profileDisplayName(null);
  const officialName = profileOfficialName(profile);
  const businessName =
    profileBusinessName(profile) ||
    (!profile && firstListing?.store_name && firstListing.store_name !== displayName ? firstListing.store_name : null);
  const avatar = profile?.profile_photo || fallbackAvatar || null;
  const completedDeals =
    profile?.completed_deals ?? firstListing?.seller_completed_deals ?? 0;
  const verified = profile?.is_verified ?? firstListing?.seller_verified ?? false;
  const isSeller = profileIsSeller(profile, completedDeals, listings.length);
  const online = profile?.is_online === true;
  const presence = profile ? (online ? "Online now" : profile.last_seen_label) : null;
  const location = profile?.business_location?.trim() || null;
  const distance = !isSelf && profile?.distance_km != null ? profile.distance_km : null;
  const since = memberSinceLabel(profile?.created_at);
  const phone = (profile?.phone ?? "").trim() || null;
  const initials = profileInitials(displayName);

  const standing = useMemo(() => {
    if (profile) {
      return standingFromProfile({
        ...profile,
        seller_standing: profile.seller_standing ?? firstListing?.seller_standing ?? null,
        avg_deal_time_minutes:
          profile.avg_deal_time_minutes ?? firstListing?.seller_avg_deal_time_minutes ?? null,
        timed_deals: profile.timed_deals ?? firstListing?.seller_timed_deals ?? 0,
      });
    }
    return firstListing ? standingFromListing(firstListing) : standingFromProfile({});
  }, [firstListing, profile]);

  const toReview = useMemo(
    () => (reviewable ?? []).filter((d) => !d.alreadyReviewed),
    [reviewable],
  );

  const listingsFact = loadingListings
    ? "…"
    : listingsFailed
      ? "—"
      : listings.length >= PROFILE_LISTING_LIMIT
        ? `${PROFILE_LISTING_LIMIT}+`
        : `${listings.length}`;
  const disputes = profile?.dispute_rate_pct;
  const nextSignIn = `/account?next=${encodeURIComponent(`/users/${encodeURIComponent(userId)}`)}`;

  async function copyPhone() {
    if (!phone) return;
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

  function scrollToListings() {
    const el = document.getElementById("up-listings-section");
    if (!el) return;
    const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }

  if (notFound) {
    return (
      <div className="up-shell">
        <ProfileHeader isSelf={false} onBack={() => (window.history.length > 2 ? router.back() : router.push("/browse"))} />
        <div className="up-state-card" data-testid="profile-not-found">
          <AlertTriangle size={32} aria-hidden="true" />
          <p>This profile isn&apos;t available.</p>
          <Link href="/browse" className="ld-outline-btn" style={{ textDecoration: "none" }}>
            Browse marketplace
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="up-shell" data-testid="user-profile-screen" data-user-id={userId}>
      <ProfileHeader isSelf={isSelf} onBack={() => (window.history.length > 2 ? router.back() : router.push("/browse"))} />

      <div className="up-main">
        {/* Identity */}
        <section className="ld-edged up-identity-card" aria-label="Profile summary" data-testid="profile-identity">
          <div className="up-identity-top">
            <div className="up-avatar-ring">
              <span className="up-avatar-inner">
                {avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatar} alt="" width={72} height={72} />
                ) : (
                  <span className="up-initials">{initials}</span>
                )}
              </span>
              {verified && (
                <span className="up-verified-badge" title="Verified on BROKA">
                  <BadgeCheck size={20} aria-label="Verified seller" />
                </span>
              )}
            </div>
            <div className="up-identity-lines">
              <h1 className="up-display-name" data-testid="profile-display-name">{displayName}</h1>
              {officialName && (
                <p className="up-sub-line" data-testid="profile-official-name">
                  <Briefcase size={12} aria-hidden="true" /> {officialName}
                </p>
              )}
              {businessName && (
                <p className="up-sub-line" data-testid="profile-business-name">
                  <Store size={12} aria-hidden="true" /> {businessName}
                </p>
              )}
              {presence && (
                <p className={`up-presence ${online ? "online" : ""}`} data-testid="profile-presence">
                  <span className="up-presence-dot" aria-hidden="true" />
                  {presence}
                </p>
              )}
            </div>
          </div>

          {(verified || location || distance != null || since) && (
            <div className="ld-chips up-chips">
              {verified && <span className="ld-chip green"><BadgeCheck size={12} aria-hidden="true" /> Verified</span>}
              {location && <span className="ld-chip blue"><MapPin size={12} aria-hidden="true" /> {location}</span>}
              {distance != null && (
                <span className="ld-chip blue" data-testid="profile-distance">~{distance.toFixed(1)} km away</span>
              )}
              {since && (
                <span className="up-chip-gold">
                  <CalendarDays size={12} aria-hidden="true" /> Member since {since}
                </span>
              )}
            </div>
          )}

          {phone && (
            <div className="up-phone-row" data-testid="profile-phone">
              <Phone size={15} aria-hidden="true" />
              <a href={`tel:${dialablePhone(phone)}`}>{formatPhoneDisplay(phone)}</a>
              <button type="button" onClick={() => void copyPhone()} aria-label="Copy phone number" data-testid="profile-phone-copy">
                <Copy size={14} aria-hidden="true" />
              </button>
            </div>
          )}

          {!isSelf && listings.length > 0 && (
            listings.length === 1 ? (
              <Link
                href={`/listings/${encodeURIComponent(listings[0]!.id)}`}
                className="up-primary-cta"
                style={{ textDecoration: "none" }}
                data-testid="profile-listings-button"
              >
                <Store size={18} aria-hidden="true" /> View listing
              </Link>
            ) : (
              <button type="button" className="up-primary-cta" onClick={scrollToListings} data-testid="profile-listings-button">
                <Store size={18} aria-hidden="true" /> See {listings.length} listings
              </button>
            )
          )}

          {session.ready && !viewer && (
            <div className="up-signin-note" data-testid="profile-signin-banner">
              <p>Sign in to see this seller&apos;s phone number, activity and distance.</p>
              <Link href={nextSignIn} className="up-signin-link">Sign in</Link>
            </div>
          )}
          {viewer && profileFailed && (
            <p className="up-inline-note" role="status">
              Some profile details couldn&apos;t refresh just now.{" "}
              <button type="button" onClick={() => void loadProfile()} className="up-text-btn">Retry</button>
            </p>
          )}
        </section>

        {/* Standing */}
        {isSeller && (
          <section className="up-section" aria-labelledby="up-standing-label" data-testid="profile-standing-section">
            <h2 className="ld-sec-label" id="up-standing-label">
              {isSelf ? "YOUR STANDING, AS BUYERS SEE IT" : "SELLER STANDING"}
            </h2>
            <div style={{ marginTop: 10 }}>
              <SellerStandingTiles standing={standing} />
            </div>
          </section>
        )}

        {/* Track record */}
        {isSeller && (
          <section className="up-section" aria-labelledby="up-track-label">
            <h2 className="ld-sec-label" id="up-track-label">TRACK RECORD</h2>
            <div className="ld-edged up-track-card" data-testid="profile-track-record">
              <div className="up-fact">
                <strong className="up-fact-green" data-testid="fact-deals">{completedDeals}</strong>
                <span>Deals done</span>
              </div>
              <div className="up-vdiv" aria-hidden="true" />
              <div className="up-fact">
                <strong className="up-fact-blue" data-testid="fact-listings">{listingsFact}</strong>
                <span>Listings</span>
              </div>
              <div className="up-vdiv" aria-hidden="true" />
              <div className="up-fact">
                <strong className="up-fact-cyan" data-testid="fact-disputes">
                  {disputes == null ? "—" : `${Math.round(disputes)}%`}
                </strong>
                <span>Disputed</span>
              </div>
            </div>
          </section>
        )}

        {/* Reviews */}
        {isSeller && (
          <section className="up-section" aria-labelledby="up-reviews-label" data-testid="profile-reviews-section">
            <div className="up-sec-head">
              <h2 className="ld-sec-label" id="up-reviews-label">REVIEWS</h2>
              {viewer && !isSelf && toReview.length > 0 && (
                <button type="button" className="up-write-review-btn" onClick={() => setReviewDeals(toReview)} data-testid="write-review">
                  <Star size={13} aria-hidden="true" /> Write a review
                </button>
              )}
            </div>

            {loadingReviews ? (
              <div className="up-skel-card" aria-busy="true"><span className="ld-sr-only">Loading reviews…</span></div>
            ) : summary == null && reviewsFailed ? (
              <div className="ld-edged up-review-error" data-testid="reviews-error">
                <CloudOff size={22} aria-hidden="true" />
                <span>{reviewsErrorText}</span>
                <button type="button" onClick={() => void loadReviews()} data-testid="reviews-retry">Retry</button>
              </div>
            ) : summary == null || summary.count === 0 ? (
              <div className="ld-edged up-review-empty" data-testid="reviews-empty">
                <Star size={30} aria-hidden="true" color="#F59E0B" />
                <strong>No reviews yet</strong>
                <p>
                  {isSelf
                    ? "Buyers can review you once you have answered them in a chat, or had a deal."
                    : `Buyers ${displayName} has answered in a chat can review them.`}
                </p>
              </div>
            ) : (
              <>
                <div className="ld-edged up-review-summary" data-testid="reviews-summary">
                  <div className="up-summary-left">
                    <div className="up-avg-row">
                      <strong>{(summary.average ?? 0).toFixed(1)}</strong>
                      <span>/ 5</span>
                    </div>
                    <StarsVisual
                      value={summary.average ?? 0}
                      size={14}
                      label={`Buyer rating ${(summary.average ?? 0).toFixed(1)} out of 5`}
                    />
                    <small>{reviewCountLabel(summary.count)}</small>
                  </div>
                  <div className="up-dist-bars">
                    {[5, 4, 3, 2, 1].map((star) => {
                      const count = summary.distribution[star] ?? 0;
                      const pct = summary.count ? Math.round((count / summary.count) * 100) : 0;
                      return (
                        <div key={star} className="up-dist-row">
                          <span className="up-dist-star">{star}</span>
                          <Star size={10} fill="#F59E0B" color="#F59E0B" aria-hidden="true" />
                          <span className="up-dist-track" aria-hidden="true">
                            <span
                              className="up-dist-fill"
                              style={{
                                width: `${pct}%`,
                                background: star >= 4 ? "#10B981" : star === 3 ? "#F59E0B" : "#EF4444",
                              }}
                            />
                          </span>
                          <span className="up-dist-count">{count}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {reviewsFailed && (
                  <div className="up-inline-note up-reviews-inline-error" role="status" data-testid="reviews-inline-error">
                    <AlertTriangle size={14} aria-hidden="true" />
                    <span>{reviewsErrorText}</span>
                    <button type="button" onClick={() => void loadReviews()} className="up-text-btn" data-testid="reviews-retry">
                      Retry
                    </button>
                  </div>
                )}

                {!reviewsFailed && reviews.length > 0 && (
                  <div className="up-review-list" data-testid="reviews-list">
                    {reviews.map((r) => {
                      const when = reviewDateLabel(r.createdAt);
                      return (
                        <article key={r.id} className="up-review-card" data-testid="review-card">
                          <div className="up-review-head">
                            <span className="up-review-avatar" aria-hidden="true">
                              {Array.from(r.reviewerName)[0]?.toUpperCase() ?? "B"}
                            </span>
                            <div className="up-review-who">
                              <strong>{r.reviewerName}</strong>
                              {when && <small>{when}</small>}
                            </div>
                            <StarsVisual value={r.rating} size={13} label={`${r.rating} out of 5 stars`} />
                          </div>
                          {r.comment && <p className="up-review-comment">{r.comment}</p>}
                        </article>
                      );
                    })}
                  </div>
                )}

                {!reviewsFailed && hasMore && summary.count > reviews.length && (
                  <button
                    type="button"
                    className="ld-outline-btn up-load-more"
                    disabled={loadingMore}
                    onClick={() => void loadMoreReviews()}
                    data-testid="reviews-load-more"
                  >
                    {loadingMore ? "Loading…" : "Show more reviews"}
                  </button>
                )}
              </>
            )}

            {eligibilityFailed && viewer && !isSelf && (
              <p className="up-eligibility-note" data-testid="review-eligibility">
                <Info size={13} aria-hidden="true" />
                <span>Couldn&apos;t check whether you can review {displayName}. Try again in a moment.</span>
              </p>
            )}
            {viewer && !isSelf && reviewable && toReview.length === 0 && !eligibilityFailed && (
              <p className="up-eligibility-note" data-testid="review-eligibility">
                <Info size={13} aria-hidden="true" />
                <span>
                  {reviewable.length > 0
                    ? reviewable.every((d) => d.status === "conversation")
                      ? `You've reviewed ${displayName}.`
                      : `You've reviewed your deals with ${displayName}.`
                    : `You can review ${displayName} once you've talked in a chat and they've answered you.`}
                </span>
              </p>
            )}
          </section>
        )}

        {/* Listings */}
        {isSeller && (
          <section className="up-section" id="up-listings-section" aria-labelledby="up-listings-label" data-testid="profile-listings-section">
            <h2 className="ld-sec-label" id="up-listings-label">
              {isSelf ? "YOUR LISTINGS" : "LISTINGS"}
            </h2>
            {listingsFailed ? (
              <div className="ld-edged up-listings-empty" role="status" data-testid="profile-listings-error">
                <CloudOff size={20} aria-hidden="true" />
                <span>Couldn&apos;t load listings just now.</span>
                <button type="button" onClick={() => void loadListings()} className="up-text-btn">Retry</button>
              </div>
            ) : listings.length === 0 ? (
              <div className="ld-edged up-listings-empty" data-testid="profile-listings-empty">
                <Store size={22} aria-hidden="true" />
                <span>No active listings</span>
              </div>
            ) : (
              <div className="up-listings-grid" data-testid="profile-listings-grid">
                {listings.map((item) => {
                  const thumb = listingThumb(item);
                  const emoji = categoryVisual(item.category).emoji;
                  return (
                    <Link
                      key={item.id}
                      href={`/listings/${encodeURIComponent(item.id)}`}
                      className="up-listing-card"
                      data-testid="profile-listing-card"
                    >
                      <span className="up-listing-thumb">
                        {thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={thumb} alt="" loading="lazy" decoding="async" />
                        ) : (
                          <span aria-hidden="true">{emoji}</span>
                        )}
                      </span>
                      <span className="up-listing-info">
                        <strong>{item.name}</strong>
                        <span className="up-listing-price">{formattedPrice(item)}</span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {reviewDeals && reviewDeals.length > 0 && (
        <ReviewModal
          sellerName={displayName}
          pendingDeals={reviewDeals}
          onClose={() => setReviewDeals(null)}
          onSubmitted={async () => {
            await Promise.all([loadReviews(true), loadEligibility(), loadProfile()]);
          }}
        />
      )}

      {snack && (
        <div className="ld-snackbar" role="status" aria-live="polite" data-testid="profile-snackbar">
          {snack}
        </div>
      )}
    </div>
  );
}

function ProfileHeader({ isSelf, onBack }: { isSelf: boolean; onBack: () => void }) {
  return (
    <header className="up-header">
      <button type="button" className="up-back-btn" onClick={onBack} aria-label="Back" data-testid="profile-back">
        <ChevronLeft size={21} aria-hidden="true" />
      </button>
      <span className="up-header-badge" aria-hidden="true">
        <LayoutGrid size={17} />
      </span>
      <h1 className="up-header-title">Profile</h1>
      {isSelf && (
        <Link href="/account" className="up-dashboard-btn" data-testid="profile-dashboard">
          Dashboard
        </Link>
      )}
      {!isSelf && (
        <Link href="/browse" className="up-browse-btn" aria-label="Browse marketplace">
          <ShoppingBag size={17} aria-hidden="true" />
        </Link>
      )}
    </header>
  );
}
