"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Phone } from "lucide-react";
import { PHONE_COUNTRIES, countryForDialCode } from "@/lib/auth/shared";

interface CountryPhoneFieldProps {
  dialCode: string;
  onDialCodeChange: (code: string) => void;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
  label?: string;
}

/** Inline SVG flags so East-African dial codes render crisply on every OS,
 * including Linux desktops without an emoji font. */
function CountryFlag({ dialCode }: { dialCode: string }) {
  let body: React.ReactNode;
  switch (dialCode) {
    case "+254": // Kenya
      body = (
        <>
          <rect width="24" height="17" fill="#006600" />
          <rect width="24" height="11" fill="#bb0000" />
          <rect width="24" height="5.7" fill="#000" />
          <rect y="5.7" width="24" height="1.2" fill="#fff" />
          <rect y="10.1" width="24" height="1.2" fill="#fff" />
          <ellipse cx="12" cy="8.5" rx="2.6" ry="3.6" fill="#bb0000" stroke="#000" strokeWidth="0.9" />
          <ellipse cx="12" cy="8.5" rx="0.8" ry="3" fill="#fff" />
        </>
      );
      break;
    case "+256": // Uganda
      body = (
        <>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <rect key={i} y={i * (17 / 6)} width="24" height={17 / 6} fill={i % 3 === 0 ? "#000" : i % 3 === 1 ? "#fcdc04" : "#d90000"} />
          ))}
          <circle cx="12" cy="8.5" r="2.6" fill="#fcdc04" />
        </>
      );
      break;
    case "+255": // Tanzania
      body = (
        <>
          <polygon points="0,0 24,0 0,17" fill="#1eb53a" />
          <polygon points="24,17 24,0 0,17" fill="#00a3dd" />
          <line x1="0" y1="17" x2="24" y2="0" stroke="#fcd116" strokeWidth="5.8" />
          <line x1="0" y1="17" x2="24" y2="0" stroke="#000" strokeWidth="3.5" />
        </>
      );
      break;
    case "+250": // Rwanda
      body = (
        <>
          <rect width="24" height="9" fill="#00a1de" />
          <rect y="9" width="24" height="5" fill="#fad201" />
          <rect y="14" width="24" height="3" fill="#20603d" />
          <circle cx="19" cy="3.5" r="1.7" fill="#e5be01" />
        </>
      );
      break;
    case "+257": // Burundi
      body = (
        <>
          <rect width="24" height="8.5" fill="#ce1126" />
          <rect y="8.5" width="24" height="8.5" fill="#1eb53a" />
          <polygon points="0,0 2.4,0 24,15.1 24,17 21.6,17 0,1.9" fill="#fff" />
          <polygon points="21.6,0 24,0 2.4,17 0,17 0,15.1" fill="#fff" />
          <circle cx="12" cy="8.5" r="3" fill="#fff" />
        </>
      );
      break;
    case "+211": // South Sudan
      body = (
        <>
          <rect width="24" height="5" fill="#000" />
          <rect y="6.2" width="24" height="4.6" fill="#da121a" />
          <rect y="12" width="24" height="5" fill="#078930" />
          <rect y="5" width="24" height="1.2" fill="#fff" />
          <rect y="10.8" width="24" height="1.2" fill="#fff" />
          <polygon points="0,0 10,8.5 0,17" fill="#0f47af" />
          <circle cx="3.4" cy="8.5" r="1.2" fill="#fcdd09" />
        </>
      );
      break;
    case "+251": // Ethiopia
      body = (
        <>
          <rect width="24" height="5.7" fill="#078930" />
          <rect y="5.7" width="24" height="5.6" fill="#fcdd09" />
          <rect y="11.3" width="24" height="5.7" fill="#da121a" />
          <circle cx="12" cy="8.5" r="3.1" fill="#0f47af" />
        </>
      );
      break;
    case "+252": // Somalia
      body = (
        <>
          <rect width="24" height="17" fill="#4189dd" />
          <polygon
            points="12,3.5 13.1,6.6 16.4,6.7 13.8,8.6 14.7,11.7 12,9.9 9.3,11.7 10.2,8.6 7.6,6.7 10.9,6.6"
            fill="#fff"
          />
        </>
      );
      break;
    default: // DR Congo (+243)
      body = (
        <>
          <rect width="24" height="17" fill="#007fff" />
          <line x1="-2" y1="19" x2="26" y2="-2" stroke="#f7d618" strokeWidth="5.2" />
          <line x1="-2" y1="19" x2="26" y2="-2" stroke="#ce1021" strokeWidth="3.4" />
          <polygon points="5,2 5.7,4.1 7.9,4.1 6.1,5.4 6.8,7.5 5,6.2 3.2,7.5 3.9,5.4 2.1,4.1 4.3,4.1" fill="#f7d618" />
        </>
      );
  }
  return (
    <svg viewBox="0 0 24 17" className="auth-flag-svg" aria-hidden="true" focusable="false">
      {body}
    </svg>
  );
}

/** Phone field with an East-Africa-first dial-code picker (country_phone_field.dart). */
export function CountryPhoneField({
  dialCode,
  onDialCodeChange,
  value,
  onChange,
  disabled = false,
  autoFocus = false,
  label = "Phone number",
}: CountryPhoneFieldProps) {
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const country = countryForDialCode(dialCode);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="auth-phone-wrap" ref={wrapRef}>
      <label htmlFor={inputId} className="auth-sr-only">
        {label}
      </label>
      <div className="auth-phone-field">
        <button
          type="button"
          className="auth-dial-btn"
          onClick={() => !disabled && setOpen((v) => !v)}
          disabled={disabled}
          aria-expanded={open}
          aria-label={`Select country (currently ${country.name} ${country.dialCode})`}
        >
          <CountryFlag dialCode={country.dialCode} />
          <span className="auth-dial-code">{country.dialCode}</span>
          <ChevronDown size={18} aria-hidden="true" className="auth-muted-icon" />
        </button>
        <span className="auth-vrule" aria-hidden="true" />
        <Phone size={18} className="auth-phone-leading" aria-hidden="true" />
        <input
          id={inputId}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          autoFocus={autoFocus}
          disabled={disabled}
          maxLength={15}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^0-9 ]/g, ""))}
          placeholder={label}
          className="auth-phone-input"
        />
      </div>

      {open && (
        <div className="auth-country-pop" role="dialog" aria-label="Select country">
          <p className="auth-country-title">Select country</p>
          <div className="auth-country-list">
            {PHONE_COUNTRIES.map((c) => {
              const selected = c.dialCode === dialCode;
              return (
                <button
                  key={c.dialCode}
                  type="button"
                  className="auth-country-item"
                  aria-pressed={selected}
                  onClick={() => {
                    onDialCodeChange(c.dialCode);
                    setOpen(false);
                  }}
                >
                  <CountryFlag dialCode={c.dialCode} />
                  <span className="auth-country-name">{c.name}</span>
                  <span className="auth-country-dial">{c.dialCode}</span>
                  {selected && <Check size={17} aria-hidden="true" className="auth-country-check" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
