import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Check,
  Download,
  Handshake,
  LayoutDashboard,
  Lock,
  MessageCircle,
  PhoneCall,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  Wifi,
} from "lucide-react";
import { PageHero } from "@/components/sections/PageHero";
import { APP_DOWNLOAD_URL, CONTACT, mailto } from "@/lib/site";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Download the BROKA Android app",
  description:
    "Get the BROKA Android app: your Seller Dashboard, your online store dashboard and voice and video calling inside chat. Step-by-step install guide for installing directly from broka.co.ke.",
  path: "/download",
});

const APP_ONLY = [
  {
    id: "seller-dashboard",
    icon: LayoutDashboard,
    kicker: "Seller Dashboard",
    title: "Every listing, every deal, one screen.",
    body: "Posting on the website is just the start. In the app, your Seller Dashboard shows who is looking at your listings, how deals are moving and what you have earned — so you know what to do next.",
    image: "/assets/app-previews/seller-dashboard.webp",
    alt: "The BROKA Seller Dashboard showing 24 products, 1,284 total views, 7 deals done and a weekly revenue chart",
    points: [
      "Total views, deals done and completion rate at a glance",
      "Revenue week by week with your best and slowest days",
      "A live deal pipeline and Zeno's pricing tips",
    ],
  },
  {
    id: "store-dashboard",
    icon: Store,
    kicker: "Online store dashboard",
    title: "Run your store from your phone.",
    body: "Your online store works on the web, and the app adds the dashboard behind it: visitors, orders that need a reply, what is selling and campaigns Zeno can draft for you.",
    image: "/assets/app-previews/store-dashboard.webp",
    alt: "The BROKA My Store dashboard showing open status, 412 weekly visitors, 38 shares and orders needing a reply",
    points: [
      "Visitors, shares and live products this week",
      "Orders and customer messages waiting for you",
      "Marketing studio with Zeno and top-product performance",
    ],
  },
  {
    id: "calls",
    icon: PhoneCall,
    kicker: "Calling in chat",
    title: "Talk it through without sharing your number.",
    body: "Chat is on the web. In the app you can also call the buyer or seller — voice or video — right inside the conversation, and keep a record of every call in the chat.",
    image: "/assets/app-previews/app-chat-call.webp",
    alt: "A BROKA chat showing voice and video call buttons and a completed outgoing call in the conversation",
    points: [
      "Voice and video calls inside any conversation",
      "Your phone number stays private",
      "Call history and missed calls stay with the chat",
    ],
  },
];

const STEPS = [
  {
    icon: Download,
    title: "Tap Download for Android",
    body: "The file — broka-android.apk, about 57 MB — downloads straight from broka.co.ke. If Chrome shows “This file may be harmful”, that is Chrome's standard notice for any file that does not come from an app store. Tap Keep or Download anyway.",
  },
  {
    icon: Smartphone,
    title: "Open the downloaded file",
    body: "Tap the download in your notifications, or open Files → Downloads and tap broka-android.apk. If Android asks which app should open it, choose Package installer.",
  },
  {
    icon: Lock,
    title: "Allow installs from this source, just this once",
    body: "Android may say “For your security, your phone is not allowed to install unknown apps from this source.” Tap Settings → Allow from this source, go back, then tap Install. This permission only lets your browser or Files app install this one file — you can switch it off again afterwards.",
    hint: "The wording differs slightly by phone: on some it says “Install unknown apps”, on others “Allow from this source”.",
  },
  {
    icon: AlertTriangle,
    title: "If Play Protect says “Unsafe app blocked”",
    body: "Tap More details, then Install anyway. Google Play Protect only fully recognises apps it has scanned from the Play Store, so it shows this screen for every app installed outside the Play Store — it does not mean BROKA was found harmful. Only continue if you downloaded the file from broka.co.ke.",
    warning: true,
  },
  {
    icon: BadgeCheck,
    title: "Open BROKA and sign in",
    body: "Sign in with your phone number, allow notifications so you hear about messages and calls, and you're ready. You can keep using broka.co.ke with the same account — your listings, store and chats are shared.",
  },
];

const SAFETY = [
  {
    icon: ShieldCheck,
    title: "Only from broka.co.ke",
    body: "This page is the only place BROKA distributes the app. We never ask you to download it from a link, message or any other website. The download stays on our own address.",
  },
  {
    icon: BadgeCheck,
    title: "Built and signed by BROKA",
    body: "The app is built from BROKA's own code and signed with BROKA's release key. Every version is published by the BROKA team and is the same build we test before release.",
  },
  {
    icon: Sparkles,
    title: "Why isn't it on the Play Store yet?",
    body: "A Play Store listing is in the works. Until it is live, installing directly lets you use the app now and receive fixes as soon as they are ready — without waiting for a store review.",
  },
  {
    icon: AlertTriangle,
    title: "Why does Android warn me?",
    body: "Android shows the same warning for every app that is not distributed through the Play Store. It is about where the app came from, not what it does. Our guide above shows the exact buttons to tap at each step.",
  },
];

const FAQS = [
  {
    q: "Will my phone or antivirus flag the app?",
    a: "Possibly. Security scanners treat apps from outside the Play Store with extra caution and may show a generic warning. As long as you downloaded the file from broka.co.ke and chose Install anyway as described above, the app is BROKA's official Android build.",
  },
  {
    q: "Do I need to uninstall an older version first?",
    a: "Usually no: installing a newer BROKA over an older one keeps your account, chats and saved items. If Android says “App not installed” when updating a copy you downloaded before 28 December 2026, uninstall the old BROKA first and then install this one — your account, chats and listings live on BROKA's servers, so you just log back in. Every update from here on installs over the previous one.",
  },
  {
    q: "Is the app free?",
    a: "Yes. Downloading and using the BROKA app is free. Listing fees and store plans are the same as on the website, and nothing is charged for installing.",
  },
  {
    q: "Can I delete the downloaded file after installing?",
    a: "Yes. Once BROKA is installed and opens normally, the .apk file in your Downloads folder is no longer needed. Come back to this page whenever you want the latest version.",
  },
  {
    q: "What about iPhone?",
    a: "BROKA for iPhone is coming later. In the meantime, everything on broka.co.ke — browsing, posting listings, opening a store, chatting and notifications — works in Safari on iPhone.",
  },
  {
    q: "Something went wrong — who can I ask?",
    a: "Email us with your phone model and a short description of what happened, and we will help you get the app installed.",
    support: true,
  },
];

const WEB_FEATURES = [
  { icon: Search, text: "Browse the marketplace and compare listings" },
  { icon: Handshake, text: "Post listings and set up your online store" },
  { icon: MessageCircle, text: "Chat with buyers and sellers, and get order updates" },
];

export default function DownloadPage() {
  const supportLink = (
    <a href={mailto(CONTACT.adminEmail, "Help installing the BROKA app")} className="t-violet">
      {CONTACT.adminEmail}
    </a>
  );

  return (
    <>
      <PageHero
        eyebrow="Get the app"
        headline="Everything BROKA can do — in your pocket."
        sub="The Android app adds your Seller Dashboard, your online store dashboard and voice and video calls inside chat. Free, straight from BROKA — no Play Store account needed."
        atmosphere="atm-violet"
      >
        <div className="dl-hero-actions">
          <a href={APP_DOWNLOAD_URL} download="broka-android.apk" className="btn btn-primary" data-testid="download-apk">
            <Download size={16} aria-hidden="true" /> Download for Android
          </a>
          <a href="#install" className="btn btn-ghost">
            <ShieldCheck size={16} aria-hidden="true" /> How to install
          </a>
          <Link href="/app-preview" className="btn btn-ghost">
            <Smartphone size={16} aria-hidden="true" /> Explore the preview
          </Link>
        </div>
        <ul className="dl-facts" aria-label="App details">
          <li><Check size={13} aria-hidden="true" /> Free</li>
          <li><Check size={13} aria-hidden="true" /> About 57 MB</li>
          <li><Check size={13} aria-hidden="true" /> Android 7 and newer</li>
          <li><span className="badge badge-later">iPhone · coming later</span></li>
        </ul>
      </PageHero>

      <section className="sec-sm bg-1" id="app-only" aria-labelledby="dl-only-h">
        <div className="wrap">
          <div className="sec-header-center" style={{ marginBottom: 0 }}>
            <span className="t-eyebrow">Only in the app</span>
            <h2 className="t-h3" id="dl-only-h">
              Three things the website can&apos;t do yet.
            </h2>
            <p className="t-body t-muted" style={{ maxWidth: 620, margin: "12px auto 0" }}>
              You can browse, sell, open a store and chat on broka.co.ke. These live in the Android app today — here is
              what each one looks like.
            </p>
          </div>

          <div className="dl-only-grid">
            {APP_ONLY.map(({ id, icon: Icon, kicker, title, body, image, alt, points }) => (
              <article className="dl-showcase" id={id} key={id} data-testid={`dl-showcase-${id}`}>
                <div className="dl-showcase-shot">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image} alt={alt} width={468} height={1012} loading="lazy" decoding="async" />
                </div>
                <div className="dl-showcase-copy">
                  <span className="dl-showcase-kicker">
                    <Icon size={15} aria-hidden="true" /> {kicker}
                  </span>
                  <h3 className="t-h4">{title}</h3>
                  <p className="dl-showcase-body">{body}</p>
                  <ul className="dl-showcase-points">
                    {points.map((point) => (
                      <li key={point}>
                        <Check size={14} aria-hidden="true" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                  <a href={APP_DOWNLOAD_URL} download="broka-android.apk" className="dl-showcase-cta">
                    <Download size={15} aria-hidden="true" /> Get it in the app
                    <ArrowRight size={14} aria-hidden="true" />
                  </a>
                </div>
              </article>
            ))}
          </div>

          <div className="dl-webnote">
            <p className="dl-webnote-title">Prefer to stay on the web?</p>
            <ul>
              {WEB_FEATURES.map(({ icon: Icon, text }) => (
                <li key={text}>
                  <Icon size={14} aria-hidden="true" />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="sec-sm bg-2" id="install" aria-labelledby="dl-install-h">
        <div className="wrap">
          <div className="sec-header-center" style={{ marginBottom: 0 }}>
            <span className="t-eyebrow">Install guide</span>
            <h2 className="t-h3" id="dl-install-h">
              How to install BROKA on Android.
            </h2>
            <p className="t-body t-muted" style={{ maxWidth: 640, margin: "12px auto 0" }}>
              BROKA isn&apos;t on the Play Store yet, so installing takes about a minute. You download one file from
              broka.co.ke and confirm it with Android. Here is exactly what you will see at each step — including the
              warnings Android shows for every app installed outside the Play Store.
            </p>
          </div>

          <ol className="dl-install-steps">
            {STEPS.map(({ icon: Icon, title, body, hint, warning }, index) => (
              <li className={`dl-install-step${warning ? " dl-install-step-warn" : ""}`} key={title}>
                <span className="dl-install-num" aria-hidden="true">{index + 1}</span>
                <div className="dl-install-copy">
                  <h3>
                    <Icon size={18} aria-hidden="true" /> {title}
                  </h3>
                  <p>{body}</p>
                  {hint && <p className="dl-install-hint">{hint}</p>}
                  {warning && (
                    <p className="dl-install-warning">
                      <AlertTriangle size={15} aria-hidden="true" />
                      <span>
                        This screen is normal for direct installs. If the warning appears for a file from anywhere other
                        than broka.co.ke, stop and delete it.
                      </span>
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>

          <p className="dl-install-tip">
            <Wifi size={15} aria-hidden="true" /> Tip: install over Wi-Fi — the file is about 57 MB. Updating later is
            the same process: come back to this page and install the newer file over the old one.
          </p>
        </div>
      </section>

      <section className="sec-sm bg-1" id="safety" aria-labelledby="dl-safety-h">
        <div className="wrap">
          <div className="sec-header-center" style={{ marginBottom: 0 }}>
            <span className="t-eyebrow">Is it safe?</span>
            <h2 className="t-h3" id="dl-safety-h">
              Why you can trust this download.
            </h2>
          </div>
          <div className="dl-safety-grid">
            {SAFETY.map(({ icon: Icon, title, body }) => (
              <div className="card card-sm" key={title}>
                <span className="ccard-icon">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <h3 className="t-h4" style={{ marginBottom: 6 }}>
                  {title}
                </h3>
                <p className="t-body" style={{ fontSize: 14 }}>
                  {body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="sec-sm bg-2" id="faq" aria-labelledby="dl-faq-h">
        <div className="wrap">
          <div className="sec-header-center" style={{ marginBottom: 0 }}>
            <span className="t-eyebrow">Common questions</span>
            <h2 className="t-h3" id="dl-faq-h">
              Before you install.
            </h2>
          </div>
          <div className="dl-faq">
            {FAQS.map(({ q, a, support }) => (
              <details className="dl-faq-item" key={q}>
                <summary>{q}</summary>
                <p>
                  {a}
                  {support && <> {supportLink}</>}
                </p>
              </details>
            ))}
          </div>
          <p className="dl-note" style={{ margin: "22px auto 0", textAlign: "center", maxWidth: 640 }}>
            Still stuck? Email {supportLink} with your phone model and what you see on screen — we will walk you through
            it. Only download BROKA from this page.
          </p>
        </div>
      </section>

      <section className="sec-sm bg-1" aria-labelledby="dl-cta-h">
        <div className="wrap">
          <div className="dl-final-cta">
            <div>
              <span className="t-eyebrow">Ready when you are</span>
              <h2 className="t-h3" id="dl-cta-h">
                Get your Seller Dashboard and store dashboard today.
              </h2>
              <p className="t-body t-muted">
                Install the BROKA Android app, sign in with your existing account, and pick up where you left off.
              </p>
            </div>
            <div className="dl-final-actions">
              <a href={APP_DOWNLOAD_URL} download="broka-android.apk" className="btn btn-primary">
                <Download size={16} aria-hidden="true" /> Download for Android
              </a>
              <a href="#install" className="btn btn-ghost">
                <RefreshCw size={15} aria-hidden="true" /> Review the steps
              </a>
            </div>
          </div>
          <div style={{ textAlign: "center", marginTop: 34 }}>
            <Link href="/browse" className="btn btn-ghost" style={{ marginRight: 10 }}>
              Browse marketplace
            </Link>
            <Link href="/stores" className="btn btn-ghost">
              Browse stores
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
