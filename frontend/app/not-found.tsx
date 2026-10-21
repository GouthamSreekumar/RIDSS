"use client";

import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  Compass,
  Gauge,
  Home,
  Radio,
  Terminal,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { fetchMe } from "@/features/auth/api/authApi";
import { getRouteForRole } from "@/features/auth/schemas/loginSchema";

export default function NotFound() {
  const router = useRouter();
  const [returnRoute, setReturnRoute] = useState("/login");
  const [userRole, setUserRole] = useState<string | null>(null);

  useEffect(() => {
    fetchMe()
      .then((user) => {
        if (user && user.role) {
          setUserRole(user.role);
          setReturnRoute(getRouteForRole(user.role));
        }
      })
      .catch(() => {
        setReturnRoute("/login");
      });
  }, []);

  return (
    <main className="relative min-h-screen overflow-hidden bg-graphite flex items-center justify-center p-4 font-sans select-none">
      {/* ── Background Grid & Telemetry Lines ─────────────────────────── */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:48px_48px]"
      />

      {/* ── Ambient Glowing Red Orbs ──────────────────────────────────── */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 -left-40 h-96 w-96 rounded-full bg-ferrari-red/10 blur-[100px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-amber/5 blur-[100px]"
      />

      {/* ── Main Cockpit Error HUD ────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="relative w-full max-w-xl"
      >
        <div className="rounded-xl border border-slate-800/80 bg-slate-surface/90 shadow-2xl shadow-black/80 backdrop-blur-md overflow-hidden">
          {/* Top telemetry status bar */}
          <div className="h-1 w-full bg-gradient-to-r from-transparent via-ferrari-red to-transparent" />

          {/* Pit-Wall HUD Header */}
          <div className="flex items-center justify-between border-b border-slate-800/70 px-6 py-3.5 bg-slate-900/60 font-mono text-[11px]">
            <div className="flex items-center gap-2 text-slate-400">
              <span className="flex h-2 w-2 rounded-full bg-ferrari-red animate-ping" />
              <span className="font-bold tracking-wider text-slate-200 uppercase">
                RIDSS // PROTOCOL 404
              </span>
            </div>
            <div className="flex items-center gap-4 text-slate-500">
              <span className="hidden sm:inline">SIGNAL: LOST</span>
              <span className="text-ferrari-red font-semibold">SECTOR_UNRESOLVED</span>
            </div>
          </div>

          <div className="p-8 sm:p-10 space-y-6">
            {/* Sector Error Visual Header */}
            <div className="flex items-start gap-5">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-ferrari-red/30 bg-ferrari-red/10 text-ferrari-red shadow-inner shadow-ferrari-red/10">
                <Radio size={30} className="animate-pulse" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-ferrari-red/15 px-2 py-0.5 font-mono text-[11px] font-bold tracking-widest text-ferrari-red border border-ferrari-red/30">
                    ERR 404
                  </span>
                  <span className="font-mono text-xs text-slate-500 tracking-wide">
                    TRACK TELEMETRY OFFLINE
                  </span>
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
                  Sector Route Not Found
                </h1>
              </div>
            </div>

            {/* Explanatory telemetry message */}
            <p className="text-sm leading-relaxed text-slate-400 border-l-2 border-ferrari-red/40 pl-4 py-0.5">
              The telemetry sector, strategy module, or engineering screen you requested does
              not exist on the current track frequency or was relocated by race operations.
            </p>

            {/* Diagnostic readout box */}
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-4 font-mono text-xs text-slate-400 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-500 border-b border-slate-800/80 pb-2">
                <span className="flex items-center gap-1.5">
                  <Terminal size={12} className="text-ferrari-red" /> DIAGNOSTIC TRACE
                </span>
                <span>STATUS: 0x404_OFF_COURSE</span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-[11px] pt-1">
                <div>
                  <span className="text-slate-500">REQUESTED:</span>{" "}
                  <span className="text-slate-300">UNKNOWN_URL_SEGMENT</span>
                </div>
                <div>
                  <span className="text-slate-500">CAR TELEMETRY:</span>{" "}
                  <span className="text-emerald-400 font-semibold">OPERATIONAL</span>
                </div>
                <div>
                  <span className="text-slate-500">SESSION:</span>{" "}
                  <span className="text-slate-300">ACTIVE</span>
                </div>
                <div>
                  <span className="text-slate-500">ACTION:</span>{" "}
                  <span className="text-amber">REROUTE REQUIRED</span>
                </div>
              </div>
            </div>

            {/* Navigation buttons */}
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <Link
                href={returnRoute}
                className="flex items-center justify-center gap-2 rounded-lg bg-ferrari-red px-5 py-3 text-xs font-semibold uppercase tracking-wider text-white shadow-lg shadow-ferrari-red/20 hover:bg-ferrari-red/90 transition-all font-mono"
              >
                <Gauge size={15} />
                Return to {userRole ? `${userRole} Cockpit` : "Control Center"}
              </Link>
              <button
                type="button"
                onClick={() => router.back()}
                className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/60 px-5 py-3 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-all font-mono"
              >
                <ArrowLeft size={14} />
                Previous Sector
              </button>
            </div>
          </div>

          {/* Footer Pit-Wall Strip */}
          <div className="border-t border-slate-800/60 px-8 py-3.5 bg-slate-900/40 flex items-center justify-between text-[11px] font-mono text-slate-500">
            <span>F1 RACE OPERATIONS SUPPORT</span>
            <span className="text-slate-600">ENCRYPTION: AES-256</span>
          </div>
        </div>
      </motion.div>
    </main>
  );
}
