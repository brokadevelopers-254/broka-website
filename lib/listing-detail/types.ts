// Types for the listing detail screen ported from
// flutter_app/lib/screens/product_screen.dart.

export interface ListingPhotoSizes {
  id?: string;
  thumb?: string;
  medium?: string;
  large?: string;
  kind?: string | null;
}

export interface SellerStandingJson {
  overall_rating?: number | null;
  dcr?: number | null;
  dcr_provisional?: boolean;
  median_response_minutes?: number | null;
  completed_deals?: number;
}

export interface DetailListing {
  id: string;
  name: string;
  category: string;
  price: number;
  description: string | null;
  condition: string | null;
  attributes: Record<string, unknown> | null;
  price_unit: string | null;
  quantity: number | null;
  units_left?: number | null;
  price_negotiable: boolean;
  delivery_available: boolean | null;
  delivery_note: string | null;
  location_name: string | null;
  location_county?: string | null;
  location_subcounty?: string | null;
  listing_type: string;
  status: string;
  views: number;
  sold_out?: boolean;
  reported_sold_out?: boolean;
  sold_out_reported_at?: string | null;
  photos?: ListingPhotoSizes[] | null;
  cover?: ListingPhotoSizes | null;
  verified_photos: string | null;
  showcase_image_url?: string | null;
  seller_id: string | null;
  seller_name: string | null;
  seller_verified: boolean;
  seller_completed_deals: number | null;
  seller_profile_photo?: string | null;
  seller_avatar_url?: string | null;
  seller_standing?: SellerStandingJson | null;
  seller_dcr?: number | null;
  seller_dcr_provisional?: boolean;
  seller_response_minutes?: number | null;
  seller_avg_deal_time_minutes?: number | null;
  seller_timed_deals?: number | null;
  seller_phone?: string | null;
  seller_lat?: number | null;
  seller_lng?: number | null;
  created_at: string | null;
  store_id: string | null;
  store_name: string | null;
  store_slug: string | null;
  store_rating?: number | null;
  seller_overall_rating?: number | null;
  [key: string]: unknown;
}

export interface SellerProfile {
  id?: string;
  name?: string | null;
  nickname?: string | null;
  business_display_name?: string | null;
  account_type?: string | null;
  distance_km?: number | null;
  dispute_rate_pct?: number | null;
  escrow_success_rate_pct?: number | null;
  business_name?: string | null;
  business_location?: string | null;
  location_name?: string | null;
  lat?: number | null;
  lng?: number | null;
  completed_deals?: number | null;
  phone?: string | null;
  is_verified?: boolean;
  profile_photo?: string | null;
  is_online?: boolean;
  last_seen_label?: string | null;
  created_at?: string | null;
  seller_standing?: SellerStandingJson | null;
  avg_deal_time_minutes?: number | null;
  timed_deals?: number | null;
  [key: string]: unknown;
}

export interface EngagementState {
  liked: boolean;
  saved: boolean;
  likes: number | null;
  saves: number | null;
}

export interface ListingDetailUser {
  id: string;
  name: string;
  nickname: string | null;
  business_name: string | null;
}

export interface NegotiationMessageItem {
  id: string;
  role: string;
  content: string;
  viaAi: boolean;
  createdAt: string | null;
}
