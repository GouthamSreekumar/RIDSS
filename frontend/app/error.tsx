"use client";

import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Flame,
  Gauge,
  Home,
  RefreshCw,
  Terminal,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [showStack, setShowStack] = useState(false);

  useEffect(() => {
    // Log exception safely to console for engineer diagnosis
    console.error("[RIDSS Protocol 500 - Telemetry Anomaly]:", error);
  }, [error]);

  return (
    <main className="relative min-h-screen overflow-hidden bg-graphite flex items-center justify-center p-4 font-sans select-none">
      {/* ── Background Radar/Telemetry Grid ───────────────────────────── */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.015)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.015)_1px,transparent_1px)] bg-[size:48px_48px]"
      />

      {/* ── Glowing Crimson Warning Orbs ───────────────────────────────── */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 -left-40 h-96 w-96 rounded-full bg-ferrari-red/15 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-ferrari-red/10 blur-[120px]"
      />

      {/* ── Main Error HUD Card ────────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="relative w-full max-w-xl"
      >
        <div className="rounded-xl border border-ferrari-red/40 bg-slate-surface/95 shadow-2xl shadow-black/90 backdrop-blur-md overflow-hidden border-l-4 border-l-ferrari-red">
          {/* Top Ferrari Red telemetry line */}
          <div className="h-1 w-full bg-gradient-to-r from-transparent via-ferrari-red to-transparent" />

          {/* Pit-Wall HUD Header */}
          <div className="flex items-center justify-between border-b border-slate-800/80 px-6 py-3.5 bg-slate-900/70 font-mono text-[11px]">
            <div className="flex items-center gap-2 text-ferrari-red font-semibold tracking-wider uppercase">
              <span className="flex h-2 w-2 rounded-full bg-ferrari-red animate-ping" />
              <span>PROTOCOL 500 // CRITICAL TELEMETRY FAULT</span>
            </div>
            <div className="flex items-center gap-2 text-slate-500 font-mono text-[10px]">
              <span className="text-ferrari-red font-bold">STREAM_HALTED</span>
            </div>
          </div>

          <div className="p-8 sm:p-10 space-y-6">
            {/* Visual Title */}
            <div className="flex items-start gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-ferrari-red/40 bg-ferrari-red/10 text-ferrari-red shadow-inner shadow-ferrari-red/20">
                <AlertTriangle size={30} className="animate-pulse" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-ferrari-red/20 px-2 py-0.5 font-mono text-[11px] font-bold tracking-widest text-ferrari-red border border-ferrari-red/30">
                    ERR 500
                  </span>
                  <span className="font-mono text-xs text-slate-500">
                    RUNTIME SYSTEM EXCEPTION
                  </span>
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
                  Telemetry Anomaly Detected
                </h1>
              </div>
            </div>

            {/* Explanatory telemetry message */}
            <p className="text-sm leading-relaxed text-slate-400 border-l-2 border-ferrari-red/40 pl-4 py-0.5">
              An unexpected telemetry parsing error or application fault occurred in this operational sector.
              The active data pipeline has been locked to protect session integrity and prevent data corruption.
            </p>

            {/* Diagnostic readout box */}
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-4 font-mono text-xs text-slate-400 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 border-b border-slate-800 pb-2">
                <span className="flex items-center gap-1.5">
                  <Terminal size={12} className="text-ferrari-red" /> FAULT TELEMETRY
                </span>
                <span>STATUS: 0x500_UNHANDLED_EXCEPTION</span>
              </div>
              <div className="space-y-1.5 text-[11px] pt-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">EXCEPTION REASON:</span>
                  <span className="text-slate-200 font-semibold truncate max-w-[280px]">
                    {error.message || "Unknown runtime exception"}
                  </span>
                </div>
                {error.digest && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">DIGEST SIGNATURE:</span>
                    <span className="text-ferrari-red font-mono">{error.digest}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">RECOVERY STRATEGY:</span>
                  <span className="text-emerald-400 font-semibold">SAFE RE-INITIALIZATION</span>
                </div>
              </div>

              {/* Collapsible diagnostic stack for engineers */}
              {error.stack && (
                <div className="pt-2 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => setShowStack((v) => !v)}
                    className="flex items-center gap-1.5 text-[10px] text-slate-500 hover:text-slate-300 transition-colors"
                  >
                    {showStack ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    {showStack ? "Hide Raw Stack Trace" : "View Engineer Diagnostics"}
                  </button>
                  {showStack && (
                    <pre className="mt-2 p-2 rounded bg-black/60 text-[10px] text-slate-400 overflow-x-auto max-h-32 whitespace-pre-wrap font-mono">
                      {error.stack}
                    </pre>
                  )}
                </div>
              )}
            </div>

            {/* Action buttons */}
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() => reset()}
                className="flex items-center justify-center gap-2 rounded-lg bg-ferrari-red px-5 py-3 text-xs font-semibold uppercase tracking-wider text-white shadow-lg shadow-ferrari-red/25 hover:bg-ferrari-red/90 transition-all font-mono"
              >
                <RefreshCw size={14} />
                Re-initialize Telemetry Stream
              </button>
              <Link
                href="/"
                className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/60 px-5 py-3 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-all font-mono"
              >
                <Gauge size={14} />
                Return to Safe Cockpit
              </Link>
            </div>
          </div>

          {/* Footer Pit-Wall Strip */}
          <div className="border-t border-slate-800/60 px-8 py-3.5 bg-slate-900/40 flex items-center justify-between text-[11px] font-mono text-slate-500">
            <span>TELEMETRY INTEGRITY GUARANTEE</span>
            <span className="text-ferrari-red font-semibold">FAIL-SAFE ENGAGED</span>
          </div>
        </div>
      </motion.div>
    </main>
  );
}
