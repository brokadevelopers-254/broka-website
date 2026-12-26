"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, CheckCircle2, Lock, X } from "lucide-react";
import { authFetch } from "@/lib/auth/client";
import {
  composeE164,
  formatClock,
  localDigits,
  splitPhone,
  type SessionUser,
} from "@/lib/auth/shared";
import { CountryPhoneField } from "./CountryPhoneField";
import { OtpCodeField } from "./OtpCodeField";
import {
  ErrorBanner,
  PasswordField,
  WizardNavButtons,
  WizardProgress,
} from "./AuthPrimitives";

interface PasswordResetFlowProps {
  initialPhoneE164?: string;
  onSignedIn: (user: SessionUser) => void;
  onCancel: () => void;
}

/** Screen-for-screen port of password_reset_screen.dart. */
export function PasswordResetFlow({
  initialPhoneE164,
  onSignedIn,
  onCancel,
}: PasswordResetFlowProps) {
  const reduceMotion = useReducedMotion() ?? false;
  const [dial, initLocal] = splitPhone(initialPhoneE164 ?? "");
  const [dialCode, setDialCode] = useState(dial);
  const [phoneLocal, setPhoneLocal] = useState(initLocal);
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [obscure, setObscure] = useState(true);
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [signedInUser, setSignedInUser] = useState<SessionUser | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [expiresIn, setExpiresIn] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);

  const fullPhone = composeE164(dialCode, phoneLocal);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = window.setInterval(() => setResendIn((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(t);
  }, [resendIn]);

  useEffect(() => {
    if (expiresIn <= 0) return;
    const t = window.setInterval(() => setExpiresIn((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(t);
  }, [expiresIn]);

  async function sendCode(): Promise<boolean> {
    const data = await authFetch<{
      expires_in_seconds?: number;
      debug_code?: string;
    }>("/password/forgot", { method: "POST", body: { phone: fullPhone } });
    setResendIn(60);
    const exp = Number(data.expires_in_seconds ?? 0);
    setExpiresIn(Number.isFinite(exp) && exp > 0 ? exp : 0);
    return true;
  }

  async function run(action: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setLoading(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't reach BROKA. Check your connection and try again.");
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  }

  function handleNext(overrideCode?: string) {
    if (busyRef.current) return;
    if (step === 0) {
      if (localDigits(phoneLocal).length < 9) {
        setError("Enter the phone number you signed up with");
        return;
      }
      void run(async () => {
        await sendCode();
        setStep(1);
      });
      return;
    }
    if (step === 1) {
      const currentCode = typeof overrideCode === "string" ? overrideCode : code;
      if (currentCode.trim().length < 6) {
        setError("Enter the 6-digit code we texted you");
        return;
      }
      void run(async () => {
        const data = await authFetch<{ reset_token: string }>("/password/forgot/verify", {
          method: "POST",
          body: { phone: fullPhone, code: currentCode.trim() },
        });
        setResetToken(data.reset_token);
        setStep(2);
      });
      return;
    }
    if (step === 2) {
      if (password.length < 6) {
        setError("Password must be at least 6 characters");
        return;
      }
      if (password !== confirm) {
        setError("Both passwords must match");
        return;
      }
      void run(async () => {
        const data = await authFetch<{ user: SessionUser }>("/password/reset", {
          method: "POST",
          body: { reset_token: resetToken, new_password: password },
        });
        setSignedInUser(data.user);
        setStep(3);
      });
      return;
    }
    // Done — signed in with the new password.
    if (signedInUser) onSignedIn(signedInUser);
  }

  function handleBack() {
    if (loading || step === 0 || step === 3) return;
    setError(null);
    if (step === 2) {
      setPassword("");
      setConfirm("");
    }
    setStep((s) => (s === 2 ? 1 : 0));
  }

  const titles: Record<number, [string, string]> = {
    0: ["Reset your password", "We'll text a code to the number on your account"],
    1: ["Enter the code", "It proves this number is yours"],
    2: ["Choose a new password", "At least 6 characters. Other phones will be signed out."],
    3: ["Password reset", "Your new password is saved"],
  };
  const nextLabels: Record<number, string> = {
    0: "Send code",
    1: "Verify",
    2: "Save password",
    3: "Continue",
  };

  return (
    <div className="auth-reset" data-testid="password-reset" data-reset-step={step}>
      <div className="auth-flow-bar">
        <span className="auth-flow-kicker">Forgot password</span>
        <button
          type="button"
          className="auth-close-btn"
          aria-label={step === 3 ? "Finish and return" : "Close password reset"}
          onClick={() => {
            if (step === 3 && signedInUser) onSignedIn(signedInUser);
            else onCancel();
          }}
          disabled={loading}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <WizardProgress position={step === 3 ? 2 : step} total={3} />
      <div className="auth-step-head">
        <h2 className="auth-step-title">{titles[step]![0]}</h2>
        <p className="auth-step-sub">{titles[step]![1]}</p>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
          transition={{ duration: reduceMotion ? 0 : 0.25, ease: "easeOut" }}
        >
          {step === 0 && (
            <div className="auth-step-body">
              <CountryPhoneField
                dialCode={dialCode}
                onDialCodeChange={(c) => {
                  setDialCode(c);
                  setError(null);
                }}
                value={phoneLocal}
                onChange={(v) => {
                  setPhoneLocal(v);
                  setError(null);
                }}
                disabled={loading}
              />
              <p className="auth-hint auth-mt-3">
                Use the number you signed up with. Standard SMS rates may apply.
              </p>
            </div>
          )}

          {step === 1 && (
            <div className="auth-step-body">
              <div className="auth-sent-row">
                <span className="auth-sent-label">Code sent to {fullPhone}</span>
                {expiresIn > 0 && <span className="auth-expiry">{formatClock(expiresIn)}</span>}
              </div>
              <div className="auth-mt-5">
                <OtpCodeField
                  value={code}
                  onChange={(v) => {
                    setCode(v);
                    setError(null);
                  }}
                  onCompleted={(c) => {
                    if (!loading) handleNext(c);
                  }}
                  disabled={loading}
                  label="Password reset code"
                />
              </div>
              <div className="auth-center-link-row auth-mt-5">
                {resendIn > 0 ? (
                  <span className="auth-muted-text">Resend code in {resendIn}s</span>
                ) : (
                  <button
                    type="button"
                    className="auth-text-btn accent"
                    disabled={loading}
                    onClick={() => {
                      if (busyRef.current) return;
                      busyRef.current = true;
                      setLoading(true);
                      setError(null);
                      sendCode()
                        .then(() => setCode(""))
                        .catch((e) => setError(e instanceof Error ? e.message : "Couldn't resend the code"))
                        .finally(() => {
                          busyRef.current = false;
                          setLoading(false);
                        });
                    }}
                  >
                    Resend code
                  </button>
                )}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="auth-step-body">
              <PasswordField
                label="New password"
                value={password}
                onChange={(v) => {
                  setPassword(v);
                  setError(null);
                }}
                autoComplete="new-password"
                obscure={obscure}
                onToggleObscure={() => setObscure((o) => !o)}
                disabled={loading}
                autoFocus
              />
              <div className="auth-mt-4">
                <PasswordField
                  label="Confirm new password"
                  value={confirm}
                  onChange={(v) => {
                    setConfirm(v);
                    setError(null);
                  }}
                  autoComplete="new-password"
                  obscure={obscure}
                  onToggleObscure={() => setObscure((o) => !o)}
                  disabled={loading}
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="auth-done-card" data-testid="reset-done">
              <CheckCircle2 size={30} aria-hidden="true" className="auth-success-icon" />
              <p>
                You&apos;re signed in with your new password. Any other phone that was signed in to your account has been signed out.
              </p>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <ErrorBanner message={error} />

      <div className="auth-mt-6">
        <WizardNavButtons
          onBack={step === 0 || step === 3 ? null : handleBack}
          onNext={() => handleNext()}
          nextLabel={nextLabels[step]!}
          loading={loading}
          nextIcon={
            step === 3 ? (
              <Check size={19} aria-hidden="true" />
            ) : step === 2 ? (
              <Lock size={18} aria-hidden="true" />
            ) : undefined
          }
        />
      </div>
    </div>
  );
}
