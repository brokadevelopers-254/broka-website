"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, Smartphone, Sparkles, TrendingUp, X } from "lucide-react";
import { ErrorBanner, ModalShell } from "./SellPrimitives";
import { ZenoBeforeAfterPreview, ZenoLockedRangePreview } from "./SellBanners";
import { sellFetch, SellApiError } from "@/lib/sell/client";
import {
  describeFeature,
  findUpgradePlan,
  planAllowance,
  PREMIUM_ALL_FEATURES,
  premiumPlansFromJson,
  upsellPitchFor,
  type PremiumPlan,
} from "@/lib/sell/premium";
import { formatKes, formatKesAmount } from "@/lib/sell/format";
import { mpesaPaymentFromJson } from "@/lib/sell/listing-fee";
import { randomLocalId } from "@/lib/sell/image-utils";

let cachedPlans: PremiumPlan[] | null = null;

export interface UpsellOptions {
  message: string;
  upgradeTo?: string | null;
  feature?: string;
  preview?: "beforeAfter" | "lockedRange";
}

/** Port of showPremiumUpsell + PremiumScreen checkout (in-wizard so drafts stay put). */
export function PremiumUpsellModal({
  open,
  options,
  category,
  subcategory,
  defaultPhone,
  onClose,
  onSubscribed,
}: {
  open: boolean;
  options: UpsellOptions | null;
  category: string;
  subcategory?: string | null;
  defaultPhone?: string | null;
  onClose: () => void;
  onSubscribed: () => void;
}) {
  const [plans, setPlans] = useState<PremiumPlan[]>(cachedPlans ?? []);
  const [view, setView] = useState<"pitch" | "plans" | "success">("pitch");
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [months, setMonths] = useState(1);
  const [phone, setPhone] = useState(defaultPhone ?? "");
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !options) return;
    setView("pitch");
    setPhone(defaultPhone ?? "");
    setBusy(false);
    setWaiting(false);
    setError(null);
    const initialPlan = findUpgradePlan(cachedPlans ?? [], options.feature, options.upgradeTo);
    setSelectedPlanId(initialPlan?.id ?? null);
    setMonths(1);

    if (!cachedPlans) {
      sellFetch<unknown>("pricing/plans")
        .then((res) => {
          const parsed = premiumPlansFromJson(res);
          cachedPlans = parsed;
          setPlans(parsed);
          const p = findUpgradePlan(parsed, options.feature, options.upgradeTo);
          if (p) {
            setSelectedPlanId((cur) => cur ?? p.id);
          }
        })
        .catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, options]);

  const pollPayment = useCallback(async (paymentId: string) => {
    const start = Date.now();
    while (Date.now() - start < 150_000) {
      await new Promise((r) => setTimeout(r, 3000));
      try {
        const res = await sellFetch<unknown>(`premium/payments/${encodeURIComponent(paymentId)}`);
        const p = mpesaPaymentFromJson(res);
        if (p.status === "success") {
          setView("success");
          onSubscribed();
          window.setTimeout(() => onClose(), 1500);
          return;
        }
        if (p.status === "failed") {
          setWaiting(false);
          setError(p.failureReason || "M-Pesa didn't confirm the payment. Try again.");
          return;
        }
      } catch {
        // keep polling
      }
    }
    setWaiting(false);
    setError("M-Pesa is taking longer than usual. Once it confirms, your plan turns on automatically.");
  }, [onClose, onSubscribed]);

  if (!options) return null;
  const pitch = upsellPitchFor(options.feature);
  const chosenPlan = plans.find((p) => p.id === selectedPlanId) ?? findUpgradePlan(plans, options.feature, options.upgradeTo);

  const planLinePlan = findUpgradePlan(plans, options.feature, options.upgradeTo);
  const perDay = planLinePlan ? Math.ceil(planLinePlan.monthlyPrice / 30) : 0;
  const also = planLinePlan
    ? PREMIUM_ALL_FEATURES.filter((f) => planAllowance(planLinePlan, f) > 0)
        .map((f) => describeFeature(f, planAllowance(planLinePlan, f)))
        .slice(0, 4)
    : [];

  const selectPlan = (plan: PremiumPlan) => {
    setSelectedPlanId(plan.id);
    setMonths(plan.periods[0]?.months ?? 1);
  };

  const startSubscribe = async () => {
    if (!chosenPlan) return;
    const digits = phone.replace(/[^0-9]/g, "");
    if (digits.length < 9) {
      setError("Enter the M-Pesa phone number to pay from (e.g. 0712 345 678).");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await sellFetch<unknown>("premium/subscribe", {
        method: "POST",
        body: { plan_id: chosenPlan.id, months, phone_number: phone.trim() },
        idempotencyKey: `prem-${chosenPlan.id}-${months}-${randomLocalId()}`,
      });
      const p = mpesaPaymentFromJson(res);
      if (p.status === "success") {
        setView("success");
        onSubscribed();
        window.setTimeout(() => onClose(), 1500);
      } else {
        if (!p.id) throw new SellApiError("M-Pesa didn't return a payment reference.", 502, "NO_PAYMENT_ID");
        setWaiting(true);
        void pollPayment(p.id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't reach M-Pesa. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell open={open} onClose={waiting ? () => undefined : onClose} label={pitch?.headline ?? "BROKA Premium"} variant="sheet" testId="premium-upsell-modal">
      {view === "pitch" && (
        <div className="sl-upsell-sheet">
          <div className="sl-sheet-handle" />
          <div className="sl-upsell-icon" aria-hidden="true">
            {pitch?.icon === "insights" ? <TrendingUp size={30} color="#fff" /> : <Sparkles size={30} color="#fff" />}
          </div>
          <h2 className="sl-upsell-title">{pitch?.headline ?? "BROKA Premium"}</h2>
          <p className="sl-upsell-message" data-testid="upsell-message">{options.message}</p>

          {options.preview === "beforeAfter" && <ZenoBeforeAfterPreview category={category} subcategory={subcategory} />}
          {options.preview === "lockedRange" && <ZenoLockedRangePreview />}

          {pitch && (
            <div className="sl-upsell-points">
              {pitch.points.map((pt) => (
                <div key={pt} className="sl-upsell-point">
                  <CheckCircle2 size={18} color="#10B981" aria-hidden="true" />
                  <span>{pt}</span>
                </div>
              ))}
            </div>
          )}

          {planLinePlan && (
            <div className="sl-upsell-planline" data-testid="upsell-plan">
              <div className="sl-upsell-planline-title">BROKA {planLinePlan.name} · KES {planLinePlan.monthlyPrice} a month</div>
              <div className="sl-upsell-planline-day">About KES {perDay} a day</div>
              {also.length > 0 && <p className="sl-upsell-planline-also">Every month: {also.join(" · ")}</p>}
            </div>
          )}

          <button type="button" className="sl-primary-btn sl-mt-20" data-testid="upsell-see-plans" onClick={() => {
            if (chosenPlan) setMonths(chosenPlan.periods[0]?.months ?? 1);
            setView("plans");
          }}>
            See plans
          </button>
          <button type="button" className="sl-link-btn sl-center-btn" data-testid="upsell-not-now" onClick={onClose}>Not now</button>
        </div>
      )}

      {view === "plans" && (
        <div className="sl-upsell-sheet" data-testid="premium-plans-view">
          <div className="sl-sheet-head">
            <button type="button" className="sl-back-btn" aria-label="Back" onClick={() => !waiting && setView("pitch")}>←</button>
            <strong>BROKA plans</strong>
            <button type="button" className="sl-close-circle" aria-label="Close" onClick={() => !waiting && onClose()}><X size={18} /></button>
          </div>
          <p className="sl-note-text">Cancel any time. Pay securely with M-Pesa; Zeno unlocks as soon as the payment lands.</p>

          {plans.length === 0 ? (
            <div className="sl-center-pad"><Loader2 size={24} className="sl-spin" /></div>
          ) : (
            <div className="sl-plan-list">
              {plans.map((plan) => {
                const selected = plan.id === chosenPlan?.id;
                return (
                  <div key={plan.id} className={`sl-plan-card${selected ? " sl-plan-card-on" : ""}`}>
                    <button type="button" className="sl-plan-pick" onClick={() => selectPlan(plan)} aria-pressed={selected}>
                      <div>
                        <div className="sl-plan-name">BROKA {plan.name}</div>
                        {plan.pitch && <div className="sl-plan-pitch">{plan.pitch}</div>}
                      </div>
                      <div className="sl-plan-price">KES {formatKesAmount(plan.monthlyPrice)}<small>/mo</small></div>
                    </button>
                    {selected && plan.periods.length > 0 && (
                      <div className="sl-period-row">
                        {plan.periods.map((per) => (
                          <button
                            key={per.months}
                            type="button"
                            className={`sl-period-chip${months === per.months ? " sl-period-chip-on" : ""}`}
                            onClick={() => setMonths(per.months)}
                          >
                            {per.months === 1 ? "1 month" : `${per.months} months`}
                            {per.savingPercent > 0 ? ` (-${per.savingPercent}%)` : ""}
                          </button>
                        ))}
                      </div>
                    )}
                    {selected && (
                      <div className="sl-plan-allowances">
                        {PREMIUM_ALL_FEATURES.filter((f) => planAllowance(plan, f) > 0).map((f) => (
                          <span key={f}>✓ {describeFeature(f, planAllowance(plan, f))}</span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {chosenPlan && (
            <>
              <label className="sl-label sl-mt-14" htmlFor="premium-mpesa-phone">M-PESA NUMBER</label>
              <input
                id="premium-mpesa-phone"
                type="tel"
                className="sl-input"
                value={phone}
                disabled={waiting}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0712 345 678"
              />
              {waiting && (
                <div className="sl-mpesa-waiting" role="status">
                  <Loader2 size={20} className="sl-spin" color="#10B981" />
                  <div>
                    <strong>Check your phone</strong>
                    <p>Enter your M-Pesa PIN to finish turning on BROKA {chosenPlan.name}.</p>
                  </div>
                </div>
              )}
              {error && <ErrorBanner message={error} />}
              <button type="button" className="sl-primary-btn sl-mt-14" disabled={busy || waiting} onClick={() => void startSubscribe()}>
                {busy || waiting ? <Loader2 size={18} className="sl-spin" /> : <Smartphone size={18} />}
                <span>
                  {waiting
                    ? "Waiting for M-Pesa…"
                    : `Pay ${formatKes(chosenPlan.periods.find((p) => p.months === months)?.total ?? chosenPlan.monthlyPrice)} with M-Pesa`}
                </span>
              </button>
            </>
          )}
        </div>
      )}

      {view === "success" && (
        <div className="sl-fee-message">
          <CheckCircle2 size={40} color="#10B981" />
          <h3>You&apos;re on BROKA Premium</h3>
          <p>Zeno is ready to help with your listing.</p>
        </div>
      )}
    </ModalShell>
  );
}
