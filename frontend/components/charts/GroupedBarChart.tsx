"use client";

import { useState } from "react";

export interface GroupedBarItem {
  key: string;
  label: string;
  value: number;
  color: string;
  pattern: "solid" | "hatched";
}

export interface GroupedBarGroup {
  label: string;
  subLabel?: string;
  bars: GroupedBarItem[];
}

interface GroupedBarChartProps {
  groups: GroupedBarGroup[];
  title: string;
  ariaLabel: string;
  testId?: string;
}

export function GroupedBarChart({
  groups,
  title,
  ariaLabel,
  testId,
}: GroupedBarChartProps) {
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);

  const width = 680;
  const height = 250;
  const pad = { top: 26, right: 24, bottom: 48, left: 42 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  let maxVal = 4;
  for (const g of groups) {
    for (const b of g.bars) {
      if (b.value > maxVal) maxVal = b.value;
    }
  }
  const yCeiling = Math.ceil((maxVal + 2) / 5) * 5;
  const yPos = (v: number) => pad.top + plotH - (v / yCeiling) * plotH;

  const legendItems = groups[0]?.bars ?? [];
  const groupW = groups.length > 0 ? plotW / groups.length : plotW;

  return (
    <figure data-testid={testId} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <figcaption className="text-sm font-semibold text-slate-100">{title}</figcaption>
        <div className="flex items-center gap-4 text-xs font-mono text-slate-200" role="list" aria-label="Bar chart legend">
          {legendItems.map((item) => (
            <div key={item.key} role="listitem" className="flex items-center gap-2">
              <svg width="14" height="14" aria-hidden="true">
                {item.pattern === "hatched" ? (
                  <>
                    <defs>
                      <pattern
                        id={`legend-hatch-${item.key}`}
                        patternUnits="userSpaceOnUse"
                        width="6"
                        height="6"
                        patternTransform="rotate(45)"
                      >
                        <rect width="6" height="6" fill="#0f172a" />
                        <line x1="0" y1="0" x2="0" y2="6" stroke={item.color} strokeWidth="2.5" />
                      </pattern>
                    </defs>
                    <rect
                      x="1"
                      y="1"
                      width="12"
                      height="12"
                      fill={`url(#legend-hatch-${item.key})`}
                      stroke={item.color}
                      strokeWidth="1.5"
                    />
                  </>
                ) : (
                  <rect x="1" y="1" width="12" height="12" fill={item.color} />
                )}
              </svg>
              <span>{item.label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="w-full overflow-x-auto bg-slate-950 border border-slate-800 p-3">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={ariaLabel}
          className="w-full min-w-[460px] h-auto select-none"
        >
          <defs>
            {legendItems
              .filter((b) => b.pattern === "hatched")
              .map((b) => (
                <pattern
                  key={`pat-${b.key}`}
                  id={`bar-hatch-${b.key}`}
                  patternUnits="userSpaceOnUse"
                  width="7"
                  height="7"
                  patternTransform="rotate(45)"
                >
                  <rect width="7" height="7" fill="#0f172a" />
                  <line x1="0" y1="0" x2="0" y2="7" stroke={b.color} strokeWidth="2.5" />
                </pattern>
              ))}
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const val = Math.round(yCeiling * ratio);
            const y = yPos(val);
            return (
              <g key={ratio}>
                <line x1={pad.left} y1={y} x2={width - pad.right} y2={y} stroke="#1e293b" strokeWidth="1" />
                <text x={pad.left - 8} y={y + 4} textAnchor="end" className="fill-slate-500 text-[10px] font-mono">
                  {val}
                </text>
              </g>
            );
          })}

          {groups.map((g, gIdx) => {
            const centerX = pad.left + (gIdx + 0.5) * groupW;
            const barWidth = Math.min(34, (groupW * 0.65) / Math.max(1, g.bars.length));
            const totalBarsW = barWidth * g.bars.length + 6 * Math.max(0, g.bars.length - 1);
            const startX = centerX - totalBarsW / 2;
            const summaryText = `${g.label}: ${g.bars.map((b) => `${b.value} ${b.label.toLowerCase()}`).join(", ")}`;

            return (
              <g
                key={g.label}
                tabIndex={0}
                role="group"
                aria-label={summaryText}
                className="cursor-pointer focus:outline-none"
                onMouseEnter={() => setFocusedIndex(gIdx)}
                onMouseLeave={() => setFocusedIndex(null)}
                onFocus={() => setFocusedIndex(gIdx)}
                onBlur={() => setFocusedIndex(null)}
              >
                {focusedIndex === gIdx && (
                  <rect
                    x={pad.left + gIdx * groupW + 4}
                    y={pad.top}
                    width={Math.max(10, groupW - 8)}
                    height={plotH}
                    fill="rgba(148, 163, 184, 0.06)"
                    stroke="rgba(255, 255, 255, 0.2)"
                    strokeWidth="1"
                  />
                )}
                {g.bars.map((b, bIdx) => {
                  const bx = startX + bIdx * (barWidth + 6);
                  const by = yPos(b.value);
                  const bh = Math.max(0, pad.top + plotH - by);
                  return (
                    <g key={`${g.label}-${b.key}`}>
                      <rect
                        x={bx}
                        y={by}
                        width={barWidth}
                        height={bh}
                        fill={b.pattern === "hatched" ? `url(#bar-hatch-${b.key})` : b.color}
                        stroke={b.color}
                        strokeWidth="1.5"
                      />
                      <text
                        x={bx + barWidth / 2}
                        y={Math.max(12, by - 5)}
                        textAnchor="middle"
                        className="fill-slate-200 text-[10px] font-mono font-bold"
                      >
                        {b.value}
                      </text>
                    </g>
                  );
                })}
                <text
                  x={centerX}
                  y={height - 22}
                  textAnchor="middle"
                  className="fill-slate-100 text-[11px] font-mono font-bold"
                >
                  {g.label}
                </text>
                {g.subLabel && (
                  <text
                    x={centerX}
                    y={height - 8}
                    textAnchor="middle"
                    className="fill-slate-500 text-[9px] font-mono"
                  >
                    {g.subLabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </figure>
  );
}
