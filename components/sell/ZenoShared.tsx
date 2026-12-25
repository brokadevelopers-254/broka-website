"use client";

import { ArrowUp, CheckCircle2, FolderOpen, Lock, Sparkles, TrendingUp, Verified } from "lucide-react";
import { ZenoAvatar } from "./SellPrimitives";
import { BrandLabelValue } from "./SellPrimitives";
import { formatKes, formatKesAmount } from "@/lib/sell/format";
import type { ZenoComparables, ZenoPriceRange, ZenoQuestion } from "@/lib/sell/zeno";

export interface ZenoChatMessage {
  id: string;
  fromZeno: boolean;
  text: string;
  questions?: ZenoQuestion[];
  photoUrl?: string;
}

export function ZenoChatHeader({
  subtitle,
  onBack,
  backLabel = "Back",
}: {
  subtitle: string;
  onBack: () => void;
  backLabel?: string;
}) {
  return (
    <div className="sl-zchat-header">
      <button type="button" className="sl-back-btn" onClick={onBack} aria-label={backLabel} title={backLabel}>
        ←
      </button>
      <ZenoAvatar size={38} />
      <div className="sl-zchat-head-text">
        <div className="sl-zchat-title">Zeno</div>
        <div className="sl-zchat-sub">{subtitle}</div>
      </div>
    </div>
  );
}

export function ZenoBubble({ message }: { message: ZenoChatMessage }) {
  if (message.photoUrl) {
    return (
      <div className="sl-zphoto-row">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={message.photoUrl} alt="Photo Zeno is reading" className="sl-zphoto" />
      </div>
    );
  }
  return (
    <div className={`sl-zmsg${message.fromZeno ? " sl-zmsg-zeno" : " sl-zmsg-user"}`}>
      {message.fromZeno && <ZenoAvatar size={28} />}
      <div className={`sl-zbubble${message.fromZeno ? " sl-zbubble-zeno" : " sl-zbubble-user"}`}>
        <p className="sl-zbubble-text">{message.text}</p>
        {(message.questions ?? []).map((q, i) => (
          <p key={`${q.label}-${i}`} className="sl-zquestion" data-testid={`zeno-question-${q.label}`}>
            {i + 1}. {q.question}
          </p>
        ))}
      </div>
    </div>
  );
}

export function ZenoTypingBubble({ caption }: { caption?: string | null }) {
  return (
    <div className="sl-ztyping-wrap" aria-live="polite">
      <div className="sl-zmsg sl-zmsg-zeno">
        <ZenoAvatar size={28} />
        <div className="sl-zbubble sl-zbubble-zeno sl-ztyping-bubble" aria-label="Zeno is typing">
          <span /><span /><span />
        </div>
      </div>
      {caption && <p className="sl-ztyping-caption">{caption}</p>}
    </div>
  );
}

export function ZenoComposer({
  value,
  onChange,
  onSend,
  hint,
  disabled = false,
  testId = "zeno-composer-input",
  sendTestId = "zeno-composer-send",
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  hint: string;
  disabled?: boolean;
  testId?: string;
  sendTestId?: string;
}) {
  return (
    <div className="sl-zcomposer">
      <input
        type="text"
        data-testid={testId}
        className="sl-zcomposer-input"
        placeholder={hint}
        aria-label={hint}
        value={value}
        maxLength={1500}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (!disabled && value.trim()) onSend();
          }
        }}
      />
      <button
        type="button"
        data-testid={sendTestId}
        className="sl-zcomposer-send"
        aria-label="Send"
        title="Send"
        disabled={disabled || !value.trim()}
        onClick={onSend}
      >
        <ArrowUp size={20} color="#fff" strokeWidth={2.6} />
      </button>
    </div>
  );
}

export function ZenoLine({ line }: { line: string }) {
  return (
    <div className="sl-zline">
      <BrandLabelValue text={line} />
    </div>
  );
}

export function ZenoRangeCard({ range }: { range: ZenoPriceRange }) {
  const span = range.high - range.low;
  const at = span <= 0 ? 0.5 : Math.max(0, Math.min(1, (range.suggested - range.low) / span));
  const count = range.comparables?.count ?? 0;
  const basis = range.fromBroka
    ? `Based on ${count} similar live listing${count === 1 ? "" : "s"} on BROKA`
    : "Zeno's estimate for Kenya";

  return (
    <div className="sl-zrange-card" data-testid="zeno-autolist-range">
      <div className="sl-zrange-basis">
        {range.fromBroka ? <Verified size={15} color="#10B981" /> : <TrendingUp size={15} color="#10B981" />}
        <span>{basis.toUpperCase()}</span>
      </div>
      <div className="sl-zrange-suggested">KES {formatKesAmount(range.suggested)}</div>
      <div className="sl-zrange-sub">Zeno&apos;s asking price</div>
      <div className="sl-zrange-bar-wrap" aria-hidden="true">
        <div className="sl-zrange-bar" />
        <span className="sl-zrange-dot" style={{ left: `calc(${(at * 100).toFixed(2)}% - ${Math.round(at * 18)}px)` }} />
      </div>
      <div className="sl-zrange-ends">
        <span>KES {formatKesAmount(range.low)}</span>
        <span>KES {formatKesAmount(range.high)}</span>
      </div>
    </div>
  );
}

export function ZenoComparablesCard({ comparables }: { comparables: ZenoComparables }) {
  if (comparables.count === 0) {
    return <p className="sl-zcomp-none" data-testid="zeno-comparables-none">No similar listings are live on BROKA right now.</p>;
  }
  return (
    <div className="sl-zcomp" data-testid="zeno-comparables">
      <div className="sl-zcomp-card">
        <div className="sl-zcomp-title">
          {comparables.count === 1 ? "1 similar listing on BROKA" : `${comparables.count} similar listings on BROKA`}
        </div>
        <div className="sl-zcomp-stats">
          {([["Lowest", comparables.low], ["Typical", comparables.median], ["Highest", comparables.high]] as const).map(([label, v]) => (
            <div key={label} className="sl-zcomp-stat">
              <strong>{v == null ? "-" : formatKes(v)}</strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ZenoTag({ text, kind }: { text: string; kind: "folder" | "sparkle" }) {
  return (
    <span className="sl-ztag">
      {kind === "folder" ? <FolderOpen size={13} aria-hidden="true" /> : <Sparkles size={13} aria-hidden="true" />}
      <span>{text}</span>
    </span>
  );
}

export function ZenoCheckPill({ children }: { children: React.ReactNode }) {
  return (
    <span className="sl-zcheck-pill">
      <CheckCircle2 size={16} color="#10B981" aria-hidden="true" />
      <span>{children}</span>
    </span>
  );
}

export { Lock };
