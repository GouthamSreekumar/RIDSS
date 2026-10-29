"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import LoginLoadingScreen from "@/components/LoginLoadingScreen";

export type LoginTransitionPhase = "idle" | "playing";

export interface LoginTransitionContextType {
  phase: LoginTransitionPhase;
  target: string | null;
  startedAt: number;
  startLoginTransition: (targetPath: string) => void;
  endLoginTransition: () => void;
}

const LoginTransitionContext = createContext<LoginTransitionContextType | null>(null);

export function LoginTransitionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [phase, setPhase] = useState<LoginTransitionPhase>("idle");
  const [target, setTarget] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState<number>(0);

  const startLoginTransition = useCallback((targetPath: string) => {
    setTarget(targetPath);
    setStartedAt(Date.now());
    setPhase("playing");
  }, []);

  const endLoginTransition = useCallback(() => {
    setPhase("idle");
    setTarget(null);
    setStartedAt(0);
  }, []);

  const value = useMemo(
    () => ({
      phase,
      target,
      startedAt,
      startLoginTransition,
      endLoginTransition,
    }),
    [phase, target, startedAt, startLoginTransition, endLoginTransition]
  );

  return (
    <LoginTransitionContext.Provider value={value}>
      {/* ── Fullscreen branded loader mounted above all route content ────── */}
      {phase === "playing" && (
        <LoginLoadingScreen
          target={target}
          startedAt={startedAt}
          onDone={endLoginTransition}
        />
      )}
      {children}
    </LoginTransitionContext.Provider>
  );
}

export function useLoginTransition(): LoginTransitionContextType {
  const context = useContext(LoginTransitionContext);
  if (!context) {
    throw new Error(
      "useLoginTransition must be used within a LoginTransitionProvider"
    );
  }
  return context;
}
