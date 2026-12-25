"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { ModalShell } from "./SellPrimitives";
import { ZenoBubble, ZenoChatHeader, ZenoComposer, ZenoLine, ZenoTypingBubble, type ZenoChatMessage } from "./ZenoShared";
import { sellFetch, SellApiError } from "@/lib/sell/client";
import {
  describeTurnWithBlanks,
  zenoDescribeTurnFromJson,
  zenoListingDraft,
  type ZenoDescribeTurn,
} from "@/lib/sell/zeno";
import type { SellWizardData } from "@/lib/sell/types";
import { isPlanRefusal } from "@/lib/sell/premium";

let seq = 0;
const mid = () => `d-${++seq}-${Date.now().toString(36)}`;

function spoken(reply: string, turn: ZenoDescribeTurn): string {
  return [reply, ...turn.questions.map((q, i) => `${i + 1}. ${q.question}`)].join("\n");
}

function fallbackReply(turn: ZenoDescribeTurn): string {
  return turn.questions.length === 0 ? "Your description is ready." : "A few things buyers will ask that I need from you:";
}

/** Port of ZenoDescribeScreen. Closing (back or button) returns current.withBlanks. */
export function ZenoDescribeModal({
  open,
  data,
  firstTurn,
  onClose,
  onOpenPlans,
}: {
  open: boolean;
  data: SellWizardData;
  firstTurn: ZenoDescribeTurn | null;
  onClose: (text: string) => void;
  onOpenPlans: (opts: { message: string; upgradeTo?: string | null; feature?: string }) => void;
}) {
  const [current, setCurrent] = useState<ZenoDescribeTurn | null>(firstTurn);
  const [messages, setMessages] = useState<Array<ZenoChatMessage & { turn?: ZenoDescribeTurn }>>([]);
  const [thinking, setThinking] = useState(false);
  const [input, setInput] = useState("");
  const historyRef = useRef<Array<{ role: string; content: string }>>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const scrollDown = () => {
    window.requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    });
  };

  useEffect(() => {
    if (!open || !firstTurn) return;
    setCurrent(firstTurn);
    const reply = firstTurn.reply || fallbackReply(firstTurn);
    setMessages([{ id: mid(), fromZeno: true, text: reply, questions: firstTurn.questions, turn: firstTurn }]);
    historyRef.current = [{ role: "assistant", content: spoken(reply, firstTurn) }];
    setThinking(false);
    setInput("");
  }, [open, firstTurn]);

  const closeWithCurrent = () => {
    if (current) onClose(describeTurnWithBlanks(current));
    else onClose("");
  };

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || thinking || !current) return;
    setInput("");
    const history = [...historyRef.current];
    historyRef.current.push({ role: "user", content: message });
    setMessages((prev) => [...prev, { id: mid(), fromZeno: false, text: message }]);
    setThinking(true);
    scrollDown();
    try {
      const res = await sellFetch<unknown>("zeno/listing-draft/describe/turn", {
        method: "POST",
        body: {
          draft: zenoListingDraft(data),
          description: current.description,
          questions: current.questions.map((q) => ({ label: q.label, question: q.question })),
          message,
          history,
          language: "en",
        },
      });
      const turn = zenoDescribeTurnFromJson(res);
      const reply = turn.reply || fallbackReply(turn);
      historyRef.current.push({ role: "assistant", content: spoken(reply, turn) });
      setCurrent(turn);
      setMessages((prev) => [...prev, { id: mid(), fromZeno: true, text: reply, questions: turn.questions, turn }]);
    } catch (err) {
      historyRef.current.pop();
      const msg = err instanceof SellApiError ? err.message : "⚠️ I couldn't reach BROKA. Check your connection and try again.";
      setMessages((prev) => [...prev, { id: mid(), fromZeno: true, text: msg }]);
      if (err instanceof SellApiError && isPlanRefusal(err.status)) {
        onOpenPlans({ message: err.message, upgradeTo: err.upgradeTo, feature: "ai_descriptions" });
      }
    } finally {
      setThinking(false);
      scrollDown();
    }
  };

  const cardAt = messages.reduce((acc, m, i) => (m.turn ? i : acc), -1);
  const openQuestions = current?.questions.length ?? 0;
  const lines = (current?.description ?? "").split("\n").filter((s) => s.trim().length > 0);

  return (
    <ModalShell open={open} onClose={closeWithCurrent} label="Zeno — Writing your description" variant="fullscreen" closeOnBackdrop={false} testId="zeno-describe-modal">
      <div className="sl-zscreen">
        <ZenoChatHeader subtitle="Writing your description · PREMIUM" onBack={closeWithCurrent} />
        <div className="sl-zscroll" ref={scrollRef}>
          {messages.map((m, i) => (
            <div key={m.id}>
              <ZenoBubble message={m} />
              {i === cardAt && current && (
                <div className="sl-zdesc-card" data-testid="zeno-describe-card">
                  <div className="sl-zdesc-head">WHAT BUYERS WILL READ</div>
                  <div className="sl-zdesc-box">
                    {lines.length === 0 ? (
                      <p className="sl-note-text">Nothing yet - answer Zeno and it fills in here.</p>
                    ) : (
                      lines.map((line, li) => <ZenoLine key={li} line={line} />)
                    )}
                  </div>
                  <button type="button" className="sl-primary-btn sl-btn-inline sl-mt-10" data-testid="zeno-describe-use" onClick={closeWithCurrent}>
                    <Check size={18} aria-hidden="true" /><span>Use this description</span>
                  </button>
                  {openQuestions > 0 && (
                    <p className="sl-zcard-note">
                      {openQuestions === 1
                        ? "If you skip the question, it's left as a blank line for you to fill in."
                        : "Questions you skip are left as blank lines for you to fill in."}
                    </p>
                  )}
                </div>
              )}
            </div>
          ))}
          {thinking && <ZenoTypingBubble />}
        </div>
        <ZenoComposer
          value={input}
          onChange={setInput}
          onSend={() => void send(input)}
          disabled={thinking}
          hint={current && current.questions.length === 0 ? "Anything else buyers should know?" : "Answer Zeno…"}
          testId="zeno-describe-input"
          sendTestId="zeno-describe-send"
        />
      </div>
    </ModalShell>
  );
}
