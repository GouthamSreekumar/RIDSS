/**
 * Decoupled 2D hotspot geometry for the single-sheet open-wheel F1 blueprint.
 * Keys strictly match registry hotspot IDs (`hotspot-side-<key>`, `hotspot-top-<key>`).
 *
 * Coordinate system: shared sheet viewBox "0 0 1000 680".
 * Car faces RIGHT (+X), Rear on LEFT (-X).
 * Both elevations share identical X-datums:
 *   - Rear wing trailing edge: X = 116
 *   - Rear axle centerline:    X = 228
 *   - Front axle centerline:   X = 724
 *   - Nose tip / FW front:     X = 864 / 868
 *
 * Side Elevation band: Y = 64..298 (ground = 264, axle = 220)
 * Top Plan band:       Y = 324..668 (centerline = 500)
 */

export const SHEET_VIEWBOX = "0 0 1000 680" as const;
export const SHEET_WIDTH = 1000;
export const SHEET_HEIGHT = 680;

export const X_DATUMS = {
  rearWingTE: 116,
  rearAxle: 228,
  frontAxle: 724,
  noseTip: 864,
  frontWingLE: 868,
} as const;

export const SIDE_GROUND_Y = 264;
export const SIDE_AXLE_Y = 220;
export const TOP_CENTER_Y = 500;

export type BlueprintHotspotShape =
  | { kind: "path"; d: string }
  | { kind: "polygon"; points: string }
  | { kind: "circle"; cx: number; cy: number; r: number }
  | { kind: "rect"; x: number; y: number; w: number; h: number; rx?: number };

export interface HotspotDefinition {
  hotspotId: string;
  view: "side" | "top";
  partKey: string;
  shortTag: string;
  /** Real part contour matching the art layer silhouette */
  shape: BlueprintHotspotShape;
  /** Optional minimum 42x42 SVG-unit hit area for small internals (gives >= 24px rendered hit target) */
  hitCircle?: { cx: number; cy: number; r: number };
  hitRect?: { x: number; y: number; w: number; h: number };
  /** Target anchor point inside the part outline */
  anchorX: number;
  anchorY: number;
  /** Exterior callout label center (placed on dedicated collision-free rails) */
  labelX: number;
  labelY: number;
  /** Front-to-rear keyboard focus priority (higher X first) */
  focusOrderX: number;
  /** Render layer hint: 0 = outer aero/body, 1 = tyres, 2 = brakes/suspension/internals */
  zOrder: number;
}

/**
 * 16 Side Elevation hotspots (all 4 corners appear in the aligned Top Plan below,
 * removing the need for a far-side inset box in the side view).
 */
export const SIDE_HOTSPOTS: Record<string, HotspotDefinition> = {
  "hotspot-side-front_wing": {
    hotspotId: "hotspot-side-front_wing",
    view: "side",
    partKey: "front_wing",
    shortTag: "FW",
    shape: {
      kind: "path",
      d: "M 796 244 L 814 226 L 866 240 L 868 262 L 796 262 Z",
    },
    hitRect: { x: 794, y: 224, w: 76, h: 42 },
    anchorX: 836,
    anchorY: 248,
    labelX: 868,
    labelY: 286,
    focusOrderX: 868,
    zOrder: 0,
  },
  "hotspot-side-tyre_fl": {
    hotspotId: "hotspot-side-tyre_fl",
    view: "side",
    partKey: "tyre_fl",
    shortTag: "T-FL",
    shape: { kind: "circle", cx: 724, cy: 220, r: 44 },
    anchorX: 724,
    anchorY: 252,
    labelX: 752,
    labelY: 286,
    focusOrderX: 730,
    zOrder: 1,
  },
  "hotspot-side-brake_fl": {
    hotspotId: "hotspot-side-brake_fl",
    view: "side",
    partKey: "brake_fl",
    shortTag: "B-FL",
    shape: { kind: "circle", cx: 724, cy: 220, r: 20 },
    hitCircle: { cx: 724, cy: 220, r: 23 },
    anchorX: 734,
    anchorY: 214,
    labelX: 808,
    labelY: 82,
    focusOrderX: 724,
    zOrder: 2,
  },
  "hotspot-side-suspension_front": {
    hotspotId: "hotspot-side-suspension_front",
    view: "side",
    partKey: "suspension_front",
    shortTag: "SUS-F",
    shape: {
      kind: "path",
      d: "M 662 190 L 716 206 L 716 232 L 664 236 Z",
    },
    hitRect: { x: 658, y: 188, w: 62, h: 50 },
    anchorX: 686,
    anchorY: 212,
    labelX: 700,
    labelY: 82,
    focusOrderX: 688,
    zOrder: 2,
  },
  "hotspot-side-halo": {
    hotspotId: "hotspot-side-halo",
    view: "side",
    partKey: "halo",
    shortTag: "HLO",
    shape: {
      kind: "path",
      d: "M 474 166 C 514 146 568 148 608 186 L 594 194 C 562 162 518 160 482 176 Z",
    },
    hitRect: { x: 474, y: 148, w: 134, h: 48 },
    anchorX: 554,
    anchorY: 162,
    labelX: 598,
    labelY: 82,
    focusOrderX: 560,
    zOrder: 2,
  },
  "hotspot-side-control_electronics": {
    hotspotId: "hotspot-side-control_electronics",
    view: "side",
    partKey: "control_electronics",
    shortTag: "CE",
    shape: {
      kind: "path",
      d: "M 490 190 L 542 192 L 542 232 L 488 232 Z",
    },
    anchorX: 515,
    anchorY: 204,
    labelX: 504,
    labelY: 82,
    focusOrderX: 515,
    zOrder: 2,
  },
  "hotspot-side-ers_store": {
    hotspotId: "hotspot-side-ers_store",
    view: "side",
    partKey: "ers_store",
    shortTag: "ERS",
    shape: {
      kind: "path",
      d: "M 424 194 L 484 194 L 484 236 L 424 236 Z",
    },
    anchorX: 454,
    anchorY: 208,
    labelX: 410,
    labelY: 82,
    focusOrderX: 454,
    zOrder: 2,
  },
  "hotspot-side-hydraulics": {
    hotspotId: "hotspot-side-hydraulics",
    view: "side",
    partKey: "hydraulics",
    shortTag: "HYD",
    shape: {
      kind: "path",
      d: "M 418 164 L 482 166 L 482 192 L 418 192 Z",
    },
    hitRect: { x: 416, y: 158, w: 68, h: 44 },
    anchorX: 448,
    anchorY: 178,
    labelX: 646,
    labelY: 286,
    focusOrderX: 450,
    zOrder: 2,
  },
  "hotspot-side-sidepods": {
    hotspotId: "hotspot-side-sidepods",
    view: "side",
    partKey: "sidepods",
    shortTag: "SDP",
    shape: {
      kind: "path",
      d: "M 278 214 C 330 202 426 178 524 176 L 520 220 C 496 232 394 240 278 240 Z",
    },
    anchorX: 404,
    anchorY: 214,
    labelX: 546,
    labelY: 286,
    focusOrderX: 495,
    zOrder: 0,
  },
  "hotspot-side-floor_diffuser": {
    hotspotId: "hotspot-side-floor_diffuser",
    view: "side",
    partKey: "floor_diffuser",
    shortTag: "FLR",
    shape: {
      kind: "path",
      d: "M 124 230 L 204 246 L 552 246 L 552 260 L 198 260 L 122 252 Z",
    },
    hitRect: { x: 122, y: 224, w: 430, h: 42 },
    anchorX: 356,
    anchorY: 253,
    labelX: 444,
    labelY: 286,
    focusOrderX: 545,
    zOrder: 0,
  },
  "hotspot-side-power_unit": {
    hotspotId: "hotspot-side-power_unit",
    view: "side",
    partKey: "power_unit",
    shortTag: "PU",
    shape: {
      kind: "path",
      d: "M 276 168 L 414 148 L 414 218 L 276 226 Z",
    },
    anchorX: 344,
    anchorY: 184,
    labelX: 306,
    labelY: 82,
    focusOrderX: 344,
    zOrder: 2,
  },
  "hotspot-side-suspension_rear": {
    hotspotId: "hotspot-side-suspension_rear",
    view: "side",
    partKey: "suspension_rear",
    shortTag: "SUS-R",
    shape: {
      kind: "path",
      d: "M 234 198 L 274 194 L 274 238 L 234 236 Z",
    },
    hitRect: { x: 230, y: 192, w: 48, h: 48 },
    anchorX: 256,
    anchorY: 218,
    labelX: 342,
    labelY: 286,
    focusOrderX: 256,
    zOrder: 2,
  },
  "hotspot-side-tyre_rl": {
    hotspotId: "hotspot-side-tyre_rl",
    view: "side",
    partKey: "tyre_rl",
    shortTag: "T-RL",
    shape: { kind: "circle", cx: 228, cy: 220, r: 44 },
    anchorX: 228,
    anchorY: 252,
    labelX: 146,
    labelY: 286,
    focusOrderX: 232,
    zOrder: 1,
  },
  "hotspot-side-brake_rl": {
    hotspotId: "hotspot-side-brake_rl",
    view: "side",
    partKey: "brake_rl",
    shortTag: "B-RL",
    shape: { kind: "circle", cx: 228, cy: 220, r: 20 },
    hitCircle: { cx: 228, cy: 220, r: 23 },
    anchorX: 220,
    anchorY: 224,
    labelX: 244,
    labelY: 286,
    focusOrderX: 228,
    zOrder: 2,
  },
  "hotspot-side-gearbox": {
    hotspotId: "hotspot-side-gearbox",
    view: "side",
    partKey: "gearbox",
    shortTag: "GBX",
    shape: {
      kind: "path",
      d: "M 176 188 L 270 184 L 270 232 L 176 226 Z",
    },
    anchorX: 212,
    anchorY: 196,
    labelX: 204,
    labelY: 82,
    focusOrderX: 210,
    zOrder: 2,
  },
  "hotspot-side-rear_wing": {
    hotspotId: "hotspot-side-rear_wing",
    view: "side",
    partKey: "rear_wing",
    shortTag: "RW",
    shape: {
      kind: "path",
      d: "M 116 130 L 184 134 L 184 202 L 154 210 L 122 206 Z",
    },
    anchorX: 150,
    anchorY: 162,
    labelX: 112,
    labelY: 82,
    focusOrderX: 150,
    zOrder: 0,
  },
};

/**
 * 20 Top Plan hotspots — symmetric around Y = 500, X-aligned with Side Elevation.
 * Upper half (Y < 500) = Left side (FL / RL); Lower half (Y > 500) = Right side (FR / RR).
 */
export const TOP_HOTSPOTS: Record<string, HotspotDefinition> = {
  "hotspot-top-front_wing": {
    hotspotId: "hotspot-top-front_wing",
    view: "top",
    partKey: "front_wing",
    shortTag: "FW",
    shape: {
      kind: "path",
      d: "M 796 362 L 856 364 L 868 500 L 856 636 L 796 638 L 796 588 L 818 548 L 818 452 L 796 412 Z",
    },
    anchorX: 836,
    anchorY: 424,
    labelX: 938,
    labelY: 340,
    focusOrderX: 868,
    zOrder: 0,
  },
  "hotspot-top-tyre_fl": {
    hotspotId: "hotspot-top-tyre_fl",
    view: "top",
    partKey: "tyre_fl",
    shortTag: "T-FL",
    shape: { kind: "rect", x: 680, y: 362, w: 88, h: 42, rx: 10 },
    anchorX: 724,
    anchorY: 376,
    labelX: 750,
    labelY: 340,
    focusOrderX: 730,
    zOrder: 1,
  },
  "hotspot-top-tyre_fr": {
    hotspotId: "hotspot-top-tyre_fr",
    view: "top",
    partKey: "tyre_fr",
    shortTag: "T-FR",
    shape: { kind: "rect", x: 680, y: 596, w: 88, h: 42, rx: 10 },
    anchorX: 724,
    anchorY: 622,
    labelX: 844,
    labelY: 656,
    focusOrderX: 729,
    zOrder: 1,
  },
  "hotspot-top-brake_fl": {
    hotspotId: "hotspot-top-brake_fl",
    view: "top",
    partKey: "brake_fl",
    shortTag: "B-FL",
    shape: {
      kind: "path",
      d: "M 706 406 L 742 406 L 740 426 L 708 426 Z",
    },
    hitRect: { x: 702, y: 396, w: 44, h: 42 },
    anchorX: 724,
    anchorY: 414,
    labelX: 844,
    labelY: 340,
    focusOrderX: 725,
    zOrder: 2,
  },
  "hotspot-top-brake_fr": {
    hotspotId: "hotspot-top-brake_fr",
    view: "top",
    partKey: "brake_fr",
    shortTag: "B-FR",
    shape: {
      kind: "path",
      d: "M 708 574 L 740 574 L 742 594 L 706 594 Z",
    },
    hitRect: { x: 702, y: 562, w: 44, h: 42 },
    anchorX: 724,
    anchorY: 586,
    labelX: 938,
    labelY: 656,
    focusOrderX: 724,
    zOrder: 2,
  },
  "hotspot-top-suspension_front": {
    hotspotId: "hotspot-top-suspension_front",
    view: "top",
    partKey: "suspension_front",
    shortTag: "SUS-F",
    shape: {
      kind: "path",
      d: "M 674 426 L 744 426 L 732 478 L 732 522 L 744 574 L 674 574 L 688 518 L 688 482 Z",
    },
    anchorX: 704,
    anchorY: 554,
    labelX: 750,
    labelY: 656,
    focusOrderX: 704,
    zOrder: 2,
  },
  "hotspot-top-halo": {
    hotspotId: "hotspot-top-halo",
    view: "top",
    partKey: "halo",
    shortTag: "HLO",
    shape: {
      kind: "path",
      d: "M 476 490 L 538 470 C 574 470 594 484 602 500 C 594 516 574 530 538 530 L 476 510 L 490 500 Z",
    },
    hitRect: { x: 476, y: 468, w: 128, h: 64 },
    anchorX: 558,
    anchorY: 482,
    labelX: 656,
    labelY: 340,
    focusOrderX: 560,
    zOrder: 2,
  },
  "hotspot-top-control_electronics": {
    hotspotId: "hotspot-top-control_electronics",
    view: "top",
    partKey: "control_electronics",
    shortTag: "CE",
    shape: {
      kind: "path",
      d: "M 488 476 L 542 478 L 542 522 L 488 524 Z",
    },
    anchorX: 515,
    anchorY: 512,
    labelX: 656,
    labelY: 656,
    focusOrderX: 515,
    zOrder: 2,
  },
  "hotspot-top-ers_store": {
    hotspotId: "hotspot-top-ers_store",
    view: "top",
    partKey: "ers_store",
    shortTag: "ERS",
    shape: {
      kind: "path",
      d: "M 426 474 L 482 474 L 482 526 L 426 526 Z",
    },
    anchorX: 454,
    anchorY: 492,
    labelX: 562,
    labelY: 340,
    focusOrderX: 454,
    zOrder: 2,
  },
  "hotspot-top-sidepods": {
    hotspotId: "hotspot-top-sidepods",
    view: "top",
    partKey: "sidepods",
    shortTag: "SDP",
    shape: {
      kind: "path",
      d: "M 276 462 C 328 450 388 410 472 408 C 504 408 520 426 524 468 L 444 470 L 276 474 Z M 276 538 C 328 550 388 590 472 592 C 504 592 520 574 524 532 L 444 530 L 276 526 Z",
    },
    anchorX: 428,
    anchorY: 432,
    labelX: 468,
    labelY: 340,
    focusOrderX: 495,
    zOrder: 0,
  },
  "hotspot-top-hydraulics": {
    hotspotId: "hotspot-top-hydraulics",
    view: "top",
    partKey: "hydraulics",
    shortTag: "HYD",
    shape: {
      kind: "path",
      d: "M 310 532 L 444 532 L 456 566 L 306 564 Z",
    },
    hitRect: { x: 306, y: 528, w: 152, h: 44 },
    anchorX: 384,
    anchorY: 548,
    labelX: 562,
    labelY: 656,
    focusOrderX: 384,
    zOrder: 2,
  },
  "hotspot-top-power_unit": {
    hotspotId: "hotspot-top-power_unit",
    view: "top",
    partKey: "power_unit",
    shortTag: "PU",
    shape: {
      kind: "path",
      d: "M 278 474 L 418 468 L 418 532 L 278 526 Z",
    },
    anchorX: 356,
    anchorY: 508,
    labelX: 468,
    labelY: 656,
    focusOrderX: 350,
    zOrder: 2,
  },
  "hotspot-top-suspension_rear": {
    hotspotId: "hotspot-top-suspension_rear",
    view: "top",
    partKey: "suspension_rear",
    shortTag: "SUS-R",
    shape: {
      kind: "path",
      d: "M 206 432 L 266 432 L 272 478 L 272 522 L 266 568 L 206 568 L 216 520 L 216 480 Z",
    },
    anchorX: 244,
    anchorY: 552,
    labelX: 374,
    labelY: 656,
    focusOrderX: 244,
    zOrder: 2,
  },
  "hotspot-top-tyre_rl": {
    hotspotId: "hotspot-top-tyre_rl",
    view: "top",
    partKey: "tyre_rl",
    shortTag: "T-RL",
    shape: { kind: "rect", x: 184, y: 362, w: 88, h: 52, rx: 10 },
    anchorX: 228,
    anchorY: 382,
    labelX: 186,
    labelY: 340,
    focusOrderX: 232,
    zOrder: 1,
  },
  "hotspot-top-tyre_rr": {
    hotspotId: "hotspot-top-tyre_rr",
    view: "top",
    partKey: "tyre_rr",
    shortTag: "T-RR",
    shape: { kind: "rect", x: 184, y: 586, w: 88, h: 52, rx: 10 },
    anchorX: 228,
    anchorY: 618,
    labelX: 186,
    labelY: 656,
    focusOrderX: 231,
    zOrder: 1,
  },
  "hotspot-top-brake_rl": {
    hotspotId: "hotspot-top-brake_rl",
    view: "top",
    partKey: "brake_rl",
    shortTag: "B-RL",
    shape: {
      kind: "path",
      d: "M 208 416 L 248 416 L 246 434 L 210 434 Z",
    },
    hitRect: { x: 206, y: 404, w: 44, h: 42 },
    anchorX: 228,
    anchorY: 424,
    labelX: 280,
    labelY: 340,
    focusOrderX: 229,
    zOrder: 2,
  },
  "hotspot-top-brake_rr": {
    hotspotId: "hotspot-top-brake_rr",
    view: "top",
    partKey: "brake_rr",
    shortTag: "B-RR",
    shape: {
      kind: "path",
      d: "M 210 566 L 246 566 L 248 584 L 208 584 Z",
    },
    hitRect: { x: 206, y: 554, w: 44, h: 42 },
    anchorX: 228,
    anchorY: 576,
    labelX: 280,
    labelY: 656,
    focusOrderX: 228,
    zOrder: 2,
  },
  "hotspot-top-gearbox": {
    hotspotId: "hotspot-top-gearbox",
    view: "top",
    partKey: "gearbox",
    shortTag: "GBX",
    shape: {
      kind: "path",
      d: "M 178 480 L 270 476 L 270 524 L 178 520 Z",
    },
    anchorX: 236,
    anchorY: 492,
    labelX: 374,
    labelY: 340,
    focusOrderX: 224,
    zOrder: 2,
  },
  "hotspot-top-floor_diffuser": {
    hotspotId: "hotspot-top-floor_diffuser",
    view: "top",
    partKey: "floor_diffuser",
    shortTag: "FLR",
    shape: {
      kind: "path",
      d: "M 124 446 L 178 442 L 284 402 L 522 390 L 548 456 L 548 544 L 522 610 L 284 598 L 178 558 L 124 554 Z",
    },
    anchorX: 164,
    anchorY: 540,
    labelX: 92,
    labelY: 656,
    focusOrderX: 545,
    zOrder: 0,
  },
  "hotspot-top-rear_wing": {
    hotspotId: "hotspot-top-rear_wing",
    view: "top",
    partKey: "rear_wing",
    shortTag: "RW",
    shape: {
      kind: "path",
      d: "M 116 422 L 178 422 L 184 444 L 166 500 L 184 556 L 178 578 L 116 578 Z",
    },
    anchorX: 146,
    anchorY: 448,
    labelX: 92,
    labelY: 340,
    focusOrderX: 150,
    zOrder: 0,
  },
};

export const ALL_HOTSPOTS: HotspotDefinition[] = [
  ...Object.values(SIDE_HOTSPOTS),
  ...Object.values(TOP_HOTSPOTS),
];

export const ALL_HOTSPOTS_BY_ID: Record<string, HotspotDefinition> = {
  ...SIDE_HOTSPOTS,
  ...TOP_HOTSPOTS,
};
