"use client";

import { useIsFetching } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  RedBullLogo,
  ANIMATION_TOTAL_DURATION,
  EASE_OUT,
} from "./RedBullLogo";

// ── Timing constants ──────────────────────────────────────────────────────────
export const MIN_VISIBLE_MS = 2500; // 2.5s minimum visible duration
export const INTRO_ANIMATION_MS = ANIMATION_TOTAL_DURATION * 1000; // 1850ms
export const MAX_WAIT_TIMEOUT_MS = 15000; // 15s timeout before proceeding anyway
export const FADE_OUT_DURATION_MS = 500; // 500ms exit fade
export const TIMEOUT_NOTICE_HOLD_MS = 1200; // Hold time after timeout notice before fade-out
export const QUERY_DEBOUNCE_MS = 250; // 250ms debounce after queries settle

export interface LoginLoadingScreenProps {
  target: string | null;
  startedAt: number;
  onDone: () => void;
}

export default function LoginLoadingScreen({
  target,
  startedAt,
  onDone,
}: LoginLoadingScreenProps) {
  const shouldReduceMotion = useReducedMotion();
  const pathname = usePathname();

  // ── State flags ──
  const [isIntroComplete, setIsIntroComplete] = useState(false);
  const [minDurationPassed, setMinDurationPassed] = useState(false);
  const [debouncedSettled, setDebouncedSettled] = useState(false);
  const [fontsReady, setFontsReady] = useState(
    () => typeof document === "undefined" || !document.fonts?.ready
  );
  const [isTimedOut, setIsTimedOut] = useState(false);
  const [isTimedOutDone, setIsTimedOutDone] = useState(false);

  const onDoneCalledRef = useRef<boolean>(false);

  // 1. Check if route has navigated to destination
  const isAtTarget = Boolean(
    target && (pathname === target || pathname.startsWith(target + "/"))
  );

  // 2. React Query: count active queries excluding non-blocking telemetry
  const isFetchingCount = useIsFetching({
    predicate: (query) => query.meta?.blocking !== false,
  });

  // 3. Trigger intro completion after 1.85s
  useEffect(() => {
    const introTimer = setTimeout(() => {
      setIsIntroComplete(true);
    }, INTRO_ANIMATION_MS);

    return () => clearTimeout(introTimer);
  }, []);

  // 4. Condition a: Minimum 2.5s duration since startedAt
  useEffect(() => {
    const elapsed = Date.now() - startedAt;
    const remaining = Math.max(0, MIN_VISIBLE_MS - elapsed);
    const minTimer = setTimeout(() => {
      setMinDurationPassed(true);
    }, remaining);

    return () => clearTimeout(minTimer);
  }, [startedAt]);

  // 5. Condition c: Debounce queries after route mounted (isAtTarget)
  useEffect(() => {
    if (!isAtTarget || isFetchingCount > 0) return;

    // isAtTarget is true AND isFetchingCount === 0: wait 250ms debounce
    const debounceTimer = setTimeout(() => {
      setDebouncedSettled(true);
    }, QUERY_DEBOUNCE_MS);

    return () => clearTimeout(debounceTimer);
  }, [isAtTarget, isFetchingCount]);

  const hasSettledQueries = isAtTarget && isFetchingCount === 0 && debouncedSettled;

  // 6. Condition d: document.fonts.ready
  useEffect(() => {
    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready
        .then(() => setFontsReady(true))
        .catch(() => setFontsReady(true));
    }
  }, []);

  // 7. Safety cap: 15s timeout
  useEffect(() => {
    const elapsed = Date.now() - startedAt;
    const remaining = Math.max(0, MAX_WAIT_TIMEOUT_MS - elapsed);

    let exitTimer: NodeJS.Timeout | null = null;
    const timeoutTimer = setTimeout(() => {
      setIsTimedOut(true);
      exitTimer = setTimeout(() => {
        setIsTimedOutDone(true);
      }, TIMEOUT_NOTICE_HOLD_MS);
    }, remaining);

    return () => {
      clearTimeout(timeoutTimer);
      if (exitTimer) clearTimeout(exitTimer);
    };
  }, [startedAt]);

  // 8. Overall readiness: all 4 conditions met, or timed out after notice hold
  const isReady = minDurationPassed && isAtTarget && hasSettledQueries && fontsReady;
  const isExiting = (isReady && !isTimedOut) || isTimedOutDone;

  // 9. When exit animation finishes, call onDone once
  const handleAnimationComplete = () => {
    if (isExiting && !onDoneCalledRef.current) {
      onDoneCalledRef.current = true;
      onDone();
    }
  };

  const isPulsing = isIntroComplete && !isReady && !isTimedOut && !isExiting;
  const accessibleLabel = isTimedOut
    ? "This is taking longer than usual."
    : "Loading";

  return (
    <motion.div
      data-testid="login-loading-screen"
      data-state={isExiting ? "done" : "playing"}
      role="status"
      aria-live="polite"
      aria-label={accessibleLabel}
      initial={{ opacity: 1 }}
      animate={{ opacity: isExiting ? 0 : 1 }}
      transition={{
        duration: shouldReduceMotion ? 0.3 : FADE_OUT_DURATION_MS / 1000,
        ease: EASE_OUT,
      }}
      onAnimationComplete={handleAnimationComplete}
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#000000] overflow-hidden select-none p-4"
    >
      {/* ── Logo container (clamped width: 70vw mobile, 280-760px desktop) ──── */}
      <div className="w-[70vw] sm:w-[clamp(280px,36.46vw,760px)] max-w-[760px] overflow-visible flex items-center justify-center">
        <RedBullLogo isPulsing={isPulsing} className="w-full" />
      </div>

      {/* ── Optional timeout notice if loading takes longer than 15s ──────── */}
      {isTimedOut && (
        <p className="mt-6 text-xs sm:text-sm tracking-wide font-medium text-center text-amber-400 transition-colors duration-300">
          This is taking longer than usual.
        </p>
      )}
    </motion.div>
  );
}
