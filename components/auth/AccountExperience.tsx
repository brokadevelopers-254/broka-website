"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  Fingerprint,
  Heart,
  Lock,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Store,
} from "lucide-react";
import { authFetch } from "@/lib/auth/client";
import type { SessionUser } from "@/lib/auth/shared";
import { AuthFlow } from "./AuthFlow";
import { SignedInHub } from "./SignedInHub";

interface AccountExperienceProps {
  initialUser: SessionUser | null;
  initialMode: "login" | "register";
  nextPath: string | null;
  initialPhone?: string;
}

const perks = [
  {
    icon: Heart,
    title: "Saved listings that follow you",
    body: "Keep items you're comparing and the chats about them on one account.",
  },
  {
    icon: MessageCircle,
    title: "Direct buyer-seller chat",
    body: "Message sellers and buyers right here in your browser.",
  },
  {
    icon: Store,
    title: "Built for opening a store",
    body: "Open your own storefront link and manage it on the web — no app required.",
  },
  {
    icon: Fingerprint,
    title: "Verified, human trust",
    body: "Phone verification and a real selfie show traders you're a real person.",
  },
];

export function AccountExperience({
  initialUser,
  initialMode,
  nextPath,
  initialPhone,
}: AccountExperienceProps) {
  const router = useRouter();
  const reduceMotion = useReducedMotion() ?? false;
  const [user, setUser] = useState<SessionUser | null>(initialUser);
  const [flowMode, setFlowMode] = useState<"login" | "register">(initialMode);
  const [justRegistered, setJustRegistered] = useState(false);

  // Keep the card tab in sync when a link such as /account?mode=register is
  // followed while already on /account (client-side navigation reuses state).
  useEffect(() => {
    setFlowMode(initialMode);
  }, [initialMode]);

  // Sync session on mount so a refreshed access token / cookie state is settled.
  useEffect(() => {
    let cancelled = false;
    authFetch<{ signed_in: boolean; user?: SessionUser }>("/session")
      .then((res) => {
        if (cancelled) return;
        if (res.signed_in && res.user) setUser(res.user);
        else if (!initialUser) setUser(null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleAuthenticated(nextUser: SessionUser, kind: "login" | "register") {
    setUser(nextUser);
    setJustRegistered(kind === "register");
    // Resume whatever the person came to do (e.g. /sell/listing), just like
    // _returnAuthenticated in the Flutter app popping back to the caller.
    if (nextPath && nextPath !== "/account" && nextPath !== "/account/") {
      router.push(nextPath);
    }
    router.refresh();
  }

  return (
    <section
      className={`account-auth-section${user ? " signed-in" : ""}`}
      aria-labelledby="account-page-title"
      data-testid="account-page"
    >
      <div className="wrap account-auth-wrap">
        {user ? (
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.35 }}
            className="account-signed-wrap"
          >
            <div className="account-page-head">
              <span className="t-eyebrow">Your space on BROKA</span>
              <h1 id="account-page-title" className="t-h2">
                {justRegistered ? "Your new BROKA account is ready." : "Your BROKA account"}
              </h1>
            </div>
            <SignedInHub
              user={user}
              justRegistered={justRegistered}
              nextPath={nextPath}
              onSignedOut={() => {
                setUser(null);
                setJustRegistered(false);
                setFlowMode("login");
              }}
            />
          </motion.div>
        ) : (
          <div className="account-auth-grid">
            {/* The form comes first in the DOM: on phones and tablets it sits
                immediately under the page heading, above the fold. */}
            <div className="auth-card-col">
              <div className="account-form-intro">
                <span className="account-form-kicker">BROKA ACCOUNT</span>
                <h1 id="account-page-title" className="account-form-title">
                  Sign in or create your account
                </h1>
                {nextPath ? (
                  <p className="account-form-next">
                    You&apos;re almost there — we&apos;ll take you straight back to what you were doing once you&apos;re signed in.
                  </p>
                ) : null}
              </div>
              <AuthFlow
                key={flowMode}
                initialMode={flowMode}
                initialPhoneE164={initialPhone}
                onAuthenticated={handleAuthenticated}
              />
            </div>

            <div className="auth-showcase">
              <div className="auth-showcase-badge">
                <Sparkles size={14} aria-hidden="true" />
                <span>ONE BROKA ACCOUNT · WEB &amp; APP</span>
              </div>
              <h2 className="auth-showcase-headline">
                Commerce that remembers what matters.
              </h2>
              <p className="auth-showcase-sub">
                Create an account right here in your browser. Your phone number works for both the
                BROKA website and the Android app — no separate registration needed.
              </p>

              <ul className="auth-perk-list">
                {perks.map(({ icon: Icon, title, body }) => (
                  <li key={title} className="auth-perk">
                    <span className="auth-perk-icon" aria-hidden="true">
                      <Icon size={20} />
                    </span>
                    <div>
                      <h3>{title}</h3>
                      <p>{body}</p>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="auth-trust-strip">
                <ShieldCheck size={19} aria-hidden="true" />
                <div>
                  <p className="auth-trust-title">Protected session</p>
                  <p className="auth-trust-body">
                    <Lock size={12} aria-hidden="true" /> Your session is encrypted and kept secure on this device.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
