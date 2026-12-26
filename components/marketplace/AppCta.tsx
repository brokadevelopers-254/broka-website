"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, Smartphone, Store } from "lucide-react";
import { useMyStore } from "@/lib/store-setup/use-my-store";

type Kind = "store" | "product" | "general";

// Signing up, messaging and opening an online store all work on the web.
// The Android app is an optional companion, not a prerequisite.
const COPY: Record<Kind, { title: string; body: string; points: string[] }> = {
  store: {
    title: "Open your own online store",
    body: "Set up your shop right here on BROKA: your own link, logo, photos and products, ready to share with buyers on WhatsApp and social media.",
    points: ["Your own broka.co.ke store link", "Set up and manage it in your browser", "Chat with buyers directly on BROKA"],
  },
  product: {
    title: "Sign in to keep shopping on BROKA",
    body: "Save listings, message sellers directly and follow up on your conversations — all in your browser.",
    points: ["Save listings you like", "Message sellers directly", "Arrange purchases with the seller"],
  },
  general: {
    title: "Join BROKA in your browser",
    body: "Create a free account to browse, message sellers directly, post listings and open your own online store.",
    points: ["Free account with your phone number", "Direct buyer-seller messaging", "Your own online store link"],
  },
};

export function AppCta({
  kind = "general",
  variant = "panel",
  className = "",
}: {
  kind?: Kind;
  variant?: "panel" | "banner";
  className?: string;
}) {
  const c = COPY[kind];
  const { hasStore } = useMyStore(null);
  const storeHref = kind === "store" && hasStore ? "/store-manage" : "/store-entry";
  return (
    <aside className={`appcta appcta-${variant} ${className}`.trim()} aria-label="Open an online store or join BROKA on the web">
      <Image src="/assets/zeno-icon.png" alt="" width={56} height={56} className="appcta-zeno" />
      <div className="appcta-body">
        <h2 className="appcta-title">{c.title}</h2>
        <p className="appcta-text">{c.body}</p>
        <ul className="appcta-points">
          {c.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
      <div className="appcta-actions">
        <Link href={kind === "product" ? "/account?mode=login" : kind === "store" ? storeHref : "/account?mode=register"} className="btn btn-primary">
          <Store size={16} aria-hidden="true" /> {kind === "product" ? "Sign in" : kind === "store" ? (hasStore ? "Open my store" : "Open your online store") : "Create account"}
        </Link>
        <Link href="/download" className="btn btn-ghost appcta-app-link">
          <Smartphone size={15} aria-hidden="true" /> Get the app <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>
    </aside>
  );
}
