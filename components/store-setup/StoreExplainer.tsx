"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  ChevronRight,
  Globe,
  LayoutDashboard,
  Link as LinkIcon,
  MessageCircle,
  Monitor,
  PartyPopper,
  ShoppingBasket,
  Smartphone,
  Store as StoreIcon,
} from "lucide-react";
import { launchOfferFromJson, type LaunchOffer } from "@/lib/sell/listing-fee";
import { storeFetch } from "@/lib/store-setup/api";
import { markExplainerSeen } from "@/lib/store-setup/entry";
import { storeOfferShouldShow } from "@/lib/store-setup/logic";
import { LaunchOfferBanner } from "./LaunchOfferViews";

const PREVIEW_VIEWS = [
  {
    id: "home",
    label: "Storefront",
    detail: "One link to share",
    pitch: "Give shoppers one polished link to explore your store, so they can see what you sell before messaging you.",
    src: "/assets/storefront-preview/storefront-mobile.png",
    alt: "Mobile capture of the real BROKA storefront home route for the sample Nia Home store, with Messages visible in the bottom navigation.",
    icon: <StoreIcon size={16} aria-hidden="true" />,
  },
  {
    id: "shop",
    label: "Product range",
    detail: "Every item together",
    pitch: "Bring your products together in one catalogue, making it easier for shoppers to compare and find a favourite.",
    src: "/assets/storefront-preview/storefront-shop-mobile.png",
    alt: "Mobile capture of the real BROKA storefront catalogue route for sample store Nia Home with eight listings and Messages visible in the bottom navigation.",
    icon: <ShoppingBasket size={16} aria-hidden="true" />,
  },
  {
    id: "about",
    label: "Store details",
    detail: "Build buyer confidence",
    pitch: "Share your story and useful details up front, so buyers know who they are reaching out to.",
    src: "/assets/storefront-preview/storefront-about-mobile.png",
    alt: "Mobile capture of the real BROKA storefront details route for the sample Nia Home store, with Messages visible in the bottom navigation.",
    icon: <BadgeCheck size={16} aria-hidden="true" />,
  },
  {
    id: "messages",
    label: "Messages",
    detail: "Turn questions into chats",
    pitch: "Let shoppers ask about the product they are viewing and keep the conversation close to the purchase.",
    src: "/assets/storefront-preview/storefront-messages-mobile.png",
    alt: "Mobile capture of BROKA's actual Messages route for sample store Nia Home, showing a sample product conversation in the real buyer chat interface.",
    icon: <MessageCircle size={16} aria-hidden="true" />,
  },
  {
    id: "dashboard",
    label: "Store dashboard",
    detail: "Know what to do next",
    pitch: "See visitors, shares and live products, then spot orders waiting for a reply—all in one place.",
    src: "/assets/app-previews/store-dashboard.webp",
    alt: "The BROKA My Store dashboard showing open status, 412 weekly visitors, 38 shares and orders needing a reply.",
    icon: <LayoutDashboard size={16} aria-hidden="true" />,
  },
] as const;

const REASONS = [
  {
    title: "One link for your whole range",
    body: "Bring your products together in one shop page instead of sending a different listing link for every item.",
    color: "violet",
    icon: <ShoppingBasket size={20} aria-hidden="true" />,
  },
  {
    title: "Your business, clearly presented",
    body: "Add your store name, logo, photos and details so buyers can quickly understand what you sell.",
    color: "cyan",
    icon: <StoreIcon size={20} aria-hidden="true" />,
  },
  {
    title: "Easy to share wherever you sell",
    body: "Post your store link on WhatsApp, Instagram, SMS or anywhere customers already find you.",
    color: "pink",
    icon: <LinkIcon size={20} aria-hidden="true" />,
  },
  {
    title: "Made to browse in a browser",
    body: "Buyers can explore your products and store details on the web before they message you.",
    color: "blue",
    icon: <Globe size={20} aria-hidden="true" />,
  },
];

const STEPS = [
  ["Choose your store name", "Add the details buyers need to know about your business."],
  ["Bring in your products", "Add photos, descriptions and prices to your shop."],
  ["Share your store link", "Post it on WhatsApp, Instagram or wherever customers find you."],
];

export function StoreExplainer() {
  const router = useRouter();
  const [offer, setOffer] = useState<LaunchOffer | null>(null);
  const [activeView, setActiveView] = useState(0);

  useEffect(() => {
    markExplainerSeen();
    void (async () => {
      try {
        const res = await storeFetch<{ store_free?: unknown }>("pricing/launch-offers");
        setOffer(launchOfferFromJson(res.store_free));
      } catch {
        // Show clean non-offer state if the live offer can't be read.
      }
    })();
  }, []);

  const free = storeOfferShouldShow(offer);
  const selectedView = PREVIEW_VIEWS[activeView]!;

  return (
    <div className="ss-explainer" data-testid="store-explainer">
      <main className="ss-ex-scroll">
        <div className="ss-ex-intro">
          <header className="ss-ex-hero-card">
            <div className="ss-explainer-eyebrow">YOUR BROKA STORE</div>
            {free && (
              <div className="ss-ex-pill">
                <PartyPopper size={14} aria-hidden="true" />
                <span>FREE TO START</span>
              </div>
            )}
            <h1 className="ss-ex-headline">
              Your shop,
              <br />
              <span className="ss-ex-gradient-text">all together.</span>
              <br />
              One link to share.
            </h1>
            <p className="ss-ex-body">
              Give your products one home on the web. Buyers can browse your range, learn about your store and message you—then you can share the same link wherever you meet customers.
            </p>
            <div className="ss-link-pill" aria-label="Your store address will look like broka.co.ke/store/yourname">
              <LinkIcon size={16} aria-hidden="true" className="ss-link-icon" />
              <span className="ss-link-prefix">broka.co.ke/store/</span>
              <span className="ss-link-tail">yourname</span>
              <ChevronRight size={15} aria-hidden="true" className="ss-link-chevron" />
            </div>
            <div className="ss-ex-trio" aria-label="A shareable store link, your full product range and a way for buyers to message you">
              <span><ShoppingBasket size={14} aria-hidden="true" /> Full range</span>
              <span><Smartphone size={14} aria-hidden="true" /> Any screen</span>
              <span><MessageCircle size={14} aria-hidden="true" /> Messages</span>
            </div>
          </header>

          <section className="ss-storefront-preview" aria-labelledby="ss-storefront-preview-title" data-testid="storefront-preview">
            <div className="ss-preview-heading-row">
              <div>
                <p className="ss-preview-eyebrow"><span className="ss-preview-live-dot" /> BROKA WEB + APP PREVIEW</p>
                <h2 id="ss-storefront-preview-title">Take a look around.</h2>
                <p className="ss-preview-body">See the shop as buyers do, then peek at the app dashboard that helps you run it.</p>
              </div>
              <div className="ss-preview-screen-count" aria-live="polite"><span>0{activeView + 1}</span><i />05</div>
            </div>

            <div className="ss-preview-stage" data-testid="storefront-preview-stage">
              <div className="ss-preview-browser" aria-label="Desktop storefront home page capture">
                <div className="ss-preview-browser-bar" aria-hidden="true">
                  <span className="ss-browser-dots"><i /><i /><i /></span>
                  <span className="ss-browser-address"><Globe size={11} /> broka.co.ke/store/nia-home</span>
                  <Monitor size={13} className="ss-browser-monitor" />
                </div>
                <Image
                  className="ss-preview-desktop-image"
                  src="/assets/storefront-preview/storefront-desktop-nia-home.png"
                  alt="Desktop screenshot of the real BROKA storefront home page for sample shop Nia Home."
                  width={1440}
                  height={1000}
                  sizes="(max-width: 720px) 92vw, 660px"
                />
              </div>
              <div role="tabpanel" id="ss-preview-selected-screen" aria-labelledby={`ss-preview-tab-${selectedView.id}`} className="ss-preview-phone" aria-label={`${selectedView.detail} on a mobile phone`}>
                <div className="ss-preview-phone-screen">
                  <Image
                    key={selectedView.id}
                    className="ss-preview-phone-image"
                    src={selectedView.src}
                    alt={selectedView.alt}
                    width={390}
                    height={844}
                    sizes="(max-width: 600px) 55vw, 260px"
                    data-testid="storefront-preview-phone-screen"
                  />
                </div>
              </div>
              {selectedView.id !== "messages" && selectedView.id !== "dashboard" && (
                <div className="ss-preview-message-badge">
                  <span className="ss-preview-message-icon"><MessageCircle size={17} aria-hidden="true" /></span>
                  <span><strong>Messages</strong><small>In the mobile navigation</small></span>
                </div>
              )}
              <div className="ss-preview-desktop-badge"><Monitor size={14} aria-hidden="true" /> Desktop + mobile</div>
            </div>

            <div className="ss-preview-tabs" role="tablist" aria-label="Sample storefront screens">
              {PREVIEW_VIEWS.map((view, index) => (
                <button
                  key={view.id}
                  type="button"
                  role="tab"
                  id={`ss-preview-tab-${view.id}`}
                  aria-selected={activeView === index}
                  aria-controls="ss-preview-selected-screen"
                  className={`ss-preview-tab${activeView === index ? " is-active" : ""}`}
                  onClick={() => setActiveView(index)}
                >
                  <span className="ss-preview-tab-icon">{view.icon}</span>
                  <span><strong>{view.label}</strong><small>{view.detail}</small></span>
                  <ChevronRight size={15} aria-hidden="true" className="ss-preview-tab-chevron" />
                </button>
              ))}
            </div>
            <div className="ss-preview-benefit" aria-live="polite" data-testid="storefront-preview-benefit">
              <span className="ss-preview-benefit-icon"><BadgeCheck size={16} aria-hidden="true" /></span>
              <div>
                <p className="ss-preview-benefit-label">WHY IT HELPS</p>
                <p className="ss-preview-benefit-text">{selectedView.pitch}</p>
              </div>
            </div>
            <p className="ss-preview-caption">Sample screens, not live seller data. The storefront and chat show Nia Home; the dashboard is a separate BROKA app preview.</p>
          </section>
        </div>

        {free && (
          <div className="ss-ex-offer-rail">
            <LaunchOfferBanner offer={offer} />
          </div>
        )}

        <section className="ss-ex-benefits" aria-labelledby="ss-ex-benefits-title">
          <div className="ss-ex-section-intro">
            <p className="ss-preview-eyebrow">SMALL BUSINESS, BIGGER FRONT DOOR</p>
            <h2 id="ss-ex-benefits-title">More than another listing.</h2>
            <p>A simple storefront can make the next step clearer for you and the people shopping from you.</p>
          </div>
          <div className="ss-ex-reason-grid">
            {REASONS.map((reason, index) => (
              <article key={reason.title} className={`ss-ex-reason ss-ex-reason-${reason.color}`}>
                <span className="ss-reason-icon">{reason.icon}</span>
                <span className="ss-ex-reason-index">0{index + 1}</span>
                <h3>{reason.title}</h3>
                <p>{reason.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="ss-ex-steps-section" aria-labelledby="ss-ex-steps-title">
          <div className="ss-ex-section-intro">
            <p className="ss-preview-eyebrow">FROM SETUP TO SHARE</p>
            <h2 id="ss-ex-steps-title">It starts with three steps.</h2>
          </div>
          <div className="ss-ex-steps-card">
            {STEPS.map(([title, body], index) => (
              <div key={title} className="ss-step-row">
                <span className="ss-num-badge">{index + 1}</span>
                <div><h3>{title}</h3><p>{body}</p></div>
                {index < STEPS.length - 1 && <ArrowRight size={17} className="ss-step-arrow" aria-hidden="true" />}
              </div>
            ))}
          </div>
        </section>

        <aside className="ss-ex-trust-note" data-testid="store-explainer-payments-note">
          <BadgeCheck size={23} aria-hidden="true" />
          <div>
            <h2>Your BROKA record stays the same.</h2>
            <p>Your rating, completion rate and ranking work as they do now. Buyers pay you directly; BROKA doesn&apos;t hold payments for now. A store changes how buyers find you, not how you get paid.</p>
          </div>
        </aside>
        <p className="ss-ex-footer-note">You can change the name, photos and details afterwards; your link stays the same.</p>
      </main>

      <div className="ss-ex-cta-wrap">
        <button type="button" className="ss-cta ss-cta-standalone" data-testid="store-explainer-cta" onClick={() => router.push("/store-setup")}>
          <StoreIcon size={21} aria-hidden="true" />
          <span>{free ? "Create my free store" : "Create my store"}</span>
          <ArrowRight size={20} aria-hidden="true" />
        </button>
        <p className="ss-ex-cta-note" data-testid="store-explainer-cta-note">{free ? "Free to start · takes a few minutes" : "Takes a few minutes"}</p>
      </div>
    </div>
  );
}
