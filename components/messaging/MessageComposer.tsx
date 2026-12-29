"use client";

// Adapted from the BROKA web storefront's MessageComposer (broka/web):
// an auto-growing box, Enter to send on keyboard/mouse devices, Enter for a
// new line on touch keyboards, Send disabled until there is a real question.
import { Paperclip, Shield, Send } from "lucide-react";
import { type ChangeEvent, type KeyboardEvent, type RefObject, useEffect, useId, useRef } from "react";
import {
  DOCUMENT_EXTENSIONS,
  MAX_FILES_PER_SEND,
  MAX_MESSAGE_LENGTH,
  MIN_MESSAGE_LENGTH,
} from "@/lib/messaging/messages";

/** Where Enter sends: a keyboard and a mouse, not a touch screen's keyboard. */
function enterSends(): boolean {
  return typeof window.matchMedia !== "function" || window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

const MAX_HEIGHT_PX = 168;
const ACCEPT = ["image/*", ...DOCUMENT_EXTENSIONS.map((ext) => `.${ext}`)].join(",");

export function MessageComposer({
  value,
  onChange,
  onSend,
  onAttach,
  sending,
  attaching = false,
  recipientName,
  inputRef,
  onFocusChange,
  note,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  /** Photos and documents picked here; omitted hides the attach button. */
  onAttach?: (files: File[]) => void;
  sending: boolean;
  attaching?: boolean;
  recipientName: string;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onFocusChange?: (focused: boolean) => void;
  note?: string;
}) {
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const ready = value.trim().length >= MIN_MESSAGE_LENGTH;
  const nearLimit = value.length > MAX_MESSAGE_LENGTH - 200;

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length && onAttach) onAttach(files.slice(0, MAX_FILES_PER_SEND));
  };

  useEffect(() => {
    const box = inputRef.current;
    if (!box) return;
    box.style.height = "auto";
    const content = box.scrollHeight;
    const border = box.offsetHeight - box.clientHeight;
    box.style.height = content ? `${Math.min(content + border, MAX_HEIGHT_PX)}px` : "";
  }, [value, inputRef]);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || !enterSends()) return;
    e.preventDefault();
    if (ready && !sending) onSend();
  };

  return (
    <form
      className="msg-composer"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !sending) onSend();
      }}
    >
      <p className="msg-composer-note" id={`${id}-note`}>
        <Shield size={14} aria-hidden="true" />
        <span>
          {note ??
            "Keep the conversation here: never pay to a number or link sent in a chat - agree the order on BROKA first."}
        </span>
      </p>
      <div className="msg-composer-row">
        {onAttach && (
          <>
            <input
              ref={fileRef}
              type="file"
              className="ld-sr-only"
              tabIndex={-1}
              aria-hidden="true"
              accept={ACCEPT}
              multiple
              onChange={onPick}
              data-testid="chat-file-input"
            />
            <button
              type="button"
              className="msg-attach"
              onClick={() => fileRef.current?.click()}
              disabled={attaching}
              aria-label="Attach a photo or document"
              title="Attach a photo or document"
              data-testid="chat-attach"
            >
              {attaching ? <span className="msg-spinner" aria-hidden="true" /> : <Paperclip size={18} aria-hidden="true" />}
            </button>
          </>
        )}
        <label htmlFor={id} className="ld-sr-only">
          Your message
        </label>
        <textarea
          id={id}
          ref={inputRef}
          className="msg-input"
          rows={1}
          maxLength={MAX_MESSAGE_LENGTH}
          placeholder={`Message ${recipientName}`}
          value={value}
          aria-describedby={`${id}-note`}
          data-testid="chat-input"
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => onFocusChange?.(true)}
          onBlur={() => onFocusChange?.(false)}
        />
        <button
          type="submit"
          className="msg-send"
          disabled={!ready || sending}
          aria-label="Send message"
          data-testid="chat-send"
        >
          {sending ? <span className="msg-spinner" aria-hidden="true" /> : <Send size={19} aria-hidden="true" />}
          <span className="msg-send-text" aria-hidden="true">
            Send
          </span>
        </button>
      </div>
      {nearLimit && (
        <p className="msg-counter" aria-live="polite">
          {value.length} / {MAX_MESSAGE_LENGTH}
        </p>
      )}
    </form>
  );
}
