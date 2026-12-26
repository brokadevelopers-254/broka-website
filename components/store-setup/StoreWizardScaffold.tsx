"use client";

import type { ReactNode } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Info,
  LockKeyhole,
  Rocket,
  Store,
  TriangleAlert,
  X,
} from "lucide-react";

export function WizardProgress({ position, total }: { position: number; total: number }) {
  if (total > 10) {
    const done = position < 0 ? 0 : (position + 1) / total;
    return (
      <div data-testid="store-wizard-bar" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={position + 1} aria-label={`Step ${position + 1} of ${total}`}>
        <div className="ss-progress-labels">
          <span className="ss-progress-step">Step {position + 1} of {total}</span>
          <span className="ss-progress-pct">{Math.round(done * 100)}%</span>
        </div>
        <div className="ss-progress-track">
          <div className="ss-progress-fill" style={{ width: `${done * 100}%` }} />
        </div>
      </div>
    );
  }
  const wide = total <= 7;
  return (
    <div className="ss-dots" data-testid="store-wizard-dots" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={Math.max(1, position + 1)} aria-label={`Step ${Math.max(1, position + 1)} of ${total}`}>
      {Array.from({ length: total }, (_, i) => {
        const done = i < position;
        const current = i === position;
        return (
          <div key={i} className="ss-dot-seg">
            <span
              className={`ss-dot${wide ? " ss-wide" : ""}${done || current ? " ss-dot-current" : ""}${done ? " ss-dot-done" : ""}`}
              aria-label={`Step ${i + 1}${done ? " complete" : current ? " current" : ""}`}
            >
              {done ? <Check size={wide ? 12 : 10} strokeWidth={3} color="#fff" aria-hidden="true" /> : i + 1}
            </span>
            {i < total - 1 && <span className={`ss-dot-line${done ? " ss-dot-line-done" : ""}`} aria-hidden="true" />}
          </div>
        );
      })}
    </div>
  );
}

export function StoreWizardScaffold({
  flowTitle,
  position,
  total,
  title,
  subtitle,
  children,
  onClose,
  onBack,
  onNext,
  nextLabel = "Continue",
  nextIcon,
  loading = false,
  error,
  nextTestId = "store-next",
  backTestId = "store-back",
  stepKey,
}: {
  flowTitle: string;
  position: number;
  total: number;
  title: string;
  subtitle?: string;
  children: ReactNode;
  onClose?: () => void;
  onBack?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  nextIcon?: "arrow" | "rocket" | "check" | "store";
  loading?: boolean;
  error?: string | null;
  nextTestId?: string;
  backTestId?: string;
  stepKey?: string;
}) {
  const icon =
    nextIcon === "rocket" ? <Rocket size={20} aria-hidden="true" /> :
    nextIcon === "check" ? <Check size={20} aria-hidden="true" /> :
    nextIcon === "store" ? <Store size={20} aria-hidden="true" /> :
    <ArrowRight size={20} aria-hidden="true" />;

  return (
    <section className="ss-frame" data-testid="store-wizard-frame" data-step={stepKey} aria-label={`${title} — step ${position + 1} of ${total}`}>
      <div className="ss-topbar">
        <button type="button" className="ss-close-btn" aria-label="Close" title="Close" onClick={onClose} disabled={loading}>
          <X size={24} aria-hidden="true" />
        </button>
        <div className="ss-flow-title">{flowTitle}</div>
      </div>
      <div className="ss-head">
        <WizardProgress position={position} total={total} />
        <h1 className="ss-title">{title}</h1>
        {subtitle ? <p className="ss-subtitle">{subtitle}</p> : null}
      </div>
      <div className="ss-body">{children}</div>
      <div className="ss-bottom">
        {error ? (
          <div className="ss-error-banner" role="alert" data-testid="store-error">
            <AlertCircle size={16} color="#F87171" aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{error}</span>
          </div>
        ) : null}
        <div className="ss-nav-row">
          {onBack ? (
            <button type="button" className="ss-back-btn" onClick={onBack} disabled={loading} aria-label="Back" data-testid={backTestId}>
              <ArrowLeft size={20} aria-hidden="true" />
              <span>Back</span>
            </button>
          ) : null}
          {onNext ? (
            <button type="button" className="ss-cta" onClick={onNext} disabled={loading} data-testid={nextTestId}>
              {loading ? (
                <span className="ss-spinner" role="status" aria-label="Working" />
              ) : (
                <>
                  <span>{nextLabel}</span>
                  {icon}
                </>
              )}
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export function FieldLabel({ children }: { children: ReactNode }) {
  return <span className="ss-label">{children}</span>;
}

export function Hint({
  text,
  tone = "default",
  icon = "info",
}: {
  text: string;
  tone?: "default" | "warning" | "plain";
  icon?: "info" | "lock" | "store" | "warn";
}) {
  const ic = icon === "lock" ? <LockKeyhole size={18} aria-hidden="true" /> :
    icon === "warn" ? <TriangleAlert size={18} aria-hidden="true" /> :
    icon === "store" ? <Store size={18} aria-hidden="true" /> :
    <Info size={18} aria-hidden="true" />;
  const color = tone === "warning" ? "#F59E0B" : tone === "plain" ? "#A5B4D4" : "#A78BFA";
  return (
    <div className={`ss-hint${tone === "warning" ? " ss-hint-warning" : ""}`}>
      <span style={{ color, flexShrink: 0, marginTop: 1 }}>{ic}</span>
      <span>{text}</span>
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  hint,
  maxLength,
  multiline = false,
  rows = 3,
  icon,
  prefixText,
  type = "text",
  autoFocus = false,
  onBlur,
  onSubmitEnter,
  inputFilter,
  fieldTestId,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  maxLength?: number;
  multiline?: boolean;
  rows?: number;
  icon?: ReactNode;
  prefixText?: string;
  type?: string;
  autoFocus?: boolean;
  onBlur?: () => void;
  onSubmitEnter?: () => void;
  inputFilter?: (v: string) => string;
  fieldTestId?: string;
}) {
  const id = useStableFieldId(label, fieldTestId);
  return (
    <div className="ss-input-box">
      <label htmlFor={id} className="ss-input-label">{label}</label>
      <div className={`ss-input-row${prefixText ? " ss-input-row-prefix" : ""}`}>
        {icon ? <span className="ss-input-icon" aria-hidden="true">{icon}</span> : null}
        {prefixText ? <span className="ss-prefix">{prefixText}</span> : null}
        {multiline ? (
          <textarea
            id={id}
            data-testid={fieldTestId}
            className="ss-textarea"
            style={{ minHeight: rows * 22 + 20 }}
            value={value}
            maxLength={maxLength}
            placeholder={hint}
            onChange={(e) => onChange(e.target.value)}
            rows={rows}
          />
        ) : (
          <input
            id={id}
            data-testid={fieldTestId}
            className="ss-input"
            type={type}
            value={value}
            maxLength={maxLength}
            placeholder={hint}
            autoFocus={autoFocus}
            autoComplete="off"
            onBlur={onBlur}
            onKeyDown={(e) => {
              if (e.key === "Enter" && onSubmitEnter) {
                e.preventDefault();
                onSubmitEnter();
              }
            }}
            onChange={(e) => onChange(inputFilter ? inputFilter(e.target.value) : e.target.value)}
          />
        )}
      </div>
      {maxLength != null && (
        <span className="ss-count">{value.length}/{maxLength}</span>
      )}
    </div>
  );
}

import { useId } from "react";
function useStableFieldId(label: string, testId?: string) {
  const id = useId();
  return testId ? `${testId}-input` : `${label.replace(/\W+/g, "-").toLowerCase()}-${id}`;
}

export function InitialBadge({ name, size = 48 }: { name: string; size?: number }) {
  const ch = name.trim() ? Array.from(name.trim())[0]!.toUpperCase() : "?";
  return (
    <span className="ss-initial-badge" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">
      {ch}
    </span>
  );
}
