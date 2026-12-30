import type { Metadata } from "next";
import { LaunchOffers } from "@/components/launch-offers/LaunchOffers";
import { BrowseView, parseBrowseCategory, parseBrowseCondition, parseBrowsePrice, parseBrowseSort } from "@/components/marketplace/BrowseView";
import { LISTINGS_PAGE_SIZE, listListings } from "@/lib/api/listings";
import { orFallback } from "@/lib/api/client";
import { categoryPageContent } from "@/lib/category-pages";
import { firstParam, parsePage, type SearchParams } from "@/lib/params";
import { hasSearchParams, pageMetadata } from "@/lib/seo";

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const sp = await searchParams;
  const category = parseBrowseCategory(firstParam(sp.category));
  const content = category ? categoryPageContent(category) : null;
  return pageMetadata({
    title: content ? `${content.category} listings in Kenya` : "Browse the marketplace",
    description: content?.description ?? "Discover marketplace listings and stores, and compare useful seller context on BROKA.",
    path: "/browse",
    noIndex: hasSearchParams(sp),
  });
}

export default async function BrowsePage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const q = firstParam(sp.q);
  const category = parseBrowseCategory(firstParam(sp.category));
  const sort = parseBrowseSort(firstParam(sp.sort));
  const condition = parseBrowseCondition(firstParam(sp.condition));
  const minPrice = parseBrowsePrice(firstParam(sp.min_price));
  const maxPrice = parseBrowsePrice(firstParam(sp.max_price));
  // `location` is the API's parameter, and it is what the app sends.
  // `county` is what this page sent before it matched the app: the API has no
  // such parameter, so the old links are folded into the working one.
  const location = firstParam(sp.location) ?? firstParam(sp.county);
  const page = parsePage(sp.page);
  // 20 to a page, like the app (`listings_repository.dart`).
  const response = await orFallback(() => listListings({ search: q, category: category ?? undefined, sort, condition, minPrice, maxPrice, location, limit: LISTINGS_PAGE_SIZE, offset: (page - 1) * LISTINGS_PAGE_SIZE }), { items: [], total: 0 });
  return <><LaunchOffers /><BrowseView q={q} category={category ?? undefined} sort={sort} condition={condition} minPrice={minPrice} maxPrice={maxPrice} location={location} page={page} result={response.data} failed={response.failed} /></>;
}
