"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Check, RefreshCw, Tag } from "lucide-react";
import { ModalShell } from "./SellPrimitives";
import {
  ZenoBubble,
  ZenoChatHeader,
  ZenoComposer,
  ZenoLine,
  ZenoRangeCard,
  ZenoTag,
  ZenoTypingBubble,
  ZenoCheckPill,
  type ZenoChatMessage,
} from "./ZenoShared";
import { sellFetch, SellApiError } from "@/lib/sell/client";
import { formatKes, formatKesAmount, parseKesInput, maxListingPriceKes } from "@/lib/sell/format";
import {
  applyZenoListing,
  zenoAutoTurnFromJson,
  zenoAutoListingToJson,
  zenoListingDraft,
  zenoPriceRangeFromJson,
  type ZenoAutoTurn,
  type ZenoPriceRange,
  type ZenoQuestion,
} from "@/lib/sell/zeno";
import { type SellWizardData } from "@/lib/sell/types";
import { isPlanRefusal } from "@/lib/sell/premium";
import { PhotoUploadIncomplete } from "@/lib/sell/photo-uploads";

type Stage = "looking" | "talking" | "pricing" | "priced" | "negotiable" | "done" | "stuck";

let msgSeq = 0;
const mid = () => `m-${++msgSeq}-${Date.now().toString(36)}`;

function conditionLabel(c: string): string {
  if (c === "new") return "New";
  if (c === "used") return "Used";
  if (c === "refurbished") return "Refurbished";
  return c;
}

function firstReply(turn: ZenoAutoTurn): string {
  const l = turn.listing;
  const where = [l.category, l.subcategory].filter(Boolean).join(" › ");
  const start = where ? `This looks like ${l.name} - I've filed it under ${where}.` : "Here's your listing from the photo.";
  return turn.questions.length ? `${start} A few things buyers will ask:` : `${start} Check it over.`;
}

function autoHistoryText(text: string, questions: ZenoQuestion[]): string {
  return [text, ...questions.map((q, i) => `${i + 1}. ${q.question}`)].join("\n");
}

/**
 * Fullscreen modal port of ZenoAutolistScreen. Leaving early applies whatever
 * Zeno wrote so far (exact _leave behaviour); "Finish my listing" jumps the
 * wizard to stepAfterZeno.
 */
export function ZenoAutolistModal({
  open,
  data,
  firstPhotoUrl,
  onRequestPhotoId,
  onCloseWithData,
  onOpenPlans,
}: {
  open: boolean;
  data: SellWizardData;
  firstPhotoUrl?: string;
  onRequestPhotoId: () => Promise<string>;
  onCloseWithData: (finished: boolean, nextData: SellWizardData) => void;
  onOpenPlans: (opts: { message: string; upgradeTo?: string | null; feature?: string }) => void;
}) {
  const [stage, setStage] = useState<Stage>("looking");
  const [thinking, setThinking] = useState(false);
  const [turn, setTurn] = useState<ZenoAutoTurn | null>(null);
  const [range, setRange] = useState<ZenoPriceRange | null>(null);
  const [price, setPrice] = useState<number | null>(null);
  const [messages, setMessages] = useState<ZenoChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [draftSnapshot, setDraftSnapshot] = useState<SellWizardData>(data);
  const [ownPriceOpen, setOwnPriceOpen] = useState(false);
  const [ownPriceText, setOwnPriceText] = useState("");
  const [ownPriceError, setOwnPriceError] = useState<string | null>(null);

  const historyRef = useRef<Array<{ role: string; content: string }>>([]);
  const retryRef = useRef<(() => void) | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const turnRef = useRef<ZenoAutoTurn | null>(null);
  turnRef.current = turn;
  const draftRef = useRef(draftSnapshot);
  draftRef.current = draftSnapshot;

  const scrollDown = useCallback(() => {
    window.requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    });
  }, []);

  const say = useCallback((text: string, questions: ZenoQuestion[] = []) => {
    setMessages((prev) => [...prev, { id: mid(), fromZeno: true, text, questions }]);
    historyRef.current.push({ role: "assistant", content: autoHistoryText(text, questions) });
    scrollDown();
  }, [scrollDown]);

  const leave = useCallback((finished: boolean) => {
    let next = draftRef.current;
    if (turnRef.current) next = applyZenoListing(next, turnRef.current.listing);
    onCloseWithData(finished, next);
  }, [onCloseWithData]);

  const stuck = useCallback((message: string, retry: () => void) => {
    setThinking(false);
    setStage("stuck");
    retryRef.current = retry;
    say(message);
  }, [say]);

  const look = useCallback(async () => {
    setStage("looking");
    setThinking(true);
    retryRef.current = null;
    try {
      const photoId = await onRequestPhotoId();
      const d = draftRef.current;
      const res = await sellFetch<unknown>("zeno/listing-draft/autolist", {
        method: "POST",
        body: {
          draft: d.name.trim().length === 0 ? {} : zenoListingDraft(d),
          photo_id: photoId,
          language: "en",
        },
      });
      const parsed = zenoAutoTurnFromJson(res);
      if (!parsed.listing.name) throw new Error("Zeno couldn't make out the item. Please try again.");
      const merged = applyZenoListing(draftRef.current, parsed.listing);
      setDraftSnapshot(merged);
      draftRef.current = merged;
      setTurn(parsed);
      turnRef.current = parsed;
      setThinking(false);
      setStage("talking");
      say(parsed.reply || firstReply(parsed), parsed.questions);
      scrollDown();
    } catch (err) {
      const msg =
        err instanceof PhotoUploadIncomplete
          ? "Your photo hasn't finished uploading. Check your connection, then try again."
          : err instanceof SellApiError
            ? err.message
            : "I couldn't reach BROKA. Check your connection and try again.";
      stuck(msg, () => void look());
      if (err instanceof SellApiError && isPlanRefusal(err.status)) {
        onOpenPlans({ message: err.message, upgradeTo: err.upgradeTo, feature: "ai_descriptions" });
      }
      scrollDown();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!open) return;
    historyRef.current = [];
    setMessages(firstPhotoUrl ? [{ id: mid(), fromZeno: false, text: "", photoUrl: firstPhotoUrl }] : []);
    setTurn(null);
    turnRef.current = null;
    setRange(null);
    setPrice(null);
    setInput("");
    setOwnPriceOpen(false);
    setDraftSnapshot(dataRef.current);
    draftRef.current = dataRef.current;
    void look();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const send = async (text: string) => {
    const message = text.trim();
    const current = turnRef.current;
    if (!message || thinking || !current) return;
    setInput("");
    const history = [...historyRef.current];
    historyRef.current.push({ role: "user", content: message });
    setMessages((prev) => [...prev, { id: mid(), fromZeno: false, text: message }]);
    setThinking(true);
    scrollDown();
    try {
      const res = await sellFetch<unknown>("zeno/listing-draft/autolist/turn", {
        method: "POST",
        body: {
          listing: zenoAutoListingToJson(current.listing),
          questions: current.questions.map((q) => ({ label: q.label, question: q.question })),
          message,
          history,
          language: "en",
        },
      });
      const nextTurn = zenoAutoTurnFromJson(res);
      const merged = applyZenoListing(draftRef.current, nextTurn.listing);
      setDraftSnapshot(merged);
      draftRef.current = merged;
      setTurn(nextTurn);
      turnRef.current = nextTurn;
      setThinking(false);
      say(
        nextTurn.reply || (nextTurn.questions.length ? "Got it. A few things are still open:" : "Got it - your listing is ready for a price."),
        nextTurn.questions,
      );
    } catch (err) {
      historyRef.current.pop();
      setThinking(false);
      const msg = err instanceof SellApiError ? err.message : "⚠️ I couldn't reach BROKA. Check your connection and try again.";
      say(msg);
      if (err instanceof SellApiError && isPlanRefusal(err.status)) {
        onOpenPlans({ message: err.message, upgradeTo: err.upgradeTo, feature: "ai_descriptions" });
      }
    }
    scrollDown();
  };

  const priceIt = async () => {
    const current = turnRef.current;
    if (!current || thinking) return;
    const next = applyZenoListing(draftRef.current, current.listing);
    setDraftSnapshot(next);
    draftRef.current = next;
    setMessages((prev) => [...prev, { id: mid(), fromZeno: false, text: "Looks right - what should I ask?" }]);
    setStage("pricing");
    setThinking(true);
    retryRef.current = null;
    scrollDown();
    try {
      // Give the draft price context from anything typed so far.
      const draftBody = zenoListingDraft(next);
      const res = await sellFetch<unknown>("zeno/listing-draft/autolist/price", {
        method: "POST",
        body: { draft: draftBody, language: "en" },
      });
      const r = zenoPriceRangeFromJson(res);
      if (!r) throw new SellApiError("Zeno couldn't price it right now.", 502, "PRICE_EMPTY");
      setRange(r);
      setThinking(false);
      setStage("priced");
      say(r.reply || `I'd ask KES ${formatKesAmount(r.suggested)}.`);
    } catch (err) {
      const msg = err instanceof SellApiError ? `${err.message} You can also set your own price.` : "I couldn't reach BROKA. Check your connection and try again.";
      stuck(msg, () => void priceIt());
    }
    scrollDown();
  };

  const takePrice = (p: number) => {
    setPrice(p);
    const next = { ...draftRef.current, price: String(p) };
    setDraftSnapshot(next);
    draftRef.current = next;
    setMessages((prev) => [...prev, { id: mid(), fromZeno: false, text: `I'll ask KES ${formatKesAmount(p)}` }]);
    setStage("negotiable");
    say("Fixed price, or open to offers? If you take offers, I bring you each one to accept or counter.");
  };

  const setNegotiable = (negotiable: boolean) => {
    const next = { ...draftRef.current, priceNegotiable: negotiable };
    setDraftSnapshot(next);
    draftRef.current = next;
    setMessages((prev) => [...prev, { id: mid(), fromZeno: false, text: negotiable ? "Open to offers" : "Fixed price" }]);
    finish();
  };

  const finish = () => {
    const current = turnRef.current;
    const base = draftRef.current;
    const next = current ? applyZenoListing(base, current.listing) : base;
    setDraftSnapshot(next);
    draftRef.current = next;
    setStage("done");
    say("Done - I've filled in your listing. Just tell buyers how many you have and where it is, then check everything before it goes live.");
  };

  const submitOwnPrice = () => {
    const value = parseKesInput(ownPriceText);
    if (value == null || value <= 0 || value > maxListingPriceKes) {
      setOwnPriceError(value != null && value > maxListingPriceKes ? `At most ${formatKes(maxListingPriceKes)}` : "Enter a price");
      return;
    }
    setOwnPriceOpen(false);
    takePrice(Math.round(value));
  };

  const progressIndex = stage === "looking" || stage === "talking" ? 0 : stage === "pricing" || stage === "priced" || stage === "negotiable" ? 1 : stage === "done" ? 3 : range != null ? 1 : 0;
  const labels = ["Details", "Price", "Cover", "Done"];
  return (
    <ModalShell open={open} onClose={() => leave(false)} label="Zeno — Listing it for you" variant="fullscreen" closeOnBackdrop={false} testId="zeno-autolist-modal">
      <div className="sl-zscreen">
        <ZenoChatHeader subtitle="Listing it for you" onBack={() => leave(false)} />

        <div className="sl-zprogress" aria-label="Zeno progress">
          {labels.map((label, i) => (
            <div key={label} className="sl-zprogress-item">
              <div className={`sl-zprogress-bar${i <= progressIndex ? " sl-zprogress-bar-on" : ""}`} />
              <span className={i === progressIndex ? "sl-zprogress-cur" : ""}>{label}</span>
            </div>
          ))}
        </div>

        <div className="sl-zscroll" ref={scrollRef}>
          {messages.map((m) => (
            <ZenoBubble key={m.id} message={m} />
          ))}

          {turn && stage === "talking" && (
            <div className="sl-zlisting-card" data-testid="zeno-autolist-listing">
              <div className="sl-zcard-kicker">YOUR LISTING</div>
              <div className="sl-zlisting-name" data-testid="zeno-autolist-name">{turn.listing.name}</div>
              <div className="sl-ztags">
                <ZenoTag
                  kind="folder"
                  text={[turn.listing.category, turn.listing.subcategory].filter(Boolean).join(" › ") || "Category: you choose"}
                />
                {turn.listing.condition && <ZenoTag kind="sparkle" text={conditionLabel(turn.listing.condition)} />}
              </div>
              <div className="sl-mt-10">
                {turn.listing.description.split("\n").filter((s) => s.trim().length > 0).map((line, i) => (
                  <ZenoLine key={i} line={line} />
                ))}
              </div>
              {turn.questions.length > 0 && (
                <p className="sl-zcard-note">
                  {turn.questions.length === 1
                    ? "Answer below - or price it now and leave that out."
                    : "Answer below - or price it now and leave those out."}
                </p>
              )}
            </div>
          )}

          {thinking && (
            <ZenoTypingBubble
              caption={stage === "looking" ? "Zeno is looking at your photo…" : stage === "pricing" ? "Zeno is checking prices…" : null}
            />
          )}

          {!thinking && (
            <div className="sl-zactions">
              {stage === "talking" && (
                <button type="button" className="sl-primary-btn" data-testid="zeno-autolist-price" onClick={() => void priceIt()}>
                  <Tag size={18} aria-hidden="true" /><span>Looks right - price it</span>
                </button>
              )}

              {stage === "priced" && range && (
                <div className="sl-zaction-stack">
                  <ZenoRangeCard range={range} />
                  <button type="button" className="sl-primary-btn" data-testid="zeno-autolist-take-price" onClick={() => takePrice(range.suggested)}>
                    <Check size={18} aria-hidden="true" /><span>Ask KES {formatKesAmount(range.suggested)}</span>
                  </button>
                  <div className="sl-chip-row">
                    {range.high !== range.suggested && (
                      <button type="button" className="sl-chip-btn" onClick={() => takePrice(range.high)}>KES {formatKesAmount(range.high)}</button>
                    )}
                    {range.low !== range.suggested && (
                      <button type="button" className="sl-chip-btn" onClick={() => takePrice(range.low)}>KES {formatKesAmount(range.low)}</button>
                    )}
                    <button
                      type="button"
                      className="sl-chip-btn"
                      data-testid="zeno-autolist-own"
                      onClick={() => {
                        setOwnPriceText(formatKesAmount(price ?? range.suggested));
                        setOwnPriceError(null);
                        setOwnPriceOpen(true);
                      }}
                    >
                      My own price
                    </button>
                  </div>
                </div>
              )}

              {stage === "negotiable" && (
                <>
                  <button type="button" className="sl-outline-btn sl-outline-btn-full" data-testid="zeno-autolist-offers" onClick={() => setNegotiable(true)}>🤝 Open to offers</button>
                  <button type="button" className="sl-outline-btn sl-outline-btn-full" data-testid="zeno-autolist-fixed" onClick={() => setNegotiable(false)}>🔒 Fixed price</button>
                </>
              )}

              {stage === "done" && (
                <div className="sl-zaction-stack">
                  <div className="sl-zdone-card" data-testid="zeno-autolist-done">
                    <div className="sl-zdone-kicker">ZENO FILLED IN</div>
                    <div className="sl-zdone-pills">
                      <ZenoCheckPill>Title</ZenoCheckPill>
                      {draftSnapshot.categoryId != null && <ZenoCheckPill>Category</ZenoCheckPill>}
                      <ZenoCheckPill>Description</ZenoCheckPill>
                      {price != null && <ZenoCheckPill>Price</ZenoCheckPill>}
                    </div>
                    <p className="sl-zdone-note">Left for you: how many you have, delivery and where it is.</p>
                  </div>
                  <button type="button" className="sl-primary-btn" data-testid="zeno-autolist-finish" onClick={() => leave(true)}>
                    <ArrowRight size={18} aria-hidden="true" /><span>Finish my listing</span>
                  </button>
                </div>
              )}

              {stage === "stuck" && (
                <>
                  {retryRef.current && (
                    <button type="button" className="sl-primary-btn" data-testid="zeno-autolist-retry" onClick={() => retryRef.current?.()}>
                      <RefreshCw size={18} aria-hidden="true" /><span>Try again</span>
                    </button>
                  )}
                  {range == null && turn != null && (
                    <button type="button" className="sl-outline-btn sl-outline-btn-full" data-testid="zeno-autolist-own-stuck" onClick={() => {
                      setOwnPriceText(draftSnapshot.price ? formatKesAmount(Number(draftSnapshot.price) || 0) : "");
                      setOwnPriceError(null);
                      setOwnPriceOpen(true);
                    }}>Set my own price</button>
                  )}
                  <button type="button" className="sl-outline-btn sl-outline-btn-full" data-testid="zeno-autolist-myself" onClick={() => leave(turn != null)}>
                    {turn == null ? "List it myself" : "Finish it myself"}
                  </button>
                </>
              )}
            </div>
          )}

          {ownPriceOpen && (
            <div className="sl-z-own-price" data-testid="zeno-own-price-panel">
              <div className="sl-label">Your price</div>
              <div className="sl-kes-input-wrap sl-mt-10">
                <span className="sl-kes-prefix">KES</span>
                <input
                  type="text"
                  inputMode="numeric"
                  data-testid="zeno-autolist-own-price"
                  className="sl-kes-input"
                  value={ownPriceText}
                  data-autofocus
                  onChange={(e) => setOwnPriceText(e.target.value.replace(/[^0-9,]/g, ""))}
                  onKeyDown={(e) => { if (e.key === "Enter") submitOwnPrice(); }}
                />
              </div>
              {ownPriceError && <p className="sl-field-error">{ownPriceError}</p>}
              <div className="sl-row-between sl-mt-14">
                <button type="button" className="sl-link-btn" onClick={() => setOwnPriceOpen(false)}>Cancel</button>
                <button type="button" className="sl-primary-btn sl-btn-inline" data-testid="zeno-autolist-own-price-ok" onClick={submitOwnPrice}>Use this price</button>
              </div>
            </div>
          )}
        </div>

        {stage === "talking" && (
          <ZenoComposer
            value={input}
            onChange={setInput}
            onSend={() => void send(input)}
            disabled={thinking}
            hint={turn && turn.questions.length > 0 ? "Answer Zeno…" : "Correct anything, or add a detail…"}
            testId="zeno-autolist-input"
            sendTestId="zeno-autolist-send"
          />
        )}
      </div>
    </ModalShell>
  );
}
