"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  Eye,
  EyeOff,
  Info,
  Phone,
  ShieldCheck,
  Smartphone,
  Store as StoreIcon,
  Wallet,
  WifiOff,
} from "lucide-react";
import { formatKesAmount } from "@/lib/sell/format";
import { launchOfferFromJson, type LaunchOffer } from "@/lib/sell/listing-fee";
import { friendlyStoreError, newIdempotencyKey, storeFetch } from "@/lib/store-setup/api";
import {
  formatPaidDate,
  planPeriod,
  storeBillingQuoteFromJson,
  storePlanPaymentFromJson,
  type StoreBillingQuote,
} from "@/lib/store-setup/types";
import { OfferStateLine } from "./LaunchOfferViews";

type Screen = "plan" | "method" | "mpesa";
type MpesaStage = "ready" | "prompting" | "waiting" | "slow" | "paid";

export function StoreBillingFlow({
  storeId,
  storeName,
  initialPhone = "",
  pollEveryMs = 3000,
  giveUpAfterMs = 150000,
  onClose,
}: {
  storeId: string;
  storeName: string;
  initialPhone?: string | null;
  pollEveryMs?: number;
  giveUpAfterMs?: number;
  onClose: (paid: boolean) => void;
}) {
  const [stage, setStage] = useState<"loading" | "loadFailed" | "ready">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [quote, setQuote] = useState<StoreBillingQuote | null>(null);
  const [months, setMonths] = useState(2);
  const [size, setSize] = useState(20);
  const [sizeText, setSizeText] = useState("20");
  const [sizing, setSizing] = useState(false);
  const [storeOffer, setStoreOffer] = useState<LaunchOffer | null>(null);
  const [screen, setScreen] = useState<Screen>("plan");
  const [mpesaStage, setMpesaStage] = useState<MpesaStage>("ready");
  const [phone, setPhone] = useState(initialPhone || "");
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState(0);
  const [paidUntil, setPaidUntil] = useState<string | null>(null);
  const [slowRetryTick, setSlowRetryTick] = useState(0);

  const quoteSeqRef = useRef(0);
  const sizeDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sizeFocusedRef = useRef(false);
  const attemptKeyRef = useRef<string | null>(null);
  const startedAtRef = useRef<number>(0);
  const checkingRef = useRef(false);

  const priceSize = useCallback(async (base: StoreBillingQuote, targetSize: number, first = false) => {
    if (!first) setSizing(true);
    const seq = ++quoteSeqRef.current;
    try {
      const raw = await storeFetch<unknown>(`stores/${encodeURIComponent(storeId)}/billing?listings=${targetSize}`);
      const priced = storeBillingQuoteFromJson(raw);
      if (!priced) throw new Error("Missing plan quote.");
      if (seq !== quoteSeqRef.current) return;
      setQuote(priced);
      const nextSize = priced.plan?.listings ?? targetSize;
      setSize(nextSize);
      if (!sizeFocusedRef.current) setSizeText(String(nextSize));
      setMonths((prevMonths) => {
        const options = priced.monthsOptions;
        if (options.includes(prevMonths)) return prevMonths;
        return options.includes(2) ? 2 : options[0] ?? 2;
      });
      setStage("ready");
      setSizing(false);
    } catch (err) {
      if (seq !== quoteSeqRef.current) return;
      if (first) {
        setLoadError(friendlyStoreError(err, "Try again."));
        setStage("loadFailed");
      }
      setSizing(false);
    }
  }, [storeId]);

  const load = useCallback(async () => {
    setStage("loading");
    setLoadError(null);
    try {
      const raw = await storeFetch<unknown>(`stores/${encodeURIComponent(storeId)}/billing`);
      const base = storeBillingQuoteFromJson(raw);
      if (!base) throw new Error("Couldn't load your plan.");
      const min = Math.max(base.rateCard.minListings, 1);
      const initialSize = Math.max(base.liveListings, min);
      await priceSize(base, initialSize, true);
    } catch (err) {
      setLoadError(friendlyStoreError(err, "Try again."));
      setStage("loadFailed");
    }
  }, [priceSize, storeId]);

  useEffect(() => {
    void load();
    void (async () => {
      try {
        const offers = await storeFetch<{ store_free?: unknown }>("pricing/launch-offers");
        setStoreOffer(launchOfferFromJson(offers.store_free));
      } catch {
        // Offer line is optional.
      }
    })();
  }, [load]);

  const chooseSize = useCallback((n: number) => {
    const q = quote;
    if (!q) return;
    const clamped = Math.max(q.rateCard.minListings, Math.min(q.rateCard.maxListings, n));
    if (clamped === q.plan?.listings && !sizing) return;
    setSize(clamped);
    setSizeText(String(clamped));
    void priceSize(q, clamped);
  }, [priceSize, quote, sizing]);

  const onSizeTyped = (raw: string) => {
    setSizeText(raw);
    if (sizeDebounceRef.current) clearTimeout(sizeDebounceRef.current);
    sizeDebounceRef.current = setTimeout(() => {
      const digits = raw.replace(/\D/g, "");
      const parsed = Number.parseInt(digits, 10);
      if (digits && Number.isFinite(parsed)) chooseSize(parsed);
    }, 600);
  };

  useEffect(() => () => { if (sizeDebounceRef.current) clearTimeout(sizeDebounceRef.current); }, []);

  const period = quote ? planPeriod(quote, months) : null;
  const total = period?.amount ?? 0;

  // Poll payment status while waiting.
  useEffect(() => {
    if (screen !== "mpesa" || mpesaStage !== "waiting" || !paymentId) return;
    startedAtRef.current = Date.now();
    let cancelled = false;

    const check = async () => {
      if (checkingRef.current || cancelled) return;
      checkingRef.current = true;
      try {
        const raw = await storeFetch<unknown>(`stores/${encodeURIComponent(storeId)}/billing/payments/${encodeURIComponent(paymentId)}`);
        if (cancelled) return;
        const p = storePlanPaymentFromJson(raw);
        if (p.status === "success") {
          setPaidUntil(p.paidUntil);
          setMpesaStage("paid");
          return;
        }
        if (p.status !== "pending") {
          setMpesaStage("ready");
          setCheckoutError("M-Pesa didn't complete the payment. Nothing was charged - try again.");
          return;
        }
      } catch {
        // Network hiccup during polling keeps waiting until giveUpAfterMs.
      } finally {
        checkingRef.current = false;
      }
      if (!cancelled && Date.now() - startedAtRef.current >= giveUpAfterMs) {
        setMpesaStage("slow");
      }
    };

    const timer = setInterval(() => void check(), pollEveryMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [screen, mpesaStage, paymentId, pollEveryMs, giveUpAfterMs, slowRetryTick, storeId]);

  const pay = async () => {
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 9) {
      setCheckoutError("Enter the Safaricom number to pay from, e.g. 0712 345 678.");
      return;
    }
    const sizeNow = quote?.plan?.listings ?? size;
    attemptKeyRef.current ??= newIdempotencyKey();
    setMpesaStage("prompting");
    setCheckoutError(null);
    try {
      const raw = await storeFetch<unknown>(`stores/${encodeURIComponent(storeId)}/billing/pay`, {
        method: "POST",
        body: { listings: sizeNow, months, phone_number: phone.trim() },
        idempotencyKey: attemptKeyRef.current,
      });
      const p = storePlanPaymentFromJson(raw);
      setPaymentId(p.id);
      setPaymentAmount(p.amount || total);
      attemptKeyRef.current = null;
      setMpesaStage("waiting");
    } catch (err) {
      setMpesaStage("ready");
      setCheckoutError(friendlyStoreError(err, "Couldn't start the M-Pesa payment. Try again."));
      attemptKeyRef.current = null;
    }
  };

  const header = (title: string, onBack?: () => void, icon = <StoreIcon size={18} />) => (
    <div className="ss-checkout-head">
      {onBack ? (
        <button type="button" className="ss-close-btn" aria-label="Back" title="Back" onClick={onBack} style={{ color: "#E3D9F7" }}>
          <ChevronLeft size={24} aria-hidden="true" />
        </button>
      ) : (
        <button type="button" className="ss-close-btn" aria-label="Close" title="Close" onClick={() => onClose(false)} style={{ color: "#E3D9F7" }}>
          <ChevronLeft size={24} aria-hidden="true" />
        </button>
      )}
      <span className="ss-checkout-icon" aria-hidden="true">{icon}</span>
      <span className="ss-checkout-title">{title}</span>
    </div>
  );

  const summaryCard = (
    <div className="ss-checkout-card" data-testid="checkout-summary">
      <div style={{ fontSize: 15, fontWeight: 800, color: "#E3D9F7" }}>Store plan</div>
      <div style={{ fontSize: 12.5, color: "#A5B4D4", marginTop: 2 }}>{storeName}</div>
      {quote?.plan && period ? (
        <>
          <div className="ss-order-line">
            <span>{quote.plan.listings} listings · {months} {months === 1 ? "month" : "months"}</span>
            <span style={{ color: "#E3D9F7", fontWeight: 700 }}>KES {formatKesAmount(period.total)}</span>
          </div>
          {period.setupFee > 0 && (
            <div className="ss-order-line">
              <span>Opening fee (one-off)</span>
              <span style={{ color: "#E3D9F7", fontWeight: 700 }}>KES {formatKesAmount(period.setupFee)}</span>
            </div>
          )}
        </>
      ) : null}
      <div className="ss-order-total">
        <span>Total</span>
        <span data-testid="checkout-total" style={{ fontSize: 20, fontWeight: 900 }}>KES {formatKesAmount(total)}</span>
      </div>
    </div>
  );

  if (screen === "method" && quote?.plan && period) {
    return (
      <section className="ss-frame" aria-label="Payment method">
        {header("Payment method", () => setScreen("plan"), <Wallet size={17} />)}
        <div className="ss-checkout-body">
          <div>
            <div className="ss-checkout-label">Choose how to pay</div>
            <p style={{ fontSize: 12.5, color: "#A5B4D4", margin: "4px 0 0" }}>Pick a method to continue.</p>
          </div>
          <button type="button" className="ss-method-tile" data-testid="method-mpesa" onClick={() => { setMpesaStage("ready"); setScreen("mpesa"); }}>
            <span className="ss-row-icon" style={{ background: "rgba(16,185,129,0.16)", color: "#34D399" }} aria-hidden="true"><Smartphone size={20} /></span>
            <span style={{ flex: 1 }}>
              <span className="ss-row-title" style={{ display: "block" }}>M-Pesa</span>
              <span className="ss-row-val" style={{ display: "block" }}>A prompt comes to your phone - enter your PIN to pay.</span>
            </span>
          </button>
          <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#A5B4D4", fontSize: 11.5 }}>
            <Info size={14} aria-hidden="true" />
            <span>More ways to pay are on the way.</span>
          </div>
          <div style={{ height: 8 }} />
          <div className="ss-checkout-label">You&apos;re paying for</div>
          {summaryCard}
        </div>
      </section>
    );
  }

  if (screen === "mpesa" && quote?.plan) {
    const ready = mpesaStage === "ready" || mpesaStage === "prompting";
    return (
      <section className="ss-frame" aria-label="Pay with M-Pesa">
        {header("Pay with M-Pesa", ready && mpesaStage !== "prompting" ? () => setScreen("method") : undefined, <Phone size={17} />)}
        <div className="ss-checkout-body">
          {mpesaStage === "waiting" && (
            <div className="ss-status-hero" data-testid="checkout-waiting" role="status">
              <Smartphone size={44} color="#10B981" aria-hidden="true" />
              <div className="ss-status-hero-title">Check your phone</div>
              <p className="ss-status-hero-body">
                We sent an M-Pesa prompt to {phone.trim()}. Enter your PIN to pay KES {formatKesAmount(paymentAmount || total)}. This screen updates as soon as M-Pesa confirms.
              </p>
              <span className="ss-spinner ss-spinner-violet" aria-hidden="true" />
            </div>
          )}

          {mpesaStage === "slow" && (
            <div className="ss-status-hero" data-testid="checkout-slow">
              <Info size={40} color="#F59E0B" aria-hidden="true" />
              <div className="ss-status-hero-title">Waiting for M-Pesa</div>
              <p className="ss-status-hero-body">
                M-Pesa hasn&apos;t confirmed yet. If you entered your PIN, it goes through as soon as M-Pesa does - you can close this and come back.
              </p>
              <button type="button" className="ss-btn-solid" onClick={() => { setMpesaStage("waiting"); setSlowRetryTick((n) => n + 1); }}>Check again</button>
            </div>
          )}

          {mpesaStage === "paid" && (
            <div className="ss-status-hero" data-testid="checkout-paid">
              <CheckCircle2 size={52} color="#10B981" aria-hidden="true" />
              <div className="ss-status-hero-title">Plan paid - your store is on</div>
              <p className="ss-status-hero-body">
                {paidUntil ? `${storeName} is visible to buyers until ${formatPaidDate(paidUntil)}.` : `${storeName} is visible to buyers again.`}
              </p>
              <button type="button" className="ss-btn-solid" data-testid="checkout-done" onClick={() => onClose(true)}>Done</button>
            </div>
          )}

          {ready && (
            <>
              <div className="ss-checkout-label">M-Pesa number</div>
              <div className="ss-checkout-card" style={{ borderColor: "rgba(16,185,129,0.4)", padding: "6px 12px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <Smartphone size={22} color="#34D399" aria-hidden="true" />
                  <input
                    type="tel"
                    aria-label="M-Pesa number"
                    data-testid="mpesa-phone"
                    className="ss-input ss-mpesa-input"
                    placeholder="0712 345 678"
                    value={phone}
                    disabled={mpesaStage === "prompting"}
                    onChange={(e) => { setPhone(e.target.value.replace(/[^0-9+ ]/g, "")); setCheckoutError(null); }}
                  />
                </div>
              </div>
              <p style={{ fontSize: 11.5, color: "#A5B4D4", margin: 0 }}>The payment prompt goes to this number. Tap it to pay from a different line.</p>
              {checkoutError ? <p data-testid="checkout-error" role="alert" className="ss-err" style={{ fontSize: 12.5, fontWeight: 600, margin: 0 }}>{checkoutError}</p> : null}
              <div style={{ height: 10 }} />
              <div className="ss-checkout-label">You&apos;re paying for</div>
              {summaryCard}
            </>
          )}
        </div>
        {ready && (
          <div className="ss-bottom">
            <button type="button" className="ss-cta ss-cta-standalone" style={{ minHeight: 54, fontSize: 15.5 }} data-testid="mpesa-pay" disabled={mpesaStage === "prompting"} onClick={() => void pay()}>
              {mpesaStage === "prompting" ? <span className="ss-spinner" role="status" aria-label="Working" /> : `Pay KES ${formatKesAmount(total)}`}
            </button>
          </div>
        )}
      </section>
    );
  }

  const q = quote;
  const active = q?.current.active === true;

  return (
    <section className="ss-frame" aria-label="Store plan" data-testid="store-billing-screen">
      {header("Store plan", () => onClose(false))}
      {stage === "loading" && (
        <div className="ss-center-state"><span className="ss-spinner ss-spinner-violet" style={{ width: 32, height: 32 }} aria-label="Loading plan" /></div>
      )}

      {stage === "loadFailed" && (
        <div className="ss-status-hero" data-testid="store-billing-load-failed">
          <WifiOff size={40} color="#A5B4D4" aria-hidden="true" />
          <div className="ss-status-hero-title">Couldn&apos;t load your plan</div>
          <p className="ss-status-hero-body">{loadError || "Try again."}</p>
          <button type="button" className="ss-btn-solid" onClick={() => void load()}>Try again</button>
        </div>
      )}

      {stage === "ready" && q && (
        <>
          <div className="ss-checkout-body">
            <div style={{ fontSize: 13, color: "#A5B4D4" }}>{storeName}</div>

            {q.current.active && !q.plan ? (
              <div className="ss-status-hero">
                <CheckCircle2 size={40} color="#10B981" aria-hidden="true" />
                <div className="ss-status-hero-title">Your plan is paid up</div>
                <p className="ss-status-hero-body">{q.current.paidUntil ? `Buyers can see your store until ${formatPaidDate(q.current.paidUntil)}.` : "Buyers can see your store."}</p>
                <button type="button" className="ss-btn-solid" onClick={() => onClose(false)}>Done</button>
              </div>
            ) : (
              <>
                <div className="ss-checkout-card" style={{ borderColor: active ? "rgba(16,185,129,0.45)" : "rgba(245,158,11,0.45)" }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                    {active ? <Eye size={22} color="#10B981" aria-hidden="true" /> : <EyeOff size={22} color="#F59E0B" aria-hidden="true" />}
                    <div style={{ flex: 1 }}>
                      <div data-testid="store-billing-status" style={{ fontSize: 15, fontWeight: 800, color: "#E3D9F7" }}>
                        {active ? "Your store is on" : "Your store is offline"}
                      </div>
                      <p style={{ fontSize: 12.5, lineHeight: 1.4, color: "#A5B4D4", margin: "3px 0 0" }}>
                        {active
                          ? `Buyers can see ${storeName} and its products${q.current.paidUntil ? ` until ${formatPaidDate(q.current.paidUntil)}` : ""}.`
                          : `Buyers can't see ${storeName} or its products until the plan is paid. Your link, products and settings are all kept.`}
                      </p>
                    </div>
                  </div>
                </div>

                {q.launchOfferClaimed ? (
                  <div className="ss-offer-banner" data-testid="store-launch-claimed">
                    <ShieldCheck size={22} color="#34D399" aria-hidden="true" />
                    <p style={{ fontSize: 12.5, lineHeight: 1.4, color: "#E3D9F7", margin: 0, fontWeight: 600 }}>
                      Free setup — launch offer. One of the first free stores claimed this shop, so no opening fee was charged. Renewals after the free period are paid as usual.
                    </p>
                  </div>
                ) : (
                  <OfferStateLine offer={storeOffer} existingStore />
                )}

                {q.plan && (
                  <>
                    <div className="ss-checkout-card" style={{ borderColor: "rgba(139,92,246,0.45)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <StoreIcon size={22} color="#A78BFA" aria-hidden="true" />
                        <div style={{ flex: 1 }}>
                          <div data-testid="store-billing-plan" style={{ fontSize: 15, fontWeight: 800, color: "#E3D9F7" }}>
                            {q.rateCard.name} · {size} listings
                          </div>
                          {q.liveListings > 1 && <div style={{ fontSize: 12.5, color: "#A5B4D4" }}>{q.liveListings} live now</div>}
                        </div>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 14 }}>
                        <label htmlFor="store-billing-size" style={{ fontSize: 12, color: "#A5B4D4" }}>Listings</label>
                        <input
                          id="store-billing-size"
                          type="number"
                          inputMode="numeric"
                          data-testid="store-billing-size-field"
                          value={sizeText}
                          min={q.rateCard.minListings}
                          max={q.rateCard.maxListings}
                          onFocus={() => { sizeFocusedRef.current = true; }}
                          onBlur={() => {
                            sizeFocusedRef.current = false;
                            setSizeText(String(quote?.plan?.listings ?? size));
                          }}
                          onChange={(e) => onSizeTyped(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              if (sizeDebounceRef.current) clearTimeout(sizeDebounceRef.current);
                              const parsed = Number.parseInt(sizeText.replace(/\D/g, ""), 10);
                              if (Number.isFinite(parsed)) chooseSize(parsed);
                            }
                          }}
                          className="ss-input"
                          style={{ background: "rgba(3,4,10,0.5)", borderRadius: 8, padding: "8px 10px", border: "1px solid #1E2D47", flex: 1 }}
                        />
                        <span style={{ fontSize: 13, color: "#A5B4D4" }}>listings</span>
                      </div>

                      <input
                        type="range"
                        aria-label="Plan listings"
                        data-testid="store-billing-size-slider"
                        className="ss-slider"
                        min={q.rateCard.minListings}
                        max={q.rateCard.maxListings}
                        value={size}
                        onChange={(e) => { setSize(Number(e.target.value)); setSizeText(e.target.value); }}
                        onMouseUp={(e) => chooseSize(Number((e.target as HTMLInputElement).value))}
                        onTouchEnd={(e) => chooseSize(Number((e.target as HTMLInputElement).value))}
                        onKeyUp={(e) => chooseSize(Number((e.target as HTMLInputElement).value))}
                      />
                      {sizing && <p style={{ fontSize: 11.5, color: "#A5B4D4", margin: "0 0 4px" }}>Pricing that size...</p>}
                      <div className="ss-chip-wrap" style={{ gap: 6, marginTop: 4 }}>
                        {[20, 30, 50, 100, 150, 250, 500, 1000]
                          .filter((n) => n >= q.rateCard.minListings && n <= q.rateCard.maxListings)
                          .map((n) => (
                            <button
                              key={n}
                              type="button"
                              aria-pressed={size === n}
                              data-testid={`store-billing-size-${n}`}
                              className={`ss-filter-chip${size === n ? " ss-selected" : ""}`}
                              disabled={sizing}
                              onClick={() => chooseSize(n)}
                            >
                              {n}
                            </button>
                          ))}
                      </div>
                      <p style={{ fontSize: 11.5, color: "#A5B4D4", margin: "8px 0 0" }}>From {q.rateCard.minListings} to {q.rateCard.maxListings} listings.</p>
                    </div>

                    <p style={{ fontSize: 12.5, lineHeight: 1.4, color: "#A5B4D4", margin: 0 }}>
                      {q.setupFee > 0
                        ? `Plus a one-off KES ${formatKesAmount(q.setupFee)} opening fee. Pay for ${q.setupFeeWaivedFromMonths} months or more and it is waived.`
                        : q.rateCard.id === "goods"
                          ? "No opening fee on online stores - you only pay the plan."
                          : "Opening fee already paid."}
                    </p>

                    <div style={{ marginTop: 8 }}>
                      <div className="ss-checkout-label">Billed every 2 months - how far ahead?</div>
                      <p style={{ fontSize: 12, color: "#A5B4D4", margin: "4px 0 10px" }}>Prices below are totals for the whole period.</p>
                      {q.monthsOptions.map((m) => {
                        const p = planPeriod(q, m);
                        if (!p) return null;
                        const selected = months === m;
                        const monthsLabel = p.months === 1 ? "1 month" : `${p.months} months`;
                        return (
                          <button
                            key={m}
                            type="button"
                            data-testid={`store-billing-months-${m}`}
                            aria-pressed={selected}
                            className={`ss-month-opt${selected ? " ss-selected" : ""}`}
                            onClick={() => setMonths(m)}
                          >
                            <span style={{ color: selected ? "#C4B5FD" : "#A5B4D4" }} aria-hidden="true">{selected ? "◉" : "○"}</span>
                            <span style={{ flex: 1, minWidth: 0 }}>
                              <span style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                                <span className="ss-month-name">{monthsLabel}</span>
                                {p.setupFee === 0 && q.setupFee > 0 && <span className="ss-waive-pill">Opening fee waived</span>}
                              </span>
                              {p.savingPercent > 0 && <span className="ss-mid" data-testid={`store-billing-save-${m}`} style={{ display: "block", fontSize: 11.5, marginTop: 2 }}>Save {p.savingPercent}%</span>}
                              {p.setupFee > 0 && <span className="ss-mid" style={{ display: "block", fontSize: 11.5 }}>+ KES {formatKesAmount(p.setupFee)} opening fee</span>}
                            </span>
                            <span style={{ textAlign: "right" }}>
                              <span className="ss-month-amount" style={{ display: "block", color: selected ? "#C4B5FD" : "#E3D9F7" }}>KES {formatKesAmount(p.amount)}</span>
                              <span className="ss-month-for">for {monthsLabel}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </>
            )}
          </div>

          {q.plan && period && !(q.current.active && !q.plan) && (
            <div className="ss-bottom">
              <button type="button" className="ss-cta ss-cta-standalone" style={{ minHeight: 54, fontSize: 15.5 }} data-testid="store-billing-continue" disabled={total <= 0} onClick={() => setScreen("method")}>
                Continue to payment · KES {formatKesAmount(total)}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
