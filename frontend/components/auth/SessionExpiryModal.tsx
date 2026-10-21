"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { loginUser } from "@/features/auth/api/authApi";

export function SessionExpiryModal() {
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    // Attempt to pull user email from React Query cache
    const cachedUser = queryClient.getQueryData<{ email?: string }>(["me"]);
    if (cachedUser?.email) {
      setEmail(cachedUser.email);
    }

    const handleSessionExpired = () => {
      // Re-check cached user if email not yet set
      const user = queryClient.getQueryData<{ email?: string }>(["me"]);
      if (user?.email) {
        setEmail(user.email);
      }
      setIsOpen(true);
      setErrorMsg(null);
    };

    window.addEventListener("ridss:session-expired", handleSessionExpired);
    return () => {
      window.removeEventListener("ridss:session-expired", handleSessionExpired);
    };
  }, [queryClient]);

  const handleReauth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setErrorMsg("Please enter both email and password.");
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      await loginUser({ email, password });
      // Re-fetch user clearance and resume queries
      await queryClient.invalidateQueries();
      setPassword("");
      setIsOpen(false);
    } catch (err: any) {
      const detail =
        err?.response?.data?.detail || "Re-authentication failed. Please check your credentials.";
      setErrorMsg(detail);
    } finally {
      setLoading(false);
    }
  };

  const handleAbortToLogin = () => {
    window.location.replace("/login");
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md select-none font-sans">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.2 }}
          className="w-full max-w-lg border border-ferrari-red/60 bg-graphite shadow-2xl overflow-hidden border-l-4 border-l-ferrari-red"
        >
          {/* ── Top Pit-Wall Emergency Header ── */}
          <div className="border-b border-slate-800 bg-slate-900/90 px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-ferrari-red/50 bg-ferrari-red/10 text-ferrari-red animate-pulse">
                <ShieldAlert size={18} />
              </div>
              <div>
                <span className="font-mono text-[10px] tracking-widest text-ferrari-red font-bold uppercase">
                  CLEARANCE REVOCATION PROTOCOL
                </span>
                <h2 className="text-sm font-bold tracking-tight text-slate-100">
                  Operational Session Expired
                </h2>
              </div>
            </div>

            <div className="hidden sm:flex items-center gap-1.5 font-mono text-[10px] text-amber border border-amber/30 bg-amber/10 px-2 py-0.5">
              <Lock size={11} />
              <span>IN-FLIGHT STATE HELD</span>
            </div>
          </div>

          {/* ── Body Notice & Form ── */}
          <div className="p-6 space-y-4">
            <div className="text-xs text-slate-300 leading-relaxed font-sans bg-slate-900/60 border border-slate-800/80 p-3.5">
              <p>
                Your encrypted telemetry access token has lapsed. To prevent losing in-flight stint
                plans, comparison overlays, or filter states, re-authenticate below to re-establish
                circuit telemetry clearance.
              </p>
            </div>

            {errorMsg && (
              <div className="border border-red-500/40 bg-red-950/30 p-3 text-xs font-mono text-red-300 flex items-center gap-2 border-l-2 border-l-red-500">
                <AlertTriangle size={14} className="shrink-0 text-red-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleReauth} className="space-y-4 pt-1 font-mono text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1.5 font-sans">
                  Account Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="engineer@ridss.team"
                  required
                  className="w-full border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-ferrari-red transition-colors"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1.5 font-sans">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter clearance password…"
                    required
                    autoFocus
                    className="w-full border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 pr-10 focus:outline-none focus:border-ferrari-red transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-slate-500 hover:text-slate-300 transition-colors"
                  >
                    {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full sm:flex-1 flex items-center justify-center gap-2 border border-ferrari-red bg-ferrari-red px-4 py-2.5 text-xs font-mono font-bold text-white hover:bg-ferrari-red/90 transition-all disabled:opacity-50 shadow-md"
                >
                  {loading ? (
                    <>
                      <RefreshCw size={13} className="animate-spin" />
                      <span>RE-AUTHENTICATING...</span>
                    </>
                  ) : (
                    <>
                      <KeyRound size={13} />
                      <span>RESTORE CLEARANCE</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleAbortToLogin}
                  disabled={loading}
                  className="w-full sm:w-auto flex items-center justify-center gap-1.5 border border-slate-800 bg-slate-900 px-4 py-2.5 text-xs font-mono text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition-colors"
                >
                  <LogOut size={13} />
                  <span>Exit to Login</span>
                </button>
              </div>
            </form>
          </div>

          {/* ── Footer Telemetry Readout ── */}
          <div className="border-t border-slate-800 bg-slate-950 px-6 py-2.5 flex items-center justify-between font-mono text-[10px] text-slate-500">
            <span>RIDSS SEC-PROTOCOL // 401_TRAP</span>
            <span>DATA INTEGRITY: PRESERVED</span>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
