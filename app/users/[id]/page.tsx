import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { ACCESS_COOKIE, apiBaseUrl, resolveAvatarUrl } from "@/lib/auth/session";
import { readSessionUserFromAccessToken } from "@/lib/auth/page-user";
import { pageMetadata } from "@/lib/seo";
import { LISTING_ID_RE } from "@/lib/listing-detail/load";
import { PROFILE_LISTING_LIMIT, REVIEW_PAGE_SIZE, parseReviewSummary, parseSellerReviews } from "@/lib/user-profile/logic";
import type { DetailListing } from "@/lib/listing-detail/types";
import { UserProfileView } from "@/components/profile/UserProfileView";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
};

async function publicGet(path: string): Promise<{ ok: boolean; data: unknown }> {
  try {
    const res = await fetch(`${apiBaseUrl()}${path}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return { ok: false, data: null };
    return { ok: true, data: await res.json() };
  } catch {
    return { ok: false, data: null };
  }
}

function normalizeListings(data: unknown): DetailListing[] {
  const rows = Array.isArray(data) ? data : (data as { items?: unknown } | null)?.items;
  if (!Array.isArray(rows)) return [];
  return rows.filter(
    (r): r is DetailListing =>
      Boolean(r) && typeof r === "object" && typeof (r as { id?: unknown }).id === "string",
  ).slice(0, PROFILE_LISTING_LIMIT);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const safeId = encodeURIComponent(id);
  return pageMetadata({
    title: "Seller profile — BROKA",
    description: "View a seller's standing, buyer reviews and active listings on BROKA.",
    path: `/users/${safeId}`,
    noIndex: true,
  });
}

export default async function UserProfilePage({ params }: Props) {
  const { id } = await params;
  if (!LISTING_ID_RE.test(id)) notFound();

  const encoded = encodeURIComponent(id);
  const cookieStore = await cookies();
  const [sessionUser, listingsRes, summaryRes, reviewsRes] = await Promise.all([
    readSessionUserFromAccessToken(cookieStore.get(ACCESS_COOKIE)?.value),
    publicGet(`/listings/?seller_id=${encoded}&limit=${PROFILE_LISTING_LIMIT}&lean=true`),
    publicGet(`/reviews/summary/${encoded}`),
    publicGet(`/reviews/seller/${encoded}?limit=${REVIEW_PAGE_SIZE}&offset=0`),
  ]);

  const initialListings = listingsRes.ok ? normalizeListings(listingsRes.data) : [];
  const initialSummary = summaryRes.ok ? parseReviewSummary(summaryRes.data) : null;
  const initialReviews = reviewsRes.ok ? parseSellerReviews(reviewsRes.data) : [];
  const initialReviewsFailed = !summaryRes.ok || !reviewsRes.ok;

  const first = initialListings[0];
  const fallbackName = first?.seller_name?.trim() || "BROKA user";
  const fallbackAvatar = resolveAvatarUrl(first?.seller_profile_photo || first?.seller_avatar_url || null);

  return (
    <div className="ld-page up-page">
      <UserProfileView
        userId={id}
        initialListings={initialListings}
        initialListingsFailed={!listingsRes.ok}
        initialSummary={initialSummary}
        initialReviews={initialReviews}
        initialReviewsFailed={initialReviewsFailed}
        fallbackName={fallbackName}
        fallbackAvatar={fallbackAvatar}
        initialSessionUser={sessionUser}
      />
    </div>
  );
}
