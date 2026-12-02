"use client";

import { motion, type Variants } from "framer-motion";
import { AlertTriangle, BarChart3, CheckCircle2 } from "lucide-react";
import type { ElementType } from "react";

export interface StatCardProps {
  label: string;
  value: number | string;
  icon?: ElementType;
  subtext?: string;
  badge?: { text: string; alert?: boolean };
  borderAccentClass?: string;
  iconColorClass?: string;
  /** Optional Admin card styling props */
  variant?: "pitwall" | "admin";
  containerStyle?: string;
  glowColor?: string;
  motionVariants?: Variants;
  testId?: string;
}

/**
 * Shared KPI StatCard across RIDSS dashboards.
 * Defaults to the sharp pit-wall layout (`variant="pitwall"`) and also supports
 * the Admin overview style (`variant="admin"`). Always renders a neutral fallback
 * icon (and warns in development) if `icon` is omitted so empty icon boxes never appear.
 */
export function StatCard({
  label,
  value,
  icon,
  subtext,
  badge,
  borderAccentClass = "border-l-slate-700",
  iconColorClass = "text-slate-400",
  variant = "pitwall",
  containerStyle = "border-slate-700 bg-slate-900",
  glowColor,
  motionVariants,
  testId,
}: StatCardProps) {
  if (!icon && process.env.NODE_ENV !== "production") {
    console.warn(`[StatCard] Card "${label}" rendered without an icon prop; using neutral fallback icon.`);
  }
  const ResolvedIcon = icon ?? BarChart3;

  if (variant === "admin") {
    const Wrapper = motionVariants ? motion.div : "div";
    const wrapperProps = motionVariants ? { variants: motionVariants } : {};
    return (
      <Wrapper
        {...wrapperProps}
        data-testid={testId}
        className="relative overflow-hidden rounded-xl border border-slate-800 bg-slate-surface p-6"
      >
        {glowColor && (
          <div className={`absolute -top-6 -right-6 h-28 w-28 rounded-full blur-2xl opacity-20 ${glowColor}`} />
        )}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">{label}</p>
            <p className="mt-2 text-3xl font-bold tabular-nums text-slate-100">{value}</p>
            {subtext && <p className="mt-1 text-xs text-slate-500">{subtext}</p>}
          </div>
          <div
            data-testid={testId ? `${testId}-icon` : undefined}
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${containerStyle} shadow-lg transition-transform hover:scale-105`}
          >
            <ResolvedIcon size={24} className={iconColorClass} aria-hidden="true" />
          </div>
        </div>
      </Wrapper>
    );
  }

  const Wrapper = motionVariants ? motion.div : "div";
  const wrapperProps = motionVariants ? { variants: motionVariants } : {};

  return (
    <Wrapper
      {...wrapperProps}
      data-testid={testId}
      className={`border border-slate-800 bg-slate-surface p-5 border-l-2 ${borderAccentClass}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-400">{label}</p>
          <p
            data-testid={testId ? `${testId}-value` : undefined}
            className="mt-2 text-3xl font-bold font-mono tabular-nums text-slate-100"
          >
            {value}
          </p>
          {subtext && <p className="mt-1 text-xs text-slate-400 font-mono">{subtext}</p>}
          {badge && (
            <div className="mt-2.5">
              <span
                className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[10px] font-mono font-bold ${
                  badge.alert
                    ? "border-amber/40 bg-amber/10 text-amber"
                    : "border-emerald-500/40 bg-emerald-950/40 text-emerald-400"
                }`}
              >
                {badge.alert ? <AlertTriangle size={10} aria-hidden="true" /> : <CheckCircle2 size={10} aria-hidden="true" />}
                {badge.text}
              </span>
            </div>
          )}
        </div>
        <div
          data-testid={testId ? `${testId}-icon` : undefined}
          className={`flex h-9 w-9 shrink-0 items-center justify-center border border-slate-800 bg-slate-900 ${iconColorClass}`}
        >
          <ResolvedIcon size={18} aria-hidden="true" />
        </div>
      </div>
    </Wrapper>
  );
}
