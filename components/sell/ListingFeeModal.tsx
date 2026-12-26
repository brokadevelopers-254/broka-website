"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, Smartphone, Store, WifiOff } from "lucide-react";
import { ErrorBanner, ModalShell, ModalTopBar } from "./SellPrimitives";
import { sellFetch } from "@/lib/sell/client";
import {
  feeDefaultMonths,
  feeQuoteOption,
  feeReasons,
  formatFeeDate,
  listingFeeQuoteFromJson,
  mpesaPaymentFromJson,
  periodLabel,
  recommendationText,
  type ListingFeeQuote,
} from "@/lib/sell/listing-fee";
import { formatKes, formatKesAmount } from "@/lib/sell/format";
import { randomLocalId } from "@/lib/sell/image-utils";

type Stage = "loading" | "loadFailed" | "choosing" | "mpesa" | "waiting" | "paid";

/** Port of ListingFeeScreen + the M-Pesa checkout step (MPesaCharge). */
export function ListingFeeModal({
  open,
  listingId,
  listingName,
  afterCreate = false,
  defaultPhone,
  onClose,
  onPaid,
}: {
  open: boolean;
  listingId: string;
  listingName: string;
  afterCreate?: boolean;
  defaultPhone?: string | null;
  onClose: () => void;
  onPaid: (paidUntil: string | null) => void;
}) {
  const [stage, setStage] = useState<Stage>("loading");
  const [quote, setQuote] = useState<ListingFeeQuote | null>(null);
  const [months, setMonths] = useState(2);
  const [phone, setPhone] = useState(defaultPhone ?? "");
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const paidUntilRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    setStage("loading");
    setError(null);
    try {
      const res = await sellFetch<unknown>(`pricing/listing-fee/listings/${encodeURIComponent(listingId)}/quote`);
      const q = listingFeeQuoteFromJson(res);
      if (!q) throw new Error("empty");
      setQuote(q);
      setMonths(feeDefaultMonths(q) || q.options[0]?.months || 2);
      setStage("choosing");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Try again.");
      setStage("loadFailed");
    }
  }, [listingId]);

  useEffect(() => {
    if (!open) return;
    setPhone(defaultPhone ?? "");
    setPaymentId(null);
    paidUntilRef.current = null;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, listingId]);

  // Poll M-Pesa payment status every 3s, up to 150s (as ListingFeeScreen).
  useEffect(() => {
    if (stage !== "waiting" || !paymentId) return;
    let stopped = false;
    const startedAt = Date.now();
    const timer = window.setInterval(async () => {
      if (stopped) return;
      try {
        const res = await sellFetch<unknown>(`pricing/listing-fee/payments/${encodeURIComponent(paymentId)}`);
        const p = mpesaPaymentFromJson(res);
        if (p.status === "success") {
          stopped = true;
          window.clearInterval(timer);
          paidUntilRef.current = p.paidUntil;
          setStage("paid");
        } else if (p.status === "failed") {
          stopped = true;
          window.clearInterval(timer);
          setError(p.failureReason || "M-Pesa didn't confirm the payment. You weren't charged - try again.");
          setStage("mpesa");
        } else if (Date.now() - startedAt > 150_000) {
          stopped = true;
          window.clearInterval(timer);
          setError("M-Pesa is taking longer than usual. The payment still lands once M-Pesa confirms it - check again in a moment.");
          setStage("mpesa");
        }
      } catch {
        // Transient network error: keep polling until the window ends.
      }
    }, 3000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [stage, paymentId]);

  useEffect(() => {
    if (stage !== "paid") return;
    if (!afterCreate) return;
    const t = window.setTimeout(() => onPaid(paidUntilRef.current), 1100);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, afterCreate]);

  const chosenOption = quote ? feeQuoteOption(quote, months) : undefined;
  const total = chosenOption?.total ?? 0;
  const title = quote?.state?.status === "ending" || quote?.state?.status === "expired" ? "Renew listing" : "Listing fee";

  const startMpesa = async () => {
    const digits = phone.replace(/[^0-9]/g, "");
    if (digits.length < 9) {
      setError("Enter the M-Pesa phone number to pay from (e.g. 0712 345 678).");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await sellFetch<unknown>("pricing/listing-fee/pay", {
        method: "POST",
        body: { listing_id: listingId, months, phone_number: phone.trim() },
        idempotencyKey: `fee-${listingId}-${months}-${randomLocalId()}`,
      });
      const p = mpesaPaymentFromJson(res);
      if (!p.id) throw new Error("M-Pesa didn't return a payment reference. Try again.");
      setPaymentId(p.id);
      if (p.status === "success") {
        paidUntilRef.current = p.paidUntil;
        setStage("paid");
      } else {
        setStage("waiting");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't reach M-Pesa. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell open={open} onClose={stage === "waiting" || afterCreate ? () => undefined : onClose} label={title} variant="sheet" closeOnBackdrop={false} testId="listing-fee-modal">
      <ModalTopBar
        title={title}
        subtitle={listingName}
        onClose={onClose}
        closeLabel="Close"
      />
      <div className="sl-fee-body">
        {stage === "loading" && (
          <div className="sl-center-pad" aria-live="polite">
            <Loader2 size={28} className="sl-spin" color="#A78BFA" aria-label="Loading quote" />
          </div>
        )}

        {stage === "loadFailed" && (
          <div className="sl-fee-message">
            <WifiOff size={32} color="#8A9BBF" aria-hidden="true" />
            <h3>Couldn&apos;t load the price</h3>
            <p>{error ?? "Try again."}</p>
            <button type="button" className="sl-primary-btn" onClick={() => void load()}>Try again</button>
          </div>
        )}

        {quote && (stage === "choosing" || stage === "mpesa" || stage === "waiting") && (
          <>
            {(quote.storeCovered || quote.storePlan) ? (
              <div className="sl-fee-message">
                <Store size={32} color="#10B981" aria-hidden="true" />
                <h3>Covered by your store plan</h3>
                <p>Listings in your store never pay a listing fee. This one stays live while your store plan is paid.</p>
                <button type="button" className="sl-primary-btn" onClick={() => onPaid(quote.state?.paidUntil ?? null)}>Done</button>
              </div>
            ) : !quote.feesEnabled ? (
              <div className="sl-fee-message">
                <CheckCircle2 size={32} color="#10B981" aria-hidden="true" />
                <h3>{quote.freeListing ? "This listing is free" : "Listing is free right now"}</h3>
                <p>
                  {quote.freeListing && quote.launchOffer
                    ? `Your launch offer covers it: ${quote.launchOffer.freeDays} days free, no payment due.`
                    : "There is nothing to pay while BROKA launches."}
                </p>
                <button type="button" className="sl-primary-btn" onClick={() => onPaid(null)}>Done</button>
              </div>
            ) : stage === "choosing" ? (
              <>
                {quote.listPrice > quote.monthlyFee && (
                  <div className="sl-fee-hero">
                    <div className="sl-fee-list-price">KES {formatKesAmount(quote.listPrice)}</div>
                    <div className="sl-fee-now-price">KES {formatKesAmount(quote.monthlyFee)} <span>for {periodLabel(quote.periodMonths)}</span></div>
                  </div>
                )}
                {feeReasons(quote).map((line) => (
                  <p key={line} className="sl-fee-reason">• {line}</p>
                ))}
                {recommendationText(quote) && (
                  <div className="sl-fee-rec">{recommendationText(quote)}</div>
                )}

                <div className="sl-label sl-mt-20">How long should it stay up?</div>
                <div className="sl-fee-options">
                  {quote.options.map((o) => (
                    <button
                      key={o.months}
                      type="button"
                      data-testid={`fee-months-${o.months}`}
                      className={`sl-fee-option${o.months === months ? " sl-fee-option-on" : ""}`}
                      aria-pressed={o.months === months}
                      onClick={() => setMonths(o.months)}
                    >
                      <span className="sl-fee-option-months">
                        {o.months === 1 ? "1 month" : `${o.months} months`}
                        {o.recommended && <em className="sl-rec-pill">Recommended</em>}
                      </span>
                      <span className="sl-fee-option-price">KES {formatKesAmount(o.total)}</span>
                    </button>
                  ))}
                </div>

                {error && <ErrorBanner message={error} />}
                <button
                  type="button"
                  className="sl-primary-btn sl-mt-14"
                  data-testid="fee-continue"
                  disabled={!chosenOption}
                  onClick={() => {
                    setError(null);
                    setStage("mpesa");
                  }}
                >
                  Continue to payment · KES {formatKesAmount(total)}
                </button>
              </>
            ) : (
              <div className="sl-fee-mpesa">
                <div className="sl-fee-hero">
                  <div className="sl-fee-now-price">{formatKes(total)}</div>
                  <div className="sl-mpesa-sub">Listed for {months === 1 ? "1 month" : `${months} months`} · M-Pesa</div>
                </div>
                <label className="sl-label" htmlFor="fee-phone">M-PESA NUMBER</label>
                <input
                  id="fee-phone"
                  data-testid="fee-phone-input"
                  type="tel"
                  inputMode="tel"
                  className="sl-input"
                  value={phone}
                  disabled={stage === "waiting" || busy}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0712 345 678"
                />
                {stage === "waiting" && (
                  <div className="sl-mpesa-waiting" role="status" data-testid="fee-waiting">
                    <Loader2 size={20} className="sl-spin" color="#10B981" aria-hidden="true" />
                    <div>
                      <strong>Check your phone</strong>
                      <p>Enter your M-Pesa PIN on the prompt sent to {phone}. We&apos;ll bring you back as soon as it lands.</p>
                    </div>
                  </div>
                )}
                {error && <ErrorBanner message={error} />}
                <button
                  type="button"
                  className="sl-primary-btn sl-mt-14"
                  data-testid="fee-pay-mpesa"
                  disabled={busy || stage === "waiting"}
                  onClick={() => void startMpesa()}
                >
                  {busy ? <Loader2 size={18} className="sl-spin" /> : <Smartphone size={18} aria-hidden="true" />}
                  <span>{stage === "waiting" ? "Waiting for M-Pesa…" : `Send M-Pesa prompt · ${formatKes(total)}`}</span>
                </button>
              </div>
            )}
          </>
        )}

        {stage === "paid" && (
          <div className="sl-fee-message" data-testid="fee-paid">
            <CheckCircle2 size={40} color="#10B981" aria-hidden="true" />
            <h3>Paid - buyers can see it</h3>
            <p>
              {paidUntilRef.current
                ? `${listingName} is live until ${formatFeeDate(paidUntilRef.current)}.`
                : `${listingName} is live.`}
            </p>
            {!afterCreate && (
              <button type="button" className="sl-primary-btn" onClick={() => onPaid(paidUntilRef.current)}>Done</button>
            )}
          </div>
        )}
      </div>
    </ModalShell>
  );
}
