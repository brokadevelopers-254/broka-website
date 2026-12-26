"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  AtSign,
  Badge,
  Briefcase,
  Camera,
  Clock,
  Edit3,
  Info,
  Lock,
  Mail,
  MailOpen,
  MapPin,
  MessageSquare,
  Pencil,
  Phone,
  Rocket,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  User,
} from "lucide-react";
import { authFetch, AuthApiError } from "@/lib/auth/client";
import {
  BUSINESS_CATEGORIES,
  DEFAULT_LEGAL_VERSIONS,
  EMAIL_RE,
  LEGAL_TEXT,
  STEP,
  activeSteps,
  businessDisplayName,
  composeE164,
  continueLabel,
  formatClock,
  formatCooldown,
  isLongTermSeller,
  localDigits,
  splitPhone,
  stepSubtitle,
  stepTitle,
  wantsToSell,
  type AccountType,
  type SellerTier,
  type SessionUser,
} from "@/lib/auth/shared";
import { CountryPhoneField } from "./CountryPhoneField";
import { OtpCodeField } from "./OtpCodeField";
import {
  ChoiceCard,
  ErrorBanner,
  PasswordField,
  TextFieldWithIcon,
  WizardNavButtons,
  WizardProgress,
} from "./AuthPrimitives";
import { SelfieCameraModal } from "./SelfieCameraModal";
import { PasswordResetFlow } from "./PasswordResetFlow";

type Mode = "login" | "register";

interface AuthFlowProps {
  initialMode?: Mode;
  initialPhoneE164?: string;
  onAuthenticated: (user: SessionUser, kind: "login" | "register") => void;
}

const KICKER_PREFIX = "SECURE ONBOARDING · BROKA IDENTITY";

export function AuthFlow({
  initialMode = "login",
  initialPhoneE164,
  onAuthenticated,
}: AuthFlowProps) {
  const reduceMotion = useReducedMotion() ?? false;
  const [view, setView] = useState<"auth" | "reset">("auth");
  const [isLogin, setIsLogin] = useState(initialMode === "login");
  const [step, setStep] = useState<number>(STEP.AccountType);

  // Field state — mirrors the TextEditingControllers in auth_screen.dart.
  const [initialDial, initialLocal] = splitPhone(initialPhoneE164 ?? "");
  const [dialCode, setDialCode] = useState(initialDial);
  const [phoneCtrl, setPhoneCtrl] = useState(initialLocal);
  const [otpCtrl, setOtpCtrl] = useState("");
  const [emailCtrl, setEmailCtrl] = useState("");
  const [passwordCtrl, setPasswordCtrl] = useState("");
  const [nameCtrl, setNameCtrl] = useState("");
  const [nicknameCtrl, setNicknameCtrl] = useState("");
  const [confirmPasswordCtrl, setConfirmPasswordCtrl] = useState("");
  const [emailOtpCtrl, setEmailOtpCtrl] = useState("");
  const [bizNameCtrl, setBizNameCtrl] = useState("");
  const [bizLocationCtrl, setBizLocationCtrl] = useState("");
  const [bizDescriptionCtrl, setBizDescriptionCtrl] = useState("");
  const [bizCustomCategoryCtrl, setBizCustomCategoryCtrl] = useState("");

  const [accountType, setAccountType] = useState<AccountType>("buyer");
  const [sellerTier, setSellerTier] = useState<SellerTier>("short_term");
  const [bizCategory, setBizCategory] = useState<string>("Electronics");

  const [phoneVerifyToken, setPhoneVerifyToken] = useState<string | null>(null);
  const [skippedOtp, setSkippedOtp] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpExpiresIn, setOtpExpiresIn] = useState(0);

  const [emailCodeSent, setEmailCodeSent] = useState(false);
  const [emailVerifyToken, setEmailVerifyToken] = useState<string | null>(null);
  const [emailResendCooldown, setEmailResendCooldown] = useState(0);
  const [emailOtpExpiresIn, setEmailOtpExpiresIn] = useState(0);

  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [selfieOpen, setSelfieOpen] = useState(false);

  const [obscure, setObscure] = useState(true);
  const [obscureConfirm, setObscureConfirm] = useState(true);

  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);
  const [legalError, setLegalError] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phoneConflict, setPhoneConflict] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [devEmailOtpHint, setDevEmailOtpHint] = useState<string | null>(null);

  const busyRef = useRef(false);
  const cardTopRef = useRef<HTMLDivElement>(null);

  // Countdown intervals — one per timer, stops itself at zero.
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setInterval(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(t);
  }, [resendCooldown]);

  useEffect(() => {
    if (otpExpiresIn <= 0) return;
    const t = window.setInterval(() => setOtpExpiresIn((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(t);
  }, [otpExpiresIn]);

  useEffect(() => {
    if (emailResendCooldown <= 0) return;
    const t = window.setInterval(() => setEmailResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(t);
  }, [emailResendCooldown]);

  useEffect(() => {
    if (emailOtpExpiresIn <= 0) return;
    const t = window.setInterval(() => setEmailOtpExpiresIn((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(t);
  }, [emailOtpExpiresIn]);

  const fullPhone = composeE164(dialCode, phoneCtrl);
  const phoneDigits = localDigits(phoneCtrl);
  const steps = activeSteps(accountType, sellerTier);
  const position = steps.indexOf(step as (typeof steps)[number]);
  const stepPos = position < 0 ? 0 : position;
  const isFinalStep = step === STEP.Confirm;
  const effectiveBizCategory =
    bizCategory === "Other" ? bizCustomCategoryCtrl.trim() : bizCategory.trim();
  const bizDisplay = businessDisplayName(bizNameCtrl, effectiveBizCategory, bizLocationCtrl);
  const passwordMismatch =
    confirmPasswordCtrl.length > 0 && passwordCtrl !== confirmPasswordCtrl;
  const legalComplete = ageConfirmed && termsAccepted && privacyAcknowledged;

  function goToStep(next: number) {
    setStep(next);
    setError(null);
    setPhoneConflict(false);
    // Keep the wizard in view on small screens without jarring desktop jumps.
    const el = cardTopRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      if (rect.top < 0) {
        el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      }
    }
  }

  function goNext() {
    if (position >= 0 && position + 1 < steps.length) goToStep(steps[position + 1]!);
  }

  /** Exact port of _switchMode in auth_screen.dart. */
  function switchMode(toLogin: boolean) {
    setResendCooldown(0);
    setEmailResendCooldown(0);
    setEmailOtpExpiresIn(0);
    setOtpExpiresIn(0);
    setDevOtpHint(null);
    setDevEmailOtpHint(null);
    setIsLogin(toLogin);
    setError(null);
    setPhoneConflict(false);
    setStep(STEP.AccountType);
    setAccountType("buyer");
    setSellerTier("short_term");
    setOtpCtrl("");
    setPhoneVerifyToken(null);
    setSkippedOtp(false);
    setCapturedPhoto(null);
    setEmailCodeSent(false);
    setEmailVerifyToken(null);
    setEmailOtpCtrl("");
    setLegalError(null);
  }

  /** Exact port of _prevStep in auth_screen.dart. */
  function prevStep() {
    if (loading) return;
    if (step === STEP.Email && emailCodeSent) {
      changeEmailAddress();
      return;
    }
    if (step === STEP.Name && skippedOtp) {
      goToStep(STEP.Phone);
      return;
    }
    if (stepPos > 0) goToStep(steps[stepPos - 1]!);
  }

  async function sendSmsOtp() {
    const data = await authFetch<{ expires_in_seconds?: number; debug_code?: string }>(
      "/otp/request",
      { method: "POST", body: { phone: fullPhone } },
    );
    setResendCooldown(120);
    const exp = Number(data.expires_in_seconds ?? 0);
    setOtpExpiresIn(Number.isFinite(exp) && exp > 0 ? exp : 0);
    setDevOtpHint(data.debug_code ?? null);
  }

  async function sendEmailOtp() {
    const data = await authFetch<{ expires_in_seconds?: number; debug_code?: string }>(
      "/email/otp/request",
      { method: "POST", body: { email: emailCtrl.trim() } },
    );
    setEmailResendCooldown(120);
    const exp = Number(data.expires_in_seconds ?? 0);
    setEmailOtpExpiresIn(Number.isFinite(exp) && exp > 0 ? exp : 0);
    setDevEmailOtpHint(data.debug_code ?? null);
  }

  function skipPhoneVerification() {
    if (phoneDigits.length < 9) {
      setError("Please enter a valid phone number");
      return;
    }
    setPhoneVerifyToken(null);
    setSkippedOtp(true);
    setError(null);
    goToStep(STEP.Name);
  }

  function skipOtpVerification() {
    setPhoneVerifyToken(null);
    setError(null);
    goToStep(STEP.Name);
  }

  function changeEmailAddress() {
    setEmailResendCooldown(0);
    setEmailOtpExpiresIn(0);
    setEmailCodeSent(false);
    setEmailVerifyToken(null);
    setEmailOtpCtrl("");
    setError(null);
  }

  function skipEmail() {
    setEmailResendCooldown(0);
    setEmailOtpExpiresIn(0);
    setEmailCtrl("");
    setEmailOtpCtrl("");
    setEmailCodeSent(false);
    setEmailVerifyToken(null);
    setDevEmailOtpHint(null);
    setError(null);
    goToStep(STEP.Password);
  }

  async function run<T>(action: () => Promise<T>, onSuccess: (result: T) => void) {
    if (busyRef.current) return;
    busyRef.current = true;
    setLoading(true);
    setError(null);
    setPhoneConflict(false);
    try {
      const result = await action();
      onSuccess(result);
    } catch (e) {
      const msg =
        e instanceof Error ? e.message : "Couldn't reach BROKA. Check your connection and try again.";
      setError(msg);
      if (e instanceof AuthApiError && e.status === 409) setPhoneConflict(true);
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  }

  function handleEmailStep(overrideCode?: string) {
    if (emailCodeSent) {
      const code = (typeof overrideCode === "string" ? overrideCode : emailOtpCtrl).trim();
      if (code.length < 4) {
        setError("Enter the code we emailed you");
        return;
      }
      void run(
        () =>
          authFetch<{ email_verify_token: string }>("/email/otp/verify", {
            method: "POST",
            body: { email: emailCtrl.trim(), code },
          }),
        (data) => {
          setEmailVerifyToken(data.email_verify_token);
          setEmailResendCooldown(0);
          setEmailOtpExpiresIn(0);
          setDevEmailOtpHint(null);
          goToStep(STEP.Password);
        },
      );
      return;
    }

    const email = emailCtrl.trim();
    if (email.length === 0) {
      skipEmail();
      return;
    }
    if (!EMAIL_RE.test(email)) {
      setError("Please enter a valid email address");
      return;
    }
    void run(sendEmailOtp, () => setEmailCodeSent(true));
  }

  /** Exact validation port of _nextStep in auth_screen.dart. */
  function nextStep(overrideCode?: string) {
    if (busyRef.current) return;
    switch (step) {
      case STEP.AccountType:
      case STEP.SellerHorizon:
      case STEP.Preferred:
      case STEP.BizDescription:
      case STEP.BizPreview:
        goNext();
        return;

      case STEP.Phone:
        if (phoneDigits.length < 9) {
          setError("Please enter a valid phone number");
          return;
        }
        void run(sendSmsOtp, () => {
          setSkippedOtp(false);
          goToStep(STEP.Verify);
        });
        return;

      case STEP.Verify: {
        const code = (typeof overrideCode === "string" ? overrideCode : otpCtrl).trim();
        if (code.length < 4) {
          setError("Enter the code we texted you");
          return;
        }
        void run(
          () =>
            authFetch<{ phone_verify_token: string }>("/otp/verify", {
              method: "POST",
              body: { phone: fullPhone, code },
            }),
          (data) => {
            setPhoneVerifyToken(data.phone_verify_token);
            goToStep(STEP.Name);
          },
        );
        return;
      }

      case STEP.Name:
        if (nameCtrl.trim().length === 0) {
          setError("Please enter your official name");
          return;
        }
        goNext();
        return;

      case STEP.Email:
        handleEmailStep(typeof overrideCode === "string" ? overrideCode : undefined);
        return;

      case STEP.Password:
        if (passwordCtrl.length < 6) {
          setError("Password must be at least 6 characters");
          return;
        }
        if (passwordCtrl !== confirmPasswordCtrl) {
          setError("Both passwords must match");
          return;
        }
        goNext();
        return;

      case STEP.BizName:
        if (bizNameCtrl.trim().length === 0) {
          setError("Please enter your business name");
          return;
        }
        goNext();
        return;

      case STEP.BizCategory:
        if (effectiveBizCategory.length === 0) {
          setError("Please say what your business does");
          return;
        }
        goNext();
        return;

      case STEP.BizLocation:
        if (bizLocationCtrl.trim().length === 0) {
          setError("Please enter your immediate location");
          return;
        }
        goNext();
        return;

      case STEP.Biometrics:
        goNext();
        return;

      case STEP.Photo:
        if (!capturedPhoto) {
          setError("Please take a selfie to continue");
          return;
        }
        goNext();
        return;

      default:
        goNext();
    }
  }

  function resendOtp() {
    if (resendCooldown > 0 || loading || busyRef.current) return;
    setOtpCtrl("");
    void run(sendSmsOtp, () => undefined);
  }

  function resendEmailOtp() {
    if (emailResendCooldown > 0 || loading || busyRef.current) return;
    setEmailOtpCtrl("");
    void run(sendEmailOtp, () => undefined);
  }

  async function submitLogin() {
    if (busyRef.current) return;
    if (phoneDigits.length < 9) {
      setError("Please enter a valid phone number");
      return;
    }
    if (!passwordCtrl) {
      setError("Enter your password");
      return;
    }
    void run(
      () =>
        authFetch<{ user: SessionUser }>("/login", {
          method: "POST",
          body: { phone: fullPhone, password: passwordCtrl },
        }),
      (data) => onAuthenticated(data.user, "login"),
    );
  }

  async function submitRegistration() {
    if (busyRef.current) return;
    if (!legalComplete) {
      setLegalError(LEGAL_TEXT.incompleteMessage);
      return;
    }
    if (phoneDigits.length < 9) {
      setError("Please enter your phone number again.");
      return;
    }
    void run(
      () =>
        authFetch<{ user: SessionUser }>("/register", {
          method: "POST",
          body: {
            ...(phoneVerifyToken ? { phone_verify_token: phoneVerifyToken } : {}),
            phone: fullPhone,
            name: nameCtrl.trim(),
            nickname: nicknameCtrl.trim() || undefined,
            email: emailCtrl.trim() || undefined,
            ...(emailVerifyToken ? { email_verify_token: emailVerifyToken } : {}),
            password: passwordCtrl,
            lat: -1.286389,
            lng: 36.817223,
            account_type: accountType,
            ...(wantsToSell(accountType) ? { seller_tier: sellerTier } : {}),
            ...(isLongTermSeller(accountType, sellerTier)
              ? {
                  business_name: bizNameCtrl.trim() || undefined,
                  business_category: effectiveBizCategory || undefined,
                  business_location: bizLocationCtrl.trim() || undefined,
                  business_description: bizDescriptionCtrl.trim() || undefined,
                }
              : {}),
            ...(capturedPhoto ? { profile_photo: capturedPhoto } : {}),
            legal_acceptance: {
              age_confirmed: ageConfirmed,
              terms_accepted: termsAccepted,
              privacy_acknowledged: privacyAcknowledged,
              terms_version: DEFAULT_LEGAL_VERSIONS.terms_version,
              privacy_version: DEFAULT_LEGAL_VERSIONS.privacy_version,
            },
          },
        }),
      (data) => onAuthenticated(data.user, "register"),
    );
  }

  function handleNextForReset(user: SessionUser) {
    onAuthenticated(user, "login");
  }

  return (
    <div ref={cardTopRef} className="auth-card" data-mode={view === "reset" ? "reset" : isLogin ? "login" : "register"}>
      <div className="auth-card-glow" aria-hidden="true" />

      {/* Logo — same lockup as auth_screen.dart */}
      <div className="auth-logo-row">
        <span className="auth-logo-mark">
          <Image src="/assets/broka-mark.png" alt="" width={44} height={44} priority />
        </span>
        <span className="auth-logo-copy">
          <span className="auth-logo-word">BROKA</span>
          <span className="auth-logo-tag">INTELLIGENT COMMERCE</span>
        </span>
      </div>

      {view === "reset" ? (
        <PasswordResetFlow
          initialPhoneE164={phoneDigits.length ? fullPhone : undefined}
          onSignedIn={handleNextForReset}
          onCancel={() => {
            setView("auth");
            setError(null);
          }}
        />
      ) : (
        <>
          <div className="auth-tabs" role="group" aria-label="Authentication mode">
            <button
              type="button"
              className={`auth-tab${isLogin ? " active" : ""}`}
              aria-pressed={isLogin}
              disabled={loading}
              onClick={() => switchMode(true)}
            >
              Login
            </button>
            <button
              type="button"
              className={`auth-tab${!isLogin ? " active" : ""}`}
              aria-pressed={!isLogin}
              disabled={loading}
              onClick={() => switchMode(false)}
            >
              Create Account
            </button>
          </div>

          {isLogin ? (
            <div className="auth-login" data-testid="login-form">
              <h2 className="auth-welcome-title">Welcome back</h2>
              <p className="auth-welcome-sub">
                Sign in to continue buying, selling and negotiating on BROKA.
              </p>

              <div className="auth-mt-6">
                <CountryPhoneField
                  dialCode={dialCode}
                  onDialCodeChange={setDialCode}
                  value={phoneCtrl}
                  onChange={(v) => {
                    setPhoneCtrl(v);
                    setError(null);
                    setPhoneConflict(false);
                  }}
                  disabled={loading}
                />
              </div>
              <div className="auth-mt-4">
                <PasswordField
                  label="Password"
                  value={passwordCtrl}
                  onChange={(v) => {
                    setPasswordCtrl(v);
                    setError(null);
                  }}
                  obscure={obscure}
                  onToggleObscure={() => setObscure((o) => !o)}
                  autoComplete="current-password"
                  disabled={loading}
                />
              </div>
              <div className="auth-forgot-row">
                <button
                  type="button"
                  className="auth-text-btn accent"
                  disabled={loading}
                  onClick={() => {
                    setError(null);
                    setView("reset");
                  }}
                >
                  Forgot password?
                </button>
              </div>

              {phoneConflict && (
                <p className="auth-inline-note">
                  Already have an account?{" "}
                  <button type="button" className="auth-inline-link" onClick={() => switchMode(true)}>
                    Switch to Login
                  </button>
                </p>
              )}
              <ErrorBanner message={error} />

              <div className="auth-mt-4">
                <button
                  type="button"
                  className="auth-cta full"
                  onClick={() => void submitLogin()}
                  disabled={loading}
                  aria-busy={loading || undefined}
                >
                  {loading ? (
                    <>
                      <span className="auth-btn-spinner" aria-hidden="true" />
                      <span>Signing in…</span>
                    </>
                  ) : (
                    <>
                      <span>Enter BROKA</span>
                      <ArrowRight size={20} aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>

              <div className="auth-divider">
                <span className="auth-divider-line" />
                <span className="auth-divider-text">or</span>
                <span className="auth-divider-line" />
              </div>
              <div className="auth-switch-row">
                <button type="button" className="auth-switch-btn" onClick={() => switchMode(false)} disabled={loading}>
                  New to BROKA? <span className="auth-accent-text">Create account</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="auth-register" data-testid="register-wizard" data-step-key={step}>
              <div data-step={String(step)}>
                <WizardProgress position={stepPos} total={steps.length} />
                <div className="auth-step-head">
                  <span className="auth-kicker">{KICKER_PREFIX}</span>
                  <h2 className="auth-step-title">
                    {stepTitle(step, { emailCodeSent })}
                  </h2>
                  <p className="auth-step-sub">{stepSubtitle(step, { emailCodeSent })}</p>
                </div>
              </div>

              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`${step}-${step === STEP.Email ? String(emailCodeSent) : "main"}`}
                  data-step-body={step}
                  initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
                  transition={{ duration: reduceMotion ? 0 : 0.3, ease: "easeOut" }}
                >
                  {step === STEP.AccountType && (
                    <div className="auth-choices">
                      <ChoiceCard
                        selected={accountType === "buyer"}
                        onSelect={() => setAccountType("buyer")}
                        icon={ShoppingBag}
                        title="I want to buy"
                        body="Browse, negotiate with Zeno's help, and see it before you pay. You can start selling later from the Menu."
                        testId="account-type-buyer"
                      />
                      <ChoiceCard
                        selected={accountType === "buyer_seller"}
                        onSelect={() => setAccountType("buyer_seller")}
                        icon={Store}
                        title="I want to buy and sell"
                        body="Everything a buyer gets, plus listing your own items. We will ask a couple of extra questions."
                        testId="account-type-seller"
                      />
                    </div>
                  )}

                  {step === STEP.SellerHorizon && (
                    <div className="auth-choices">
                      <ChoiceCard
                        selected={sellerTier === "short_term"}
                        onSelect={() => setSellerTier("short_term")}
                        icon={Tag}
                        title="Just a few items"
                        body="Under about 5 things — clearing out, or selling one-offs. No business setup needed."
                        testId="seller-tier-short_term"
                      />
                      <ChoiceCard
                        selected={sellerTier === "long_term"}
                        onSelect={() => setSellerTier("long_term")}
                        icon={Briefcase}
                        title="I'm running a business"
                        body="Selling regularly on BROKA. We will set up your business name and storefront now so buyers can find you."
                        testId="seller-tier-long_term"
                      />
                    </div>
                  )}

                  {step === STEP.Phone && (
                    <div>
                      <CountryPhoneField
                        dialCode={dialCode}
                        onDialCodeChange={setDialCode}
                        value={phoneCtrl}
                        onChange={(v) => {
                          setPhoneCtrl(v);
                          setError(null);
                          setPhoneConflict(false);
                        }}
                        disabled={loading}
                        autoFocus
                      />
                      <p className="auth-hint auth-mt-3 auth-pl-1">
                        We&apos;ll text you a 6-digit code to confirm it&apos;s you. No email needed.
                      </p>
                      <div className="auth-center-link-row auth-mt-4">
                        <button
                          type="button"
                          className="auth-text-btn muted"
                          disabled={loading}
                          onClick={skipPhoneVerification}
                        >
                          Skip for now — verify later
                        </button>
                      </div>
                    </div>
                  )}

                  {step === STEP.Verify && (
                    <div>
                      <div className="auth-sent-row">
                        <MessageSquare size={18} aria-hidden="true" className="auth-cyan-icon" />
                        <span className="auth-sent-label">Code sent to {fullPhone}</span>
                        {otpExpiresIn > 0 && (
                          <span className="auth-expiry">
                            <Clock size={15} aria-hidden="true" />
                            {formatClock(otpExpiresIn)}
                          </span>
                        )}
                      </div>
                      <div className="auth-mt-5">
                        <OtpCodeField
                          value={otpCtrl}
                          onChange={(v) => {
                            setOtpCtrl(v);
                            setError(null);
                          }}
                          onCompleted={(c) => {
                            if (!loading) nextStep(c);
                          }}
                          disabled={loading}
                        />
                      </div>
                      {devOtpHint && (
                        <div className="auth-dev-code" role="status">
                          <span>Dev mode code (SMS provider off): <strong>{devOtpHint}</strong></span>
                          <button
                            type="button"
                            className="auth-text-btn accent"
                            onClick={() => setOtpCtrl(devOtpHint)}
                          >
                            Fill code
                          </button>
                        </div>
                      )}
                      <div className="auth-center-link-row auth-mt-5">
                        {resendCooldown > 0 ? (
                          <span className="auth-muted-text">
                            Resend code in {formatCooldown(resendCooldown)}
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="auth-text-btn accent"
                            disabled={loading}
                            onClick={resendOtp}
                          >
                            Resend code
                          </button>
                        )}
                      </div>
                      <div className="auth-center-link-row auth-mt-3">
                        <button
                          type="button"
                          className="auth-text-btn muted"
                          disabled={loading}
                          onClick={skipOtpVerification}
                        >
                          Skip for now — verify later
                        </button>
                      </div>
                    </div>
                  )}

                  {step === STEP.Name && (
                    <div>
                      <TextFieldWithIcon
                        label="Official Name"
                        icon={User}
                        value={nameCtrl}
                        onChange={(v) => {
                          setNameCtrl(v);
                          setError(null);
                        }}
                        autoComplete="name"
                        autoFocus
                        hint="As it appears on your ID — used for trust & verification"
                      />
                    </div>
                  )}

                  {step === STEP.Preferred && (
                    <div>
                      <TextFieldWithIcon
                        label="Preferred Name (optional)"
                        icon={Badge}
                        value={nicknameCtrl}
                        onChange={setNicknameCtrl}
                        autoFocus
                        hint="This is how Zeno, your AI assistant, will address you. Leave it blank and Zeno uses your official name."
                      />
                      <div className="auth-center-link-row auth-mt-4">
                        <button
                          type="button"
                          className="auth-text-btn muted"
                          disabled={loading}
                          onClick={() => goToStep(STEP.Email)}
                        >
                          Skip — use my official name
                        </button>
                      </div>
                    </div>
                  )}

                  {step === STEP.Email && !emailCodeSent && (
                    <div>
                      <TextFieldWithIcon
                        label="Email (optional)"
                        icon={AtSign}
                        type="email"
                        value={emailCtrl}
                        onChange={(v) => {
                          setEmailCtrl(v);
                          setError(null);
                        }}
                        autoComplete="email"
                        autoFocus
                        hint="Recommended. It is how you recover your account if you lose your phone number, and where your receipts go."
                      />
                      {emailCtrl.trim().length > 0 && (
                        <div className="auth-center-link-row auth-mt-4">
                          <button
                            type="button"
                            className="auth-text-btn muted"
                            disabled={loading}
                            onClick={skipEmail}
                          >
                            Skip for now — add it later
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {step === STEP.Email && emailCodeSent && (
                    <div>
                      <div className="auth-sent-row">
                        <MailOpen size={18} aria-hidden="true" className="auth-cyan-icon" />
                        <span className="auth-sent-label">Code sent to {emailCtrl.trim()}</span>
                        {emailOtpExpiresIn > 0 && (
                          <span className="auth-expiry">
                            <Clock size={15} aria-hidden="true" />
                            {formatClock(emailOtpExpiresIn)}
                          </span>
                        )}
                      </div>
                      <div className="auth-mt-5">
                        <OtpCodeField
                          value={emailOtpCtrl}
                          onChange={(v) => {
                            setEmailOtpCtrl(v);
                            setError(null);
                          }}
                          onCompleted={(c) => {
                            if (!loading) nextStep(c);
                          }}
                          disabled={loading}
                          label="Email verification code"
                        />
                      </div>
                      {devEmailOtpHint && (
                        <div className="auth-dev-code" role="status">
                          <span>Dev mode code: <strong>{devEmailOtpHint}</strong></span>
                          <button
                            type="button"
                            className="auth-text-btn accent"
                            onClick={() => setEmailOtpCtrl(devEmailOtpHint)}
                          >
                            Fill code
                          </button>
                        </div>
                      )}
                      <div className="auth-center-link-row auth-mt-5">
                        {emailResendCooldown > 0 ? (
                          <span className="auth-muted-text">
                            Resend code in {formatCooldown(emailResendCooldown)}
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="auth-text-btn accent"
                            disabled={loading}
                            onClick={resendEmailOtp}
                          >
                            Resend code
                          </button>
                        )}
                      </div>
                      <div className="auth-center-link-row auth-mt-3">
                        <button
                          type="button"
                          className="auth-text-btn muted"
                          disabled={loading}
                          onClick={changeEmailAddress}
                        >
                          Use a different email
                        </button>
                      </div>
                      <div className="auth-center-link-row auth-mt-3">
                        <button
                          type="button"
                          className="auth-text-btn muted"
                          disabled={loading}
                          onClick={skipEmail}
                        >
                          Skip for now — add it later
                        </button>
                      </div>
                    </div>
                  )}

                  {step === STEP.Password && (
                    <div>
                      <PasswordField
                        label="Password"
                        value={passwordCtrl}
                        onChange={(v) => {
                          setPasswordCtrl(v);
                          setError(null);
                        }}
                        autoComplete="new-password"
                        obscure={obscure}
                        onToggleObscure={() => setObscure((o) => !o)}
                        autoFocus
                      />
                      <div className="auth-mt-4">
                        <PasswordField
                          label="Confirm Password"
                          value={confirmPasswordCtrl}
                          onChange={(v) => {
                            setConfirmPasswordCtrl(v);
                            setError(null);
                          }}
                          autoComplete="new-password"
                          obscure={obscureConfirm}
                          onToggleObscure={() => setObscureConfirm((o) => !o)}
                        />
                      </div>
                      <p className={`auth-hint auth-mt-3 ${passwordMismatch ? "danger" : ""}`}>
                        {passwordMismatch ? "Both passwords must match" : "At least 6 characters."}
                      </p>
                    </div>
                  )}

                  {step === STEP.BizName && (
                    <div>
                      <TextFieldWithIcon
                        label="Business name"
                        icon={Store}
                        value={bizNameCtrl}
                        onChange={(v) => {
                          setBizNameCtrl(v);
                          setError(null);
                        }}
                        autoFocus
                        hint="Buying stays exactly the same. This just unlocks listing and selling on your account."
                      />
                    </div>
                  )}

                  {step === STEP.BizCategory && (
                    <div>
                      <div className="auth-field">
                        <label htmlFor="biz-category-select" className="auth-label">
                          Business category
                        </label>
                        <div className="auth-input-shell">
                          <Store size={18} className="auth-leading-icon" aria-hidden="true" />
                          <select
                            id="biz-category-select"
                            className="auth-input auth-select"
                            value={bizCategory}
                            onChange={(e) => {
                              setBizCategory(e.target.value);
                              setError(null);
                            }}
                          >
                            {BUSINESS_CATEGORIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      {bizCategory === "Other" && (
                        <div className="auth-mt-4">
                          <TextFieldWithIcon
                            label="Describe what you sell"
                            icon={Edit3}
                            value={bizCustomCategoryCtrl}
                            onChange={setBizCustomCategoryCtrl}
                            autoFocus
                            maxLength={80}
                          />
                        </div>
                      )}
                      <p className="auth-hint auth-mt-3">
                        This becomes part of your business name, and it is how buyers filter for what you sell.
                      </p>
                    </div>
                  )}

                  {step === STEP.BizLocation && (
                    <div>
                      <TextFieldWithIcon
                        label="Immediate location"
                        icon={MapPin}
                        value={bizLocationCtrl}
                        onChange={(v) => {
                          setBizLocationCtrl(v);
                          setError(null);
                        }}
                        autoComplete="address-level2"
                        autoFocus
                        hint="The estate, street or town buyers would come to — not the whole county. Specific beats broad here."
                      />
                    </div>
                  )}

                  {step === STEP.BizDescription && (
                    <div>
                      <TextFieldWithIcon
                        label="Describe your business (optional)"
                        value={bizDescriptionCtrl}
                        onChange={setBizDescriptionCtrl}
                        multiline
                        rows={5}
                        maxLength={1000}
                        autoFocus
                        hint="Recommended. Zeno reads this when it represents you in a negotiation, so the more it knows, the better it argues your case."
                      />
                      <div className="auth-center-link-row auth-mt-4">
                        <button
                          type="button"
                          className="auth-text-btn muted"
                          disabled={loading}
                          onClick={() => goToStep(STEP.BizPreview)}
                        >
                          Skip — add it later
                        </button>
                      </div>
                    </div>
                  )}

                  {step === STEP.BizPreview && (
                    <div>
                      <div className="auth-biz-preview-card">
                        <p className="auth-biz-preview-label">Your business will appear as</p>
                        <p className="auth-biz-preview-name">{bizDisplay || "—"}</p>
                      </div>
                      <p className="auth-biz-edit-caption">
                        Not quite right? Tap any part to change it.
                      </p>
                      <div className="auth-biz-edit-list">
                        {[
                          { label: "Business name", value: bizNameCtrl.trim(), target: STEP.BizName },
                          { label: "What you sell", value: effectiveBizCategory, target: STEP.BizCategory },
                          { label: "Location", value: bizLocationCtrl.trim(), target: STEP.BizLocation },
                          {
                            label: "Description",
                            value: bizDescriptionCtrl.trim() || "Not added",
                            target: STEP.BizDescription,
                          },
                        ].map((row) => (
                          <button
                            key={row.label}
                            type="button"
                            className="auth-biz-edit-row"
                            onClick={() => goToStep(row.target)}
                          >
                            <span className="auth-biz-edit-label">{row.label}</span>
                            <span className="auth-biz-edit-value">{row.value || "—"}</span>
                            <Pencil size={15} aria-hidden="true" className="auth-cyan-icon" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {step === STEP.Photo && (
                    <div>
                      <button
                        type="button"
                        className={`auth-selfie-card${capturedPhoto ? " captured" : ""}`}
                        onClick={() => setSelfieOpen(true)}
                        disabled={loading}
                      >
                        {capturedPhoto ? (
                          <span className="auth-selfie-captured-row">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={capturedPhoto}
                              alt="Your selfie"
                              width={80}
                              height={80}
                              className="auth-selfie-thumb"
                            />
                            <span className="auth-selfie-captured-copy">
                              <span className="auth-selfie-ok">Selfie captured ✓</span>
                              <span className="auth-selfie-sub">Tap to retake</span>
                            </span>
                          </span>
                        ) : (
                          <span className="auth-selfie-empty">
                            <span className="auth-selfie-icon-ring" aria-hidden="true">
                              <Camera size={30} aria-hidden="true" />
                            </span>
                            <span className="auth-selfie-title">Take Profile Selfie</span>
                            <span className="auth-selfie-sub">Front camera only - no uploads allowed</span>
                          </span>
                        )}
                      </button>
                      <div className="auth-info-box">
                        <Info size={17} aria-hidden="true" className="auth-cyan-icon" />
                        <p>
                          Your selfie is stored securely and shown to other traders so they know they&apos;re dealing with a verified real person.
                        </p>
                      </div>
                    </div>
                  )}

                  {step === STEP.Biometrics && (
                    <div className="auth-info-box">
                      <ShieldCheck size={18} aria-hidden="true" className="auth-cyan-icon" />
                      <p>
                        Biometric login is switched off for now. Your account is protected by your password.
                      </p>
                    </div>
                  )}

                  {step === STEP.Confirm && (
                    <div className="auth-confirm-wrap">
                      <div className="auth-summary-card">
                        <p className="auth-summary-title">Account Summary</p>
                        <div className="auth-summary-person">
                          {capturedPhoto ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={capturedPhoto}
                              alt=""
                              width={56}
                              height={56}
                              className="auth-summary-avatar"
                            />
                          ) : (
                            <span className="auth-summary-avatar placeholder" aria-hidden="true">
                              <User size={24} />
                            </span>
                          )}
                          <div className="auth-summary-names">
                            <p className="auth-summary-name">{nameCtrl.trim()}</p>
                            {nicknameCtrl.trim() && (
                              <p className="auth-summary-nick">aka {nicknameCtrl.trim()}</p>
                            )}
                          </div>
                        </div>
                        <div className="auth-hr" />
                        <div className="auth-summary-lines">
                          <p className="auth-summary-line">
                            <Phone size={15} aria-hidden="true" /> {fullPhone}
                          </p>
                          {emailCtrl.trim() && (
                            <p className="auth-summary-line">
                              <Mail size={15} aria-hidden="true" /> {emailCtrl.trim()}
                            </p>
                          )}
                          <p className="auth-summary-line">
                            <Lock size={15} aria-hidden="true" /> Password security only
                          </p>
                        </div>
                      </div>

                      <div className="auth-legal-box" data-testid="signup-legal">
                        <p className="auth-legal-title">Before creating your BROKA account</p>
                        <p className="auth-legal-sub">All three declarations are required.</p>

                        <div className="auth-legal-row">
                          <span className="auth-check-hit">
                            <input
                              id="signup-age"
                              type="checkbox"
                              className="auth-check"
                              checked={ageConfirmed}
                              onChange={(e) => {
                                setAgeConfirmed(e.target.checked);
                                setLegalError(null);
                              }}
                            />
                          </span>
                          <label htmlFor="signup-age" className="auth-legal-label">
                            {LEGAL_TEXT.ageDeclaration}
                          </label>
                        </div>

                        <div className="auth-legal-row">
                          <span className="auth-check-hit">
                            <input
                              id="signup-terms"
                              type="checkbox"
                              className="auth-check"
                              checked={termsAccepted}
                              onChange={(e) => {
                                setTermsAccepted(e.target.checked);
                                setLegalError(null);
                              }}
                            />
                          </span>
                          <label htmlFor="signup-terms" className="auth-legal-label">
                            {LEGAL_TEXT.termsPrefix}
                            <Link
                              href="/terms"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="auth-legal-link"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {LEGAL_TEXT.termsLink}
                            </Link>
                            {LEGAL_TEXT.termsSuffix}
                          </label>
                        </div>

                        <div className="auth-legal-row">
                          <span className="auth-check-hit">
                            <input
                              id="signup-privacy"
                              type="checkbox"
                              className="auth-check"
                              checked={privacyAcknowledged}
                              onChange={(e) => {
                                setPrivacyAcknowledged(e.target.checked);
                                setLegalError(null);
                              }}
                            />
                          </span>
                          <label htmlFor="signup-privacy" className="auth-legal-label">
                            {LEGAL_TEXT.privacyPrefix}
                            <Link
                              href="/privacy"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="auth-legal-link"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {LEGAL_TEXT.privacyLink}
                            </Link>
                            {LEGAL_TEXT.privacySuffix}
                          </label>
                        </div>

                        {legalError && (
                          <p className="auth-legal-error" role="alert" data-testid="signup-legal-error">
                            {legalError}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>

              <ErrorBanner message={error} />
              {phoneConflict && step === STEP.Phone && (
                <button
                  type="button"
                  className="auth-conflict-btn"
                  onClick={() => switchMode(true)}
                >
                  Already registered? Sign in with this number instead
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              )}

              {!isFinalStep ? (
                <div className="auth-mt-6">
                  <WizardNavButtons
                    onBack={stepPos > 0 ? prevStep : null}
                    onNext={() => nextStep()}
                    nextLabel={continueLabel(step, {
                      emailCodeSent,
                      emailValue: emailCtrl,
                      bizDescription: bizDescriptionCtrl,
                    })}
                    loading={loading}
                  />
                </div>
              ) : (
                <div className="auth-nav-btns auth-mt-6">
                  <button
                    type="button"
                    className="auth-back-btn"
                    onClick={prevStep}
                    disabled={loading}
                    aria-label="Back"
                  >
                    Back
                  </button>
                  <span
                    className="auth-cta-wrap"
                    onClick={() => {
                      if (!loading && !legalComplete) setLegalError(LEGAL_TEXT.incompleteMessage);
                    }}
                  >
                    <button
                      type="button"
                      className="auth-cta"
                      data-testid="signup-activate"
                      onClick={() => void submitRegistration()}
                      disabled={loading || !legalComplete}
                      aria-busy={loading || undefined}
                    >
                      {loading ? (
                        <>
                          <span className="auth-btn-spinner" aria-hidden="true" />
                          <span>Creating account…</span>
                        </>
                      ) : (
                        <>
                          <span>Activate Account</span>
                          <Rocket size={18} aria-hidden="true" />
                        </>
                      )}
                    </button>
                  </span>
                </div>
              )}

              <div className="auth-divider">
                <span className="auth-divider-line" />
                <span className="auth-divider-text">or</span>
                <span className="auth-divider-line" />
              </div>
              <div className="auth-switch-row">
                <button
                  type="button"
                  className="auth-switch-btn"
                  onClick={() => switchMode(true)}
                  disabled={loading}
                >
                  Already a trader? <span className="auth-accent-text">Sign in</span>
                </button>
              </div>
              <p className="auth-terms-note">
                By creating an account you agree to BROKA&apos;s{" "}
                <Link href="/terms" target="_blank" rel="noopener noreferrer" className="auth-legal-link">
                  Terms of Use
                </Link>
                .
              </p>
            </div>
          )}
        </>
      )}

      <SelfieCameraModal
        open={selfieOpen}
        onClose={() => setSelfieOpen(false)}
        onUsePhoto={(dataUrl) => {
          setCapturedPhoto(dataUrl);
          setError(null);
          setSelfieOpen(false);
        }}
      />
    </div>
  );
}
