"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";

export function SellCard({
  children,
  highlight = false,
  className = "",
  style,
  testId,
}: {
  children: ReactNode;
  highlight?: boolean;
  className?: string;
  style?: React.CSSProperties;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      className={`sl-card${highlight ? " sl-card-highlight" : ""} ${className}`.trim()}
      style={style}
    >
      {children}
    </div>
  );
}

export function SellLabel({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label className="sl-label" htmlFor={htmlFor}>
      {children}
    </label>
  );
}

export function SellChoiceCard({
  emoji,
  icon,
  title,
  subtitle,
  selected,
  accent = "#8B5CF6",
  onClick,
  testId,
  disabled = false,
}: {
  emoji?: string;
  icon?: ReactNode;
  title: string;
  subtitle: string;
  selected: boolean;
  accent?: string;
  onClick: () => void;
  testId?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={`sl-choice${selected ? " sl-choice-selected" : ""}`}
      style={
        {
          "--choice-accent": accent,
          "--choice-accent-soft": `${accent}38`,
          "--choice-accent-glow": `${accent}24`,
        } as React.CSSProperties
      }
    >
      <span className={`sl-choice-orb${selected ? " sl-choice-orb-selected" : ""}`} aria-hidden="true">
        {icon ?? emoji}
      </span>
      <span className="sl-choice-text">
        <span className="sl-choice-title">{title}</span>
        <span className="sl-choice-sub">{subtitle}</span>
      </span>
      <span
        className={`sl-choice-radio${selected ? " sl-choice-radio-on" : ""}`}
        style={selected ? { background: accent, borderColor: accent } : undefined}
        aria-hidden="true"
      >
        {selected && <Check size={14} strokeWidth={3} color="#fff" />}
      </span>
    </button>
  );
}

export function SellZenoBoostCard({
  icon = "sparkles",
  title,
  benefit,
  onTap,
  badge = null,
  locked = false,
  busy = false,
  footnote,
  cta,
  ribbon,
  testId,
}: {
  icon?: "sparkles" | "insights";
  title: string;
  benefit: string;
  onTap: () => void;
  badge?: string | null;
  locked?: boolean;
  busy?: boolean;
  footnote?: string | null;
  cta?: string | null;
  ribbon?: string | null;
  testId?: string;
}) {
  return (
    <div className="sl-boost-wrap">
      <button
        type="button"
        data-testid={testId}
        disabled={busy}
        onClick={onTap}
        className="sl-boost"
        aria-label={`${title}. ${benefit}${locked && badge ? ` Needs BROKA ${badge}.` : ""}${ribbon ? ` ${ribbon}.` : ""}`}
      >
        <span className="sl-boost-icon" aria-hidden="true">
          {busy ? <span className="sl-spinner sl-spinner-white" /> : icon === "insights" ? <TrendingUp size={18} /> : <Sparkles size={18} />}
        </span>
        <span className="sl-boost-body">
          <span className="sl-boost-title">{title}</span>
          <span className="sl-boost-benefit">{benefit}</span>
          {footnote && <span className="sl-boost-footnote" data-testid="zeno-boost-footnote">{footnote}</span>}
        </span>
        {cta == null ? (
          <ChevronRight size={20} color="#9aa8c7" aria-hidden="true" />
        ) : (
          <span className={`sl-boost-cta${locked ? " sl-boost-cta-locked" : ""}`} aria-hidden="true">
            {busy ? "On it…" : cta}
          </span>
        )}
      </button>
      {ribbon ? (
        <span className="sl-boost-tag sl-boost-tag-free" data-testid="zeno-boost-ribbon" aria-hidden="true">{ribbon}</span>
      ) : badge ? (
        <span className={`sl-boost-tag${locked ? " sl-boost-tag-locked" : ""}`} data-testid="zeno-boost-badge" aria-hidden="true">
          {locked && <Lock size={10} strokeWidth={3} />}
          {badge}
        </span>
      ) : null}
    </div>
  );
}

export function ZenoAvatar({ size = 38, glow = true }: { size?: number; glow?: boolean }) {
  const [src, setSrc] = useState("/assets/zeno-full.webp");
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      aria-hidden="true"
      onError={() => {
        if (src !== "/assets/zeno-icon.png") setSrc("/assets/zeno-icon.png");
      }}
      className={`sl-zeno-avatar${glow ? " sl-zeno-glow" : ""}`}
      style={{ width: size, height: size }}
    />
  );
}

export function BrandLabelValue({ text }: { text: string }) {
  // "Label: value" lines get a bold muted label prefix, as in the app.
  const idx = text.indexOf(": ");
  if (idx > 0 && idx < 42) {
    return (
      <>
        <span className="sl-label-prefix">{text.slice(0, idx + 1)}</span>
        <span>{text.slice(idx + 2)}</span>
      </>
    );
  }
  return <>{text}</>;
}

export function FieldInput({ className = "", ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`sl-input ${className}`.trim()} />;
}

export function FieldTextarea({ className = "", ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`sl-textarea ${className}`.trim()} />;
}

export function ErrorBanner({ message, testId = "sell-error", role = "alert" }: { message: string; testId?: string; role?: "alert" | "status" }) {
  return (
    <div className="sl-error-banner" role={role} data-testid={testId}>
      <span className="sl-error-dot" aria-hidden="true">!</span>
      <span>{message}</span>
    </div>
  );
}

export function BackButton({ label = "Back", onClick, disabled = false }: { label?: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className="sl-back-btn">
      <ChevronLeft size={22} strokeWidth={2.4} />
    </button>
  );
}

/* ── Accessible modal shell (portal, focus trap, Escape, body scroll lock) ── */

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ModalShell({
  open,
  onClose,
  label,
  children,
  variant = "sheet",
  closeOnBackdrop = true,
  testId,
  panelClassName = "",
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
  variant?: "sheet" | "dialog" | "fullscreen";
  closeOnBackdrop?: boolean;
  testId?: string;
  panelClassName?: string;
}) {
  const [mounted, setMounted] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const titleId = useId();

  useEffect(() => setMounted(true), []);

  const stableClose = useCallback(() => onCloseRef.current(), []);

  useEffect(() => {
    if (!open || !mounted) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const timer = window.setTimeout(() => {
      const root = rootRef.current;
      if (!root) return;
      const autofocus = root.querySelector<HTMLElement>("[data-autofocus]");
      const first = root.querySelectorAll<HTMLElement>(FOCUSABLE);
      (autofocus ?? (first.length ? first[0]! : root)).focus?.();
    }, 30);

    const onKeyDown = (e: KeyboardEvent) => {
      // When sheets stack (e.g. Premium plans above a Zeno chat), only the
      // topmost dialog responds to Escape / focus trap.
      const openDialogs = Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"]'));
      const topDialog = openDialogs[openDialogs.length - 1];
      if (topDialog && rootRef.current && topDialog !== rootRef.current && !topDialog.contains(document.activeElement) && e.key === "Escape") {
        return;
      }
      if (topDialog && rootRef.current && topDialog !== rootRef.current && e.key === "Tab") {
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        stableClose();
        return;
      }
      if (e.key !== "Tab" || !rootRef.current) return;
      const items = Array.from(rootRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null || el.getBoundingClientRect().width > 0,
      );
      if (!items.length) {
        e.preventDefault();
        rootRef.current.focus();
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !rootRef.current.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", onKeyDown, true);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open, mounted, stableClose]);

  if (!mounted || !open) return null;

  return createPortal(
    <div
      className={`sl-modal-backdrop sl-modal-backdrop-${variant}`}
      onMouseDown={(e) => {
        if (closeOnBackdrop && e.target === e.currentTarget) stableClose();
      }}
    >
      <div
        ref={rootRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        aria-labelledby={label ? undefined : titleId}
        data-testid={testId}
        tabIndex={-1}
        className={`sl-modal sl-modal-${variant}${panelClassName ? ` ${panelClassName}` : ""}`}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function ModalTopBar({
  title,
  subtitle,
  onClose,
  closeLabel = "Back",
  right,
}: {
  title: ReactNode;
  subtitle?: string;
  onClose: () => void;
  closeLabel?: string;
  right?: ReactNode;
}) {
  return (
    <div className="sl-modal-topbar">
      <BackButton label={closeLabel} onClick={onClose} />
      <div className="sl-modal-topbar-text">
        <div className="sl-modal-topbar-title">{title}</div>
        {subtitle && <div className="sl-modal-topbar-sub">{subtitle}</div>}
      </div>
      {right}
    </div>
  );
}

export function CloseCircleButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="sl-close-circle" aria-label={label} title={label} onClick={onClick}>
      <X size={18} />
    </button>
  );
}
