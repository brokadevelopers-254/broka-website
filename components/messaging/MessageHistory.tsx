"use client";

// Direct thread bubbles in days and turns, adapted from the web storefront's
// MessageHistory. Sent messages show a single check; "Seen" (cyan double
// check) is drawn only from an explicit API watermark or read receipt.
import { AlertCircle, Check, FileText } from "lucide-react";
import {
  daysOf,
  fileSizeLabel,
  mediaFallback,
  mention,
  messageSeen,
  timeLabel,
  type Side,
  type ThreadMessage,
} from "@/lib/messaging/messages";

export interface ShownMessage extends ThreadMessage {
  local?: { status: "sending" | "sent" | "failed"; error?: string; retryable?: boolean };
}

/** What sits inside a bubble: a photo, a document, or text. */
function BubbleBody({ m }: { m: ThreadMessage }) {
  if (m.kind === "image" && m.media_url) {
    return (
      <span className="msg-media">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className="msg-media-img"
          src={m.media_url}
          alt={m.content || "Photo shared in this chat"}
          loading="lazy"
          decoding="async"
          data-testid="chat-image"
        />
        {m.content && <span className="msg-media-caption">{m.content}</span>}
      </span>
    );
  }
  if (m.kind === "file" && m.media_url) {
    return (
      <span className="msg-media">
        <a
          className="msg-file"
          href={`/api/listing${m.media_url}`}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="chat-file"
        >
          <FileText size={22} aria-hidden="true" />
          <span className="msg-file-text">
            <strong>{m.file_name || "Document"}</strong>
            {m.file_size != null && <small>{fileSizeLabel(m.file_size)}</small>}
          </span>
        </a>
        {m.content && <span className="msg-media-caption">{m.content}</span>}
      </span>
    );
  }
  const fallback = mediaFallback(m.kind);
  if (fallback) return <>{fallback}</>;
  return <>{mention(m.kind) ?? m.content}</>;
}

function DoubleCheckIcon() {
  return (
    <svg
      width="15"
      height="13"
      viewBox="0 0 18 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M1.5 7.5 4.8 10.8 11.2 3.4" />
      <path d="M6.8 7.5 10.1 10.8 16.5 3.4" />
    </svg>
  );
}

export function AvatarCircle({
  name,
  image,
  size = 30,
  className = "",
}: {
  name: string;
  image?: string | null;
  size?: number;
  className?: string;
}) {
  const initial = (Array.from(name.trim())[0] ?? "?").toUpperCase();
  return (
    <span
      className={`msg-avatar ${className}`.trim()}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
      aria-hidden="true"
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" loading="lazy" decoding="async" />
      ) : (
        initial
      )}
    </span>
  );
}

export function MessageHistory({
  messages,
  otherName,
  otherAvatar = null,
  onRetry,
  onEdit,
  me = "buyer",
  counterpartLastRead = null,
}: {
  messages: ShownMessage[];
  otherName: string;
  otherAvatar?: string | null;
  onRetry: (clientId: string) => void;
  onEdit: (clientId: string) => void;
  me?: Side;
  counterpartLastRead?: string | null;
}) {
  const days = daysOf(messages);
  return (
    <ol className="msg-days">
      {days.map((day) => (
        <li key={day.key} className="msg-day">
          <p className="msg-day-label">
            <span>{day.label}</span>
          </p>
          <ol className="msg-turns">
            {day.turns.map((turn) => {
              const mine = turn.role === me;
              const last = turn.messages.at(-1);
              const status = last?.local?.status;
              const seen = last && !last.local ? messageSeen(last, me, counterpartLastRead) : false;
              const clockText = timeLabel(turn.at);
              return (
                <li key={turn.key} className={`msg-turn ${mine ? "msg-mine" : "msg-theirs"}`}>
                  {!mine && <AvatarCircle name={otherName} image={otherAvatar} size={30} className="msg-turn-avatar" />}
                  <div className="msg-turn-body">
                    {turn.messages.map((m, i) => (
                      <div key={m.client_msg_id ?? m.id ?? i} className="msg-item">
                        <p
                          className={`msg-bubble ${m.media_url ? "msg-bubble-media" : ""} ${
                            m.local?.status === "sending" ? "msg-bubble-sending" : ""
                          } ${m.local?.status === "failed" ? "msg-bubble-failed" : ""}`}
                          data-testid="chat-bubble"
                          data-role={m.role}
                        >
                          {m.kind === "order_request" && (
                            <span className="msg-order-tag">Order update · </span>
                          )}
                          <BubbleBody m={m} />
                        </p>
                        {m.local?.status === "failed" && m.client_msg_id && (
                          <div className="msg-failed">
                            <p role="alert">
                              <AlertCircle size={14} aria-hidden="true" />
                              <span>{m.local.error}</span>
                            </p>
                            <span className="msg-failed-actions">
                              {m.local.retryable && (
                                <button
                                  type="button"
                                  onClick={() => onRetry(m.client_msg_id!)}
                                  data-testid="chat-retry"
                                >
                                  Retry
                                </button>
                              )}
                              {(m.kind === "text" || m.kind === "order_request") && (
                                <button
                                  type="button"
                                  onClick={() => onEdit(m.client_msg_id!)}
                                  data-testid="chat-edit-failed"
                                >
                                  Edit
                                </button>
                              )}
                            </span>
                          </div>
                        )}
                      </div>
                    ))}
                    {status !== "failed" && (
                      <p className="msg-meta">
                        <span>{mine ? "You" : otherName}</span>
                        {" · "}
                        {status === "sending" ? (
                          <span className="msg-sending-note" data-testid="message-sending">
                            <span className="msg-spinner" aria-hidden="true" />
                            Sending…
                          </span>
                        ) : mine ? (
                          <span
                            className={seen ? "msg-receipt-seen" : "msg-receipt-sent"}
                            data-testid={seen ? "message-seen" : "message-sent"}
                          >
                            {seen ? <DoubleCheckIcon /> : <Check size={13} aria-hidden="true" />}
                            {seen ? "Seen" : "Sent"}
                            {clockText ? (
                              <>
                                {" · "}
                                <time dateTime={turn.at ?? undefined}>{clockText}</time>
                              </>
                            ) : null}
                          </span>
                        ) : (
                          <time dateTime={turn.at ?? undefined}>{clockText}</time>
                        )}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </li>
      ))}
    </ol>
  );
}
