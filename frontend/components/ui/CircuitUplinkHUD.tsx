"use client";

import { useEffect, useState } from "react";
import {
  Cpu,
  Radio,
  RefreshCw,
  Signal,
  WifiOff,
} from "lucide-react";

interface CircuitUplinkHUDProps {
  variant?: "banner" | "compact";
  circuitName?: string;
  seasonYear?: number | string;
  sessionCode?: string;
  onRefresh?: () => void;
  className?: string;
}

export function CircuitUplinkHUD({
  variant = "banner",
  circuitName = "CIRCUIT TEL HUB",
  seasonYear = "2024",
  sessionCode = "FP / Q / RACE",
  onRefresh,
  className = "",
}: CircuitUplinkHUDProps) {
  const [isOnline, setIsOnline] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [pingMs, setPingMs] = useState(12);
  const [packetCount, setPacketCount] = useState(1);

  // Measure real HTTP roundtrip latency and packet count from RIDSS backend
  useEffect(() => {
    let isMounted = true;

    const checkPing = async () => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        if (isMounted) setIsOnline(false);
        return;
      }

      const start = performance.now();
      try {
        const res = await fetch("/api/v1/ping", { cache: "no-store" });
        if (res.ok) {
          const latency = Math.round(performance.now() - start);
          if (isMounted) {
            setPingMs(Math.max(1, latency));
            setIsOnline(true);
            setPacketCount((prev) => prev + 1);
          }
        } else {
          if (isMounted) setIsOnline(false);
        }
      } catch {
        if (isMounted) setIsOnline(false);
      }
    };

    // Immediate initial check
    checkPing();

    const handleOnline = () => {
      setIsOnline(true);
      checkPing();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    // Heartbeat ping interval every 3.5 seconds
    const interval = setInterval(checkPing, 3500);

    return () => {
      isMounted = false;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      clearInterval(interval);
    };
  }, []);

  const handleManualSync = async () => {
    setIsSyncing(true);
    if (onRefresh) onRefresh();
    const start = performance.now();
    try {
      const res = await fetch("/api/v1/ping", { cache: "no-store" });
      if (res.ok) {
        setPingMs(Math.max(1, Math.round(performance.now() - start)));
        setIsOnline(true);
        setPacketCount((prev) => prev + 1);
      }
    } catch {
      setIsOnline(false);
    } finally {
      setIsSyncing(false);
    }
  };

  // ── Compact Sidebar Variant ──────────────────────────────────────────────
  if (variant === "compact") {
    return (
      <div
        className={`border border-slate-800 bg-slate-950/80 p-2.5 font-mono select-none ${className}`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              {isOnline ? (
                <>
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </>
              ) : (
                <span className="relative inline-flex rounded-full h-2 w-2 bg-amber" />
              )}
            </span>
            <span className="text-[10px] font-bold tracking-wider text-slate-300">
              {isOnline ? "UPLINK: ONLINE" : "UPLINK: CACHED"}
            </span>
          </div>

          <span className="text-[9px] text-slate-500 tabular-nums">
            {isOnline ? `${pingMs}ms` : "OFFLINE"}
          </span>
        </div>

        <div className="mt-1.5 flex items-center justify-between text-[9px] text-slate-500 border-t border-slate-900 pt-1">
          <span className="text-cyan-400/80 truncate">FASTF1 STREAM</span>
          <span className="tabular-nums">PKTS: {packetCount}</span>
        </div>
      </div>
    );
  }

  // ── Full Tactical Banner Variant ────────────────────────────────────────
  return (
    <div
      className={`border border-slate-800 bg-slate-950/90 p-3 sm:px-4 sm:py-3 font-mono border-l-2 select-none ${
        isOnline ? "border-l-cyan-400" : "border-l-amber"
      } ${className}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Left Status Readout */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Signal Indicator Icon */}
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center border ${
              isOnline
                ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-400"
                : "border-amber/40 bg-amber/10 text-amber"
            }`}
          >
            {isOnline ? (
              <Radio size={16} className={isSyncing ? "animate-spin" : "animate-pulse"} />
            ) : (
              <WifiOff size={16} className="text-amber" />
            )}
          </div>

          <div>
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-bold tracking-wider border ${
                  isOnline
                    ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-400"
                    : "border-amber/40 bg-amber/10 text-amber"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isOnline ? "bg-emerald-400 animate-pulse" : "bg-amber"
                  }`}
                />
                {isOnline ? "CIRCUIT UPLINK: ONLINE" : "CIRCUIT UPLINK: LOCAL CACHE"}
              </span>

              <span className="text-[11px] font-bold text-slate-200">
                {circuitName} • {seasonYear}
              </span>
            </div>

            <p className="text-[10px] text-slate-400 mt-0.5">
              Protocol: <span className="text-slate-300">FastF1 Telemetry Engine</span> • Session:{" "}
              <span className="text-cyan-400">{sessionCode}</span>
            </p>
          </div>
        </div>

        {/* Right Telemetry Diagnostics & Actions */}
        <div className="flex items-center gap-3 self-end sm:self-center font-sans">
          {/* Live Ping & Packet Diagnostics */}
          <div className="hidden md:flex items-center gap-3 font-mono text-[11px] text-slate-400 border border-slate-800 bg-slate-900/60 px-3 py-1.5">
            <div className="flex items-center gap-1">
              <Signal size={12} className={isOnline ? "text-emerald-400" : "text-amber"} />
              <span className="text-slate-500">LATENCY:</span>
              <span className="font-bold text-slate-200 tabular-nums">
                {isOnline ? `${pingMs}ms` : "LOCAL"}
              </span>
            </div>
            <span className="text-slate-700">|</span>
            <div className="flex items-center gap-1">
              <Cpu size={12} className="text-cyan-400" />
              <span className="text-slate-500">PACKETS:</span>
              <span className="font-bold text-slate-200 tabular-nums">{packetCount}</span>
            </div>
          </div>

          {/* Sync Telemetry Stream Button */}
          <button
            type="button"
            onClick={handleManualSync}
            disabled={isSyncing}
            className="flex items-center gap-1.5 border border-slate-700 bg-slate-800/80 hover:bg-slate-700 hover:border-slate-500 px-3 py-1.5 text-xs font-mono font-medium text-slate-200 transition-all disabled:opacity-50"
          >
            <RefreshCw size={12} className={`text-cyan-400 ${isSyncing ? "animate-spin" : ""}`} />
            <span>{isSyncing ? "SYNCING..." : "SYNC STREAM"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
