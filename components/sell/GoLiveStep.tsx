"use client";

import { useEffect, useRef, useState } from "react";
import { Verified } from "lucide-react";
import { SellChoiceCard, ZenoAvatar } from "./SellPrimitives";
import { SellStepScaffold } from "./SellStepScaffold";
import { FreeListingNote, LaunchOfferBanner, StoreCoveredBanner } from "./SellBanners";
import { CelebrationOverlay } from "./CelebrationOverlay";
import { ListingFeeModal } from "./ListingFeeModal";
import { sellFetch } from "@/lib/sell/client";
import { isStepComplete, SELL_STEP, sellStepTitle } from "@/lib/sell/flow";
import { formatKes, formatKesAmount, parseKesInput } from "@/lib/sell/format";
import { listingFeeQuoteFromJson, periodLabel, type ListingFeeQuote } from "@/lib/sell/listing-fee";
import { storeFromJson, storeMayHold } from "@/lib/sell/store";
import { locationText, type SellWizardData } from "@/lib/sell/types";
import { maskedPhone, nextZenoSmsPrompt } from "@/lib/sell/zeno";
import { PhotoUploadIncomplete } from "@/lib/sell/photo-uploads";
import { SellApiError } from "@/lib/sell/client";

function StreamingBubble({ text, onDone }: { text: string; onDone: () => void }) {
  const [len, setLen] = useState(0);
  const doneRef = useRef(false);

  useEffect(() => {
    setLen(0);
    doneRef.current = false;
    if (!text) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      doneRef.current = true;
      setLen(text.length);
      onDone();
      return;
    }
    const timer = window.setInterval(() => {
      setLen((cur) => {
        const next = Math.min(text.length, cur + 2);
        if (next >= text.length) {
          window.clearInterval(timer);
          if (!doneRef.current) {
            doneRef.current = true;
            window.setTimeout(onDone, 40);
          }
        }
        return next;
      });
    }, 28);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return (
    <div className="sl-zeno-bubble-wrap" data-testid="zeno-question">
      <div className="sl-zeno-mini-head">
        <ZenoAvatar size={24} />
        <span>ZENO</span>
        <span className="sl-typing-dots" aria-hidden="true">· · ·</span>
      </div>
      <button
        type="button"
        className="sl-zeno-bubble"
        onClick={() => {
          setLen(text.length);
          if (!doneRef.current) {
            doneRef.current = true;
            onDone();
          }
        }}
        aria-label={text}
      >
        {text.slice(0, len)}
        {len < text.length && <span className="sl-caret" aria-hidden="true" />}
      </button>
    </div>
  );
}

/** Port of SellZenoAlertScreen (Step 10: Go live). */
export function GoLiveStep({
  data,
  onDataChange,
  userPhone,
  userName,
  onPublish,
  onListingFullyLive,
  onBack,
  onOpenDashboard,
  onGoHome,
}: {
  data: SellWizardData;
  onDataChange: (next: SellWizardData) => void;
  userPhone?: string | null;
  userName?: string | null;
  onPublish: () => Promise<{ listingId: string | null; unpaidId: string | null }>;
  onListingFullyLive: () => void;
  onBack: () => void;
  onOpenDashboard: () => void;
  onGoHome: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [questionDone, setQuestionDone] = useState(false);
  const [fee, setFee] = useState<ListingFeeQuote | null>(null);
  const [unpaidListingId, setUnpaidListingId] = useState<string | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const busyRef = useRef(false);
  const dataRefSafe = useRef(data);
  dataRefSafe.current = data;

  useEffect(() => {
    setQuestion(nextZenoSmsPrompt(userName, data.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const initialStoreId = data.storeId;
  const initialCategory = data.category;
  const initialPrice = data.price;
  const initialQty = data.quantity;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let effectiveStoreId = initialStoreId;
      // _checkStore: never quote or publish into a store that is gone or can't hold it.
      if (effectiveStoreId != null) {
        try {
          const raw = await sellFetch<unknown>("stores/mine");
          if (cancelled) return;
          const store = storeFromJson(raw);
          if (!store || store.id !== effectiveStoreId || !storeMayHold(store, initialCategory)) {
            effectiveStoreId = null;
            onDataChange({ ...dataRefSafe.current, storeId: null });
          }
        } catch {
          // Offline store check: server still validates on create.
        }
      }
      const price = parseKesInput(initialPrice);
      if (price == null || price <= 0) return;
      const parsedQty = Number.parseInt(initialQty, 10);
      const params = new URLSearchParams({
        category: initialCategory,
        price: String(price),
        quantity: String(parsedQty > 0 ? parsedQty : 1),
      });
      if (effectiveStoreId != null) params.set("store_id", effectiveStoreId);
      try {
        const raw = await sellFetch<unknown>(`pricing/listing-fee/quote?${params.toString()}`);
        if (!cancelled) setFee(listingFeeQuoteFromJson(raw));
      } catch {
        // A courtesy quote, never a gate.
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialStoreId, initialCategory, initialPrice, initialQty]);

  const quotesFee =
    unpaidListingId == null &&
    fee != null &&
    fee.feesEnabled &&
    !fee.storeCovered &&
    fee.launchOffer?.eligible !== true;

  const phone = maskedPhone(userPhone);

  const celebrate = () => {
    onListingFullyLive();
    setLive(true);
  };

  const goLive = async () => {
    if (busyRef.current || live) return;
    if (unpaidListingId != null) {
      setPayOpen(true);
      return;
    }
    if (data.smsAlerts == null) {
      setError("Tell Zeno yes or no first.");
      return;
    }
    for (let step = SELL_STEP.photos; step < SELL_STEP.review; step++) {
      if (!isStepComplete(step, data)) {
        setError(`Go back to ${sellStepTitle(step)} - something there still needs an answer.`);
        return;
      }
    }

    busyRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const created = await onPublish();
      if (created.unpaidId) {
        setUnpaidListingId(created.unpaidId);
        setLoading(false);
        busyRef.current = false;
        setPayOpen(true);
        return;
      }
      celebrate();
    } catch (err) {
      if (err instanceof PhotoUploadIncomplete) {
        setError("One of your photos couldn't be uploaded. Check your connection and try again.");
      } else if (err instanceof SellApiError && (err.code === "NETWORK" || err.code === "HTTP_504" || err.status === 504)) {
        setError("No answer from BROKA - your connection may be slow. Tap Go live again: your listing won't be posted twice.");
      } else if (err instanceof Error && err.message) {
        setError(err.message);
      } else {
        setError("Couldn't reach BROKA. Check your connection and try again.");
      }
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  };

  const amount = parseKesInput(data.price);
  const summaryText = `${data.verifiedPhotoIds.length} verified photos · ${amount == null ? "" : formatKes(amount)}${
    data.priceUnit == null ? "" : ` / ${data.priceUnit}`
  } · ${locationText(data)}`;

  return (
    <>
      <SellStepScaffold
        step={10}
        title="Go live"
        loading={loading || live}
        error={error}
        onBack={onBack}
        onNext={() => void goLive()}
        bottom={
          <>
            {quotesFee && fee && (
              <p className="sl-fee-teaser" data-testid="sell-fee-teaser">
                Listing fee KES {formatKesAmount(fee.monthlyFee)} for {periodLabel(fee.periodMonths)}
                {fee.discountPercent > 0 ? ` (${fee.discountPercent}% off)` : ""} - choose {fee.periodMonths === 1 ? "1 to 6" : "2, 4 or 6"} months next.
              </p>
            )}
            <button
              type="button"
              data-testid="sell-go-live"
              className="sl-launch-btn"
              disabled={loading}
              onClick={() => void goLive()}
            >
              {loading ? <span className="sl-spinner sl-spinner-white" aria-label="Posting listing" /> : unpaidListingId ? "PAY TO GO LIVE" : "GO LIVE  🚀"}
            </button>
          </>
        }
      >
        <div className="sl-zeno-hero" aria-hidden="true">
          <span className="sl-ripple sl-ripple-1" />
          <span className="sl-ripple sl-ripple-2" />
          <span className="sl-ripple sl-ripple-3" />
          <span className="sl-orbit sl-orbit-1">💬</span>
          <span className="sl-orbit sl-orbit-2">📲</span>
          <span className="sl-orbit sl-orbit-3">🔔</span>
          <ZenoAvatar size={114} glow={false} />
        </div>

        {question && (
          <StreamingBubble key={question} text={question} onDone={() => setQuestionDone(true)} />
        )}

        <div className={`sl-after-question${questionDone ? " sl-after-visible" : ""}`} aria-hidden={!questionDone}>
          <div className="sl-sms-phone-line">
            {phone && <span>I&apos;d text {phone}</span>}
          </div>
          <SellChoiceCard
            testId="sell-sms-yes"
            emoji="📲"
            title="Yes, SMS me"
            subtitle="One text per buyer, only if you haven't replied - never at night."
            accent="#10B981"
            selected={data.smsAlerts === true}
            disabled={!questionDone}
            onClick={() => {
              setError(null);
              onDataChange({ ...data, smsAlerts: true });
            }}
          />
          <div className="sl-space-label" />
          <SellChoiceCard
            testId="sell-sms-no"
            emoji="🔕"
            title="No thanks, I'll check the app"
            subtitle="You still get notifications in BROKA."
            accent="#3B82F6"
            selected={data.smsAlerts === false}
            disabled={!questionDone}
            onClick={() => {
              setError(null);
              onDataChange({ ...data, smsAlerts: false });
            }}
          />
        </div>

        <div className="sl-space-section" />
        <div className="sl-go-summary" data-testid="sell-go-summary">
          <Verified size={15} color="#A78BFA" aria-hidden="true" />
          <span>{summaryText}</span>
        </div>

        {unpaidListingId != null ? (
          <div className="sl-saved-unpaid" data-testid="sell-saved-unpaid">
            <p>Your listing is saved. Buyers see it once the listing fee is paid.</p>
            <button type="button" className="sl-link-btn" data-testid="sell-pay-later" onClick={onOpenDashboard}>
              Pay later - it waits in your Seller Dashboard
            </button>
          </div>
        ) : fee?.storeCovered ? (
          <div className="sl-mt-12">
            <StoreCoveredBanner
              storeName={fee.storePlan?.storeName}
              planPlaces={fee.storePlan?.places ?? null}
              planFree={fee.storePlan?.free ?? null}
            />
          </div>
        ) : fee?.launchOffer && fee.launchOffer.eligible === true ? (
          <div className="sl-mt-12">
            <LaunchOfferBanner offer={fee.launchOffer} />
          </div>
        ) : fee?.freeListing && !fee.feesEnabled ? (
          <FreeListingNote />
        ) : null}
      </SellStepScaffold>

      {unpaidListingId && (
        <ListingFeeModal
          open={payOpen}
          listingId={unpaidListingId}
          listingName={data.name}
          afterCreate
          defaultPhone={userPhone}
          onClose={() => setPayOpen(false)}
          onPaid={() => {
            setPayOpen(false);
            setUnpaidListingId(null);
            celebrate();
          }}
        />
      )}

      {live && <CelebrationOverlay name={data.name} onDashboard={onOpenDashboard} onHome={onGoHome} />}
    </>
  );
}
