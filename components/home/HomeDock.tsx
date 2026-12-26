"use client";

import Link from "next/link";
import { Search, Store, Tag } from "lucide-react";
import { useMyStore } from "@/lib/store-setup/use-my-store";

/** Phone dock: browse, the seller's store (or opening one), and selling. */
export function HomeDock() {
  const { hasStore } = useMyStore(null);
  return (
    <nav className="hp-dock" aria-label="Quick actions">
      <Link href="/browse" className="hp-dock-browse">
        <Search size={17} aria-hidden="true" /> Browse marketplace
      </Link>
      <Link href={hasStore ? "/store-manage" : "/store-entry"} className="hp-dock-store">
        <Store size={16} aria-hidden="true" /> {hasStore ? "My store" : "Open store"}
      </Link>
      <Link href="/sell" className="hp-dock-sell">
        <Tag size={16} aria-hidden="true" /> Sell
      </Link>
    </nav>
  );
}
