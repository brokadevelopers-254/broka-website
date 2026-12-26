import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { ACCESS_COOKIE } from "@/lib/auth/session";
import { readSessionUserFromAccessToken } from "@/lib/auth/page-user";
import type { Listing } from "@/lib/api/types";
import { coverImage, galleryImages } from "@/lib/api/images";
import { clip, formatUnitPrice } from "@/lib/format";
import { SITE_URL } from "@/lib/site";
import { pageMetadata } from "@/lib/seo";
import { JsonLd } from "@/components/ui/JsonLd";
import { ListingDetailView } from "@/components/listing-detail/ListingDetailView";
import type { ListingDetailUser } from "@/lib/listing-detail/types";
import { loadListing } from "@/lib/listing-detail/load";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ chat?: string; report?: string; lat?: string; lng?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const l = await loadListing(id);
  if (!l) {
    return pageMetadata({
      title: "BROKA marketplace listing not found",
      description: "This BROKA listing is unavailable or may have been removed.",
      path: `/listings/${encodeURIComponent(id)}`,
      noIndex: true,
    });
  }
  const images = galleryImages(l as unknown as Listing);
  const description = clip(
    `${l.name} — ${formatUnitPrice(l.price, l.price_unit)}${l.store_name ? ` from ${l.store_name}` : ""}. ${l.description ?? ""}`,
  );
  return pageMetadata({
    title: `${l.name} — ${l.category} in Kenya`,
    description,
    path: `/listings/${l.id}`,
    image: coverImage(l as unknown as Listing)?.large ?? images[0]?.large,
  });
}

export default async function ListingPage({ params, searchParams }: Props) {
  const { id } = await params;
  const query = await searchParams;
  const l = await loadListing(id);
  if (!l) notFound();

  const store = await cookies();
  const sessionUser = await readSessionUserFromAccessToken(store.get(ACCESS_COOKIE)?.value);
  const user: ListingDetailUser | null = sessionUser
    ? {
        id: sessionUser.id,
        name: sessionUser.nickname || sessionUser.name || "Buyer",
        nickname: sessionUser.nickname,
        business_name: sessionUser.business_name ?? null,
      }
    : null;

  const lat = query.lat != null && query.lat.trim() !== "" ? Number(query.lat) : null;
  const lng = query.lng != null && query.lng.trim() !== "" ? Number(query.lng) : null;

  const images = galleryImages(l as unknown as Listing);
  const jsonImages = images.map((i) => i.large).filter((u) => /^https?:/.test(u));

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Product",
          name: l.name,
          description: l.description ?? undefined,
          category: l.category,
          image: jsonImages.length ? jsonImages : undefined,
          offers: {
            "@type": "Offer",
            url: `${SITE_URL}/listings/${l.id}`,
            priceCurrency: "KES",
            price: l.price,
            itemCondition:
              l.condition?.toLowerCase() === "new"
                ? "https://schema.org/NewCondition"
                : l.condition?.toLowerCase() === "used"
                  ? "https://schema.org/UsedCondition"
                  : undefined,
            availability: l.status === "active" ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
            seller: l.store_name ? { "@type": "Organization", name: l.store_name } : undefined,
          },
        }}
      />
      <div className="ld-page">
        <ListingDetailView
          initialListing={l}
          user={user}
          autoChat={query.chat === "1"}
          autoReport={query.report === "1"}
          initialLat={lat != null && Number.isFinite(lat) ? lat : null}
          initialLng={lng != null && Number.isFinite(lng) ? lng : null}
        />
      </div>
    </>
  );
}
