"use client";

import type { ReactNode } from "react";
import { BackButton, ErrorBanner } from "./SellPrimitives";
import { SELL_TOTAL_STEPS, sellStepTitle } from "@/lib/sell/flow";

export function SellStepScaffold({
  step,
  totalSteps = SELL_TOTAL_STEPS,
  title,
  subtitle,
  error,
  loading = false,
  onNext,
  onBack,
  backLabel = "Back",
  nextLabel = "NEXT",
  topBanner,
  bottom,
  children,
  nextIcon,
}: {
  step: number;
  totalSteps?: number;
  title?: string;
  subtitle?: string;
  error?: string | null;
  loading?: boolean;
  onNext?: () => void;
  onBack: () => void;
  backLabel?: string;
  nextLabel?: string;
  topBanner?: ReactNode;
  bottom?: ReactNode;
  children: ReactNode;
  nextIcon?: ReactNode;
}) {
  const heading = title ?? sellStepTitle(step);
  const fraction = Math.max(0.05, Math.min(1, step / totalSteps));
  return (
    <section className="sl-frame" aria-label={`${heading} — step ${step} of ${totalSteps}`} data-testid="sell-step-frame" data-step={step}>
      <div className="sl-stars" aria-hidden="true" />
      <div className="sl-frame-inner">
        <div className="sl-topbar">
          <BackButton label={backLabel} onClick={onBack} disabled={loading} />
          <div className="sl-topbar-heading">
            <div className="sl-kicker">NEW LISTING</div>
            <div className="sl-step-title-row">
              <h1 className="sl-step-title">{heading}</h1>
              <span className="sl-step-pill">{step} / {totalSteps}</span>
            </div>
          </div>
        </div>

        <div className="sl-progress" role="progressbar" aria-label="Listing progress" aria-valuemin={1} aria-valuemax={totalSteps} aria-valuenow={step}>
          <div className="sl-progress-fill" style={{ width: `${fraction * 100}%` }} />
        </div>

        {subtitle && <p className="sl-subtitle">{subtitle}</p>}
        {topBanner && <div className="sl-top-banner-slot">{topBanner}</div>}

        <div className="sl-body">{children}</div>

        {bottom !== undefined ? (
          <div className="sl-bottom">
            {error && <ErrorBanner message={error} />}
            {bottom}
          </div>
        ) : (
          onNext && (
            <div className="sl-bottom">
              {error && <ErrorBanner message={error} />}
              <button type="button" data-testid="sell-next" className="sl-cta" disabled={loading} onClick={onNext}>
                {loading ? <span className="sl-spinner sl-spinner-white" aria-label="Working" /> : <><span>{nextLabel}</span>{nextIcon}</>}
              </button>
            </div>
          )
        )}
      </div>
    </section>
  );
}
