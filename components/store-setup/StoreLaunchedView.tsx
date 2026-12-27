"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { PlusSquare, Store as StoreIcon, X } from "lucide-react";
import { AppPromo } from "@/components/app-promo/AppPromo";
import type { Store } from "@/lib/store-setup/types";
import { StoreQrCode, StoreShareCard } from "./StoreShareCard";

export function StoreLaunchedView({ store }: { store: Store }) {
  const router = useRouter();
  const goToMyStore = () => {
    if (window.history.length > 1) router.replace("/store-manage");
    else router.replace("/store-manage");
  };

  return (
    <div className="ss-launched" data-testid="store-launched">
      <div className="ss-launched-close-row">
        <button type="button" className="ss-close-btn" aria-label="Close" title="Close" onClick={goToMyStore}>
          <X size={24} aria-hidden="true" />
        </button>
      </div>
      <div className="ss-hero-circle" aria-hidden="true"><StoreIcon size={42} /></div>
      <h1 className="ss-launched-title">{store.name} is open!</h1>
      <p className="ss-launched-body">
        Share your link everywhere your customers are. Every product you add to the store shows up there - and on BROKA&apos;s home screen too.
      </p>

      <StoreShareCard store={store} />

      <div style={{ height: 18 }} />
      <div style={{ display: "flex", justifyContent: "center" }}><StoreQrCode store={store} size={150} /></div>
      <p className="ss-qr-caption">Print this QR code for your shop counter</p>

      <div style={{ height: 26 }} />
      <Link href={`/sell/listing?store=${encodeURIComponent(store.id)}`} className="ss-cta ss-cta-standalone" data-testid="store-add-first-product" style={{ textDecoration: "none", minHeight: 56, fontSize: 16 }}>
        <PlusSquare size={22} aria-hidden="true" />
        <span>Add your first product</span>
      </Link>
      <div style={{ display: "flex", justifyContent: "center", marginTop: 12 }}>
        <Link href="/store-manage" className="ss-text-btn" data-testid="store-go-to-manage" style={{ fontWeight: 700 }}>Go to My Store</Link>
      </div>

      {/* The store dashboard - visitors, orders, campaigns - is in the app. */}
      <AppPromo feature="store-dashboard" />
    </div>
  );
}
