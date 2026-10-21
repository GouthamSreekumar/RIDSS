"use client";

import { motion } from "framer-motion";
import { Disc, FilterX, Radio, RotateCcw, Search, Terminal } from "lucide-react";

interface EmptySectorHUDProps {
  title?: string;
  description?: string;
  filterActive?: boolean;
  onClearFilter?: () => void;
  clearFilterLabel?: string;
  actionButton?: React.ReactNode;
  sectorTag?: string;
}

export function EmptySectorHUD({
  title = "No Telemetry Records in Sector",
  description = "The active filter or circuit telemetry query returned zero data points. Adjust your parameters or log a new entry.",
  filterActive = false,
  onClearFilter,
  clearFilterLabel = "Reset Filter Parameters",
  actionButton,
  sectorTag = "SECTOR STANDBY",
}: EmptySectorHUDProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="flex flex-col items-center justify-center py-16 px-6 text-center select-none font-sans"
    >
      {/* ── Circular Radar HUD Reticle with Pulsing Waves ──────────────── */}
      <div className="relative mb-5 flex h-20 w-20 items-center justify-center">
        {/* Outer animated radar pulse ring */}
        <div className="absolute inset-0 rounded-full border border-slate-700/50 animate-ping opacity-20" />
        {/* Middle dashed radar crosshair ring */}
        <div className="absolute inset-1 rounded-full border border-dashed border-slate-700/80 animate-spin [animation-duration:18s]" />
        {/* Inner radar well */}
        <div className="flex h-14 w-14 items-center justify-center rounded-full border border-slate-700 bg-slate-900/90 text-slate-400 shadow-inner">
          {filterActive ? (
            <Search size={22} className="text-amber animate-pulse" />
          ) : (
            <Radio size={22} className="text-ferrari-red/80 animate-pulse" />
          )}
        </div>
      </div>

      {/* ── Monospace Status Badge ───────────────────────────────────── */}
      <div className="mb-2 flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1 font-mono text-[10px] tracking-widest text-slate-400">
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            filterActive ? "bg-amber" : "bg-emerald-400"
          } animate-pulse`}
        />
        <span className="uppercase">
          {filterActive ? "QUERY EXHAUSTED // ZERO MATCHES" : sectorTag}
        </span>
      </div>

      {/* ── Heading & Contextual Subtext ──────────────────────────────── */}
      <h3 className="text-base font-bold text-slate-200 tracking-tight sm:text-lg">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-xs sm:text-sm text-slate-500 leading-relaxed">
        {description}
      </p>

      {/* ── Diagnostic telemetry readout pill ─────────────────────────── */}
      <div className="mt-4 flex items-center gap-3 rounded border border-slate-800/80 bg-slate-950/60 px-3 py-1.5 font-mono text-[11px] text-slate-500">
        <Terminal size={12} className="text-slate-600" />
        <span>SIGNALS: 0</span>
        <span className="text-slate-700">|</span>
        <span>RADAR: ACTIVE_SWEEP</span>
        <span className="text-slate-700">|</span>
        <span className="text-emerald-500/80">SENSOR_NOMINAL</span>
      </div>

      {/* ── Contextual Actions ────────────────────────────────────────── */}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        {filterActive && onClearFilter && (
          <button
            type="button"
            onClick={onClearFilter}
            className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-4 py-2 text-xs font-mono font-medium text-slate-200 hover:bg-slate-700 hover:text-white transition-all shadow-sm"
          >
            <FilterX size={13} className="text-amber" />
            {clearFilterLabel}
          </button>
        )}
        {actionButton}
      </div>
    </motion.div>
  );
}
