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
    body: "Keep the items you are comparing close, on the web and in the app.",
  },
  {
    icon: MessageCircle,
    title: "One identity with sellers",
    body: "Sign in with the same phone number and password you use on BROKA.",
  },
  {
    icon: Store,
    title: "Built for sellers too",
    body: "Choose to buy or buy and sell from your very first step — Zeno gets to know your name.",
  },
  {
    icon: Fingerprint,
    title: "Verified, human trust",
    body: "Phone verification and a real selfie show traders they're dealing with a real person.",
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
      aria-labelledby={user ? "account-page-title" : "account-page-title"}
      data-testid="account-page"
    >
      <div className="account-auth-ambient" aria-hidden="true">
        <span className="account-orb account-orb-a" />
        <span className="account-orb account-orb-b" />
        <span className="account-grid-floor" />
      </div>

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
            <div className="auth-showcase">
              <div className="auth-showcase-badge">
                <Sparkles size={14} aria-hidden="true" />
                <span>BROKA IDENTITY · ONE ACCOUNT</span>
              </div>
              <h1 id="account-page-title" className="auth-showcase-headline">
                {nextPath?.includes("sell")
                  ? "Sign in to put what you sell in front of Kenya."
                  : "Commerce that remembers what matters."}
              </h1>
              <p className="auth-showcase-sub">
                {initialMode === "login" && nextPath
                  ? "Sign in and we'll take you straight back to where you were headed."
                  : flowMode === "register"
                    ? "Create your BROKA account with the same phone number you use on the app — verify your number, pick a selfie and you're in."
                    : "Sign in to keep your saved listings, seller conversations and selling activity together — with the same account you use in the BROKA app."}
              </p>

              <ul className="auth-perk-list">
                {perks.map(({ icon: Icon, title, body }) => (
                  <li key={title} className="auth-perk">
                    <span className="auth-perk-icon" aria-hidden="true">
                      <Icon size={20} />
                    </span>
                    <div>
                      <h2>{title}</h2>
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
                    <Lock size={12} aria-hidden="true" /> Tokens stay in secure httpOnly cookies. The browser never sees them.
                  </p>
                </div>
              </div>

              <div className="auth-orbit-deco" aria-hidden="true">
                <span className="auth-orbit-ring r1" />
                <span className="auth-orbit-ring r2" />
                <span className="auth-orbit-ring r3" />
                <span className="auth-orbit-core">
                  <span>B</span>
                </span>
              </div>
            </div>

            <div className="auth-card-col">
              <AuthFlow
                initialMode={flowMode}
                initialPhoneE164={initialPhone}
                onAuthenticated={handleAuthenticated}
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
