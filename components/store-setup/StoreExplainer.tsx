"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  Globe,
  LayoutGrid,
  Link as LinkIcon,
  PartyPopper,
  ShoppingBasket,
  Store as StoreIcon,
} from "lucide-react";
import { launchOfferFromJson, type LaunchOffer } from "@/lib/sell/listing-fee";
import { storeFetch } from "@/lib/store-setup/api";
import { markExplainerSeen } from "@/lib/store-setup/entry";
import { storeOfferShouldShow } from "@/lib/store-setup/logic";
import { LaunchOfferBanner } from "./LaunchOfferViews";

const REASONS = [
  { title: "Buyers see the rest", body: "A buyer who came for a charger also sees your cables, phones and cases.", color: "#8B5CF6", icon: <ShoppingBasket size={20} aria-hidden="true" /> },
  { title: "Run it from one place", body: "Prices, photos and stock for every item in one view, not one listing at a time.", color: "#22D3EE", icon: <LayoutGrid size={20} aria-hidden="true" /> },
  { title: "Look like a business", body: "Your name, your items, your layout. Not one more classified ad.", color: "#F472B6", icon: <StoreIcon size={20} aria-hidden="true" /> },
  { title: "Open it anywhere", body: "Your link opens in any browser, so buyers can look without installing the app.", color: "#3B82F6", icon: <Globe size={20} aria-hidden="true" /> },
];

const STEPS = [
  ["Name your store", "Pick a name. That becomes your link."],
  ["Add the details", "What you sell, where you are, your photos."],
  ["Share your link", "Post it on WhatsApp, Instagram or the sign outside the shop."],
];

export function StoreExplainer() {
  const router = useRouter();
  const [offer, setOffer] = useState<LaunchOffer | null>(null);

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
  const emojis = ["📱", "🎧", "👟", "👗", "⌚", "🔌"];
  const scatterPos = [
    { left: "16%", top: "14%", rot: -7 },
    { left: "56%", top: "8%", rot: 6 },
    { left: "92%", top: "42%", rot: -5 },
    { left: "38%", top: "52%", rot: 8 },
    { left: "18%", top: "88%", rot: 4 },
    { left: "68%", top: "92%", rot: -8 },
  ];

  return (
    <div className="ss-explainer" data-testid="store-explainer">
      <div className="ss-explainer-eyebrow" style={{ padding: "8px 20px 0" }}>YOUR ONLINE STORE</div>
      <div className="ss-ex-scroll">
        <div className="ss-ex-hero-card">
          {free && (
            <div className="ss-ex-pill">
              <PartyPopper size={14} aria-hidden="true" />
              <span>FREE TO START</span>
            </div>
          )}
          <h1 className="ss-ex-headline">
            Your whole shop,
            <br />
            <span className="ss-ex-gradient-text">behind one link.</span>
          </h1>
          <p className="ss-ex-body">Stop posting one item at a time. Give every buyer one place to see everything you sell.</p>
          <div className="ss-link-pill" aria-label="Your store address will look like broka.co.ke/store/yourname">
            <LinkIcon size={15} color="#A78BFA" aria-hidden="true" style={{ flexShrink: 0 }} />
            <span className="ss-link-prefix">broka.co.ke/store/</span>
            <span className="ss-link-tail">yourname</span>
          </div>
        </div>

        {free && (
          <div style={{ marginTop: 14 }}>
            <LaunchOfferBanner offer={offer} />
          </div>
        )}

        <div className="ss-ex-card" style={{ marginTop: 26 }}>
          <h2 className="ss-ex-card-title">One link instead of twenty</h2>
          <p className="ss-ex-card-body">Every item you post is its own island. A store puts them all behind one address you can share anywhere.</p>
          <div className="ss-onelink-visual">
            <div className="ss-scatter-box" aria-hidden="true">
              {emojis.map((e, i) => (
                <span key={i} className="ss-scatter-tile" style={{ left: scatterPos[i]!.left, top: scatterPos[i]!.top, transform: `translate(-50%, -50%) rotate(${scatterPos[i]!.rot}deg)` }}>{e}</span>
              ))}
            </div>
            <div style={{ display: "flex", justifyContent: "center", color: "#A78BFA" }} aria-hidden="true"><ArrowRight size={22} /></div>
            <div className="ss-mini-shop" aria-hidden="true">
              <div className="ss-mini-shop-head"><StoreIcon size={15} /><span className="ss-mini-shop-bar" /></div>
              <div className="ss-mini-grid">
                {["📱", "🎧", "⌚", "👟", "👗", "🔌"].map((e, i) => <span key={i} className="ss-mini-cell">{e}</span>)}
              </div>
            </div>
          </div>
          <div className="ss-onelink-captions">
            <div>
              <div className="ss-caption-strong">Today</div>
              <div className="ss-caption-sub">One link per item</div>
            </div>
            <div>
              <div style={{ fontWeight: 700, color: "#C4B5FD" }}>With a store</div>
              <div className="ss-caption-sub">One link for it all</div>
            </div>
          </div>
        </div>

        <h2 className="ss-ex-section-title">What you get</h2>
        <div className="ss-ex-card" style={{ padding: "8px 18px" }}>
          {REASONS.map((r) => (
            <div key={r.title} className="ss-reason-row">
              <span className="ss-reason-icon" style={{ background: r.color }}>{r.icon}</span>
              <div style={{ flex: 1 }}>
                <div className="ss-reason-title">{r.title}</div>
                <div className="ss-reason-body">{r.body}</div>
              </div>
            </div>
          ))}
        </div>

        <h2 className="ss-ex-section-title">Ready in a few minutes</h2>
        <div className="ss-ex-card">
          {STEPS.map(([title, body], i) => (
            <div key={title} className="ss-step-row">
              <span className="ss-num-badge">{i + 1}</span>
              <div>
                <div className="ss-reason-title">{title}</div>
                <div className="ss-reason-body">{body}</div>
              </div>
            </div>
          ))}
        </div>

        <div style={{ height: 20 }} />
        <div className="ss-offer-banner" style={{ background: "rgba(139,92,246,0.09)", borderColor: "rgba(139,92,246,0.35)" }} data-testid="store-explainer-payments-note">
          <BadgeCheck size={22} color="#A78BFA" aria-hidden="true" style={{ flexShrink: 0 }} />
          <div>
            <div style={{ fontSize: 14, fontWeight: 800, color: "#E3D9F7" }}>Your record stays the same</div>
            <p style={{ fontSize: 12.5, lineHeight: 1.45, color: "#A5B4D4", margin: "4px 0 0" }}>
              Your rating, completion rate and ranking work exactly as they do now. Buyers pay you directly, as for any listing, and BROKA doesn&apos;t hold payments for now. A store changes how buyers find you, not how you get paid.
            </p>
          </div>
        </div>

        <p style={{ textAlign: "center", fontSize: 12, color: "#96A6C8", margin: "18px 0 6px" }}>
          You can change the name, photos and details afterwards; your link stays the same.
        </p>
      </div>

      <div className="ss-ex-cta-wrap">
        <button type="button" className="ss-cta ss-cta-standalone" style={{ minHeight: 56, borderRadius: 18, fontSize: 16 }} data-testid="store-explainer-cta" onClick={() => router.push("/store-setup")}>
          <StoreIcon size={21} aria-hidden="true" />
          <span style={{ flex: 1, textAlign: "left", marginLeft: 4 }}>Set up my store</span>
          <ArrowRight size={20} aria-hidden="true" />
        </button>
        <p className="ss-ex-cta-note" data-testid="store-explainer-cta-note">{free ? "Free to start · takes a few minutes" : "Takes a few minutes"}</p>
      </div>
    </div>
  );
}
