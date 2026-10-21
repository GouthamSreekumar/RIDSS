"use client";

import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  Gauge,
  Lock,
  LogOut,
  ShieldAlert,
  Terminal,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { fetchMe, logoutUser } from "@/features/auth/api/authApi";
import { getRouteForRole } from "@/features/auth/schemas/loginSchema";

export default function AccessDeniedPage() {
  const router = useRouter();
  const [user, setUser] = useState<{ role: string; email: string; full_name: string } | null>(null);
  const [returnRoute, setReturnRoute] = useState("/login");

  useEffect(() => {
    fetchMe()
      .then((data) => {
        if (data) {
          setUser(data);
          setReturnRoute(getRouteForRole(data.role));
        }
      })
      .catch(() => {
        setReturnRoute("/login");
      });
  }, []);

  const handleSwitchAccount = async () => {
    try {
      await logoutUser();
    } finally {
      window.location.replace("/login");
    }
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-graphite flex items-center justify-center p-4 font-sans select-none">
      {/* ── Background Radar/Grid ─────────────────────────────────────── */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.015)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.015)_1px,transparent_1px)] bg-[size:48px_48px]"
      />

      {/* ── Glowing Alert Orbs ─────────────────────────────────────────── */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 -left-40 h-96 w-96 rounded-full bg-ferrari-red/10 blur-[100px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-amber/8 blur-[100px]"
      />

      {/* ── Main Restricted HUD ────────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="relative w-full max-w-xl"
      >
        <div className="rounded-xl border border-slate-800 bg-slate-surface/95 shadow-2xl shadow-black/80 backdrop-blur-md overflow-hidden border-l-4 border-l-amber">
          {/* Top Amber telemetry line */}
          <div className="h-1 w-full bg-gradient-to-r from-transparent via-amber to-transparent" />

          {/* Pit-Wall HUD Header */}
          <div className="flex items-center justify-between border-b border-slate-800/80 px-6 py-3.5 bg-slate-900/60 font-mono text-[11px]">
            <div className="flex items-center gap-2 text-amber font-semibold tracking-wider uppercase">
              <ShieldAlert size={14} className="text-amber animate-pulse" />
              <span>SECURITY PROTOCOL 403 // PRIVILEGE CHECK</span>
            </div>
            <div className="flex items-center gap-3 text-slate-500">
              <span className="text-amber font-semibold">CLEARANCE_RESTRICTED</span>
            </div>
          </div>

          <div className="p-8 sm:p-10 space-y-6">
            {/* Visual Title */}
            <div className="flex items-start gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-amber/30 bg-amber/10 text-amber shadow-inner">
                <Lock size={30} />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-amber/15 px-2 py-0.5 font-mono text-[11px] font-bold tracking-widest text-amber border border-amber/30">
                    ACCESS FORBIDDEN
                  </span>
                  <span className="font-mono text-xs text-slate-500">
                    RESTRICTED SECTOR
                  </span>
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
                  Clearance Insufficient
                </h1>
              </div>
            </div>

            {/* Explanatory telemetry message */}
            <p className="text-sm leading-relaxed text-slate-400 border-l-2 border-amber/40 pl-4 py-0.5">
              Your account does not hold the active operational clearance required to view or execute
              commands in this sector. This access policy is enforced in real-time by the central RBAC engine.
            </p>

            {/* Diagnostic readout box */}
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-4 font-mono text-xs text-slate-400 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 border-b border-slate-800 pb-2">
                <span className="flex items-center gap-1.5">
                  <Terminal size={12} className="text-amber" /> ACTIVE IDENTITY AUDIT
                </span>
                <span>STATUS: LOCKED</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-1">
                <div>
                  <span className="text-slate-500">OPERATOR:</span>{" "}
                  <span className="text-slate-200 font-semibold">{user?.full_name ?? "Authenticated User"}</span>
                </div>
                <div>
                  <span className="text-slate-500">EMAIL:</span>{" "}
                  <span className="text-slate-300 truncate">{user?.email ?? "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500">ASSIGNED ROLE:</span>{" "}
                  <span className="text-amber font-semibold">{user?.role ?? "Standard User"}</span>
                </div>
                <div>
                  <span className="text-slate-500">POLICY:</span>{" "}
                  <span className="text-slate-300">STRICT PRIVILEGE</span>
                </div>
              </div>
              <div className="border-t border-slate-800/80 pt-2 text-[10px] text-slate-500">
                To request permissions for this sector, submit a clearance change ticket to your Administrator.
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <Link
                href={returnRoute}
                className="flex items-center justify-center gap-2 rounded-lg bg-ferrari-red px-5 py-3 text-xs font-semibold uppercase tracking-wider text-white shadow-lg shadow-ferrari-red/20 hover:bg-ferrari-red/90 transition-all font-mono"
              >
                <Gauge size={15} />
                Return to {user?.role ? `${user.role} Cockpit` : "My Workspace"}
              </Link>
              <button
                type="button"
                onClick={handleSwitchAccount}
                className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/60 px-5 py-3 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-all font-mono"
              >
                <LogOut size={14} />
                Switch Account
              </button>
            </div>
          </div>

          {/* Footer Pit-Wall Strip */}
          <div className="border-t border-slate-800/60 px-8 py-3.5 bg-slate-900/40 flex items-center justify-between text-[11px] font-mono text-slate-500">
            <span>RIDSS ENTERPRISE SECURITY</span>
            <span className="text-amber font-semibold">SECURITY CLEARANCE LEVEL 2</span>
          </div>
        </div>
      </motion.div>
    </main>
  );
}
