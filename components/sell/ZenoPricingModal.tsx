"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Tag } from "lucide-react";
import { ModalShell } from "./SellPrimitives";
import { ZenoBubble, ZenoChatHeader, ZenoComparablesCard, ZenoComposer, ZenoTypingBubble, type ZenoChatMessage } from "./ZenoShared";
import { sellFetch, SellApiError } from "@/lib/sell/client";
import { formatKes, parseKesInput } from "@/lib/sell/format";
import { zenoListingDraft, zenoPriceTurnFromJson, type ZenoPriceTurn } from "@/lib/sell/zeno";
import type { SellWizardData } from "@/lib/sell/types";
import { isPlanRefusal } from "@/lib/sell/premium";

let seq = 0;
const mid = () => `p-${++seq}-${Date.now().toString(36)}`;

interface PriceMsg extends ZenoChatMessage {
  turn?: ZenoPriceTurn;
}

function fallbackReply(turn: ZenoPriceTurn): string {
  return turn.suggestedPrice != null
    ? `I would ask ${formatKes(turn.suggestedPrice)}.`
    : "I couldn't settle on a number - tell me a bit more about it.";
}

/** Port of ZenoPricingScreen. */
export function ZenoPricingModal({
  open,
  data,
  firstPhotoUrl,
  onClose,
  onPickPrice,
  onOpenPlans,
}: {
  open: boolean;
  data: SellWizardData;
  firstPhotoUrl?: string;
  onClose: () => void;
  onPickPrice: (price: number) => void;
  onOpenPlans: (opts: { message: string; upgradeTo?: string | null; feature?: string }) => void;
}) {
  const [messages, setMessages] = useState<PriceMsg[]>([]);
  const [thinking, setThinking] = useState(false);
  const [input, setInput] = useState("");
  const [researched, setResearched] = useState(false);
  const historyRef = useRef<Array<{ role: string; content: string }>>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const scrollDown = useCallback(() => {
    window.requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    });
  }, []);

  const send = useCallback(async (text: string, research = false) => {
    const message = text.trim();
    if ((!message && !research) || thinking) return;
    setInput("");
    const history = [...historyRef.current];
    setMessages((prev) => [...prev, { id: mid(), fromZeno: false, text: message }]);
    setThinking(true);
    historyRef.current.push({ role: "user", content: message });
    scrollDown();
    try {
      const res = await sellFetch<unknown>("zeno/listing-draft/price/turn", {
        method: "POST",
        body: {
          draft: zenoListingDraft(data),
          message,
          history,
          language: "en",
          research,
        },
      });
      const turn = zenoPriceTurnFromJson(res);
      const reply = turn.reply || fallbackReply(turn);
      historyRef.current.push({ role: "assistant", content: reply });
      if (turn.comparables != null) setResearched(true);
      setMessages((prev) => [...prev, { id: mid(), fromZeno: true, text: reply, turn }]);
    } catch (err) {
      historyRef.current.pop();
      const msg = err instanceof SellApiError ? err.message : "⚠️ I couldn't reach BROKA. Check your connection and try again.";
      setMessages((prev) => [...prev, { id: mid(), fromZeno: true, text: msg }]);
      if (err instanceof SellApiError && isPlanRefusal(err.status)) {
        onOpenPlans({ message: err.message, upgradeTo: err.upgradeTo, feature: "price_checks" });
      }
    } finally {
      setThinking(false);
      scrollDown();
    }
  }, [data, onOpenPlans, scrollDown, thinking]);

  const sentOpeningRef = useRef(false);
  useEffect(() => {
    if (!open) {
      sentOpeningRef.current = false;
      return;
    }
    if (sentOpeningRef.current) return;
    sentOpeningRef.current = true;
    historyRef.current = [];
    setMessages([]);
    setResearched(false);
    setInput("");
    const name = data.name.trim();
    const opening = name ? `What should I charge for my ${name}?` : "What should I charge for this?";
    // Schedule after mount so state updates land in order.
    window.setTimeout(() => void send(opening), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const currentPrice = parseKesInput(data.price);

  return (
    <ModalShell open={open} onClose={onClose} label="Zeno — Pricing your listing" variant="fullscreen" closeOnBackdrop={false} testId="zeno-pricing-modal">
      <div className="sl-zscreen">
        <ZenoChatHeader subtitle="Pricing your listing · PRO" onBack={onClose} />
        <div className="sl-zdraft-strip" data-testid="zeno-pricing-draft">
          {firstPhotoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={firstPhotoUrl} alt="" className="sl-zdraft-thumb" />
          ) : (
            <span className="sl-zdraft-thumb sl-zdraft-empty"><Tag size={18} /></span>
          )}
          <div>
            <div className="sl-zdraft-name">{data.name.trim() || "Your listing"}</div>
            <div className="sl-zdraft-price">{currentPrice != null && currentPrice > 0 ? `Your price: ${formatKes(currentPrice)}` : "No price yet"}</div>
          </div>
        </div>

        <div className="sl-zscroll" ref={scrollRef}>
          {messages.map((m, i) => (
            <div key={m.id}>
              <ZenoBubble message={m} />
              {m.turn && (
                <>
                  {m.turn.comparables != null && <ZenoComparablesCard comparables={m.turn.comparables} />}
                  {(m.turn.suggestedPrice != null || (m.turn.offerResearch && !researched && i === messages.length - 1)) && (
                    <div className="sl-z-price-btns">
                      {m.turn.suggestedPrice != null && (
                        <button
                          type="button"
                          className="sl-primary-btn sl-btn-inline"
                          data-testid={`zeno-use-price-${m.turn.suggestedPrice}`}
                          onClick={() => onPickPrice(m.turn!.suggestedPrice!)}
                        >
                          <Check size={18} aria-hidden="true" />
                          <span>Use {formatKes(m.turn.suggestedPrice)}</span>
                        </button>
                      )}
                      {m.turn.offerResearch && !researched && i === messages.length - 1 && (
                        <button type="button" className="sl-outline-btn" data-testid="zeno-research-btn" disabled={thinking} onClick={() => void send("Check how similar listings on BROKA are priced.", true)}>
                          Check BROKA listings
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          ))}
          {thinking && <ZenoTypingBubble caption={undefined} />}
        </div>

        <ZenoComposer
          value={input}
          onChange={setInput}
          onSend={() => void send(input)}
          disabled={thinking}
          hint="Ask about the price…"
          testId="zeno-pricing-input"
          sendTestId="zeno-pricing-send"
        />
      </div>
    </ModalShell>
  );
}
