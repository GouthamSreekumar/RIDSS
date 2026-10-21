"use client";

import { motion } from "framer-motion";
import { AlertOctagon, ArrowLeft, Lock, ShieldAlert, ShieldX, UserCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface ForbiddenAccessCardProps {
  requiredPermission?: string;
  userRole?: string;
  moduleName?: string;
  onRetry?: () => void;
  returnUrl?: string;
}

export function ForbiddenAccessCard({
  requiredPermission,
  userRole,
  moduleName = "Operational Sector",
  onRetry,
  returnUrl,
}: ForbiddenAccessCardProps) {
  const router = useRouter();

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.25 }}
      className="w-full max-w-2xl mx-auto rounded-xl border border-amber/30 bg-slate-surface shadow-2xl shadow-black/80 overflow-hidden font-sans border-l-4 border-l-amber"
    >
      {/* Top Banner Header */}
      <div className="flex items-center justify-between border-b border-slate-800 bg-amber/5 px-6 py-3.5 font-mono text-[11px]">
        <div className="flex items-center gap-2 text-amber font-semibold tracking-wider uppercase">
          <ShieldAlert size={14} className="text-amber animate-pulse" />
          <span>SECURITY PROTOCOL 403 // ACCESS DENIED</span>
        </div>
        <span className="text-slate-500 font-mono text-[10px] uppercase">
          CLEARANCE: RESTRICTED
        </span>
      </div>

      <div className="p-7 sm:p-8 space-y-6">
        {/* Main Icon & Title */}
        <div className="flex items-start gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-amber/30 bg-amber/10 text-amber shadow-inner">
            <Lock size={26} />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="rounded bg-amber/15 px-2 py-0.5 font-mono text-[10px] font-bold tracking-widest text-amber border border-amber/20">
                CLEARANCE REVOKED
              </span>
              <span className="font-mono text-xs text-slate-500">
                MODULE: {moduleName.toUpperCase()}
              </span>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
              Elevated Privileges Required
            </h2>
          </div>
        </div>

        {/* Descriptive Body */}
        <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
          Your current user role or credentials do not have permission to access or modify this
          telemetry workspace. The System Administrator has restricted access to this operational sector.
        </p>

        {/* Security Matrix Box */}
        <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-4 font-mono text-xs space-y-2.5">
          <div className="flex items-center justify-between text-slate-500 text-[11px] border-b border-slate-800 pb-2">
            <span>PRIVILEGE AUDIT</span>
            <span>ENFORCEMENT: STRICT RBAC</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] pt-1">
            <div className="flex items-center justify-between sm:justify-start gap-2 bg-slate-950/60 p-2 rounded border border-slate-800/80">
              <span className="text-slate-500">YOUR ROLE:</span>
              <span className="font-semibold text-slate-200">
                {userRole ?? "Active Session User"}
              </span>
            </div>
            {requiredPermission && (
              <div className="flex items-center justify-between sm:justify-start gap-2 bg-slate-950/60 p-2 rounded border border-slate-800/80">
                <span className="text-slate-500">REQUIRED:</span>
                <span className="font-mono text-amber font-semibold truncate">
                  {requiredPermission}
                </span>
              </div>
            )}
          </div>
          <p className="text-[10px] text-slate-500 pt-1">
            If you need access to this feature, please contact your **Team Manager** or **System Administrator** to adjust your role assignments.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap gap-3 pt-1">
          {returnUrl ? (
            <Link
              href={returnUrl}
              className="flex items-center justify-center gap-2 rounded-lg bg-slate-800 border border-slate-700 px-5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition-colors font-mono"
            >
              <ArrowLeft size={14} /> Return to Workspace
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => router.back()}
              className="flex items-center justify-center gap-2 rounded-lg bg-slate-800 border border-slate-700 px-5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition-colors font-mono"
            >
              <ArrowLeft size={14} /> Back
            </button>
          )}

          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="flex items-center justify-center gap-2 rounded-lg border border-amber/40 bg-amber/10 px-5 py-2.5 text-xs font-semibold text-amber hover:bg-amber/20 transition-colors font-mono"
            >
              Re-check Privileges
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
