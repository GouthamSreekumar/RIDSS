"use client";

import {
  SIDE_AXLE_Y,
  SIDE_GROUND_Y,
  TOP_CENTER_Y,
  X_DATUMS,
} from "@/components/mechanic/blueprintHotspots";

interface CarBlueprintArtProps {
  showAirflow?: boolean;
  showDatumLabels?: boolean;
  focusMode?: "all" | "side" | "top";
}

const STROKE_PRIMARY = "rgba(226, 232, 240, 0.88)";
const STROKE_SECONDARY = "rgba(148, 163, 184, 0.62)";
const STROKE_INTERNAL = "rgba(100, 116, 139, 0.65)";
const STROKE_DATUM = "rgba(71, 85, 105, 0.45)";

/**
 * Pure non-interactive technical drafting layer (`aria-hidden="true"`).
 * Original generic open-wheel Formula car artwork authored for RIDSS:
 * zero team liveries, sponsor marks, numbers, or third-party assets.
 *
 * Renders ONE aligned orthographic sheet:
 *   - Upper band: Side Elevation (Ground Y=264, Axle Y=220)
 *   - Lower band: Top Plan (Centerline Y=500)
 * Both projections share identical scale and exact X-datums (116, 228, 724, 864).
 */
export function CarBlueprintArt({
  showAirflow = false,
  showDatumLabels = false,
  focusMode = "all",
}: CarBlueprintArtProps) {
  const showSide = focusMode !== "top";
  const showTop = focusMode !== "side";
  const datumY1 = showSide ? 96 : 332;
  const datumY2 = showTop ? 642 : 272;

  return (
    <g aria-hidden="true" pointerEvents="none">
      {/* ── Technical Drafting Grid & Outer Border ── */}
      <rect x="0" y="0" width="1000" height="680" fill="url(#bp-grid-minor)" />
      <rect x="0" y="0" width="1000" height="680" fill="url(#bp-grid-major)" />

      {/* Outer Engineering Frame */}
      {focusMode === "all" && (
        <>
          <rect
            x="12"
            y="12"
            width="976"
            height="656"
            fill="none"
            stroke="rgba(51, 65, 85, 0.7)"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1="12"
            y1="38"
            x2="988"
            y2="38"
            stroke="rgba(51, 65, 85, 0.55)"
            strokeWidth="0.9"
            vectorEffect="non-scaling-stroke"
          />
          <text x="24" y="29" fill="#cbd5e1" className="text-[10px] font-mono tracking-wider">
            RIDSS ENGINEERING SHEET // GENERIC OPEN-WHEEL CHASSIS — ORTHOGRAPHIC PROJECTION (1:1 ALIGNED)
          </text>
          <text x="976" y="29" textAnchor="end" fill="#94a3b8" className="text-[9px] font-mono">
            UNITS: SHEET DATUM // NO LIVERY
          </text>
          <line
            x1="20"
            y1="302"
            x2="980"
            y2="302"
            stroke="rgba(51, 65, 85, 0.5)"
            strokeWidth="0.8"
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}

      {/* Section Captions */}
      {showSide && (
        <text x="24" y="56" fill="#94a3b8" className="text-[9.5px] font-mono font-semibold tracking-wider">
          A · SIDE ELEVATION (NEAR-SIDE LH)
        </text>
      )}
      {showTop && (
        <text x="24" y="317" fill="#94a3b8" className="text-[9.5px] font-mono font-semibold tracking-wider">
          B · TOP PLAN (ALL FOUR CORNERS &amp; SYMMETRY)
        </text>
      )}

      {/* Shared Orthographic X-Datum Alignment Lines */}
      {[
        { x: X_DATUMS.rearWingTE, tag: "RW TE 116" },
        { x: X_DATUMS.rearAxle, tag: "REAR AXLE 228" },
        { x: X_DATUMS.frontAxle, tag: "FRONT AXLE 724" },
        { x: X_DATUMS.noseTip, tag: "NOSE TIP 864" },
      ].map((d) => (
        <g key={d.tag}>
          <line
            x1={d.x}
            y1={datumY1}
            x2={d.x}
            y2={datumY2}
            stroke={STROKE_DATUM}
            strokeWidth="0.85"
            strokeDasharray="6 4"
            vectorEffect="non-scaling-stroke"
          />
          {showDatumLabels && (
            <text
              x={d.x}
              y={showSide ? 48 : 316}
              textAnchor="middle"
              fill="#22d3ee"
              className="text-[7.5px] font-mono"
            >
              {d.tag}
            </text>
          )}
        </g>
      ))}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* A. SIDE ELEVATION (Ground = Y 264, Axle = Y 220)                      */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {showSide && (
        <g>
        {/* Ground Plane Reference Line */}
        <line
          x1="76"
          y1={SIDE_GROUND_Y}
          x2="910"
          y2={SIDE_GROUND_Y}
          stroke="rgba(148, 163, 184, 0.35)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />

        {/* ── Internal Cutaway Subsystems (dashed technical lines) ── */}
        <g
          fill="none"
          stroke={STROKE_INTERNAL}
          strokeWidth="0.9"
          strokeDasharray="4 3"
          vectorEffect="non-scaling-stroke"
        >
          {/* Power Unit V6 block, plenum & turbo housing */}
          <path d="M 278 172 L 412 152 L 412 216 L 278 224 Z" />
          <circle cx="312" cy="184" r="11" />
          <line x1="328" y1="164" x2="328" y2="218" />
          <line x1="364" y1="158" x2="364" y2="218" />
          {/* ERS Battery & MGU-K pack */}
          <rect x="426" y="196" width="56" height="38" />
          <line x1="436" y1="208" x2="472" y2="208" />
          <line x1="436" y1="222" x2="472" y2="222" />
          {/* Hydraulics manifold & accumulator */}
          <rect x="420" y="166" width="60" height="24" />
          {/* Control Electronics ECU */}
          <rect x="492" y="192" width="48" height="38" />
          {/* Gearbox cassette + rear differential */}
          <path d="M 180 188 L 268 184 L 268 230 L 180 224 Z" />
          {/* Driver Helmet & Steering Wheel Reference */}
          <circle cx="526" cy="172" r="14" />
          <path d="M 538 184 L 566 192" />
          {/* Far-side front & rear wishbone ghost lines */}
          <line x1="666" y1="200" x2="722" y2="218" />
          <line x1="230" y1="216" x2="270" y2="200" />
        </g>

        {/* ── Floor, Plank, T-Tray & Venturi Diffuser ── */}
        <g fill="none" vectorEffect="non-scaling-stroke">
          {/* Outer floor & diffuser silhouette */}
          <path
            d="M 122 252 L 198 258 L 552 258 L 552 248 L 516 244 L 306 244 L 204 246 L 124 230 Z"
            stroke={STROKE_PRIMARY}
            strokeWidth="1.5"
          />
          {/* T-tray stay & floor edge wing detail */}
          <path d="M 552 252 L 580 232" stroke={STROKE_SECONDARY} strokeWidth="1" />
          <path d="M 332 252 L 496 252" stroke={STROKE_SECONDARY} strokeWidth="1" />
          {/* Venturi fence strake at floor inlet */}
          <path d="M 484 244 L 512 256" stroke={STROKE_SECONDARY} strokeWidth="1" />
          {/* Exhaust tailpipe + Rear rain light / crash cone */}
          <path d="M 134 198 L 180 198 L 180 205 L 134 205 Z" stroke={STROKE_SECONDARY} strokeWidth="1.1" />
          <rect x="122" y="202" width="12" height="14" stroke={STROKE_PRIMARY} strokeWidth="1.1" />
        </g>

        {/* ── Rear Wing, Swan-Neck Pylon & Beam Wing ── */}
        <g fill="none" vectorEffect="non-scaling-stroke">
          {/* Rear wing endplate outer contour */}
          <path
            d="M 118 130 L 182 134 C 186 156 184 182 174 202 L 150 208 L 122 204 C 118 182 116 156 118 130 Z"
            stroke={STROKE_PRIMARY}
            strokeWidth="1.6"
          />
          {/* Mainplane & upper DRS flap airfoils */}
          <path d="M 120 156 Q 152 162 180 150" stroke={STROKE_PRIMARY} strokeWidth="1.3" />
          <path d="M 118 136 Q 146 144 176 138" stroke={STROKE_PRIMARY} strokeWidth="1.2" />
          {/* Beam wing lower element */}
          <path d="M 124 194 Q 148 198 168 188" stroke={STROKE_SECONDARY} strokeWidth="1.1" />
          {/* Swan-neck central support pylon */}
          <path d="M 146 144 C 154 156 168 168 178 186" stroke={STROKE_SECONDARY} strokeWidth="1.1" />
        </g>

        {/* ── Engine Cover, Roll Hoop Airbox, T-Cam, Cockpit & Nose Monocoque ── */}
        <g fill="none" vectorEffect="non-scaling-stroke">
          {/* Primary upper body & nose silhouette */}
          <path
            d="M 178 186 L 226 176 L 278 164 L 414 146 L 462 138 L 496 140 L 504 166 L 542 180 L 606 186 L 682 198 L 784 218 L 864 238 L 864 246 L 782 238 L 672 232 L 544 236 L 272 242 L 178 228 Z"
            stroke={STROKE_PRIMARY}
            strokeWidth="1.65"
          />
          {/* Dorsal shark-fin spline */}
          <path d="M 226 176 L 292 152 L 456 138" stroke={STROKE_SECONDARY} strokeWidth="1.1" />
          {/* Roll hoop airbox intake & overhead T-cam */}
          <path d="M 462 138 L 496 140 L 496 158 L 460 156 Z" stroke={STROKE_PRIMARY} strokeWidth="1.2" />
          <rect x="468" y="128" width="22" height="5" stroke={STROKE_PRIMARY} strokeWidth="1.1" />
          <line x1="479" y1="133" x2="479" y2="138" stroke={STROKE_PRIMARY} strokeWidth="1.1" />
          {/* Monocoque bulkhead seam & vanity panel */}
          <line x1="678" y1="198" x2="672" y2="232" stroke={STROKE_SECONDARY} strokeWidth="1" />
          <path d="M 604 186 L 548 186 L 506 170" stroke={STROKE_SECONDARY} strokeWidth="1.05" />
        </g>

        {/* ── Halo Titanium Cockpit Protection ── */}
        <g fill="none" vectorEffect="non-scaling-stroke">
          <path
            d="M 476 164 C 514 144 568 148 606 186 L 594 192 C 562 160 518 158 484 174 Z"
            stroke={STROKE_PRIMARY}
            strokeWidth="1.5"
          />
        </g>

        {/* ── Sidepod Sculpted Contour, Inlet Scoop & Cooling Louvers ── */}
        <g fill="none" vectorEffect="non-scaling-stroke">
          <path
            d="M 278 214 C 330 202 426 178 524 176 L 520 220 C 494 232 394 240 278 240 Z"
            stroke={STROKE_PRIMARY}
            strokeWidth="1.35"
          />
          {/* Overbite inlet lip & undercut shadow crease */}
          <path d="M 524 176 L 512 184 L 512 212 L 520 220" stroke={STROKE_PRIMARY} strokeWidth="1.2" />
          <path d="M 294 228 C 362 224 446 218 504 214" stroke={STROKE_SECONDARY} strokeWidth="0.95" />
          {/* Upper cooling louver gills */}
          {[0, 1, 2, 3, 4].map((i) => (
            <line
              key={i}
              x1={420 - i * 12}
              y1={174 + i * 2}
              x2={412 - i * 12}
              y2={184 + i * 2}
              stroke={STROKE_SECONDARY}
              strokeWidth="0.95"
            />
          ))}
        </g>

        {/* ── Front & Rear Suspension Arms (Near-Side) ── */}
        <g fill="none" stroke={STROKE_PRIMARY} strokeWidth="1.2" vectorEffect="non-scaling-stroke">
          {/* Front double wishbone + pullrod + steering arm */}
          <line x1="664" y1="202" x2="720" y2="210" />
          <line x1="666" y1="230" x2="720" y2="228" />
          <line x1="674" y1="226" x2="718" y2="206" />
          <line x1="672" y1="216" x2="718" y2="220" />
          {/* Rear wishbone + pushrod + driveshaft */}
          <line x1="232" y1="210" x2="272" y2="196" />
          <line x1="232" y1="228" x2="270" y2="232" />
          <line x1="234" y1="226" x2="270" y2="204" />
        </g>

        {/* ── Multi-Element Front Wing & Endplate ── */}
        <g fill="none" vectorEffect="non-scaling-stroke">
          {/* Endplate outer wall */}
          <path
            d="M 796 244 L 814 226 L 866 240 L 868 262 L 796 262 Z"
            stroke={STROKE_PRIMARY}
            strokeWidth="1.6"
          />
          {/* Cascade flaps & diveplane S-curve */}
          <path d="M 800 256 L 866 258" stroke={STROKE_PRIMARY} strokeWidth="1.2" />
          <path d="M 804 248 L 862 250" stroke={STROKE_SECONDARY} strokeWidth="1" />
          <path d="M 808 240 L 854 244" stroke={STROKE_SECONDARY} strokeWidth="1" />
          <path d="M 800 236 Q 824 234 844 242" stroke={STROKE_SECONDARY} strokeWidth="1" />
        </g>

        {/* ── Near-Side Wheels, Rims, Spokes & Internal Brakes (Side) ── */}
        {[X_DATUMS.rearAxle, X_DATUMS.frontAxle].map((cx, idx) => (
          <g key={cx} fill="none" vectorEffect="non-scaling-stroke">
            {/* Outer tyre + sidewall + 18" rim */}
            <circle cx={cx} cy={SIDE_AXLE_Y} r="44" stroke={STROKE_PRIMARY} strokeWidth="1.75" />
            <circle cx={cx} cy={SIDE_AXLE_Y} r="35" stroke={STROKE_SECONDARY} strokeWidth="0.95" />
            <circle cx={cx} cy={SIDE_AXLE_Y} r="25" stroke={STROKE_PRIMARY} strokeWidth="1.2" />
            {/* Wheel cover / spoke pattern */}
            {[0, 45, 90, 135].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const dx = Math.cos(rad) * 24;
              const dy = Math.sin(rad) * 24;
              return (
                <line
                  key={deg}
                  x1={cx - dx}
                  y1={SIDE_AXLE_Y - dy}
                  x2={cx + dx}
                  y2={SIDE_AXLE_Y + dy}
                  stroke={STROKE_SECONDARY}
                  strokeWidth="0.8"
                />
              );
            })}
            {/* Center lock hub */}
            <circle cx={cx} cy={SIDE_AXLE_Y} r="6.5" stroke={STROKE_PRIMARY} strokeWidth="1.2" />
            {/* Hidden ventilated brake disc + caliper */}
            <circle
              cx={cx}
              cy={SIDE_AXLE_Y}
              r="18"
              stroke={STROKE_INTERNAL}
              strokeWidth="1"
              strokeDasharray="3 2"
            />
            <path
              d={
                idx === 1
                  ? `M ${cx + 8} ${SIDE_AXLE_Y - 14} A 17 17 0 0 1 ${cx + 8} ${SIDE_AXLE_Y + 14}`
                  : `M ${cx - 8} ${SIDE_AXLE_Y - 14} A 17 17 0 0 0 ${cx - 8} ${SIDE_AXLE_Y + 14}`
              }
              stroke={STROKE_SECONDARY}
              strokeWidth="2.4"
            />
          </g>
        ))}
        </g>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* B. TOP PLAN (Centerline = Y 500, Symmetric L/R, Same X-Scale)           */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {showTop && (
        <g>
        {/* Longitudinal Center Axis */}
        <line
          x1="76"
          y1={TOP_CENTER_Y}
          x2="910"
          y2={TOP_CENTER_Y}
          stroke="rgba(148, 163, 184, 0.3)"
          strokeWidth="0.9"
          strokeDasharray="10 4 2 4"
          vectorEffect="non-scaling-stroke"
        />

        {/* ── Internal Cutaway Subsystems (dashed technical lines, symmetric) ── */}
        <g
          fill="none"
          stroke={STROKE_INTERNAL}
          strokeWidth="0.9"
          strokeDasharray="4 3"
          vectorEffect="non-scaling-stroke"
        >
          {/* Power Unit V6 cylinder banks & turbo */}
          <rect x="282" y="472" width="134" height="56" />
          <line x1="282" y1="500" x2="416" y2="500" />
          {/* ERS battery pack */}
          <rect x="428" y="476" width="52" height="48" />
          {/* Control electronics */}
          <rect x="490" y="478" width="50" height="44" />
          {/* Hydraulics line routing (RH sidepod internal) */}
          <rect x="312" y="534" width="130" height="28" />
          {/* Gearbox & differential casing */}
          <path d="M 180 482 L 268 476 L 268 524 L 180 518 Z" />
          {/* Driver helmet & wheel reference inside cockpit */}
          <circle cx="526" cy="500" r="14" />
          <line x1="556" y1="488" x2="556" y2="512" />
        </g>

        {/* ── Floor Edges & Rear Diffuser Channels (Symmetric) ── */}
        <g fill="none" vectorEffect="non-scaling-stroke">
          <path
            d="M 124 446 L 178 442 L 284 402 L 522 390 L 548 456 L 548 544 L 522 610 L 284 598 L 178 558 L 124 554 Z"
            stroke={STROKE_PRIMARY}
            strokeWidth="1.45"
          />
          {/* Floor edge wing strakes & tyre squirt slot curves */}
          <path d="M 294 410 L 494 398" stroke={STROKE_SECONDARY} strokeWidth="0.95" />
          <path d="M 294 590 L 494 602" stroke={STROKE_SECONDARY} strokeWidth="0.95" />
          {/* Diffuser exit channels */}
          <line x1="126" y1="464" x2="178" y2="464" stroke={STROKE_SECONDARY} strokeWidth="0.95" />
          <line x1="126" y1="536" x2="178" y2="536" stroke={STROKE_SECONDARY} strokeWidth="0.95" />
        </g>

        {/* ── Rear Wing & Endplates (Top Plan) ── */}
        <g fill="none" vectorEffect="non-scaling-stroke">
          <path
            d="M 116 422 L 178 422 L 184 444 L 166 500 L 184 556 L 178 578 L 116 578 Z"
            stroke={STROKE_PRIMARY}
            strokeWidth="1.6"
          />
          {/* DRS flap hinge seam & actuator pod */}
          <line x1="142" y1="424" x2="142" y2="576" stroke={STROKE_SECONDARY} strokeWidth="1" />
          <rect x="122" y="494" width="38" height="12" stroke={STROKE_PRIMARY} strokeWidth="1.05" />
          {/* Endplate footplates */}
          <line x1="116" y1="426" x2="180" y2="426" stroke={STROKE_SECONDARY} strokeWidth="0.9" />
          <line x1="116" y1="574" x2="180" y2="574" stroke={STROKE_SECONDARY} strokeWidth="0.9" />
        </g>

        {/* ── Sculpted Sidepods & Coke-Bottle Engine Cover (Symmetric) ── */}
        <g fill="none" vectorEffect="non-scaling-stroke">
          {/* Left Sidepod + Rear Waist */}
          <path
            d="M 268 468 C 324 456 386 410 472 408 C 504 408 520 426 524 468 L 444 470 L 268 474 Z"
            stroke={STROKE_PRIMARY}
            strokeWidth="1.5"
          />
          {/* Right Sidepod + Rear Waist */}
          <path
            d="M 268 532 C 324 544 386 590 472 592 C 504 592 520 574 524 532 L 444 530 L 268 526 Z"
            stroke={STROKE_PRIMARY}
            strokeWidth="1.5"
          />
          {/* Cooling louvers top plan */}
          {[0, 1, 2, 3].map((i) => (
            <g key={i} stroke={STROKE_SECONDARY} strokeWidth="0.9">
              <line x1={432 - i * 14} y1={432 + i * 2} x2={422 - i * 14} y2={446 + i * 2} />
              <line x1={432 - i * 14} y1={568 - i * 2} x2={422 - i * 14} y2={554 - i * 2} />
            </g>
          ))}
        </g>

        {/* ── Monocoque, Nose Cone, Cockpit Rim & Halo Y-Structure ── */}
        <g fill="none" vectorEffect="non-scaling-stroke">
          {/* Monocoque + tapering nose ending cleanly at X = 864 */}
          <path
            d="M 180 482 L 274 474 L 466 470 L 528 470 L 668 482 L 864 494 L 864 506 L 668 518 L 528 530 L 466 530 L 274 526 L 180 518 Z"
            stroke={STROKE_PRIMARY}
            strokeWidth="1.65"
          />
          {/* Cockpit opening elliptical coaming */}
          <ellipse cx="534" cy="500" rx="44" ry="20" stroke={STROKE_SECONDARY} strokeWidth="1.1" />
          {/* Halo Y-Bar titanium protection */}
          <path
            d="M 478 492 L 538 472 C 574 472 594 484 602 500 C 594 516 574 528 538 528 L 478 508 L 492 500 Z"
            stroke={STROKE_PRIMARY}
            strokeWidth="1.45"
          />
        </g>

        {/* ── Multi-Element Swept Front Wing (Top Plan, Y=362..638) ── */}
        <g fill="none" vectorEffect="non-scaling-stroke">
          <path
            d="M 796 362 L 856 364 L 868 500 L 856 636 L 796 638 L 796 588 L 818 548 L 818 452 L 796 412 Z"
            stroke={STROKE_PRIMARY}
            strokeWidth="1.65"
          />
          {/* Cascade flap chord curves */}
          <path d="M 812 368 Q 848 500 812 632" stroke={STROKE_SECONDARY} strokeWidth="1" />
          <path d="M 828 368 Q 860 500 828 632" stroke={STROKE_SECONDARY} strokeWidth="1" />
          <path d="M 844 370 Q 866 500 844 630" stroke={STROKE_SECONDARY} strokeWidth="0.95" />
          {/* Left & Right outer endplates */}
          <rect x="796" y="362" width="60" height="7" stroke={STROKE_PRIMARY} strokeWidth="1.1" />
          <rect x="796" y="631" width="60" height="7" stroke={STROKE_PRIMARY} strokeWidth="1.1" />
        </g>

        {/* ── Exposed Front & Rear Suspension Arms (Top Plan, All 4 Corners) ── */}
        <g fill="none" stroke={STROKE_PRIMARY} strokeWidth="1.15" vectorEffect="non-scaling-stroke">
          {/* Front Left wishbone A-arms + trackrod + pullrod */}
          <line x1="678" y1="484" x2="720" y2="418" />
          <line x1="744" y1="488" x2="724" y2="418" />
          <line x1="704" y1="486" x2="722" y2="418" />
          {/* Front Right wishbone A-arms + trackrod + pullrod */}
          <line x1="678" y1="516" x2="720" y2="582" />
          <line x1="744" y1="512" x2="724" y2="582" />
          <line x1="704" y1="514" x2="722" y2="582" />
          {/* Rear Left wishbone arms + driveshaft */}
          <line x1="258" y1="476" x2="232" y2="424" />
          <line x1="208" y1="482" x2="226" y2="424" />
          <line x1="228" y1="478" x2="228" y2="424" />
          {/* Rear Right wishbone arms + driveshaft */}
          <line x1="258" y1="524" x2="232" y2="576" />
          <line x1="208" y1="518" x2="226" y2="576" />
          <line x1="228" y1="522" x2="228" y2="576" />
        </g>

        {/* ── All Four Wheels, Tyres & Inboard Brake Ducts (Top Plan) ── */}
        {/* Front Left & Front Right (305mm section, X=680..768) */}
        {[
          { y: 362, h: 42, ductY: 406 },
          { y: 596, h: 42, ductY: 576 },
        ].map((f, idx) => (
          <g key={`f-${idx}`} fill="none" vectorEffect="non-scaling-stroke">
            <rect x="680" y={f.y} width="88" height={f.h} rx="10" stroke={STROKE_PRIMARY} strokeWidth="1.7" />
            <line
              x1="686"
              y1={f.y + f.h / 2}
              x2="762"
              y2={f.y + f.h / 2}
              stroke={STROKE_SECONDARY}
              strokeWidth="0.85"
              strokeDasharray="4 4"
            />
            <rect x="708" y={f.ductY} width="32" height="18" stroke={STROKE_SECONDARY} strokeWidth="1.1" />
          </g>
        ))}

        {/* Rear Left & Rear Right (405mm wide section, X=184..272) */}
        {[
          { y: 362, h: 52, ductY: 416 },
          { y: 586, h: 52, ductY: 566 },
        ].map((r, idx) => (
          <g key={`r-${idx}`} fill="none" vectorEffect="non-scaling-stroke">
            <rect x="184" y={r.y} width="88" height={r.h} rx="10" stroke={STROKE_PRIMARY} strokeWidth="1.7" />
            <line
              x1="190"
              y1={r.y + r.h / 2}
              x2="266"
              y2={r.y + r.h / 2}
              stroke={STROKE_SECONDARY}
              strokeWidth="0.85"
              strokeDasharray="4 4"
            />
            <rect x="210" y={r.ductY} width="36" height="18" stroke={STROKE_SECONDARY} strokeWidth="1.1" />
          </g>
        ))}
        </g>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* Optional Illustrative Airflow Arrows (Default OFF, No Numeric Claims)   */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {showAirflow && (
        <g
          fill="none"
          stroke="rgba(56, 189, 248, 0.72)"
          strokeWidth="1.35"
          strokeDasharray="6 3"
          markerEnd="url(#bp-airflow-arrow)"
          vectorEffect="non-scaling-stroke"
        >
          {/* Side Elevation streamlines (right-to-left freestream direction relative to forward-moving car) */}
          {showSide && (
            <>
              <path d="M 902 222 C 858 214 780 184 654 180 C 570 178 524 140 432 134 L 188 134" />
              <path d="M 902 246 C 844 238 776 218 670 218 C 566 218 518 228 330 236 L 136 226" />
              <path d="M 902 260 L 558 260 C 370 260 226 254 110 226" />
            </>
          )}
          {/* Top Plan symmetric streamlines */}
          {showTop && (
            <>
              <path d="M 906 426 C 840 426 786 350 676 352 C 538 354 494 402 280 416 L 106 436" />
              <path d="M 906 574 C 840 574 786 650 676 648 C 538 646 494 598 280 584 L 106 564" />
            </>
          )}
        </g>
      )}
    </g>
  );
}
