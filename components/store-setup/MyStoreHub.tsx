"use client";

import { notifyStoreChanged } from "@/lib/store-setup/use-my-store";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronRight,
  CloudOff,
  ExternalLink,
  Globe,
  Lock,
  MessageCircle,
  Phone,
  Plus,
  Store as StoreIcon,
  Tag,
  Trash2,
  Truck,
  Clock,
  AtSign,
  MapPin,
  BadgeCheck,
} from "lucide-react";
import { ModalShell } from "@/components/sell/SellPrimitives";
import { friendlyStoreError, storeFetch } from "@/lib/store-setup/api";
import { hasStoreDraft } from "@/lib/store-setup/draft";
import { storeCategoryVisual } from "@/lib/store-setup/logic";
import {
  STORE_TYPE_DESCRIPTION,
  STORE_TYPE_LABEL,
  computeStoreOpenStatus,
  formatPaidDate,
  hasAnyHours,
  storeCoverSource,
  storeDeliveryCoverageLabel,
  storeDisplayUrl,
  storeFromJson,
  storeLogoSource,
  type Store,
  type StoreSetupStep,
} from "@/lib/store-setup/types";
import type { SessionUser } from "@/lib/auth/shared";
import { InitialBadge } from "./StoreWizardScaffold";
import { StoreShareCard } from "./StoreShareCard";
import { StoreBillingFlow } from "./StoreBillingFlow";
import { StoreEditView } from "./StoreEditView";
import { useNotificationSummary } from "@/components/messaging/useNotificationSummary";
import { AppPromo } from "@/components/app-promo/AppPromo";
import { sellerMessagesPath } from "@/lib/notifications";

export function MyStoreHub({ user }: { user: SessionUser }) {
  const router = useRouter();
  const [store, setStore] = useState<Store | null>(null);
  const summary = useNotificationSummary(user.id);
  const waiting = summary?.seller
    ? summary.seller.conversations_awaiting_reply + summary.seller.orders_needs_action
    : 0;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasDraft, setHasDraft] = useState(false);
  const [editingStep, setEditingStep] = useState<StoreSetupStep | null>(null);
  const [billingOpen, setBillingOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pollEveryMs] = useState(() => {
    if (typeof window === "undefined") return 3000;
    const p = Number(new URLSearchParams(window.location.search).get("pollMs"));
    return Number.isFinite(p) && p >= 50 ? p : 3000;
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const raw = await storeFetch<unknown>("stores/mine");
      setStore(storeFromJson(raw));
      setHasDraft(hasStoreDraft(user.id));
      setLoading(false);
    } catch (err) {
      setError(friendlyStoreError(err, "Couldn't load your store."));
      setLoading(false);
    }
  }, [user.id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  if (loading) {
    return (
      <div className="ss-center-state">
        <span className="ss-spinner ss-spinner-violet" style={{ width: 32, height: 32 }} role="status" aria-label="Loading store" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="ss-center-state" data-testid="my-store-error">
        <CloudOff size={40} color="#A5B4D4" aria-hidden="true" />
        <p className="ss-mid" style={{ margin: 0 }}>{error}</p>
        <button type="button" className="ss-btn-solid" onClick={() => void load()}>Try again</button>
      </div>
    );
  }

  if (store == null) {
    return (
      <div className="ss-needs-business" data-testid="my-store-no-store">
        <div style={{ padding: "8px 8px 0" }}>
          <button type="button" className="ss-close-btn" aria-label="Back" title="Back" onClick={() => router.push("/account")}>
            <ArrowLeft size={22} aria-hidden="true" />
          </button>
        </div>
        <div style={{ padding: "24px 28px 28px", flex: 1 }}>
          <div className="ss-hero-circle ss-hero-circle-sm" aria-hidden="true"><StoreIcon size={44} /></div>
          <h1 className="ss-launched-title">Your own online store</h1>
          <p className="ss-launched-body" style={{ fontSize: 14.5, lineHeight: 1.5, marginBottom: 28 }}>
            All your products in one place, with a link you can share on WhatsApp, TikTok and Instagram. Buyers browse your store, and every product still shows on BROKA&apos;s home screen.
          </p>
          <Link href="/store-setup" className="ss-cta ss-cta-standalone" data-testid="open-store-setup" style={{ textDecoration: "none", minHeight: 56, fontSize: 16 }}>
            {hasDraft ? "Continue setting up" : "Set up my store"}
          </Link>
          <p style={{ textAlign: "center", fontSize: 12, color: "#96A6C8", margin: "10px 0 0" }}>Takes about 3 minutes</p>
        </div>
      </div>
    );
  }

  if (billingOpen) {
    return (
      <StoreBillingFlow
        storeId={store.id}
        storeName={store.name}
        initialPhone={user.phone}
        pollEveryMs={pollEveryMs}
        onClose={(paid) => {
          setBillingOpen(false);
          void load().then(() => {
            if (paid) setToast("Plan paid - your store is on");
          });
        }}
      />
    );
  }

  if (editingStep) {
    return (
      <>
        <StoreEditView
          store={store}
          step={editingStep}
          onClose={() => setEditingStep(null)}
          onSaved={(updated) => {
            setStore(updated);
            setEditingStep(null);
            setToast("Saved");
          }}
        />
        {toast && <div className="ss-toast" role="status" data-testid="store-toast">{toast}</div>}
      </>
    );
  }

  const logoSrc = storeLogoSource(store);
  const coverSrc = storeCoverSource(store);
  const gradient = storeCategoryVisual(store.category || store.categories[0]).gradient;
  const openStatus = store.openingHours
    ? computeStoreOpenStatus(store.openingHours)
    : { state: "unknown", label: "Opening hours unavailable" };

  const photoCount = store.photoImages.length || store.photos.length;

  return (
    <div className="ss-my" data-testid="my-store-hub">
      <div className="ss-my-topbar">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button type="button" className="ss-close-btn" aria-label="Back" title="Back" onClick={() => router.push("/account")}>
            <ArrowLeft size={22} aria-hidden="true" />
          </button>
          <h1 className="ss-my-title">My Store</h1>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
          <Link href={sellerMessagesPath} className="ss-link-btn" style={{ display: "inline-flex", alignItems: "center", gap: 5 }} data-testid="store-messages-link">
            <MessageCircle size={14} aria-hidden="true" />
            <span>Customer messages</span>
            {waiting > 0 && (
              <span className="account-hub-badge" style={{ marginLeft: 2 }} aria-label={`${waiting} waiting for you`}>
                {waiting > 99 ? "99+" : waiting}
              </span>
            )}
          </Link>
          <Link href={`/store/${encodeURIComponent(store.slug)}`} className="ss-link-btn" style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <span>View storefront</span>
            <ExternalLink size={14} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div style={{ marginBottom: 16 }}>
        <StoreShareCard store={store} />
      </div>

      <div className="ss-store-hero" data-testid="my-store-overview">
        <div className="ss-store-hero-cover" style={!coverSrc ? { background: `linear-gradient(135deg, ${gradient[0]}99, ${gradient[1] || gradient[0]}99)` } : undefined}>
          {coverSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={coverSrc} alt="" />
          ) : null}
        </div>
        <div style={{ padding: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {logoSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoSrc} alt="" style={{ width: 56, height: 56, borderRadius: 15, objectFit: "cover" }} />
            ) : (
              <InitialBadge name={store.name} size={56} />
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <h2 style={{ fontSize: 18, fontWeight: 800, color: "#E3D9F7", margin: 0 }}>{store.name}</h2>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}>
                <span style={{ fontSize: 12, color: "#C4B5FD", fontWeight: 700 }}>{storeDisplayUrl(store)}</span>
                <Lock size={12} color="#96A6C8" aria-label="A store's link can't change" />
              </div>
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
            <span className="ss-pill-tag">{STORE_TYPE_LABEL[store.storeType]}</span>
            {store.billing ? (
              <span className={`ss-pill-tag ${store.billing.active ? "ss-pill-ok" : "ss-pill-warn"}`}>
                {store.billing.active ? "Plan active" : "Plan unpaid"}
              </span>
            ) : (
              <span className={`ss-pill-tag ${store.isActive ? "ss-pill-ok" : "ss-pill-warn"}`}>
                {store.isActive ? "Open to buyers" : "Hidden"}
              </span>
            )}
            {store.storeType === "physical" && openStatus.state !== "unknown" && (
              <span className={`ss-pill-tag ${openStatus.state === "open" ? "ss-pill-ok" : ""}`}>{openStatus.label}</span>
            )}
          </div>

          <p className="ss-row-val" style={{ marginTop: 12, fontSize: 13 }}>
            {[store.categories.join(", ") || "No category", store.storeType === "physical" ? ([store.locationDescription, store.subcounty, store.county].filter(Boolean).join(", ") || "Location not set") : "Online store - no shop address"].join(" · ")}
          </p>
          {store.description && <p style={{ fontSize: 13, color: "#C4B5FD", margin: "6px 0 0", lineHeight: 1.45 }}>{store.description}</p>}
          <p className="ss-mid" style={{ fontSize: 12, margin: "8px 0 0" }}>
            {store.listingCount} product{store.listingCount === 1 ? "" : "s"}
            {store.serviceAreas.length ? ` · ${storeDeliveryCoverageLabel(store)}` : ""}
          </p>
        </div>
      </div>

      <div style={{ marginTop: 16 }}>
        <Link href={`/sell/listing?store=${encodeURIComponent(store.id)}`} className="ss-cta ss-cta-standalone" data-testid="my-store-add-product" style={{ textDecoration: "none", minHeight: 54, fontSize: 15.5 }}>
          <Plus size={20} aria-hidden="true" />
          <span>Add a product</span>
        </Link>
      </div>

      {/* Store visitors, orders and campaigns are in the app's store dashboard. */}
      <AppPromo feature="store-dashboard" />

      {store.billing != null && (
        <div className="ss-checkout-card" style={{ marginTop: 16 }} data-testid="store-plan-card">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <div>
              <div className="ss-row-title">{store.billing.active ? "Store plan is active" : "Store plan is offline"}</div>
              <p className="ss-row-val" style={{ marginTop: 4 }}>
                {store.billing.monthlyPrice != null ? `KES ${store.billing.monthlyPrice.toLocaleString()}/month · ` : ""}
                {store.billing.listings != null ? `${store.billing.listings} listings · ` : ""}
                {store.billing.paidUntil ? `paid until ${formatPaidDate(store.billing.paidUntil)}` : store.billing.active ? "active" : "payment needed"}
              </p>
            </div>
            <button type="button" className="ss-btn-outline" data-testid="store-plan-action" onClick={() => setBillingOpen(true)}>
              {store.billing.active ? "Manage plan" : "Pay now"}
            </button>
          </div>
        </div>
      )}

      <div className="ss-group-title">Your business</div>
      <div className="ss-settings-card">
        <SettingsRow
          icon={<StoreIcon size={18} />}
          title="Store type"
          value={`${STORE_TYPE_LABEL[store.storeType]} — ${STORE_TYPE_DESCRIPTION[store.storeType]}`}
          onClick={() => setEditingStep("type")}
          testId="settings-row-type"
        />
        {store.storeType === "physical" && (
          <SettingsRow
            icon={<Clock size={18} />}
            title="Opening hours"
            value={hasAnyHours(store.openingHours || {}) ? (store.serverOpenStatus?.label || openStatus.label) : 'Not provided - buyers see "unavailable"'}
            onClick={() => setEditingStep("hours")}
            testId="settings-row-hours"
          />
        )}
        <SettingsRow
          icon={<Truck size={18} />}
          title="Delivery and service area"
          value={[storeDeliveryCoverageLabel(store) ?? "Not set", store.deliveryNote?.trim() || ""].filter(Boolean).join(" · ")}
          onClick={() => setEditingStep("coverage")}
          testId="settings-row-coverage"
        />
      </div>

      <div className="ss-group-title">How buyers see it</div>
      <div className="ss-settings-card">
        <SettingsRow icon={<Tag size={18} />} title="Store name" value={store.name} onClick={() => setEditingStep("name")} testId="settings-row-name" />
        <SettingsRow
          icon={<BadgeCheck size={18} />}
          title="Categories and description"
          value={[store.categories.length ? store.categories.join(", ") : "Not set", store.description || ""].filter(Boolean).join(" · ")}
          onClick={() => setEditingStep("category")}
          testId="settings-row-category"
        />
        <SettingsRow
          icon={<StoreIcon size={18} />}
          title="Logo"
          value={logoSrc ? "Logo added" : "No logo — BROKA's logo is used"}
          onClick={() => setEditingStep("logo")}
          testId="settings-row-logo"
        />
        <SettingsRow
          icon={<Globe size={18} />}
          title={store.storeType === "physical" ? "Photos of the shop" : "Store photos"}
          value={store.storeType === "physical" ? `${store.cover != null ? "Cover photo" : "No cover"}, ${photoCount} shop photo${photoCount === 1 ? "" : "s"}` : `${photoCount} photo${photoCount === 1 ? "" : "s"}${store.cover != null ? ", with cover" : ""}`}
          onClick={() => setEditingStep("photos")}
          testId="settings-row-photos"
        />
      </div>

      <div className="ss-group-title">Where to find you</div>
      <div className="ss-settings-card">
        {store.storeType === "physical" ? (
          <SettingsRow
            icon={<MapPin size={18} />}
            title="Location"
            value={[store.locationDescription, store.subcounty, store.county].filter((s) => s && s.trim()).join(", ") || "Not set"}
            onClick={() => setEditingStep("location")}
            testId="settings-row-location"
          />
        ) : (
          <div className="ss-settings-row" style={{ cursor: "default" }}>
            <span className="ss-row-icon" aria-hidden="true"><Globe size={18} /></span>
            <span style={{ flex: 1 }}>
              <span className="ss-row-title" style={{ display: "block" }}>Online store</span>
              <span className="ss-row-val" style={{ display: "block" }}>No shop address or map pin - buyers see where you deliver instead.</span>
            </span>
          </div>
        )}
        <SettingsRow
          icon={<AtSign size={18} />}
          title="Business email"
          value={store.businessEmail == null ? "None" : `${store.businessEmail}${store.businessEmailVerified ? "" : " (not verified)"}`}
          onClick={() => setEditingStep("email")}
          testId="settings-row-email"
        />
        <SettingsRow
          icon={<Phone size={18} />}
          title="Public store phone"
          value={store.publicPhone ?? "Hidden - not shown to buyers"}
          onClick={() => setEditingStep("email")}
          testId="settings-row-phone"
        />
        <SettingsRow
          icon={<MessageCircle size={18} />}
          title="WhatsApp number"
          value={store.whatsappPhone ?? "Hidden - no WhatsApp button"}
          onClick={() => setEditingStep("email")}
          testId="settings-row-whatsapp"
        />
      </div>

      <div className="ss-group-title" style={{ color: "#FCA5A5" }}>Deleting your store</div>
      <div className="ss-settings-card" style={{ borderColor: "rgba(239,68,68,0.35)" }}>
        <button type="button" className="ss-settings-row" data-testid="delete-store-row" onClick={() => setDeleteOpen(true)}>
          <span className="ss-row-icon" style={{ background: "rgba(239,68,68,0.16)", color: "#F87171" }} aria-hidden="true"><Trash2 size={18} /></span>
          <span style={{ flex: 1 }}>
            <span className="ss-row-title" style={{ display: "block", color: "#F87171" }}>Delete this store</span>
            <span className="ss-row-val" style={{ display: "block" }}>Closes the shop and its link for good, and archives its products. You can open a new store afterwards.</span>
          </span>
        </button>
      </div>

      <ModalShell open={deleteOpen} onClose={() => setDeleteOpen(false)} label="Delete this store?" variant="dialog" testId="delete-store-dialog">
        <div style={{ padding: 22 }}>
          <h2 className="ss-title" style={{ marginTop: 0 }}>Delete this store?</h2>
          <p className="ss-mid" style={{ fontSize: 13.5, lineHeight: 1.45 }}>
            {store.name} will disappear for buyers and its link {storeDisplayUrl(store)} will stop working. Its {store.listingCount} product{store.listingCount === 1 ? "" : "s"} will be archived - no longer for sale anywhere on BROKA. This cannot be undone.
          </p>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
            <button type="button" className="ss-text-btn ss-mid" onClick={() => setDeleteOpen(false)}>Cancel</button>
            <button
              type="button"
              className="ss-btn-solid"
              style={{ background: "#DC2626" }}
              data-testid="confirm-delete-store"
              disabled={deleting}
              onClick={async () => {
                setDeleting(true);
                try {
                  const res = await storeFetch<{ archived_listings?: number }>(`stores/${encodeURIComponent(store.id)}`, { method: "DELETE" });
                  const count = Number(res.archived_listings || 0);
                  setDeleteOpen(false);
                  setStore(null);
                  notifyStoreChanged();
                  setToast(count > 0 ? `Store deleted. ${count} product${count === 1 ? "" : "s"} archived.` : "Store deleted.");
                } catch (err) {
                  setToast(friendlyStoreError(err, "Couldn't delete the store."));
                } finally {
                  setDeleting(false);
                }
              }}
            >
              Delete store
            </button>
          </div>
        </div>
      </ModalShell>

      {toast && <div className="ss-toast" role="status" data-testid="store-toast">{toast}</div>}
    </div>
  );
}

function SettingsRow({
  icon,
  title,
  value,
  onClick,
  testId,
}: {
  icon: React.ReactNode;
  title: string;
  value: string;
  onClick: () => void;
  testId: string;
}) {
  return (
    <button type="button" className="ss-settings-row" onClick={onClick} data-testid={testId}>
      <span className="ss-row-icon" aria-hidden="true">{icon}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="ss-row-title" style={{ display: "block" }}>{title}</span>
        <span className="ss-row-val" style={{ display: "block" }}>{value}</span>
      </span>
      <ChevronRight size={18} color="#96A6C8" aria-hidden="true" />
    </button>
  );
}
