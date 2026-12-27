"use client";

import Link from "next/link";
import { ArrowRight, MessageCircle, Store, Tag } from "lucide-react";
import { useMyStore } from "@/lib/store-setup/use-my-store";

/**
 * The three ways to sell, listing first. A signed-in seller who owns a shop
 * gets a "manage" link instead of an "open a store" one, and a signed-in
 * visitor is not told to sign in again.
 */
export function SellPaths() {
  const { user, hasStore } = useMyStore(null);

  const paths = [
    {
      index: "01",
      icon: Tag,
      title: "Create a listing",
      body: "Photograph what you sell, add a clear price and location, and publish it to buyers across Kenya.",
      href: "/sell/listing",
      label: "Create a listing",
    },
    {
      index: "02",
      icon: Store,
      title: hasStore ? "Manage your online store" : "Open your online store",
      body: hasStore
        ? "Your shop link, logo, photos and catalogue in one place. Update your store right here on the web — no app download needed."
        : "Your own shop link, logo, photos and catalogue in one place. Set it up right here on the web — no app download needed.",
      href: hasStore ? "/store-manage" : "/store-entry",
      label: hasStore ? "Manage my store" : "Open your online store",
    },
    {
      index: "03",
      icon: MessageCircle,
      title: "Answer buyer questions directly",
      body: "Chat with buyers right here on BROKA. Agree the price, handover and payment directly with each buyer.",
      href: user ? "/account" : "/account?next=/browse",
      label: user ? "Go to your account" : "Sign in to message buyers",
    },
  ];

  return (
    <div className="sell-route-path-grid">
      {paths.map(({ index, icon: Icon, title, body, href, label }) => (
        <article key={title} className="sell-route-path">
          <div className="sell-route-path-top"><span>{index}</span><Icon size={19} aria-hidden="true" /></div>
          <h3>{title}</h3>
          <p>{body}</p>
          <Link href={href} className="preview-link">{label} <ArrowRight size={15} aria-hidden="true" /></Link>
        </article>
      ))}
    </div>
  );
}
