// The shapes the BROKA API returns, as far as the website reads them.
// Mirrors backend/api/domains/{listings,stores} in the main
// repository (`_listing_dict`, `_store_dict`). Only public
// fields are listed: the website is read-only and never sees private ones.

/** One stored image in three sizes (URLs, or paths on the API). */
export interface ImageSizes {
  id: string;
  thumb: string;
  medium: string;
  large: string;
  /** Set on a listing's cover: "showcase" or "photo". */
  kind?: string | null;
}

export interface Listing {
  id: string;
  name: string;
  description: string | null;
  category: string;
  condition: string | null;
  attributes: Record<string, unknown> | null;
  price: number;
  /** What one unit of `price` is ("bag"); null when it is for the whole item. */
  price_unit: string | null;
  quantity: number | null;
  price_negotiable: boolean;
  delivery_available: boolean | null;
  delivery_note: string | null;
  location_name: string | null;
  location_county: string | null;
  location_subcounty: string | null;
  listing_type: string;
  status: string;
  views: number;
  photos: ImageSizes[];
  cover: ImageSizes | null;
  /** Legacy base64 photos, comma-separated, for listings not converted yet. */
  verified_photos: string | null;
  showcase_image_url: string | null;
  is_featured: boolean;
  created_at: string | null;
  seller_name: string | null;
  seller_verified: boolean;
  seller_rating: number | null;
  seller_completed_deals: number;
  /** Public small seller-profile thumbnail URL from the listing-card API. */
  seller_avatar_url?: string | null;
  /** Legacy public seller selfie field for rows not converted to media assets. */
  seller_profile_photo?: string | null;
  /** Buyer-facing snapshot from the public listing-detail response. */
  seller_standing?: {
    overall_rating?: number | null;
    dcr?: number | null;
    dcr_provisional?: boolean;
    median_response_minutes?: number | null;
    completed_deals?: number;
    as_of?: string | null;
  } | null;
  seller_dcr?: number | null;
  seller_dcr_provisional?: boolean;
  seller_response_minutes?: number | null;
  seller_standing_as_of?: string | null;
  seller_avg_deal_time_minutes?: number | null;
  seller_timed_deals?: number;
  store_id: string | null;
  store_name: string | null;
  store_slug: string | null;
  /** Composite shop score out of 10: this listing's store, or the seller's sole shop. */
  store_rating?: number | null;
  /** Composite seller score out of 10 (the card's fallback for personal listings). */
  seller_overall_rating?: number | null;
  seller_review_count?: number;
  store_review_count?: number;
}

export interface StoreOwner {
  name?: string | null;
  verified: boolean;
  rating: number | null;
  completed_deals: number;
  member_since: string | null;
  online?: boolean;
  last_active?: string | null;
}

export interface Store {
  id: string;
  name: string;
  slug: string;
  /** The store's public link, e.g. https://broka.co.ke/store/clanix. */
  url: string;
  category: string | null;
  categories?: string[];
  description: string | null;
  country: string;
  county: string | null;
  subcounty: string | null;
  location_description: string | null;
  /** Present only once the store has proven the address. */
  business_email: string | null;
  business_email_verified: boolean;
  logo: ImageSizes | null;
  cover: ImageSizes | null;
  photo_images: ImageSizes[];
  /** Legacy: an image URL, or base64 for a store not converted yet. */
  logo_url: string | null;
  photos: string[];
  owner: StoreOwner | null;
  is_active: boolean;
  listing_count: number;
  created_at: string | null;
  store_type?: "physical" | "virtual" | null;
  service_areas?: string[];
  rating?: number | null;
  review_count?: number;
  distance_km?: number | null;
  distance_label?: string | null;
  distance_approximate?: boolean;
  approx_lat?: number | null;
  approx_lng?: number | null;
  has_location?: boolean;
}

export interface StoreCategory {
  name: string;
  count: number;
}

export type SortKey = "featured" | "newest" | "price_low" | "price_high";
