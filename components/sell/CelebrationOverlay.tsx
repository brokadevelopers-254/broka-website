"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check } from "lucide-react";

const CONFETTI_COLORS = ["#8B5CF6", "#22D3EE", "#F472B6", "#10B981", "#FFD166"];

/** Port of _Celebration on sell_zeno_alert_screen.dart. */
export function CelebrationOverlay({
  name,
  onDashboard,
  onHome,
}: {
  name: string;
  onDashboard: () => void;
  onHome: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [showActions, setShowActions] = useState(false);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const canvas = canvasRef.current;
    let raf = 0;
    let timer = 0;

    if (canvas && !reduce) {
      const ctx = canvas.getContext("2d");
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx?.scale(dpr, dpr);
      // Deterministic pieces, matching _ConfettiPainter's Random(i * 31 + 7).
      const pieces = Array.from({ length: 70 }, (_, i) => {
        let seed = i * 31 + 7;
        const rand = () => {
          seed = (seed * 1103515245 + 12345) & 0x7fffffff;
          return seed / 0x7fffffff;
        };
        return {
          angle: rand() * Math.PI * 2,
          speed: 0.35 + rand() * 0.65,
          spin: rand() * 8 - 4,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length]!,
          w: 5 + rand() * 5,
        };
      });
      const start = performance.now();
      const draw = (now: number) => {
        const t = Math.min(1, (now - start) / 1800);
        ctx?.clearRect(0, 0, window.innerWidth, window.innerHeight);
        if (ctx) {
          const reach = Math.max(window.innerWidth, window.innerHeight) * 0.62;
          const eased = 1 - Math.pow(1 - t, 3);
          for (const p of pieces) {
            const d = reach * p.speed * eased;
            const x = window.innerWidth / 2 + Math.cos(p.angle) * d;
            const y = window.innerHeight * 0.42 + Math.sin(p.angle) * d + 260 * t * t;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(p.spin * t * Math.PI);
            ctx.globalAlpha = Math.max(0, 1 - t * 0.7);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.w / 2, -p.w * 0.225, p.w, p.w * 0.45);
            ctx.restore();
          }
        }
        if (t < 1) raf = requestAnimationFrame(draw);
      };
      raf = requestAnimationFrame(draw);
    }
    timer = window.setTimeout(() => setShowActions(true), reduce ? 0 : 1400);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <div className="sl-celebrate" role="dialog" aria-modal="true" aria-label="Your listing is live!" data-testid="sell-celebration">
      <canvas ref={canvasRef} className="sl-celebrate-canvas" aria-hidden="true" />
      <div className="sl-celebrate-content">
        <div className="sl-celebrate-tick" aria-hidden="true">
          <Check size={64} strokeWidth={3} color="#fff" />
        </div>
        <h2 className="sl-celebrate-title">Your listing is live!</h2>
        <p className="sl-celebrate-name">{name}</p>

        {showActions && (
          <div className="sl-celebrate-actions">
            <button type="button" className="sl-whatnext-card" data-testid="sell-open-dashboard" onClick={onDashboard}>
              <span className="sl-whatnext-orb" aria-hidden="true">📊</span>
              <span className="sl-whatnext-text">
                <span className="sl-whatnext-title">Open my Seller Dashboard</span>
                <span className="sl-whatnext-sub">Track views, buyer interest and deals - and get Zeno&apos;s tips on pricing.</span>
              </span>
              <ArrowRight size={20} color="#A78BFA" aria-hidden="true" />
            </button>
            <button type="button" className="sl-link-btn sl-celebrate-home" data-testid="sell-back-home" onClick={onHome}>
              Back to Home
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
