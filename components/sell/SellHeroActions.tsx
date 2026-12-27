"use client";

import Link from "next/link";
import { ArrowRight, Store, Tag } from "lucide-react";
import { useMyStore } from "@/lib/store-setup/use-my-store";

/**
 * The sell page's primary action is always posting a listing. Opening a
 * store is the secondary step - and a seller who already runs one is sent to
 * manage it, never offered a second store.
 */
export function SellHeroActions() {
  const { hasStore } = useMyStore(null);
  return (
    <>
      <Link href="/sell/listing" className="btn btn-primary" data-testid="sell-hero-create-listing">
        <Tag size={17} aria-hidden="true" /> Create a listing <ArrowRight size={17} aria-hidden="true" />
      </Link>
      <Link
        href={hasStore ? "/store-manage" : "/store-entry"}
        className="btn btn-ghost"
        data-testid="sell-hero-store-cta"
      >
        <Store size={17} aria-hidden="true" /> {hasStore ? "Manage my store" : "Open your online store"}
      </Link>
    </>
  );
}
