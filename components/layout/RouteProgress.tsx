"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Route-change feedback.
 *
 * Next's App Router keeps the old page on screen until the next route's
 * server payload arrives, so a slow navigation looked like a dead click.
 * `app/template.tsx` fades the NEW page in; this adds the missing half: the
 * moment a visitor follows an internal link, a thin bar along the top edge
 * starts moving, and it finishes when the new route commits.
 *
 * No router internals are touched: a capture-phase click listener sees every
 * internal link (header, cards, footer, router.push via <Link>), and the
 * pathname/search pair tells us when the navigation landed. Back/forward
 * (popstate) starts it too. Reduced motion keeps the bar but drops the
 * trickle animation.
 */

type Phase = "idle" | "loading" | "done";

const TRICKLE_MS = 220;
const FINISH_HOLD_MS = 260;
const FAILSAFE_MS = 12_000;

function ProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;

  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const phaseRef = useRef<Phase>("idle");
  const progressRef = useRef(0);
  const routeRef = useRef(routeKey);
  const trickleRef = useRef<number | null>(null);
  const doneRef = useRef<number | null>(null);
  const failsafeRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (trickleRef.current != null) window.clearInterval(trickleRef.current);
    if (doneRef.current != null) window.clearTimeout(doneRef.current);
    if (failsafeRef.current != null) window.clearTimeout(failsafeRef.current);
    trickleRef.current = null;
    doneRef.current = null;
    failsafeRef.current = null;
  }, []);

  const begin = useCallback(() => {
    if (phaseRef.current === "loading") return;
    clearTimers();
    phaseRef.current = "loading";
    progressRef.current = 14;
    setPhase("loading");
    setProgress(14);
    // Ease toward 90% while waiting: fast at first, then slowing down so a
    // long wait never looks finished before the page is actually there.
    trickleRef.current = window.setInterval(() => {
      const next = progressRef.current + Math.max(1, (90 - progressRef.current) * 0.14);
      progressRef.current = Math.min(next, 90);
      setProgress(progressRef.current);
    }, TRICKLE_MS);
    failsafeRef.current = window.setTimeout(() => {
      clearTimers();
      phaseRef.current = "idle";
      setPhase("idle");
      setProgress(0);
    }, FAILSAFE_MS);
  }, [clearTimers]);

  const finish = useCallback(() => {
    if (phaseRef.current !== "loading") return;
    clearTimers();
    progressRef.current = 100;
    phaseRef.current = "done";
    setProgress(100);
    setPhase("done");
    doneRef.current = window.setTimeout(() => {
      phaseRef.current = "idle";
      setPhase("idle");
      setProgress(0);
    }, FINISH_HOLD_MS);
  }, [clearTimers]);

  // A committed route change (pathname or query) ends the wait.
  useEffect(() => {
    if (routeRef.current === routeKey) return;
    routeRef.current = routeKey;
    finish();
  }, [routeKey, finish]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target as Element | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download") || anchor.dataset.noRouteProgress !== undefined) return;
      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.protocol !== "http:" && url.protocol !== "https:") return;
      if (url.origin !== window.location.origin) return;
      // In-page anchors and links to the page you are already on navigate
      // nothing, so there is nothing to wait for.
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      begin();
    };
    const onPopState = () => {
      begin();
      // History navigation usually commits in the same tick as popstate on
      // cached routes; the route-key effect above completes it.
    };
    // Capture phase: Next's <Link> calls preventDefault when its handler
    // runs, so a bubble listener would see every real navigation as
    // "prevented". Nothing in this site intercepts a link to navigate
    // elsewhere (the store-entry flow routes through its own page), so an
    // anchor click that is not a new tab / download / same page is a
    // navigation.
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPopState);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPopState);
      clearTimers();
    };
  }, [begin, clearTimers]);

  const active = phase !== "idle";
  return (
    <>
      <div
        className={`route-progress${active ? " is-active" : ""}${phase === "done" ? " is-done" : ""}`}
        aria-hidden="true"
        data-testid="route-progress"
        data-phase={phase}
      >
        <span style={{ transform: `scaleX(${progress / 100})` }} />
      </div>
      <span className="sr-only" role="status" aria-live="polite">
        {phase === "loading" ? "Loading page" : ""}
      </span>
    </>
  );
}

export function RouteProgress() {
  // useSearchParams needs a Suspense boundary in the root layout so pages
  // that are statically rendered still build.
  return (
    <Suspense fallback={null}>
      <ProgressBar />
    </Suspense>
  );
}
