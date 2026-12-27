import Link from "next/link";
import { Download, Smartphone } from "lucide-react";

/**
 * Promotes what only the BROKA Android app has today - the Seller Dashboard,
 * the online store dashboard and voice/video calling - with a preview of the
 * real screen. Shown after posting a listing, after opening a store, on the
 * store hub, inside messaging, on /download and on /app-preview.
 *
 * The app is not on the Play Store: the CTA points at /download, which
 * explains the direct install step by step (including Android's generic
 * "install anyway" warning).
 */

export type AppPromoFeature = "seller-dashboard" | "store-dashboard" | "calls";

type PromoCopy = {
  title: string;
  body: string;
  image: string;
  alt: string;
  bullets: string[];
  downloadLabel: string;
};

export const APP_PROMOS: Record<AppPromoFeature, PromoCopy> = {
  "seller-dashboard": {
    title: "Download the app to get access to your Seller Dashboard",
    body: "See who is viewing your listings, follow every deal from enquiry to payout, watch your revenue and get Zeno's pricing tips.",
    image: "/assets/app-previews/seller-dashboard.webp",
    alt: "The BROKA Seller Dashboard: products, views, deals, completion rate and a weekly revenue chart",
    bullets: ["Views, deals done and completion rate", "Revenue week by week", "Deal pipeline and Zeno's pricing tips"],
    downloadLabel: "Get the app",
  },
  "store-dashboard": {
    title: "Download the app to get access to your store dashboard",
    body: "See your store's visitors and orders, reply to customers, plan campaigns with Zeno and watch what is selling — all in one place.",
    image: "/assets/app-previews/store-dashboard.webp",
    alt: "The BROKA My Store dashboard: open status, weekly visitors, orders needing a reply and performance",
    bullets: ["Visitors, orders and top products", "Customer replies and order requests", "Marketing studio with Zeno"],
    downloadLabel: "Get the app",
  },
  calls: {
    title: "Call buyers and sellers in the BROKA app",
    body: "Voice and video calls inside your chat - without sharing your phone number. Missed calls and your call history stay in the app too.",
    image: "/assets/app-previews/app-chat-call.webp",
    alt: "A BROKA chat with voice and video call buttons and a completed call in the conversation",
    bullets: ["Voice and video calls inside chat", "Your phone number stays private", "Call history and missed calls"],
    downloadLabel: "Get the app",
  },
};

export function AppPromo({
  feature,
  compact = false,
  className = "",
  title,
  body,
  showPreviewLink = true,
}: {
  feature: AppPromoFeature;
  /** A slim inline strip for inside a conversation: no screenshot, one line of copy. */
  compact?: boolean;
  className?: string;
  title?: string;
  body?: string;
  showPreviewLink?: boolean;
}) {
  const promo = APP_PROMOS[feature];
  return (
    <aside
      className={`app-promo app-promo-${feature}${compact ? " app-promo-compact" : ""}${className ? ` ${className}` : ""}`}
      data-testid={`app-promo-${feature}`}
    >
      {!compact && (
        <div className="app-promo-shot" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={promo.image} alt="" width={84} height={182} loading="lazy" decoding="async" />
        </div>
      )}
      <div className="app-promo-copy">
        {!compact && (
          <p className="app-promo-eyebrow">
            <Smartphone size={12} aria-hidden="true" /> In the BROKA app
          </p>
        )}
        <p className="app-promo-title">{title ?? promo.title}</p>
        <p className="app-promo-body">{body ?? promo.body}</p>
        <div className="app-promo-actions">
          <Link
            href={`/download?feature=${feature}#${feature}`}
            className="app-promo-cta"
            data-testid={`app-promo-cta-${feature}`}
          >
            <Download size={15} aria-hidden="true" /> {promo.downloadLabel}
          </Link>
          {showPreviewLink && !compact && (
            <Link href={`/app-preview#${feature}`} className="app-promo-link" data-testid={`app-promo-preview-${feature}`}>
              See the preview
            </Link>
          )}
        </div>
      </div>
    </aside>
  );
}
