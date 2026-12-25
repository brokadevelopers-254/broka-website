"use client";

import { useEffect, useRef, useState } from "react";

interface OtpCodeFieldProps {
  value: string;
  onChange: (next: string) => void;
  onCompleted?: (code: string) => void;
  length?: number;
  disabled?: boolean;
  autoFocus?: boolean;
  label?: string;
}

/**
 * Six visual boxes backed by ONE real input (otp_code_field.dart). Paste, OS
 * autofill, and manual typing all fill the same value without hopping focus.
 */
export function OtpCodeField({
  value,
  onChange,
  onCompleted,
  length = 6,
  disabled = false,
  autoFocus = true,
  label = "6-digit verification code",
}: OtpCodeFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const lastCompleted = useRef("");
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (value.length < length) lastCompleted.current = "";
  }, [value, length]);

  const handleValue = (raw: string) => {
    const clean = raw.replace(/\D/g, "").slice(0, length);
    onChange(clean);
    if (clean.length === length && clean !== lastCompleted.current) {
      lastCompleted.current = clean;
      onCompleted?.(clean);
    } else if (clean.length < length) {
      lastCompleted.current = "";
    }
  };

  return (
    <div className="auth-otp" data-focused={focused || undefined} onClick={() => inputRef.current?.focus()}>
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={length}
        value={value}
        disabled={disabled}
        autoFocus={autoFocus}
        aria-label={label}
        className="auth-otp-input"
        onChange={(e) => handleValue(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      {Array.from({ length }, (_, i) => {
        const filled = i < value.length;
        const isActive =
          focused && (i === value.length || (value.length === length && i === length - 1));
        return (
          <div
            key={i}
            aria-hidden="true"
            className={`auth-otp-box${filled ? " filled" : ""}${isActive ? " active" : ""}`}
          >
            {filled ? value[i] : isActive ? <span className="auth-otp-caret" /> : ""}
          </div>
        );
      })}
    </div>
  );
}
