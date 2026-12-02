"use client";

import { useMemo, useState } from "react";
import { formatPoints } from "@/lib/formatters";

export interface LineSeriesPoint {
  x: number;
  y: number;
  racePoints: number;
  raceName: string;
  location?: string | null;
  isSprint?: boolean;
  isCompleted: boolean;
}

export interface LineSeries {
  id: string;
  label: string;
  color: string;
  dashArray?: string;
  marker: "circle" | "square" | "diamond" | "triangle";
  points: LineSeriesPoint[];
}

interface LineChartProps {
  series: LineSeries[];
  maxX: number;
  title: string;
  caption?: string;
  ariaLabel: string;
  testId?: string;
}

function MarkerShape({
  marker,
  cx,
  cy,
  color,
  highlighted,
}: {
  marker: LineSeries["marker"];
  cx: number;
  cy: number;
  color: string;
  highlighted: boolean;
}) {
  const r = highlighted ? 5.5 : 3.5;
  if (marker === "square") {
    return (
      <rect
        x={cx - r}
        y={cy - r}
        width={r * 2}
        height={r * 2}
        fill={color}
        stroke="#0f172a"
        strokeWidth={1.5}
      />
    );
  }
  if (marker === "diamond") {
    const pts = `${cx},${cy - r * 1.25} ${cx + r * 1.25},${cy} ${cx},${cy + r * 1.25} ${cx - r * 1.25},${cy}`;
    return <polygon points={pts} fill={color} stroke="#0f172a" strokeWidth={1.5} />;
  }
  if (marker === "triangle") {
    const h = r * 1.3;
    const pts = `${cx},${cy - h} ${cx + h},${cy + h * 0.85} ${cx - h},${cy + h * 0.85}`;
    return <polygon points={pts} fill={color} stroke="#0f172a" strokeWidth={1.5} />;
  }
  return <circle cx={cx} cy={cy} r={r} fill={color} stroke="#0f172a" strokeWidth={1.5} />;
}

export function LineChart({
  series,
  maxX,
  title,
  caption,
  ariaLabel,
  testId,
}: LineChartProps) {
  const [activeRound, setActiveRound] = useState<number | null>(null);

  const width = 920;
  const height = 310;
  const pad = { top: 20, right: 94, bottom: 38, left: 50 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const safeMaxX = Math.max(1, maxX);
  const maxY = useMemo(() => {
    let highest = 50;
    for (const s of series) {
      for (const p of s.points) {
        if (p.isCompleted && p.y > highest) {
          highest = p.y;
        }
      }
    }
    return Math.ceil(highest / 50) * 50;
  }, [series]);

  const xPos = (roundNum: number) =>
    pad.left + ((roundNum - 0.5) / safeMaxX) * plotW;

  const yPos = (val: number) =>
    pad.top + plotH - (Math.min(Math.max(val, 0), maxY) / maxY) * plotH;

  // Compute non-overlapping direct end labels
  const directLabels = useMemo(() => {
    const raw = series
      .map((s) => {
        const completed = s.points.filter((p) => p.isCompleted);
        const last = completed[completed.length - 1];
        if (!last) return null;
        return {
          id: s.id,
          label: s.label,
          color: s.color,
          x: xPos(last.x) + 8,
          y: yPos(last.y),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.y - b.y);

    for (let i = 1; i < raw.length; i++) {
      if (raw[i].y - raw[i - 1].y < 14) {
        raw[i].y = raw[i - 1].y + 14;
      }
    }
    return raw;
  }, [series, safeMaxX, maxY]);

  const rounds = useMemo(
    () => Array.from({ length: safeMaxX }, (_, idx) => idx + 1),
    [safeMaxX]
  );

  const activeDetails = useMemo(() => {
    if (activeRound === null) return null;
    const perSeries = series.map((s) => {
      const pt = s.points.find((p) => p.x === activeRound);
      return {
        id: s.id,
        label: s.label,
        color: s.color,
        point: pt ?? null,
      };
    });
    return { round: activeRound, perSeries };
  }, [activeRound, series]);

  const handleRoundKeyDown = (e: React.KeyboardEvent, rNum: number) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setActiveRound(Math.min(safeMaxX, rNum + 1));
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setActiveRound(Math.max(1, rNum - 1));
    } else if (e.key === "Escape") {
      setActiveRound(null);
    }
  };

  return (
    <figure data-testid={testId} className="space-y-3">
      {/* Legend distinguishing dash, marker, and color */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <figcaption className="text-sm font-semibold text-slate-100">{title}</figcaption>
          {caption && (
            <p
              data-testid={testId ? `${testId}-caption` : undefined}
              className="mt-0.5 text-xs text-slate-400"
            >
              {caption}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-4" role="list" aria-label="Chart legend">
          {series.map((s) => (
            <div
              key={s.id}
              role="listitem"
              data-testid={testId ? `${testId}-series-${s.id}` : undefined}
              className="flex items-center gap-2 text-xs font-mono text-slate-200"
            >
              <svg width="28" height="12" aria-hidden="true">
                <line
                  x1="1"
                  y1="6"
                  x2="27"
                  y2="6"
                  stroke={s.color}
                  strokeWidth="2.5"
                  strokeDasharray={s.dashArray}
                />
                <MarkerShape marker={s.marker} cx={14} cy={6} color={s.color} highlighted={false} />
              </svg>
              <span>{s.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Interactive SVG Canvas */}
      <div className="w-full overflow-x-auto bg-slate-950 border border-slate-800 p-3">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={ariaLabel}
          className="w-full min-w-[640px] h-auto select-none"
        >
          {/* Y grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const val = Math.round(maxY * ratio);
            const y = yPos(val);
            return (
              <g key={ratio}>
                <line
                  x1={pad.left}
                  y1={y}
                  x2={width - pad.right}
                  y2={y}
                  stroke="#1e293b"
                  strokeWidth="1"
                />
                <text
                  x={pad.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-500 text-[10px] font-mono"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {/* Crosshair for active round */}
          {activeRound !== null && (
            <line
              x1={xPos(activeRound)}
              y1={pad.top}
              x2={xPos(activeRound)}
              y2={pad.top + plotH}
              stroke="#64748b"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          )}

          {/* Series polylines and markers */}
          {series.map((s) => {
            const completedPts = s.points.filter((p) => p.isCompleted);
            if (completedPts.length === 0) return null;
            const polylinePts = completedPts
              .map((p) => `${xPos(p.x)},${yPos(p.y)}`)
              .join(" ");

            return (
              <g key={s.id} data-series-id={s.id}>
                <polyline
                  fill="none"
                  stroke={s.color}
                  strokeWidth="2.5"
                  strokeDasharray={s.dashArray}
                  points={polylinePts}
                />
                {completedPts.map((p) => (
                  <MarkerShape
                    key={`${s.id}-r${p.x}`}
                    marker={s.marker}
                    cx={xPos(p.x)}
                    cy={yPos(p.y)}
                    color={s.color}
                    highlighted={activeRound === p.x}
                  />
                ))}
              </g>
            );
          })}

          {/* Direct end-of-line labels */}
          {directLabels.map((lbl) => (
            <text
              key={`lbl-${lbl.id}`}
              x={lbl.x}
              y={lbl.y + 4}
              fill={lbl.color}
              className="text-[11px] font-mono font-bold"
            >
              {lbl.label}
            </text>
          ))}

          {/* X-axis round labels & keyboard/hover hit bands */}
          {rounds.map((rNum) => {
            const cx = xPos(rNum);
            const bandW = plotW / safeMaxX;
            const summaryLabel = series
              .map((s) => {
                const pt = s.points.find((p) => p.x === rNum);
                return pt?.isCompleted
                  ? `${s.label} ${pt.raceName}: ${formatPoints(pt.racePoints)} pts (cumulative ${formatPoints(pt.y)})`
                  : `${s.label} Round ${rNum}: upcoming`;
              })
              .join("; ");

            return (
              <g
                key={`hit-${rNum}`}
                tabIndex={0}
                role="button"
                aria-label={`Round ${rNum}. ${summaryLabel}`}
                className="cursor-pointer focus:outline-none"
                onMouseEnter={() => setActiveRound(rNum)}
                onMouseLeave={() => setActiveRound(null)}
                onFocus={() => setActiveRound(rNum)}
                onBlur={() => setActiveRound(null)}
                onKeyDown={(e) => handleRoundKeyDown(e, rNum)}
              >
                <rect
                  x={cx - bandW / 2}
                  y={pad.top}
                  width={bandW}
                  height={plotH + 22}
                  fill="transparent"
                />
                {activeRound === rNum && (
                  <rect
                    x={cx - bandW / 2}
                    y={pad.top}
                    width={bandW}
                    height={plotH}
                    fill="rgba(148, 163, 184, 0.08)"
                    stroke="rgba(255, 255, 255, 0.25)"
                    strokeWidth="1"
                  />
                )}
                <text
                  x={cx}
                  y={height - 14}
                  textAnchor="middle"
                  className={`text-[10px] font-mono ${
                    activeRound === rNum ? "fill-slate-100 font-bold" : "fill-slate-500"
                  }`}
                >
                  R{rNum}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Live Hover / Focus Readout */}
      <div
        aria-live="polite"
        data-testid={testId ? `${testId}-readout` : undefined}
        className="min-h-[54px] border border-slate-800 bg-slate-900 px-4 py-2.5 font-mono text-xs text-slate-300 flex flex-col justify-center gap-1.5"
      >
        {activeDetails ? (
          <>
            <span className="font-semibold text-slate-100">
              Round {activeDetails.round}
            </span>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
              {activeDetails.perSeries.map((entry) => (
                <span key={entry.id} className="inline-flex items-center gap-1.5">
                  <span style={{ color: entry.color }} className="font-bold">
                    {entry.label}:
                  </span>
                  {entry.point ? (
                    entry.point.isCompleted ? (
                      <span>
                        <span className="font-sans text-slate-200">{entry.point.raceName}</span>
                        {entry.point.isSprint && (
                          <span className="ml-1 text-[10px] text-amber">[Sprint]</span>
                        )}{" "}
                        — {formatPoints(entry.point.y)} pts total ({formatPoints(entry.point.racePoints)} race)
                      </span>
                    ) : (
                      <span>
                        <span className="font-sans text-slate-400">{entry.point.raceName}</span>{" "}
                        <span className="text-slate-500">(upcoming)</span>
                      </span>
                    )
                  ) : (
                    <span className="text-slate-500">No round {activeDetails.round}</span>
                  )}
                </span>
              ))}
            </div>
          </>
        ) : (
          <span className="text-slate-500">
            Hover or focus any round column (Left/Right arrows to step) to inspect each season&apos;s race name, round points, and cumulative total.
          </span>
        )}
      </div>
    </figure>
  );
}
