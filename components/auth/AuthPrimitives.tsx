"use client";

import { useId, type ReactNode } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="auth-error" role="alert" data-testid="auth-error">
      <AlertCircle size={18} aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

interface PasswordFieldProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete?: string;
  obscure: boolean;
  onToggleObscure: () => void;
  disabled?: boolean;
  autoFocus?: boolean;
  id?: string;
}

export function PasswordField({
  label,
  value,
  onChange,
  autoComplete = "current-password",
  obscure,
  onToggleObscure,
  disabled = false,
  autoFocus = false,
  id,
}: PasswordFieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <div className="auth-field">
      <label htmlFor={fieldId} className="auth-label">
        {label}
      </label>
      <div className="auth-input-shell">
        <Lock size={17} className="auth-leading-icon" aria-hidden="true" />
        <input
          id={fieldId}
          type={obscure ? "password" : "text"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          disabled={disabled}
          autoFocus={autoFocus}
          className="auth-input"
          placeholder={label}
        />
        <button
          type="button"
          className="auth-eye-btn"
          onClick={onToggleObscure}
          disabled={disabled}
          aria-label={obscure ? `Show ${label.toLowerCase()}` : `Hide ${label.toLowerCase()}`}
          aria-pressed={!obscure}
        >
          {obscure ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  icon?: LucideIcon;
  type?: string;
  hint?: string;
  autoComplete?: string;
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  multiline?: boolean;
  rows?: number;
  maxLength?: number;
}

export function TextFieldWithIcon({
  label,
  value,
  onChange,
  icon: Icon,
  type = "text",
  hint,
  autoComplete,
  placeholder,
  disabled = false,
  autoFocus = false,
  multiline = false,
  rows = 5,
  maxLength = 500,
}: TextFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className="auth-field">
      <label htmlFor={id} className="auth-label">
        {label}
      </label>
      <div className={multiline ? "auth-input-shell align-top" : "auth-input-shell"}>
        {Icon && <Icon size={18} className="auth-leading-icon" aria-hidden="true" />}
        {multiline ? (
          <textarea
            id={id}
            rows={rows}
            value={value}
            disabled={disabled}
            autoFocus={autoFocus}
            maxLength={maxLength}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder ?? label}
            aria-describedby={hint ? hintId : undefined}
            className="auth-input auth-textarea"
          />
        ) : (
          <input
            id={id}
            type={type}
            value={value}
            disabled={disabled}
            autoFocus={autoFocus}
            autoComplete={autoComplete}
            maxLength={maxLength}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder ?? label}
            aria-describedby={hint ? hintId : undefined}
            className="auth-input"
          />
        )}
      </div>
      {hint && (
        <p id={hintId} className="auth-hint">
          {hint}
        </p>
      )}
    </div>
  );
}

/** WizardProgress from wizard_scaffold.dart: dots <= 10 steps, bar above. */
export function WizardProgress({ position, total }: { position: number; total: number }) {
  if (total > 10) {
    const done = position < 0 ? 0 : (position + 1) / total;
    const pct = Math.round(done * 100);
    return (
      <div className="auth-progress-bar-wrap">
        <div className="auth-progress-meta">
          <span>Step {position + 1} of {total}</span>
          <span className="auth-progress-pct">{pct}%</span>
        </div>
        <div
          className="auth-progress-track"
          role="progressbar"
          aria-label="Signup progress"
          aria-valuemin={1}
          aria-valuemax={total}
          aria-valuenow={Math.max(1, position + 1)}
        >
          <div className="auth-progress-fill" style={{ width: `${Math.max(0, done * 100)}%` }} />
        </div>
      </div>
    );
  }
  return (
    <div className="auth-progress-dots" aria-label={`Step ${position + 1} of ${total}`} role="list">
      {Array.from({ length: total }, (_, i) => {
        const done = i < position;
        const current = i === position;
        return (
          <div
            key={i}
            className="auth-progress-dot-seg"
            role="listitem"
            aria-current={current ? "step" : undefined}
            aria-label={done ? `Step ${i + 1} completed` : `Step ${i + 1}${current ? ", current" : ""}`}
          >
            <span
              className={`auth-progress-dot${done || current ? " reached" : ""}${current ? " current" : ""}`}
            >
              {done ? <Check size={12} strokeWidth={3} aria-hidden="true" /> : i + 1}
            </span>
            {i < total - 1 && <span className={`auth-progress-line${done ? " reached" : ""}`} aria-hidden="true" />}
          </div>
        );
      })}
    </div>
  );
}

interface ChoiceCardProps {
  selected: boolean;
  onSelect: () => void;
  icon: LucideIcon;
  title: string;
  body: string;
  testId?: string;
}

export function ChoiceCard({ selected, onSelect, icon: Icon, title, body, testId }: ChoiceCardProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      data-testid={testId}
      className={`auth-choice${selected ? " selected" : ""}`}
    >
      <span className="auth-choice-icon" aria-hidden="true">
        <Icon size={22} />
      </span>
      <span className="auth-choice-copy">
        <span className="auth-choice-title">{title}</span>
        <span className="auth-choice-body">{body}</span>
      </span>
      <span className="auth-choice-radio" aria-hidden="true">
        {selected ? <Check size={13} strokeWidth={3} /> : null}
      </span>
    </button>
  );
}

interface WizardNavButtonsProps {
  onBack?: (() => void) | null;
  onNext: () => void;
  nextLabel: string;
  loading?: boolean;
  nextIcon?: ReactNode;
}

export function WizardNavButtons({
  onBack,
  onNext,
  nextLabel,
  loading = false,
  nextIcon,
}: WizardNavButtonsProps) {
  return (
    <div className="auth-nav-btns">
      {onBack && (
        <button
          type="button"
          className="auth-back-btn"
          onClick={onBack}
          disabled={loading}
          aria-label="Back"
        >
          <ArrowLeft size={18} aria-hidden="true" />
          <span>Back</span>
        </button>
      )}
      <button
        type="button"
        className="auth-cta"
        onClick={() => onNext()}
        disabled={loading}
        aria-busy={loading || undefined}
      >
        {loading ? (
          <>
            <Loader2 size={20} className="auth-spin" aria-hidden="true" />
            <span>Please wait…</span>
          </>
        ) : (
          <>
            <span>{nextLabel}</span>
            {nextIcon ?? <ArrowRight size={19} aria-hidden="true" />}
          </>
        )}
      </button>
    </div>
  );
}
