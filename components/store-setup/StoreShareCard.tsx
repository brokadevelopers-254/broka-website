"use client";

import { useMemo, useState } from "react";
import { Camera, Copy, Link as LinkIcon, MessageCircle, QrCode, Share2 } from "lucide-react";
import { encode as encodeQr } from "uqr";
import { ModalShell } from "@/components/sell/SellPrimitives";
import { storeFetch } from "@/lib/store-setup/api";
import { storeDisplayUrl, storeShareUrl, type Store } from "@/lib/store-setup/types";

export function StoreQrCode({ store, size = 150 }: { store: Store; size?: number }) {
  const matrix = useMemo(() => {
    try {
      const m = encodeQr(storeShareUrl(store, "qr"), { ecc: "M" });
      return m.data;
    } catch {
      return null;
    }
  }, [store]);

  if (!matrix) return null;
  const dim = matrix.length;
  // 1-module quiet zone inside a white padded card; #1B1238 modules like qr_flutter.
  const quiet = dim + 2;
  const pathD: string[] = [];
  for (let y = 0; y < dim; y++) {
    for (let x = 0; x < dim; x++) {
      if (matrix[y]![x]) pathD.push(`M${x + 1} ${y + 1}h1v1h-1z`);
    }
  }

  return (
    <div className="ss-qr-box" data-testid="store-qr-code">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${quiet} ${quiet}`}
        role="img"
        aria-label={`QR code for ${store.name}`}
        shapeRendering="crispEdges"
      >
        <rect width="100%" height="100%" fill="#FFFFFF" />
        <path d={pathD.join("")} fill="#1B1238" />
      </svg>
    </div>
  );
}

type ShareDest = "whatsapp" | "tiktok" | "instagram" | "facebook" | "x" | "more" | "copy" | "qr";

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      return true;
    } catch {
      return false;
    }
  }
}

export function StoreShareCard({ store }: { store: Store }) {
  const [qrOpen, setQrOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useMemo(() => ({ current: null as ReturnType<typeof setTimeout> | null }), []);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3600);
  }

  function recordShare(channel: string) {
    void storeFetch(`stores/${encodeURIComponent(store.id)}/share`, {
      method: "POST",
      body: { channel, surface: "web" },
    }).catch(() => undefined);
  }

  async function handleShare(to: ShareDest) {
    const link = to === "copy" ? store.url : storeShareUrl(store, to === "more" ? "other" : to);
    const text = `Shop ${store.name} on BROKA: ${link}`;

    if (to === "qr") {
      recordShare("qr");
      setQrOpen(true);
      return;
    }

    recordShare(to === "more" ? "other" : to);

    switch (to) {
      case "copy": {
        await copyText(link);
        showToast("Store link copied");
        break;
      }
      case "whatsapp": {
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
        break;
      }
      case "facebook": {
        window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`, "_blank", "noopener,noreferrer");
        break;
      }
      case "x": {
        window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(`Shop ${store.name} on BROKA`)}&url=${encodeURIComponent(link)}`, "_blank", "noopener,noreferrer");
        break;
      }
      case "instagram": {
        await copyText(link);
        showToast("Link copied. Paste it in your Instagram bio or add a link sticker to a story.");
        break;
      }
      case "tiktok": {
        await copyText(link);
        showToast("Link copied. Paste it in your TikTok bio or in a video caption.");
        break;
      }
      case "more": {
        if (typeof navigator.share === "function") {
          try {
            await navigator.share({ title: store.name, text, url: link });
            return;
          } catch {
            // fall through to copy
          }
        }
        await copyText(link);
        showToast("Couldn't open that app, so the link was copied instead.");
        break;
      }
    }
  }

  const destinations: Array<{ to: ShareDest; label: string; bg: string; icon?: React.ReactNode }> = [
    { to: "whatsapp", label: "WhatsApp", bg: "linear-gradient(135deg, #25D366, #128C7E)", icon: <MessageCircle size={21} aria-hidden="true" /> },
    { to: "tiktok", label: "TikTok", bg: "linear-gradient(135deg, #25F4EE, #FE2C55)", icon: <span style={{ fontWeight: 900, fontSize: 18 }}>♪</span> },
    { to: "instagram", label: "Instagram", bg: "linear-gradient(135deg, #F58529, #DD2A7B, #8134AF)", icon: <Camera size={21} aria-hidden="true" /> },
    { to: "facebook", label: "Facebook", bg: "linear-gradient(135deg, #1877F2, #0A5AC2)", icon: <span style={{ fontWeight: 900, fontSize: 20 }}>f</span> },
    { to: "x", label: "X", bg: "linear-gradient(135deg, #3A3A3A, #0F0F0F)", icon: <span style={{ fontWeight: 900 }}>X</span> },
    { to: "more", label: "More", bg: "linear-gradient(135deg, #8B5CF6, #3B82F6)", icon: <Share2 size={20} aria-hidden="true" /> },
  ];

  return (
    <div className="ss-share-card" data-testid="store-share-card">
      <div className="ss-eyebrow">YOUR STORE LINK</div>
      <div className="ss-share-link-row">
        <LinkIcon size={18} color="#A78BFA" aria-hidden="true" style={{ flexShrink: 0 }} />
        <span className="ss-share-url" data-testid="store-link-text">{storeDisplayUrl(store)}</span>
        <button type="button" className="ss-icon-action" aria-label="Copy link" title="Copy link" onClick={() => void handleShare("copy")}>
          <Copy size={20} aria-hidden="true" />
        </button>
        <button type="button" className="ss-icon-action" aria-label="QR code" title="QR code" onClick={() => void handleShare("qr")}>
          <QrCode size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="ss-share-grid">
        {destinations.map((d) => (
          <button
            key={d.to}
            type="button"
            className="ss-share-btn"
            aria-label={`Share on ${d.label}`}
            onClick={() => void handleShare(d.to)}
          >
            <span className="ss-share-circle" style={{ background: d.bg }}>{d.icon}</span>
            <span className="ss-share-label">{d.label}</span>
          </button>
        ))}
      </div>

      <ModalShell open={qrOpen} onClose={() => setQrOpen(false)} label={store.name} variant="dialog" testId="store-qr-dialog">
        <div style={{ padding: 22, textAlign: "center" }}>
          <div style={{ fontSize: 18, fontWeight: 800, color: "#E3D9F7" }}>{store.name}</div>
          <p style={{ color: "#A5B4D4", fontSize: 13, margin: "4px 0 16px" }}>Scan to visit the store</p>
          <div style={{ display: "flex", justifyContent: "center" }}><StoreQrCode store={store} size={220} /></div>
          <p style={{ color: "#A5B4D4", fontSize: 13, margin: "14px 0" }}>{storeDisplayUrl(store)}</p>
          <p style={{ color: "#A5B4D4", fontSize: 12, margin: "0 0 8px" }}>Screenshot it for your posts, or print it for your shop counter.</p>
          <button type="button" className="ss-text-btn" onClick={() => setQrOpen(false)}>Done</button>
        </div>
      </ModalShell>

      {toast && (
        <div className="ss-toast" role="status" data-testid="store-toast">{toast}</div>
      )}
    </div>
  );
}
