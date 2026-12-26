"use client";

import { notifyStoreChanged } from "@/lib/store-setup/use-my-store";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CloudOff, Store as StoreIcon, X } from "lucide-react";
import type { SessionUser } from "@/lib/auth/shared";
import { launchOfferFromJson, type LaunchOffer } from "@/lib/sell/listing-fee";
import { storeFetch } from "@/lib/store-setup/api";
import { discardStoreDraft, saveStoreDraft } from "@/lib/store-setup/draft";
import { nextLabelForStep, validateStoreStep } from "@/lib/store-setup/logic";
import { stepsForType, stepSubtitle, stepTitle, storeFromJson, type Store, type StoreSetupStep } from "@/lib/store-setup/types";
import { BusinessSetupFlow } from "./BusinessSetupFlow";
import { LaunchOfferBanner, OfferStateLine } from "./LaunchOfferViews";
import { StoreImagePickerProvider } from "./StoreImagePicker";
import { StoreStepContent } from "./StoreStepViews";
import { StoreWizardScaffold } from "./StoreWizardScaffold";
import { StoreBillingFlow } from "./StoreBillingFlow";
import { StoreLaunchedView } from "./StoreLaunchedView";
import { useStoreFormController } from "./useStoreFormController";

type SubView =
  | { kind: "setup" }
  | { kind: "business" }
  | { kind: "billing"; store: Store }
  | { kind: "launched"; store: Store };

export function StoreSetupWizard({ user }: { user: SessionUser }) {
  const router = useRouter();
  const c = useStoreFormController({ userId: user.id, mode: "create" });
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [storeOffer, setStoreOffer] = useState<LaunchOffer | null>(null);
  const [subView, setSubView] = useState<SubView>({ kind: "setup" });
  const [checkingExisting, setCheckingExisting] = useState(true);
  const checkedExistingRef = useRef(false);
  const [pollEveryMs] = useState(() => {
    if (typeof window === "undefined") return 3000;
    const p = Number(new URLSearchParams(window.location.search).get("pollMs"));
    return Number.isFinite(p) && p >= 50 ? p : 3000;
  });

  useEffect(() => {
    void (async () => {
      try {
        const res = await storeFetch<{ store_free?: unknown }>("pricing/launch-offers");
        setStoreOffer(launchOfferFromJson(res.store_free));
      } catch {
        // Offer banners are optional when unreachable.
      }
    })();
  }, []);

  // Someone who already has a store has nothing to set up.
  useEffect(() => {
    if (c.loading || c.loadError || checkedExistingRef.current) return;
    checkedExistingRef.current = true;
    void (async () => {
      try {
        const mine = await storeFetch<unknown>("stores/mine");
        const existing = storeFromJson(mine);
        if (existing) {
          await discardStoreDraft(user.id);
          router.replace("/store-manage");
          return;
        }
      } catch {
        // On failure continue into setup, as Flutter's fold(onFailure: null) does.
      }
      setCheckingExisting(false);
    })();
  }, [c.loading, c.loadError, router, user.id]);

  const steps = stepsForType(c.state.storeType);
  const clampedIndex = Math.min(Math.max(index, 0), steps.length - 1);
  const step = steps[clampedIndex]!;

  const scrollTop = () => {
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  };

  const goTo = useCallback((target: StoreSetupStep) => {
    const s = stepsForType(c.state.storeType);
    const i = s.indexOf(target);
    if (i >= 0) {
      setIndex(i);
      setError(null);
      scrollTop();
    }
  }, [c.state.storeType]);

  const close = () => {
    if (c.busy) return;
    router.push("/store-manage");
  };

  const launch = async () => {
    setError(null);
    const { store, problem } = await c.launch();
    if (store) {
      notifyStoreChanged();
      if (store.billing != null && !store.billing.active) {
        setSubView({ kind: "billing", store });
      } else {
        setSubView({ kind: "launched", store });
      }
      scrollTop();
      return;
    }
    if (problem) {
      if (problem.needsBusiness) {
        setIndex(0);
        return;
      }
      if (problem.step != null) goTo(problem.step);
      setError(problem.message || "Something went wrong. Try again.");
    } else {
      setError("Something went wrong. Try again.");
    }
  };

  const next = async () => {
    setError(null);
    if (step === "review") {
      await launch();
      return;
    }
    const problem = validateStoreStep(step, c.state);
    if (problem != null) {
      setError(problem);
      return;
    }
    await saveStoreDraft(user.id, c.state, c.blobsRef.current);
    setIndex(Math.min(clampedIndex + 1, steps.length - 1));
    scrollTop();
  };

  const back = () => {
    if (clampedIndex > 0) {
      setIndex(clampedIndex - 1);
      setError(null);
      scrollTop();
    }
  };

  if (subView.kind === "launched") {
    return <StoreLaunchedView store={subView.store} />;
  }

  if (subView.kind === "billing") {
    return (
      <StoreBillingFlow
        storeId={subView.store.id}
        storeName={subView.store.name}
        initialPhone={user.phone}
        pollEveryMs={pollEveryMs}
        onClose={(paid) => {
          if (paid) {
            // Fresh quote after payment may still carry old store.billing; show celebration.
            setSubView({ kind: "launched", store: { ...subView.store, billing: subView.store.billing ? { ...subView.store.billing, active: true } : null } });
          } else {
            router.replace("/store-manage");
          }
          scrollTop();
        }}
      />
    );
  }

  if (subView.kind === "business") {
    return (
      <BusinessSetupFlow
        onDone={async (done) => {
          setSubView({ kind: "setup" });
          if (done) {
            setIndex(0);
            setError(null);
            await discardStoreDraft(user.id);
            await c.reload();
            scrollTop();
          }
        }}
      />
    );
  }

  if (c.loading || c.loadError || checkingExisting) {
    return (
      <section className="ss-frame" aria-label={c.loadError ? "Store setup error" : "Loading store setup"}>
        <div className="ss-topbar">
          <button type="button" className="ss-close-btn" aria-label="Close" title="Close" onClick={() => router.push("/store-manage")}>
            <X size={24} aria-hidden="true" />
          </button>
          <div className="ss-flow-title">Set up your store</div>
        </div>
        {c.loadError && !c.loading ? (
          <div className="ss-center-state" data-testid="store-setup-load-error">
            <CloudOff size={40} color="#A5B4D4" aria-hidden="true" />
            <p className="ss-mid" style={{ margin: 0 }}>{c.loadError}</p>
            <button type="button" className="ss-btn-solid" onClick={() => { checkedExistingRef.current = false; setCheckingExisting(true); void c.reload(); }}>Try again</button>
          </div>
        ) : (
          <div className="ss-center-state">
            <span className="ss-spinner ss-spinner-violet" style={{ width: 32, height: 32 }} role="status" aria-label="Loading" />
          </div>
        )}
      </section>
    );
  }

  if (c.needsBusiness) {
    const buyer = c.state.owner?.accountType !== "buyer_seller";
    return (
      <div className="ss-needs-business" data-testid="store-needs-business">
        <div className="ss-topbar">
          <button type="button" className="ss-close-btn" aria-label="Close" title="Close" onClick={close}>
            <X size={24} aria-hidden="true" />
          </button>
        </div>
        <div style={{ padding: "12px 28px 16px", flex: 1 }}>
          <div className="ss-nb-icon" aria-hidden="true"><StoreIcon size={30} /></div>
          <h1 className="ss-nb-title">Online stores are for businesses</h1>
          <p className="ss-nb-body">
            {buyer
              ? "Your account is set up to buy. Set up your business first - its name, what it sells and where it is - and then open your store."
              : "You sell a few items at a time. A store needs your business set up first - its name, what it sells and where it is."}
          </p>
          <p className="ss-nb-sub">It takes about a minute. Buying stays exactly the same.</p>
        </div>
        <div style={{ padding: "0 24px" }}>
          <button type="button" className="ss-cta ss-cta-standalone" style={{ minHeight: 56, fontSize: 16.5 }} data-testid="setup-my-business" onClick={() => setSubView({ kind: "business" })}>
            Set up my business
          </button>
        </div>
      </div>
    );
  }

  return (
    <StoreImagePickerProvider
      physical={c.state.storeType === "physical"}
      photoCount={c.state.photos.length}
      onSetLogo={(b) => void c.actions.setLogoBlob(b)}
      onSetCover={(b) => void c.actions.setCoverBlob(b)}
      onAddPhotos={(bs) => void c.actions.addPhotoBlobs(bs)}
      onReplacePhoto={(i, b) => void c.actions.replacePhotoBlob(i, b)}
    >
      <StoreWizardScaffold
        flowTitle="Set up your store"
        position={clampedIndex}
        total={steps.length}
        title={stepTitle(step)}
        subtitle={stepSubtitle(step)}
        onClose={close}
        onBack={clampedIndex > 0 ? back : undefined}
        onNext={() => void next()}
        nextLabel={nextLabelForStep(step, c.state, storeOffer)}
        nextIcon={step === "review" ? "rocket" : "arrow"}
        loading={c.busy}
        error={error}
        stepKey={step}
      >
        {((clampedIndex === 0 || step === "review") && storeOffer != null) ? (
          <div style={{ marginBottom: 16 }}>
            {step === "review" ? <OfferStateLine offer={storeOffer} /> : <LaunchOfferBanner offer={storeOffer} />}
          </div>
        ) : null}
        <StoreStepContent c={c} step={step} onEdit={goTo} onError={(m) => setError(m)} />
      </StoreWizardScaffold>
    </StoreImagePickerProvider>
  );
}
