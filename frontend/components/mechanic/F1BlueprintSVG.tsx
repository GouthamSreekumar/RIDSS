"use client";

import { useMemo, useState } from "react";
import { CarBlueprintArt } from "@/components/mechanic/CarBlueprintArt";
import {
  SHEET_VIEWBOX,
  SIDE_HOTSPOTS,
  TOP_HOTSPOTS,
  type HotspotDefinition,
} from "@/components/mechanic/blueprintHotspots";
import type { BlueprintPart, BlueprintPartStatus } from "@/features/mechanic/api/mechanicApi";
import { BLUEPRINT_PARTS } from "@/features/mechanic/blueprintRegistry";

export type BlueprintViewMode = "all" | "side" | "top";

interface F1BlueprintSVGProps {
  focusMode: BlueprintViewMode;
  parts: BlueprintPart[];
  selectedPartKey: string | null;
  hoveredPartKey: string | null;
  highlightedPartKeys: Set<string>;
  showAirflow?: boolean;
  showAllLabels?: boolean;
  debugHotspots?: boolean;
  onSelectPart: (partKey: string) => void;
  onHoverPart: (part: BlueprintPart | null) => void;
}

const STATUS_STYLE: Record<
  BlueprintPartStatus,
  {
    fill: string;
    stroke: string;
    strokeWidth: number;
    dashArray?: string;
    tag: string;
    tagColor: string;
    label: string;
  }
> = {
  good: {
    fill: "url(#bp-pat-good)",
    stroke: "rgba(16, 185, 129, 0.48)",
    strokeWidth: 1.15,
    tag: "OK",
    tagColor: "#34d399",
    label: "Good",
  },
  needs_attention: {
    fill: "url(#bp-pat-attention)",
    stroke: "#f59e0b",
    strokeWidth: 2.0,
    dashArray: "6 3",
    tag: "ATTN",
    tagColor: "#fbbf24",
    label: "Needs Attention",
  },
  critical: {
    fill: "url(#bp-pat-critical)",
    stroke: "#ef4444",
    strokeWidth: 2.4,
    tag: "CRIT",
    tagColor: "#f87171",
    label: "Critical",
  },
  not_tracked: {
    fill: "none",
    stroke: "rgba(100, 116, 139, 0.45)",
    strokeWidth: 0.95,
    dashArray: "3 3",
    tag: "N/T",
    tagColor: "#94a3b8",
    label: "Not tracked",
  },
};

function renderContourShape(
  geom: HotspotDefinition["shape"],
  fill: string,
  stroke: string,
  strokeWidth: number,
  dashArray?: string
) {
  if (geom.kind === "path") {
    return (
      <path
        d={geom.d}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeDasharray={dashArray}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    );
  }
  if (geom.kind === "polygon") {
    return (
      <polygon
        points={geom.points}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeDasharray={dashArray}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    );
  }
  if (geom.kind === "circle") {
    return (
      <circle
        cx={geom.cx}
        cy={geom.cy}
        r={geom.r}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeDasharray={dashArray}
        vectorEffect="non-scaling-stroke"
      />
    );
  }
  return (
    <rect
      x={geom.x}
      y={geom.y}
      width={geom.w}
      height={geom.h}
      rx={geom.rx}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeDasharray={dashArray}
      vectorEffect="non-scaling-stroke"
    />
  );
}

/**
 * Single-sheet interactive F1 technical blueprint:
 *   Layer 1 (`CarBlueprintArt`): non-interactive, aria-hidden orthographic art (Side + Top).
 *   Layer 2 (`blueprintHotspots`): contoured transparent status overlays, accessible labels & hit areas.
 */
export function F1BlueprintSVG({
  focusMode,
  parts,
  selectedPartKey,
  hoveredPartKey,
  highlightedPartKeys,
  showAirflow = false,
  showAllLabels = false,
  debugHotspots = false,
  onSelectPart,
  onHoverPart,
}: F1BlueprintSVGProps) {
  const [focusedHotspotId, setFocusedHotspotId] = useState<string | null>(null);

  const partsByKey = useMemo(() => {
    const map = new Map<string, BlueprintPart>();
    for (const p of parts) map.set(p.part_key, p);
    return map;
  }, [parts]);

  // Logical keyboard focus order: strict Front-to-Rear across each band
  const sortedSideHotspots = useMemo(
    () => Object.values(SIDE_HOTSPOTS).sort((a, b) => b.focusOrderX - a.focusOrderX),
    []
  );
  const sortedTopHotspots = useMemo(
    () => Object.values(TOP_HOTSPOTS).sort((a, b) => b.focusOrderX - a.focusOrderX),
    []
  );

  const renderHotspotGroup = (list: HotspotDefinition[], view: "side" | "top") => {
    return (
      <g data-testid={`blueprint-svg-${view}`}>
        {list.map((hotspot) => {
          const part = partsByKey.get(hotspot.partKey);
          const status: BlueprintPartStatus = part?.status ?? "not_tracked";
          const style = STATUS_STYLE[status];
          const isSelected = selectedPartKey === hotspot.partKey;
          const isHovered = hoveredPartKey === hotspot.partKey;
          const isFocused = focusedHotspotId === hotspot.hotspotId;
          const isDimmed = !highlightedPartKeys.has(hotspot.partKey);
          const showCallout =
            showAllLabels ||
            debugHotspots ||
            isSelected ||
            isHovered ||
            isFocused ||
            status === "needs_attention" ||
            status === "critical";

          const ariaLabel = `${part?.display_name ?? hotspot.partKey} (${
            view === "side" ? "Side view" : "Top view"
          }) — ${style.label}${part?.is_blocking_assignment ? " (blocks driver assignment)" : ""}${
            part?.next_due_date
              ? `, next maintenance ${new Date(part.next_due_date).toLocaleDateString()}`
              : ""
          }`;

          const shapeStroke = isSelected || isFocused ? "#ffffff" : isHovered ? "#e2e8f0" : style.stroke;
          const shapeStrokeWidth = isSelected
            ? style.strokeWidth + 1.4
            : isHovered || isFocused
              ? style.strokeWidth + 0.8
              : style.strokeWidth;

          // Determine leader elbow vertically toward exterior rail
          const railSign = hotspot.labelY < hotspot.anchorY ? 1 : -1;
          const labelBoxTop = hotspot.labelY - 8;
          const labelEdgeY = hotspot.labelY + railSign * 7;
          const elbowY = labelEdgeY + railSign * 8;
          const leaderPoints = `${hotspot.anchorX},${hotspot.anchorY} ${hotspot.anchorX},${elbowY} ${hotspot.labelX},${elbowY} ${hotspot.labelX},${labelEdgeY}`;

          return (
            <g
              key={hotspot.hotspotId}
              id={hotspot.hotspotId}
              data-part-key={hotspot.partKey}
              data-testid={hotspot.hotspotId}
              tabIndex={0}
              role="button"
              aria-pressed={isSelected}
              aria-label={ariaLabel}
              opacity={isDimmed ? 0.18 : 1}
              className="cursor-pointer focus-visible:outline-2 focus-visible:outline-ferrari-red"
              onClick={() => onSelectPart(hotspot.partKey)}
              onMouseEnter={() => part && onHoverPart(part)}
              onMouseLeave={() => onHoverPart(null)}
              onFocus={() => {
                setFocusedHotspotId(hotspot.hotspotId);
                if (part) onHoverPart(part);
              }}
              onBlur={() => {
                setFocusedHotspotId(null);
                onHoverPart(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectPart(hotspot.partKey);
                }
              }}
            >
              {/* Generous invisible hit envelope for small internals (>= 42x42 SVG units -> >= 24px UI) */}
              {hotspot.hitCircle && (
                <circle
                  cx={hotspot.hitCircle.cx}
                  cy={hotspot.hitCircle.cy}
                  r={hotspot.hitCircle.r}
                  fill="transparent"
                  stroke={debugHotspots ? "#22d3ee" : "none"}
                  strokeWidth={debugHotspots ? 0.9 : 0}
                  strokeDasharray={debugHotspots ? "2 2" : undefined}
                />
              )}
              {hotspot.hitRect && (
                <rect
                  x={hotspot.hitRect.x}
                  y={hotspot.hitRect.y}
                  width={hotspot.hitRect.w}
                  height={hotspot.hitRect.h}
                  fill="transparent"
                  stroke={debugHotspots ? "#22d3ee" : "none"}
                  strokeWidth={debugHotspots ? 0.9 : 0}
                  strokeDasharray={debugHotspots ? "2 2" : undefined}
                />
              )}

              {/* Contoured transparent status overlay (translucent fill + pattern + bold border) */}
              {renderContourShape(
                hotspot.shape,
                style.fill,
                debugHotspots ? "#e879f9" : shapeStroke,
                debugHotspots ? 1.5 : shapeStrokeWidth,
                debugHotspots ? "3 2" : style.dashArray
              )}

              {/* Selection / keyboard-focus high-contrast outer outline */}
              {(isSelected || isFocused) &&
                renderContourShape(
                  hotspot.shape,
                  "none",
                  isFocused ? "#DC143C" : "#ffffff",
                  1.5,
                  "4 2"
                )}

              {/* Exterior Callout Leader Line + Part Anchor Target + Non-overlapping Pill (alerts, active, hover, or toggle) */}
              {showCallout && (
                <>
                  <polyline
                    points={leaderPoints}
                    fill="none"
                    stroke={isSelected || isHovered ? "#ffffff" : style.stroke}
                    strokeWidth={isSelected ? 1.15 : 0.85}
                    strokeOpacity={0.9}
                    vectorEffect="non-scaling-stroke"
                    pointerEvents="none"
                  />
                  <circle
                    cx={hotspot.anchorX}
                    cy={hotspot.anchorY}
                    r={isSelected ? 3 : 2.2}
                    fill={isSelected ? "#ffffff" : style.stroke}
                    pointerEvents="none"
                  />
                  <g>
                    <rect
                      x={hotspot.labelX - 31}
                      y={labelBoxTop}
                      width="62"
                      height="15"
                      fill={isSelected ? "#181d27" : "#0b0e14"}
                      stroke={isSelected ? "#ffffff" : style.stroke}
                      strokeWidth={isSelected ? 1.3 : 0.9}
                      strokeDasharray={style.dashArray}
                      vectorEffect="non-scaling-stroke"
                    />
                    <text
                      x={hotspot.labelX}
                      y={hotspot.labelY + 2.5}
                      textAnchor="middle"
                      className="text-[7.8px] font-mono font-bold select-none"
                      fill={style.tagColor}
                    >
                      {hotspot.shortTag}·{style.tag}
                    </text>
                  </g>
                </>
              )}

              {/* Debug Mode ID tag (`?debug=hotspots`) */}
              {debugHotspots && (
                <text
                  x={hotspot.anchorX}
                  y={hotspot.anchorY - 5}
                  textAnchor="middle"
                  className="text-[6.5px] font-mono fill-fuchsia-300 pointer-events-none"
                >
                  {hotspot.hotspotId}
                </text>
              )}
            </g>
          );
        })}
      </g>
    );
  };

  const activeViewBox =
    focusMode === "side"
      ? "0 40 1000 262"
      : focusMode === "top"
        ? "0 304 1000 370"
        : SHEET_VIEWBOX;

  return (
    <svg
      viewBox={activeViewBox}
      role="img"
      aria-labelledby="bp-svg-title bp-svg-desc"
      data-testid="blueprint-svg-sheet"
      style={{ backgroundColor: "var(--bp-panel-bg)" }}
      className="w-full min-w-[660px] h-auto border border-slate-800 select-none block"
    >
      <title id="bp-svg-title">
        Generic Open-Wheel Formula Car 2D Engineering Blueprint (Aligned Side Elevation &amp; Top Plan)
      </title>
      <desc id="bp-svg-desc">
        Original orthographic open-wheel Formula car blueprint authored for RIDSS. Displays Side Elevation on top and symmetric Top Plan below, aligned at shared nose, axle and wing datums across {BLUEPRINT_PARTS.length} vehicle subsystems.
      </desc>

      <defs>
        {/* Subtle minor/major engineering sheet grid */}
        <pattern id="bp-grid-minor" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="var(--bp-grid-line)" strokeWidth="0.6" />
        </pattern>
        <pattern id="bp-grid-major" width="100" height="100" patternUnits="userSpaceOnUse">
          <path d="M 100 0 L 0 0 0 100" fill="none" stroke="var(--bp-grid-line)" strokeWidth="1.15" />
        </pattern>

        {/* Emerald fine dot-tint for Good */}
        <pattern id="bp-pat-good" width="10" height="10" patternUnits="userSpaceOnUse">
          <rect width="10" height="10" fill="rgba(16, 185, 129, 0.045)" />
          <circle cx="5" cy="5" r="0.45" fill="rgba(52, 211, 153, 0.22)" />
        </pattern>

        {/* Amber diagonal hatch for Needs Attention */}
        <pattern
          id="bp-pat-attention"
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="8" height="8" fill="rgba(245, 158, 11, 0.14)" />
          <line x1="0" y1="0" x2="0" y2="8" stroke="rgba(251, 191, 36, 0.48)" strokeWidth="2" />
        </pattern>

        {/* Crimson crosshatch for Critical */}
        <pattern id="bp-pat-critical" width="8" height="8" patternUnits="userSpaceOnUse">
          <rect width="8" height="8" fill="rgba(239, 68, 68, 0.18)" />
          <path d="M 0 0 L 8 8 M 8 0 L 0 8" stroke="rgba(248, 113, 113, 0.55)" strokeWidth="1.25" />
        </pattern>

        {/* Optional airflow streamline arrowhead */}
        <marker
          id="bp-airflow-arrow"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill="rgba(56, 189, 248, 0.85)" />
        </marker>
      </defs>

      {/* Layer 1: Pure non-interactive art & orthographic sheet */}
      <CarBlueprintArt
        showAirflow={showAirflow}
        showDatumLabels={debugHotspots}
        focusMode={focusMode}
      />

      {/* Layer 2: Interactive contoured status hotspots (hide inactive view when Side or Top isolated) */}
      {focusMode !== "top" && renderHotspotGroup(sortedSideHotspots, "side")}
      {focusMode !== "side" && renderHotspotGroup(sortedTopHotspots, "top")}
    </svg>
  );
}
