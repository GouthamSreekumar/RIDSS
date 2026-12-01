"use client";

import { use, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  ChevronRight,
  Compass,
  Cpu,
  Crosshair,
  Download,
  FastForward,
  FileText,
  Gauge,
  Layers,
  MessageSquare,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import axiosInstance from "@/lib/axios";
import { FastF1LoadingSkeleton } from "@/components/race-engineer/FastF1LoadingSkeleton";
import { LapNotesPanel } from "@/components/race-engineer/LapNotesPanel";
import { SaveComparisonModal, SavedComparisonsList } from "@/components/race-engineer/SavedComparisonsManager";
import type { UserMeResponse } from "@/features/auth/schemas/loginSchema";

interface TelemetryPoint {
  distance: number;
  time_seconds: number;
  speed: number;
  rpm: number;
  throttle: number;
  brake: number;
  gear: number;
  drs: number;
  x: number;
  y: number;
}

interface CornerMarker {
  number: number;
  letter: string;
  x: number;
  y: number;
}

export interface MappedCornerItem {
  number: number;
  letter: string;
  cx: number;
  cy: number;
  nx: number;
  ny: number;
  distance: number;
  time_seconds: number;
  speed: number;
  gear: number;
  throttle: number;
  brake: number;
  turnName?: string;
  turnNotes?: string;
}

export interface PlacedCornerLabel {
  number: number;
  letter: string;
  label: string;
  cx: number;
  cy: number;
  textX: number;
  textY: number;
  isClustered: boolean;
  distance: number;
  time_seconds: number;
  speed: number;
  gear: number;
  throttle: number;
  brake: number;
  turnName?: string;
  turnNotes?: string;
}

export const CIRCUIT_CORNER_REGISTRY: Record<string, Record<number, { name: string; notes: string }>> = {
  bahrain: {
    1: { name: "Turn 1 (Michael Schumacher)", notes: "Heavy braking zone from ~325 km/h down to 65 km/h. Prime overtaking zone." },
    2: { name: "Turn 2", notes: "Uphill flick on exit onto the fast acceleration curve." },
    3: { name: "Turn 3", notes: "Full throttle acceleration curve towards Turn 4." },
    4: { name: "Turn 4", notes: "Downhill braking right-hander leading into DRS Zone 2." },
    5: { name: "Turn 5", notes: "Entry to rapid downhill esses with high lateral load." },
    6: { name: "Turn 6", notes: "Mid-esses direction change, curbing critical." },
    7: { name: "Turn 7", notes: "Exit esses onto short chute towards Turn 8 hairpin." },
    8: { name: "Turn 8", notes: "Slow right-hand hairpin, traction critical." },
    9: { name: "Turn 9", notes: "Fast entry into blind off-camber downhill Turn 10." },
    10: { name: "Turn 10", notes: "Infamous tricky lock-up hairpin. High risk of front-left flat spot." },
    11: { name: "Turn 11", notes: "Medium-speed uphill left sweeper towards back section." },
    12: { name: "Turn 12", notes: "Flat-out right kink in top gear." },
    13: { name: "Turn 13", notes: "Heavy braking right-hander onto long back straight." },
    14: { name: "Turn 14", notes: "Entry to final double-right technical corner." },
    15: { name: "Turn 15", notes: "Final apex launching onto the main pit straight." },
  },
  monaco: {
    1: { name: "Turn 1 (Sainte Dévote)", notes: "Braking from 280 km/h into 90° right. Tight runoff, critical corner exit." },
    2: { name: "Turn 2 (Beau Rivage)", notes: "Uphill acceleration curve towards Casino." },
    3: { name: "Turn 3 (Massenet)", notes: "Long left curve loaded against outside barrier." },
    4: { name: "Turn 4 (Casino Square)", notes: "Blind crest right-hander with bumpy entry." },
    5: { name: "Turn 5 (Mirabeau Haute)", notes: "Downhill braking right-hander into hairpins." },
    6: { name: "Turn 6 (Fairmont Hairpin)", notes: "Slowest corner in F1 (~45 km/h) requiring full steering lock." },
    7: { name: "Turn 7 (Mirabeau Bas)", notes: "Short downhill right flick towards the sea." },
    8: { name: "Turn 8 (Portier)", notes: "Traction-critical right turn launching into the tunnel." },
    9: { name: "Turn 9 (The Tunnel)", notes: "Blind high-speed right curve with lighting transition." },
    10: { name: "Turn 10 (Nouvelle Chicane Entry)", notes: "Heavy downhill braking from 290 km/h onto harbor." },
    11: { name: "Turn 11 (Nouvelle Chicane Exit)", notes: "Aggressive curb hop onto harbor quay." },
    12: { name: "Turn 12 (Tabac)", notes: "Fast 4th gear left flick right next to superyachts." },
    13: { name: "Turn 13 (Louis Chiron)", notes: "Rapid right-left swimming pool entry chicane." },
    14: { name: "Turn 14 (Swimming Pool Entry)", notes: "High curb impact chicane." },
    15: { name: "Turn 15 (Swimming Pool Exit)", notes: "High-speed chicane exit, kissing outside barrier." },
    16: { name: "Turn 16 (Swimming Pool Chicane)", notes: "Direction switch onto short harbor straight." },
    17: { name: "Turn 17 (La Rascasse)", notes: "Tight 180° hairpin wrapped around pit entry." },
    18: { name: "Turn 18 (Anthony Noghès)", notes: "Final sharp right flick onto start/finish straight." },
    19: { name: "Turn 19 (Main Straight Launch)", notes: "Full throttle launch past start line." },
  },
  silverstone: {
    1: { name: "Turn 1 (Abbey)", notes: "Rapid 7th gear right kink taken almost flat-out." },
    2: { name: "Turn 2 (Farm)", notes: "Sweeping left onto the Loop braking zone." },
    3: { name: "Turn 3 (Village)", notes: "Heavy braking right-hander into technical infield." },
    4: { name: "Turn 4 (The Loop)", notes: "Tight left hairpin requiring smooth throttle pickup." },
    5: { name: "Turn 5 (Aintree)", notes: "Acceleration corner onto the Wellington Straight." },
    6: { name: "Turn 6 (Brooklands)", notes: "Heavy braking left-hander into stadium complex." },
    7: { name: "Turn 7 (Luffield)", notes: "Long double-apex right carousel, rear tire torture." },
    8: { name: "Turn 8 (Woodcote)", notes: "Flat out onto old pit straight." },
    9: { name: "Turn 9 (Copse)", notes: "Legendary 290 km/h blind 7th-gear right-hand sweep." },
    10: { name: "Turn 10 (Maggotts)", notes: "Ultra-rapid left flick initiating high-G complex." },
    11: { name: "Turn 11 (Becketts)", notes: "High lateral load right-left switchback." },
    12: { name: "Turn 12 (Chapel)", notes: "Apex curve launching onto the Hangar Straight." },
    13: { name: "Turn 13 (Stowe)", notes: "Heavy braking 6th-gear corner at end of Hangar Straight." },
    14: { name: "Turn 14 (Vale)", notes: "Downhill hard braking into final chicane." },
    15: { name: "Turn 15 (Club)", notes: "Long right-hand sweep onto Hamilton Straight." },
  },
  spa: {
    1: { name: "Turn 1 (La Source)", notes: "Slow right hairpin directly after start line. Prime overtaking." },
    2: { name: "Turn 2 (Eau Rouge Entry)", notes: "Downhill left compression at 300+ km/h." },
    3: { name: "Turn 3 (Eau Rouge Crest)", notes: "Violent uphill rise, blind right apex." },
    4: { name: "Turn 4 (Raidillon)", notes: "Blind left crest launching onto Kemmel Straight." },
    5: { name: "Turn 5 (Les Combes)", notes: "Heavy braking from 335 km/h at end of Kemmel Straight." },
    6: { name: "Turn 6 (Les Combes Right)", notes: "Direction change through chicane." },
    7: { name: "Turn 7 (Malmedy)", notes: "Exit right-hander onto downhill run." },
    8: { name: "Turn 8 (Bruxelles / Rivage)", notes: "Off-camber downhill hairpin, high front locking risk." },
    9: { name: "Turn 9 (Speaker's Corner)", notes: "Fast downhill left flick towards Pouhon." },
    10: { name: "Turn 10 (Pouhon)", notes: "Legendary double-apex 270 km/h left hander. Maximum G-force." },
    11: { name: "Turn 11 (Pouhon Exit)", notes: "High downforce exit carrying huge speed." },
    12: { name: "Turn 12 (Campus)", notes: "Right kink into Fagnes chicane." },
    13: { name: "Turn 13 (Fagnes)", notes: "High curb right-left chicane." },
    14: { name: "Turn 14 (Stavelot Entry)", notes: "Downhill braking right-hander." },
    15: { name: "Turn 15 (Stavelot Exit)", notes: "Crucial throttle application launching into Blanchimont." },
    16: { name: "Turn 16 (Courbe Paul Frère)", notes: "Flat-out right sweep." },
    17: { name: "Turn 17 (Blanchimont 1)", notes: "Flat out left sweep at 315 km/h." },
    18: { name: "Turn 18 (Blanchimont 2)", notes: "Second flat out sweep into Bus Stop." },
    19: { name: "Turn 19 (Bus Stop Entry)", notes: "Massive braking from 320 km/h into slow right chicane." },
    20: { name: "Turn 20 (Bus Stop Exit)", notes: "Slow left launching onto pit straight." },
  },
  monza: {
    1: { name: "Turn 1 (Variante del Rettifilo Entry)", notes: "Heavy braking from 350 km/h down to 70 km/h. Biggest stop of the season." },
    2: { name: "Turn 2 (Variante del Rettifilo Exit)", notes: "Tight left flick across curbs." },
    3: { name: "Turn 3 (Curva Grande / Biassono)", notes: "Flat-out long right sweep through the royal park." },
    4: { name: "Turn 4 (Variante della Roggia Entry)", notes: "Braking from 330 km/h into left-right chicane." },
    5: { name: "Turn 5 (Variante della Roggia Exit)", notes: "Aggressive sausage curb hop." },
    6: { name: "Turn 6 (Curva di Lesmo 1)", notes: "Medium-speed 160 km/h right hander, gravel on exit." },
    7: { name: "Turn 7 (Curva di Lesmo 2)", notes: "Faster 180 km/h right hander onto Serraglio straight." },
    8: { name: "Turn 8 (Variante Ascari Entry)", notes: "Braking from 330 km/h into fast left chicane." },
    9: { name: "Turn 9 (Variante Ascari Mid)", notes: "Rapid right transition through Ascari." },
    10: { name: "Turn 10 (Variante Ascari Exit)", notes: "Left exit carrying high speed onto back straight." },
    11: { name: "Turn 11 (Curva Parabolica / Alboreto)", notes: "Iconic long radius right-hander opening onto main straight." },
  },
  austria: {
    1: { name: "Turn 1 (Niki Lauda Kurve)", notes: "Uphill 90° right hander with high curb on exit." },
    2: { name: "Turn 2", notes: "Uphill kink on the long climb towards Turn 3." },
    3: { name: "Turn 3 (Remus)", notes: "Heavy uphill braking from 315 km/h into 1st/2nd gear right hairpin." },
    4: { name: "Turn 4 (Schlossgold)", notes: "Downhill braking right-hander with negative camber." },
    5: { name: "Turn 5", notes: "Fast left sweep initiation into infield." },
    6: { name: "Turn 6 (Gösser)", notes: "Medium-speed downhill left curve with heavy gravel trap." },
    7: { name: "Turn 7", notes: "Short chute transition right curve." },
    8: { name: "Turn 8", notes: "High-speed downhill right sweeper." },
    9: { name: "Turn 9 (Jochen Rindt Kurve)", notes: "Fast downhill right-hander, track limits critical." },
    10: { name: "Turn 10", notes: "Final downhill apex launching onto start/finish straight." },
  },
  suzuka: {
    1: { name: "Turn 1 (First Corner Entry)", notes: "Braking from 315 km/h while turning right into 2nd gear." },
    2: { name: "Turn 2 (First Corner Apex)", notes: "Tightening apex onto S Curves." },
    3: { name: "Turn 3 (S Curves Left 1)", notes: "Opening of rhythm section, high steering precision." },
    4: { name: "Turn 4 (S Curves Right 1)", notes: "Direction transition, balancing aerodynamic downforce." },
    5: { name: "Turn 5 (S Curves Left 2)", notes: "Flowing left, throttle modulation critical." },
    6: { name: "Turn 6 (S Curves Right 2)", notes: "Final S curve leading uphill to Dunlop." },
    7: { name: "Turn 7 (Dunlop Curve)", notes: "Long uphill left curve demanding huge commitment." },
    8: { name: "Turn 8 (Degner 1)", notes: "Blind high-speed right flick over inside curb." },
    9: { name: "Turn 9 (Degner 2)", notes: "Heavy braking right-hander into tunnel underpass." },
    10: { name: "Turn 10", notes: "Underpass straight and flat-out kink." },
    11: { name: "Turn 11 (Hairpin)", notes: "Slowest corner on circuit (~70 km/h). Prime overtaking." },
    12: { name: "Turn 12 (200R)", notes: "High-speed sweeping right curve." },
    13: { name: "Turn 13 (Spoon Curve Entry)", notes: "Downhill braking left into double-apex Spoon." },
    14: { name: "Turn 14 (Spoon Curve Exit)", notes: "Crucial exit onto back straight." },
    15: { name: "Turn 15 (130R)", notes: "Legendary 310 km/h flat-out left-hand bend." },
    16: { name: "Turn 16 (Casio Triangle Entry)", notes: "Heavy braking into final chicane." },
    17: { name: "Turn 17 (Casio Triangle Exit)", notes: "Right-left flick onto pit straight." },
    18: { name: "Turn 18", notes: "Final launch onto main straight." },
  },
  melbourne: {
    1: { name: "Turn 1 (Jones)", notes: "Heavy braking from 315 km/h into fast right-left chicane." },
    2: { name: "Turn 2 (Brabham)", notes: "Direction transition over inside curb." },
    3: { name: "Turn 3 (Sports Center)", notes: "Heavy braking right hairpin, prime overtaking opportunity." },
    4: { name: "Turn 4", notes: "Left hander launching onto lakeside run." },
    5: { name: "Turn 5", notes: "Flat-out right sweep." },
    6: { name: "Turn 6 (Marina)", notes: "High-speed 4th gear entry into lakeside section." },
    7: { name: "Turn 7", notes: "Sweeping left along Albert Park lake." },
    8: { name: "Turn 8", notes: "Flat-out acceleration curve." },
    9: { name: "Turn 9 (Clark Chicane Entry)", notes: "Rapid 260 km/h left flick over curbs." },
    10: { name: "Turn 10 (Clark Chicane Exit)", notes: "Aggressive right transition kissing the grass." },
    11: { name: "Turn 11 (Hill)", notes: "Fast left sweep towards back section." },
    12: { name: "Turn 12", notes: "Medium-speed right turn." },
    13: { name: "Turn 13 (Ascari)", notes: "Downhill heavy braking into 90° right." },
    14: { name: "Turn 14 (Stewart)", notes: "Final double apex right launching onto pit straight." },
  },
  interlagos: {
    1: { name: "Turn 1 (Senna S Entry)", notes: "Downhill heavy braking from 330 km/h into left-hand drop." },
    2: { name: "Turn 2 (Senna S Exit)", notes: "Right flick uphill, balancing throttle." },
    3: { name: "Turn 3 (Curva do Sol)", notes: "Long full-throttle left sweep onto Reta Oposta." },
    4: { name: "Turn 4 (Descida do Lago)", notes: "Heavy braking downhill left-hander." },
    5: { name: "Turn 5", notes: "Exit curve towards the infield." },
    6: { name: "Turn 6 (Ferradura)", notes: "Double-apex fast right climbing uphill." },
    7: { name: "Turn 7", notes: "Mid-infield direction change." },
    8: { name: "Turn 8 (Laranjinha)", notes: "Slow right-hand hairpin." },
    9: { name: "Turn 9 (Pinheirinho)", notes: "Off-camber downhill left hairpin." },
    10: { name: "Turn 10 (Bico de Pato)", notes: "Slowest corner on track (~75 km/h), traction critical." },
    11: { name: "Turn 11 (Mergulho)", notes: "Fast downhill left sweeper." },
    12: { name: "Turn 12 (Junção)", notes: "Critical left uphill apex launching onto main straight." },
  },
  jeddah: {
    1: { name: "Turn 1", notes: "Heavy braking from 315 km/h into tight left chicane." },
    2: { name: "Turn 2", notes: "Right flick launching onto high-speed coastal sweeps." },
    4: { name: "Turn 4", notes: "Rapid blind sweep between concrete walls." },
    8: { name: "Turn 8", notes: "Medium-speed technical direction switch." },
    13: { name: "Turn 13 (Banked Hairpin)", notes: "12-degree banked 180° hairpin with high camber grip." },
    22: { name: "Turn 22", notes: "260 km/h chicane demanding millimeter precision." },
    27: { name: "Turn 27 (Final Hairpin)", notes: "Heavy braking into final hairpin onto main straight." },
  },
  singapore: {
    1: { name: "Turn 1 (Sheares)", notes: "Braking from 300 km/h into 90° left off Republic Boulevard." },
    2: { name: "Turn 2", notes: "Short transition right flick." },
    3: { name: "Turn 3", notes: "Left hander onto the bridge." },
    5: { name: "Turn 5", notes: "Fast right-hander onto Raffles Boulevard." },
    7: { name: "Turn 7 (Memorial)", notes: "Heavy braking from 305 km/h into 90° left." },
    8: { name: "Turn 8", notes: "Right turn towards city center." },
    9: { name: "Turn 9", notes: "Technical right-angle corner." },
    10: { name: "Turn 10", notes: "Fast kink into Padang." },
    14: { name: "Turn 14 (Connaught)", notes: "Heavy braking right-hander under grandstands." },
    16: { name: "Turn 16", notes: "High-speed flowing section replacing former chicanes." },
    19: { name: "Turn 19", notes: "Final double apex leading to pit straight." },
  },
  cota: {
    1: { name: "Turn 1 (Big Red)", notes: "Steep 40m uphill climb into blind, wide-entry hairpin." },
    2: { name: "Turn 2", notes: "Downhill sweeping right launching into the Esses." },
    3: { name: "Turn 3 (Esses 1)", notes: "Rapid high-downforce left inspired by Maggotts/Becketts." },
    4: { name: "Turn 4 (Esses 2)", notes: "High lateral load right flick." },
    5: { name: "Turn 5 (Esses 3)", notes: "Left transition over inside curb." },
    6: { name: "Turn 6", notes: "Blind crest right flick." },
    11: { name: "Turn 11 (Hairpin)", notes: "Heavy braking left hairpin launching onto 1km back straight." },
    12: { name: "Turn 12", notes: "Heavy braking from 330 km/h into stadium section." },
    15: { name: "Turn 15", notes: "Slow technical left-hander in the stadium." },
    16: { name: "Turn 16 (Carousel 1)", notes: "Long multi-apex right carousel inspired by Istanbul Turn 8." },
    17: { name: "Turn 17 (Carousel 2)", notes: "Sustained high-G right curve punishing front-left tire." },
    18: { name: "Turn 18 (Carousel 3)", notes: "Final apex of carousel section." },
    19: { name: "Turn 19", notes: "Fast downhill left sweeper." },
    20: { name: "Turn 20", notes: "Final 90° left onto main pit straight." },
  },
  montreal: {
    1: { name: "Turn 1 (Virage Senna Entry)", notes: "Braking from 315 km/h into left hander." },
    2: { name: "Turn 2 (Virage Senna Hairpin)", notes: "Slow right hairpin, rear traction critical." },
    6: { name: "Turn 6 (Pont de la Concorde)", notes: "Heavy braking left-hander." },
    8: { name: "Turn 8", notes: "Right-left chicane with high sausage curbs." },
    10: { name: "Turn 10 (Epingle Hairpin)", notes: "Heavy braking from 295 km/h into slow 180° hairpin." },
    13: { name: "Turn 13 (Wall of Champions Chicane)", notes: "Massive braking from 335 km/h into final right-left chicane." },
    14: { name: "Turn 14 (Wall of Champions)", notes: "Aggressive curb launch inches away from outside wall." },
  },
};

export const BAHRAIN_CORNER_DETAILS = CIRCUIT_CORNER_REGISTRY.bahrain;

/**
 * Universal circuit corner telemetry resolver.
 * Checks the registry for known circuit corners or synthesizes a dynamic
 * engineering note directly from live telemetry apex characteristics.
 */
export function getCornerDetails(
  circuitName: string,
  turnNumber: number,
  apexSpeed: number,
  apexGear: number,
  isBraking: boolean,
  distanceMeters: number
): { name: string; notes: string } {
  const normCircuit = circuitName.toLowerCase().replace(/[^a-z0-9]/g, "");

  for (const [key, details] of Object.entries(CIRCUIT_CORNER_REGISTRY)) {
    const normKey = key.replace(/[^a-z0-9]/g, "");
    if (normCircuit.includes(normKey) || normKey.includes(normCircuit)) {
      if (details[turnNumber]) {
        return details[turnNumber];
      }
    }
  }

  // Generic dynamic engineering note synthesized directly from telemetry
  const turnName = `Turn ${turnNumber}`;
  let dynamics = "";
  if (apexSpeed < 100) {
    dynamics = `Tight low-speed apex (${apexSpeed} km/h, G${apexGear}). Mechanical grip and rear traction critical on exit.`;
  } else if (apexSpeed < 170) {
    dynamics = `Technical medium-speed corner (${apexSpeed} km/h, G${apexGear}). Demands chassis compliance and aero balance.`;
  } else if (apexSpeed < 235) {
    dynamics = `High-speed sweeper (${apexSpeed} km/h, G${apexGear}). High aerodynamic downforce and sustained lateral load.`;
  } else {
    dynamics = `Ultra high-velocity flat-out curve (${apexSpeed} km/h, G${apexGear}). Aero efficiency with minimal scrub.`;
  }

  const brakePrefix = isBraking ? "Heavy braking zone. " : "";
  const notes = `${brakePrefix}${dynamics} Located at ${Math.round(distanceMeters)}m into the lap.`;

  return { name: turnName, notes };
}

/**
 * Pure, generic, cluster-aware radial layout algorithm for circuit corner labels.
 * Detects text bounding-box collisions across any Formula 1 circuit layout dynamically.
 * Groups overlapping labels into clusters, fans them out radially with tick lines,
 * and leaves isolated corners at their standard 11px off-track offset.
 */
export function computeClusterAwareCornerLayout(
  corners: MappedCornerItem[],
  centroidX: number,
  centroidY: number,
  fontSize: number = 7
): PlacedCornerLabel[] {
  if (!corners || corners.length === 0) return [];

  const getBoundingBox = (label: string, x: number, y: number) => {
    const width = label.length * 4.5 + 3;
    const height = fontSize + 2;
    const pad = 1.5;
    return {
      minX: x - width / 2 - pad,
      maxX: x + width / 2 + pad,
      minY: y - height / 2 - pad,
      maxY: y + height / 2 + pad,
    };
  };

  const boxesOverlap = (b1: ReturnType<typeof getBoundingBox>, b2: ReturnType<typeof getBoundingBox>) => {
    return !(b1.maxX < b2.minX || b1.minX > b2.maxX || b1.maxY < b2.minY || b1.minY > b2.maxY);
  };

  // 1. Initial normal offset positions (11px base)
  const baseOffset = 11;
  const initialNodes = corners.map((c) => {
    const label = `${c.number}${c.letter}`;
    const textX = c.cx + c.nx * baseOffset;
    const textY = c.cy + c.ny * baseOffset;
    return {
      corner: c,
      label,
      cx: c.cx,
      cy: c.cy,
      nx: c.nx,
      ny: c.ny,
      textX,
      textY,
    };
  });

  // 2. Collision detection graph & connected component clustering
  const n = initialNodes.length;
  const adj: number[][] = Array.from({ length: n }, () => []);

  for (let i = 0; i < n; i++) {
    const b1 = getBoundingBox(initialNodes[i].label, initialNodes[i].textX, initialNodes[i].textY);
    for (let j = i + 1; j < n; j++) {
      const b2 = getBoundingBox(initialNodes[j].label, initialNodes[j].textX, initialNodes[j].textY);
      if (boxesOverlap(b1, b2)) {
        adj[i].push(j);
        adj[j].push(i);
      }
    }
  }

  const visited = new Array(n).fill(false);
  const clusters: number[][] = [];

  for (let i = 0; i < n; i++) {
    if (!visited[i]) {
      const cluster: number[] = [];
      const queue = [i];
      visited[i] = true;
      while (queue.length > 0) {
        const curr = queue.shift()!;
        cluster.push(curr);
        for (const neighbor of adj[curr]) {
          if (!visited[neighbor]) {
            visited[neighbor] = true;
            queue.push(neighbor);
          }
        }
      }
      clusters.push(cluster);
    }
  }

  // 3. Process each cluster
  const result: PlacedCornerLabel[] = new Array(n);

  for (const clusterIndices of clusters) {
    if (clusterIndices.length === 1) {
      // Isolated corner: keep original normal offset, no tick mark needed
      const idx = clusterIndices[0];
      const node = initialNodes[idx];
      result[idx] = {
        ...node.corner,
        label: node.label,
        cx: node.cx,
        cy: node.cy,
        textX: node.textX,
        textY: node.textY,
        isClustered: false,
      };
    } else {
      // Clustered corners: Radial fan-out around cluster centroid
      clusterIndices.sort((a, b) => initialNodes[a].corner.number - initialNodes[b].corner.number);

      const clusterNodes = clusterIndices.map((idx) => initialNodes[idx]);

      const clusterCentroidX = clusterNodes.reduce((acc, node) => acc + node.cx, 0) / clusterNodes.length;
      const clusterCentroidY = clusterNodes.reduce((acc, node) => acc + node.cy, 0) / clusterNodes.length;

      let dirX = clusterCentroidX - centroidX;
      let dirY = clusterCentroidY - centroidY;
      const dirLen = Math.hypot(dirX, dirY) || 1;
      dirX /= dirLen;
      dirY /= dirLen;

      const baseAngle = Math.atan2(dirY, dirX);
      const k = clusterNodes.length;

      const totalArc = Math.min(Math.PI * 0.7, (k - 1) * 0.35);
      const angleStep = k > 1 ? totalArc / (k - 1) : 0;
      const startAngle = baseAngle - totalArc / 2;

      let radius = 22;
      let placedPositions: { textX: number; textY: number }[] = [];
      const maxPasses = 15;

      for (let pass = 0; pass < maxPasses; pass++) {
        placedPositions = clusterNodes.map((_, i) => {
          const angle = startAngle + i * angleStep;
          return {
            textX: clusterCentroidX + Math.cos(angle) * radius,
            textY: clusterCentroidY + Math.sin(angle) * radius,
          };
        });

        let hasOverlap = false;
        for (let i = 0; i < k; i++) {
          const b1 = getBoundingBox(clusterNodes[i].label, placedPositions[i].textX, placedPositions[i].textY);
          for (let j = i + 1; j < k; j++) {
            const b2 = getBoundingBox(clusterNodes[j].label, placedPositions[j].textX, placedPositions[j].textY);
            if (boxesOverlap(b1, b2)) {
              hasOverlap = true;
              break;
            }
          }
          if (hasOverlap) break;
        }

        if (!hasOverlap) break;
        radius += 4;
      }

      for (let i = 0; i < k; i++) {
        const globalIdx = clusterIndices[i];
        const node = clusterNodes[i];
        result[globalIdx] = {
          ...node.corner,
          label: node.label,
          cx: node.cx,
          cy: node.cy,
          textX: placedPositions[i].textX,
          textY: placedPositions[i].textY,
          isClustered: true,
        };
      }
    }
  }

  return result;
}

interface LapTelemetry {
  session_id: string;
  driver_code: string;
  driver_number: number;
  lap_number: number;
  lap_time_seconds?: number;
  sector_1_seconds?: number;
  sector_2_seconds?: number;
  sector_3_seconds?: number;
  telemetry_points: TelemetryPoint[];
  corners: CornerMarker[];
  driver_color?: string;
}

interface ComparisonData {
  primary_driver: string;
  primary_lap: number;
  primary_telemetry: LapTelemetry;
  primary_color?: string;
  secondary_driver: string;
  secondary_lap: number;
  secondary_telemetry: LapTelemetry;
  secondary_color?: string;
  aligned_distance: number[];
  speed_delta: number[];
  time_delta_seconds: number[];
}

export default function LapTelemetryPage({
  params,
}: {
  params: Promise<{ session: string; driver: string; lap: string }>;
}) {
  const resolvedParams = use(params);
  const router = useRouter();

  const searchParams = useSearchParams();

  // Parse session parameters: searchParams take precedence over route params slug
  const decodedSession = decodeURIComponent(resolvedParams.session);
  const sessionParts = decodedSession.split("_");

  const querySeason = searchParams.get("season");
  const queryCircuit = searchParams.get("circuit");
  const querySessionType = searchParams.get("session_type");

  let season: number;
  if (querySeason) {
    season = parseInt(querySeason) || 2024;
  } else if (sessionParts.length >= 3 && !isNaN(parseInt(sessionParts[0]))) {
    season = parseInt(sessionParts[0]);
  } else {
    season = 2024;
  }

  let circuit: string;
  if (queryCircuit) {
    circuit = queryCircuit;
  } else if (sessionParts.length >= 3) {
    const rawCircuit = sessionParts.slice(1, -1).join(" ") || "Bahrain";
    circuit = rawCircuit.replace(/\b\w/g, (c) => c.toUpperCase());
  } else {
    circuit = "Bahrain";
  }

  let sessionType: string;
  if (querySessionType) {
    sessionType = querySessionType;
  } else if (sessionParts.length > 0) {
    sessionType = sessionParts[sessionParts.length - 1];
  } else {
    sessionType = "Race";
  }
  sessionType = sessionType.replace(/^\w/, (c) => c.toUpperCase());

  const driverCode = resolvedParams.driver;
  const lapNumber = parseInt(resolvedParams.lap) || 1;
  const canonicalSessionId = `${season}_${circuit.toLowerCase().replace(/ /g, "_")}_${sessionType.toLowerCase()}`;

  // Fetch Session Overview to get dynamic team driver roster for this season/session
  const { data: sessionOverview } = useQuery({
    queryKey: ["sessionOverview", season, circuit, sessionType],
    queryFn: async () => {
      const res = await axiosInstance.get("/api/v1/race-engineer/overview", {
        params: { season, circuit, session_type: sessionType },
      });
      return res.data;
    },
    staleTime: 5 * 60 * 1000,
  });

  const driverNameMap: Record<string, string> = {};
  (sessionOverview?.session_results || []).forEach((r: { driver_code?: string; full_name?: string }) => {
    if (r.driver_code && r.full_name) {
      driverNameMap[r.driver_code.toUpperCase()] = r.full_name;
    }
  });
  const lapKeys =
    sessionOverview && Object.keys(sessionOverview.driver_lap_summaries || {}).length > 0
      ? Object.keys(sessionOverview.driver_lap_summaries)
      : [];
  const resultKeys = (sessionOverview?.session_results || [])
    .map((r: { driver_code?: string }) => (r.driver_code || "").toUpperCase())
    .filter(Boolean);
  const availableDrivers = Array.from(new Set([...resultKeys, ...lapKeys])).length > 0
    ? Array.from(new Set([...resultKeys, ...lapKeys]))
    : [driverCode];
  const comparisonDrivers = availableDrivers.filter((d) => d.toUpperCase() !== driverCode.toUpperCase());

  // Fetch Current Logged-in User for permissions
  const { data: currentUser = null } = useQuery<UserMeResponse | null>({
    queryKey: ["currentUserMe"],
    queryFn: async () => {
      try {
        const res = await axiosInstance.get("/api/v1/auth/me");
        return res.data;
      } catch {
        return null;
      }
    },
  });

  // Playback & State
  const [activeTime, setActiveTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [comparisonMode, setComparisonMode] = useState<boolean>(false);
  const [secondaryDriver, setSecondaryDriver] = useState<string>(comparisonDrivers[0] || "");
  const [secondaryLap, setSecondaryLap] = useState<number>(lapNumber);

  // Interactive Track Map state
  const [mapDisplayMode, setMapDisplayMode] = useState<"sectors" | "speed" | "braking">("sectors");
  const [hoveredCorner, setHoveredCorner] = useState<PlacedCornerLabel | null>(null);

  // Export Telemetry state
  const [exportingFormat, setExportingFormat] = useState<"pdf" | "png" | null>(null);

  // Save Comparison Modal state
  const [showSaveComparisonModal, setShowSaveComparisonModal] = useState<boolean>(false);

  // URL query params auto-sync for saved comparison links
  useEffect(() => {
    const isComp = searchParams.get("comparison") === "true";
    const secDrv = searchParams.get("sec_driver");
    const secLp = searchParams.get("sec_lap");
    if (isComp || secDrv) {
      setComparisonMode(true);
      if (secDrv) setSecondaryDriver(secDrv);
      if (secLp) setSecondaryLap(parseInt(secLp) || 1);
    }
  }, [searchParams]);

  // Sync secondary driver when season roster changes
  useEffect(() => {
    if (comparisonDrivers.length > 0 && !comparisonDrivers.includes(secondaryDriver)) {
      setSecondaryDriver(comparisonDrivers[0]);
    }
  }, [comparisonDrivers, secondaryDriver]);

  // Export PDF / PNG handler
  const handleExport = async (format: "pdf" | "png") => {
    setExportingFormat(format);
    try {
      const res = await axiosInstance.get(
        `/api/v1/race-engineer/lap-telemetry/${encodeURIComponent(resolvedParams.session)}/${encodeURIComponent(driverCode)}/${lapNumber}/export`,
        {
          params: { format, season, circuit, session_type: sessionType },
          responseType: "blob",
        }
      );
      const blob = new Blob([res.data], {
        type: format === "pdf" ? "application/pdf" : "image/png",
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `telemetry_${season}_${circuit.replace(/ /g, "_")}_${driverCode}_lap${lapNumber}.${format}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err: any) {
      alert("Export failed: " + (err.response?.data?.detail || err.message || "Error generating export"));
    } finally {
      setExportingFormat(null);
    }
  };

  // Report Modal state
  const [showReportModal, setShowReportModal] = useState<boolean>(false);
  const [reportFindings, setReportFindings] = useState<string>("");
  const [reportSubmitting, setReportSubmitting] = useState<boolean>(false);
  const [reportSuccess, setReportSuccess] = useState<string | null>(null);

  // Fetch Tier 2 Primary Telemetry
  const { data: telemetry, isLoading, isError, error } = useQuery<LapTelemetry>({
    queryKey: ["lapTelemetry_v2", season, circuit, sessionType, driverCode, lapNumber],
    queryFn: async () => {
      const res = await axiosInstance.get("/api/v1/race-engineer/lap-telemetry", {
        params: {
          season,
          circuit,
          session_type: sessionType,
          driver: driverCode,
          lap: lapNumber,
        },
      });
      return res.data;
    },
    staleTime: 60 * 1000,
    meta: { blocking: false },
  });

  // Fetch Comparison Telemetry if enabled
  const { data: comparisonData } = useQuery<ComparisonData>({
    queryKey: ["comparisonTelemetry_v2", season, circuit, sessionType, driverCode, lapNumber, secondaryDriver, secondaryLap],
    queryFn: async () => {
      const res = await axiosInstance.get("/api/v1/race-engineer/compare", {
        params: {
          season,
          circuit,
          session_type: sessionType,
          primary_driver: driverCode,
          primary_lap: lapNumber,
          secondary_driver: secondaryDriver,
          secondary_lap: secondaryLap,
        },
      });
      return res.data;
    },
    enabled: comparisonMode && Boolean(secondaryDriver),
    staleTime: 60 * 1000,
    meta: { blocking: false },
  });

  const points = telemetry?.telemetry_points || [];
  const maxDistance = points.length > 0 ? points[points.length - 1].distance : 5000;
  const maxTime = points.length > 0 ? points[points.length - 1].time_seconds || 90 : 90;

  // ── Smart Dynamic Driver Color Resolution ──
  // Verstappen / Primary driver is ALWAYS Electric Cyan Blue (#06B6D4)
  const isPrimaryVerstappen = driverCode.toUpperCase() === "VER";
  const rawPrimaryColor = telemetry?.driver_color || "#06B6D4";
  const primaryColor = isPrimaryVerstappen ? "#06B6D4" : rawPrimaryColor;

  const secondaryDriverCode = (secondaryDriver || comparisonData?.secondary_driver || "").toUpperCase();
  const isSecondaryVerstappen = secondaryDriverCode === "VER";

  const isBlueOrSameColor = (colorHex: string | undefined, refColor: string) => {
    if (!colorHex) return true;
    const norm = colorHex.toUpperCase().trim();
    const refNorm = refColor.toUpperCase().trim();
    if (norm === refNorm) return true;

    const blueHexes = [
      "#06B6D4", "#3671C6", "#001A30", "#1E3D59", "#3B82F6",
      "#2563EB", "#1D4ED8", "#60A5FA", "#0000FF", "#000080", "#005AFF", "#0284C7"
    ];
    if (blueHexes.includes(norm)) return true;

    if (norm.startsWith("#") && norm.length === 7) {
      const r = parseInt(norm.slice(1, 3), 16);
      const g = parseInt(norm.slice(3, 5), 16);
      const b = parseInt(norm.slice(5, 7), 16);
      if (b > r + 15) return true;
    }
    return false;
  };

  let rawSecondaryColor = comparisonData?.secondary_color;
  let secondaryColor: string;

  if (isSecondaryVerstappen) {
    secondaryColor = "#06B6D4"; // Verstappen stays blue
  } else if (!rawSecondaryColor || isBlueOrSameColor(rawSecondaryColor, primaryColor)) {
    secondaryColor = "#F59E0B"; // Bright Amber / Golden Yellow contrast for non-Verstappen secondary driver
  } else {
    secondaryColor = rawSecondaryColor;
  }

  // Playback timer (runs on lap time_seconds)
  useEffect(() => {
    let animationFrameId: number;
    let lastTime = performance.now();

    const updatePlayback = (currentTime: number) => {
      if (!isPlaying) return;
      const deltaTime = (currentTime - lastTime) / 1000;
      lastTime = currentTime;

      setActiveTime((prev) => {
        const timeStep = 1 * playbackSpeed * deltaTime;
        const nextTime = prev + timeStep;
        if (nextTime >= maxTime) {
          setIsPlaying(false);
          return maxTime;
        }
        return nextTime;
      });

      animationFrameId = requestAnimationFrame(updatePlayback);
    };

    if (isPlaying) {
      lastTime = performance.now();
      animationFrameId = requestAnimationFrame(updatePlayback);
    }

    return () => cancelAnimationFrame(animationFrameId);
  }, [isPlaying, playbackSpeed, maxTime]);

  // Find primary driver telemetry point closest to activeTime
  const currentPoint =
    points.length > 0
      ? points.reduce((prev, curr) =>
          Math.abs(curr.time_seconds - activeTime) < Math.abs(prev.time_seconds - activeTime) ? curr : prev
        )
      : null;

  const activeDistance = currentPoint ? currentPoint.distance : 0;

  // Secondary driver telemetry point matched by track distance (activeDistance)
  const secPoints = comparisonData?.secondary_telemetry?.telemetry_points || [];
  const secCurrentPoint =
    secPoints.length > 0
      ? secPoints.reduce((prev, curr) =>
          Math.abs(curr.distance - activeDistance) < Math.abs(prev.distance - activeDistance) ? curr : prev
        )
      : null;

  // Sector Boundaries (in seconds)
  const s1Time = telemetry?.sector_1_seconds || maxTime / 3;
  const s2Time = s1Time + (telemetry?.sector_2_seconds || maxTime / 3);

  // ── Bug 1 Fix: Sort & Deduplicate Telemetry Position Data by Distance (Ascending & Monotonic) ──
  const rawPosPoints = points.filter((p) => p.x !== 0 || p.y !== 0);
  rawPosPoints.sort((a, b) => a.distance - b.distance);

  const validPosPoints: TelemetryPoint[] = [];
  let lastDist = -1;
  for (const pt of rawPosPoints) {
    if (pt.distance > lastDist) {
      validPosPoints.push(pt);
      lastDist = pt.distance;
    }
  }

  let s1SvgPath = "";
  let s2SvgPath = "";
  let s3SvgPath = "";
  let fullTrackPath = "";
  let dotX = 250;
  let dotY = 150;
  let secDotX = 250;
  let secDotY = 150;
  let scaledCorners: PlacedCornerLabel[] = [];
  const speedSegments: { x1: number; y1: number; x2: number; y2: number; color: string }[] = [];
  const brakingSegments: { x1: number; y1: number; x2: number; y2: number; color: string; isBrake: boolean }[] = [];
  let mappedTrackPoints: { nx: number; ny: number; time: number }[] = [];

  if (validPosPoints.length > 0) {
    const xs = validPosPoints.map((c) => c.x);
    const ys = validPosPoints.map((c) => c.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    const rangeX = maxX - minX || 1;
    const rangeY = maxY - minY || 1;

    // ── Aspect-Ratio Preserving Strict Uniform Scale ──
    const viewBoxW = 500;
    const viewBoxH = 300;
    const padding = 45;
    const scale = Math.min((viewBoxW - 2 * padding) / rangeX, (viewBoxH - 2 * padding) / rangeY);
    const offsetX = (viewBoxW - rangeX * scale) / 2;
    const offsetY = (viewBoxH - rangeY * scale) / 2;

    const firstPtTime = validPosPoints.length > 0 ? validPosPoints[0].time_seconds : 0;
    const mappedPoints = validPosPoints.map((p) => {
      const relTime = p.time_seconds > 1000 ? p.time_seconds - firstPtTime : p.time_seconds;
      return {
        nx: (p.x - minX) * scale + offsetX,
        ny: (maxY - p.y) * scale + offsetY,
        time: relTime,
        distance: p.distance,
        speed: p.speed,
        gear: p.gear,
        throttle: p.throttle,
        brake: p.brake,
      };
    });

    const centroidX = mappedPoints.reduce((acc, p) => acc + p.nx, 0) / mappedPoints.length;
    const centroidY = mappedPoints.reduce((acc, p) => acc + p.ny, 0) / mappedPoints.length;
    mappedTrackPoints = mappedPoints;

    // Compute Speed Heatmap and Braking Segments
    const getSpeedColor = (spd: number) => {
      if (spd < 110) return "#3B82F6"; // Dark Blue (Slow Hairpin)
      if (spd < 180) return "#06B6D4"; // Cyan (Medium slow)
      if (spd < 235) return "#10B981"; // Emerald (Medium fast)
      if (spd < 285) return "#F59E0B"; // Amber (High speed)
      return "#EC4899"; // Magenta (Top speed straight)
    };

    for (let i = 0; i < mappedPoints.length - 1; i++) {
      const p1 = mappedPoints[i];
      const p2 = mappedPoints[i + 1];
      const avgSpeed = (p1.speed + p2.speed) / 2;
      speedSegments.push({
        x1: p1.nx,
        y1: p1.ny,
        x2: p2.nx,
        y2: p2.ny,
        color: getSpeedColor(avgSpeed),
      });

      const isBraking =
        (p1.brake > 0 || p2.brake > 0) &&
        (p1.speed < 250 || p2.speed < 250 || (p1.throttle < 25 && p2.throttle < 25));
      const isFullThrottle = !isBraking && (p1.throttle > 85 || p2.throttle > 85);
      const brakeColor = isBraking ? "#EF4444" : isFullThrottle ? "#22C55E" : "#64748B";

      brakingSegments.push({
        x1: p1.nx,
        y1: p1.ny,
        x2: p2.nx,
        y2: p2.ny,
        color: brakeColor,
        isBrake: isBraking,
      });
    }

    // Spline track position interpolator: smooth coordinates anchored to circuit layout
    const getTrackPos = (dist: number) => {
      if (mappedPoints.length === 0) return { x: 250, y: 150, normX: 0, normY: 0 };
      const clampedDist = Math.max(0, Math.min(dist, maxDistance));

      let low = 0;
      let high = mappedPoints.length - 1;
      while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        if (mappedPoints[mid].distance < clampedDist) {
          low = mid + 1;
        } else {
          high = mid - 1;
        }
      }
      const idx = Math.max(0, Math.min(low, mappedPoints.length - 1));
      if (idx === 0) {
        return { x: mappedPoints[0].nx, y: mappedPoints[0].ny, normX: 0, normY: 0 };
      }

      const p0 = mappedPoints[idx - 1];
      const p1 = mappedPoints[idx];
      const dRange = p1.distance - p0.distance || 1;
      const ratio = Math.max(0, Math.min(1, (clampedDist - p0.distance) / dRange));

      const x = p0.nx + (p1.nx - p0.nx) * ratio;
      const y = p0.ny + (p1.ny - p0.ny) * ratio;
      const dx = p1.nx - p0.nx;
      const dy = p1.ny - p0.ny;
      const len = Math.hypot(dx, dy) || 1;
      const normX = -dy / len;
      const normY = dx / len;
      return { x, y, normX, normY };
    };

    // Polyline track paths
    fullTrackPath = `M ${mappedPoints.map((p) => `${p.nx.toFixed(1)},${p.ny.toFixed(1)}`).join(" L ")} Z`;

    const s1EndIdx = mappedPoints.findIndex((p) => p.time > s1Time);
    const s2EndIdx = mappedPoints.findIndex((p) => p.time > s2Time);

    const s1Pts = s1EndIdx !== -1 ? mappedPoints.slice(0, s1EndIdx + 1) : mappedPoints;
    const s2Pts = s1EndIdx !== -1 ? mappedPoints.slice(s1EndIdx, s2EndIdx !== -1 ? s2EndIdx + 1 : mappedPoints.length) : [];
    const s3Pts = s2EndIdx !== -1 ? [...mappedPoints.slice(s2EndIdx), mappedPoints[0]] : [];

    if (s1Pts.length > 0) {
      s1SvgPath = `M ${s1Pts.map((p) => `${p.nx.toFixed(1)},${p.ny.toFixed(1)}`).join(" L ")}`;
    }
    if (s2Pts.length > 0) {
      s2SvgPath = `M ${s2Pts.map((p) => `${p.nx.toFixed(1)},${p.ny.toFixed(1)}`).join(" L ")}`;
    }
    if (s3Pts.length > 0) {
      s3SvgPath = `M ${s3Pts.map((p) => `${p.nx.toFixed(1)},${p.ny.toFixed(1)}`).join(" L ")}`;
    }

    if (currentPoint) {
      const pPos = getTrackPos(activeDistance);
      dotX = pPos.x;
      dotY = pPos.y;
    }

    if (comparisonMode && comparisonData) {
      // Calculate authentic physical gap (m) using FastF1 delta_time trace
      let timeDelta = 0;
      if (comparisonData.aligned_distance && comparisonData.aligned_distance.length > 0 && comparisonData.time_delta_seconds) {
        const alignedDists = comparisonData.aligned_distance;
        const timeDeltas = comparisonData.time_delta_seconds;
        let low = 0;
        let high = alignedDists.length - 1;
        while (low <= high) {
          const mid = Math.floor((low + high) / 2);
          if (alignedDists[mid] < activeDistance) {
            low = mid + 1;
          } else {
            high = mid - 1;
          }
        }
        const aIdx = Math.max(0, Math.min(low, alignedDists.length - 1));
        if (aIdx === 0) {
          timeDelta = timeDeltas[0] || 0;
        } else {
          const d0 = alignedDists[aIdx - 1];
          const d1 = alignedDists[aIdx];
          const r = Math.max(0, Math.min(1, (activeDistance - d0) / (d1 - d0 || 1)));
          timeDelta = (timeDeltas[aIdx - 1] || 0) + ((timeDeltas[aIdx] || 0) - (timeDeltas[aIdx - 1] || 0)) * r;
        }
      } else if (secCurrentPoint && currentPoint) {
        timeDelta = secCurrentPoint.time_seconds - currentPoint.time_seconds;
      }

      // Convert time delta (s) to track gap (m) via speed (km/h -> m/s)
      const currentSpeedMs = ((currentPoint?.speed || 200) / 3.6);
      const gapMeters = timeDelta * currentSpeedMs;
      const secTrackDist = Math.max(0, Math.min(activeDistance - gapMeters, maxDistance));

      const sPos = getTrackPos(secTrackDist);
      const lateralShift = Math.abs(gapMeters) < 15 ? 4 : 2;
      secDotX = sPos.x + sPos.normX * lateralShift;
      secDotY = sPos.y + sPos.normY * lateralShift;
    }

    // ── Generic Cluster-Aware Radial Layout for Corner Markers ──
    if (telemetry?.corners && telemetry.corners.length > 0) {
      const cornerItems: MappedCornerItem[] = telemetry.corners.map((c) => {
        const cx = (c.x - minX) * scale + offsetX;
        const cy = (maxY - c.y) * scale + offsetY;

        // Nearest mapped point index on track path
        let closestIdx = 0;
        let minDistSq = Infinity;
        for (let i = 0; i < mappedPoints.length; i++) {
          const dx = mappedPoints[i].nx - cx;
          const dy = mappedPoints[i].ny - cy;
          const d2 = dx * dx + dy * dy;
          if (d2 < minDistSq) {
            minDistSq = d2;
            closestIdx = i;
          }
        }

        // True apex is point with minimum speed in the immediate corner zone
        let apexPt = validPosPoints[closestIdx] || validPosPoints[0];
        const windowStart = Math.max(0, closestIdx - 15);
        const windowEnd = Math.min(validPosPoints.length - 1, closestIdx + 15);
        for (let w = windowStart; w <= windowEnd; w++) {
          if (validPosPoints[w].speed < apexPt.speed) {
            apexPt = validPosPoints[w];
          }
        }

        // Local tangent using neighboring points
        const step = Math.min(4, Math.floor(mappedPoints.length / 25));
        const prevP = mappedPoints[Math.max(0, closestIdx - step)];
        const nextP = mappedPoints[Math.min(mappedPoints.length - 1, closestIdx + step)];

        let tx = nextP.nx - prevP.nx;
        let ty = nextP.ny - prevP.ny;
        const tLen = Math.hypot(tx, ty) || 1;
        tx /= tLen;
        ty /= tLen;

        // Normal vector perpendicular to local tangent: N = (-ty, tx)
        let nx = -ty;
        let ny = tx;

        // Orient outward away from circuit centroid
        const toCentroidX = cx - centroidX;
        const toCentroidY = cy - centroidY;
        if (nx * toCentroidX + ny * toCentroidY < 0) {
          nx = -nx;
          ny = -ny;
        }

        const isBraking = apexPt.brake > 0;
        const details = getCornerDetails(
          circuit,
          c.number,
          Math.round(apexPt.speed),
          apexPt.gear,
          isBraking,
          apexPt.distance
        );

        return {
          number: c.number,
          letter: c.letter,
          cx,
          cy,
          nx,
          ny,
          distance: apexPt.distance,
          time_seconds: apexPt.time_seconds,
          speed: Math.round(apexPt.speed),
          gear: apexPt.gear,
          throttle: Math.round(apexPt.throttle),
          brake: Math.round(apexPt.brake),
          turnName: details.name,
          turnNotes: details.notes,
        };
      });

      scaledCorners = computeClusterAwareCornerLayout(cornerItems, centroidX, centroidY, 7);
    }
  }

  // Generate Report Handler
  const handleGenerateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportFindings.trim()) return;

    setReportSubmitting(true);
    setReportSuccess(null);

    try {
      const res = await axiosInstance.post("/api/v1/race-engineer/reports", {
        session_id: resolvedParams.session,
        driver_code: driverCode,
        lap_numbers: [lapNumber],
        key_findings: reportFindings,
        stint_degradation_trend: "Optimal brake balance with steady tire wear across lap.",
        summary_stats: {
          max_speed: currentPoint?.speed || 315,
          rpm_peak: currentPoint?.rpm || 11800,
          drs_usage: currentPoint?.drs ? "Active" : "Standard",
        },
      });

      setReportSuccess(`Report #${res.data.report_id.slice(0, 8)} generated successfully! Audit log logged & driver notified.`);
      setReportFindings("");
      setTimeout(() => {
        setShowReportModal(false);
        setReportSuccess(null);
      }, 2500);
    } catch (err: any) {
      alert(err.response?.data?.detail || "Failed to generate report.");
    } finally {
      setReportSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <FastF1LoadingSkeleton
        title={`Loading Tier 2 Telemetry: Driver ${driverCode} Lap ${lapNumber}`}
        message="Streaming full-resolution position trace and sector telemetry..."
      />
    );
  }

  if (isError || !telemetry) {
    return (
      <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-6 text-center text-red-400">
        <AlertCircle className="mx-auto mb-3 h-10 w-10 text-red-400" />
        <h3 className="text-lg font-bold">Telemetry Stream Failed</h3>
        <p className="text-sm mt-1 text-red-300/80">
          {error instanceof Error ? error.message : "Unable to load detailed lap telemetry from FastF1."}
        </p>
        <Link
          href={`/race-engineer/telemetry?season=${season}&circuit=${encodeURIComponent(circuit)}&session_type=${encodeURIComponent(sessionType)}`}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200"
        >
          <ArrowLeft size={14} /> Back to Telemetry Overview
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ── Header Bar ── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-slate-800 bg-slate-surface p-5 border-l-2 border-l-cyan-400">
        <div>
          <Link
            href={`/race-engineer/telemetry?season=${season}&circuit=${encodeURIComponent(circuit)}&session_type=${encodeURIComponent(sessionType)}`}
            className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-cyan-400 hover:text-cyan-300 mb-2 transition-colors"
          >
            <ArrowLeft size={14} /> Back to Overview
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-semibold tracking-tight text-slate-100">
              Driver {driverCode} — Lap #{lapNumber} Telemetry
            </h1>
            <span className="sharp-tag bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
              [{circuit} {sessionType} ({season})]
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => handleExport("pdf")}
            disabled={exportingFormat !== null}
            className="inline-flex items-center gap-1.5 rounded-none border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-xs font-mono font-bold text-cyan-300 hover:bg-cyan-500/20 transition-colors disabled:opacity-50"
            title="Download PDF report with high-res Matplotlib charts & lap notes"
          >
            <Download size={14} className="text-cyan-400" />
            {exportingFormat === "pdf" ? "Exporting PDF..." : "Export PDF"}
          </button>

          <button
            onClick={() => handleExport("png")}
            disabled={exportingFormat !== null}
            className="inline-flex items-center gap-1.5 rounded-none border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono font-semibold text-slate-300 hover:bg-slate-800 transition-colors disabled:opacity-50"
            title="Download PNG chart image"
          >
            <Download size={14} className="text-slate-400" />
            {exportingFormat === "png" ? "Exporting PNG..." : "Export PNG"}
          </button>

          <button
            onClick={() => setComparisonMode(!comparisonMode)}
            className={`inline-flex items-center gap-2 rounded-none border px-3 py-2 text-xs font-mono font-semibold transition-all ${
              comparisonMode
                ? "border-amber-400 bg-amber-500 text-slate-950 font-bold"
                : "border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800"
            }`}
          >
            <Sliders size={14} />
            {comparisonMode ? "Comparison Active" : "Compare Driver"}
          </button>

          <button
            onClick={() => setShowReportModal(true)}
            className="inline-flex items-center gap-2 rounded-none bg-cyan-400 px-3 py-2 text-xs font-mono font-bold text-slate-950 hover:bg-cyan-300 transition-colors"
          >
            <FileText size={14} /> Generate Report
          </button>
        </div>
      </div>

      {/* Comparison Selector Sub-Bar if Active */}
      {comparisonMode && (
        <div className="flex flex-wrap items-center gap-4 border border-amber-500/30 bg-amber-950/20 p-4 border-l-2 border-l-amber-500 text-xs font-mono text-amber-200">
          <span className="font-semibold flex items-center gap-1.5 text-slate-200">
            <Sparkles size={14} className="text-amber-400" /> Comparison driver trace:
          </span>
          <div className="flex items-center gap-2">
            <label className="text-slate-300">Driver:</label>
            <select
              value={secondaryDriver}
              onChange={(e) => setSecondaryDriver(e.target.value)}
              className="rounded-none bg-slate-950 px-3 py-1 text-slate-100 border border-slate-700 font-mono font-bold"
            >
              {comparisonDrivers.length > 0 ? (
                comparisonDrivers.map((dCode) => (
                  <option key={dCode} value={dCode}>
                    {driverNameMap[dCode] ? `${dCode} — ${driverNameMap[dCode]}` : `Driver ${dCode}`}
                  </option>
                ))
              ) : (
                <option value="">No other drivers in session</option>
              )}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-slate-300">Lap:</label>
            <input
              type="number"
              min={1}
              max={70}
              value={secondaryLap}
              onKeyDown={(e) => {
                if (['e', 'E', '+', '-'].includes(e.key)) {
                  e.preventDefault();
                }
              }}
              onChange={(e) => {
                const cleaned = e.target.value.replace(/[^0-9]/g, '');
                const val = parseInt(cleaned, 10);
                setSecondaryLap(isNaN(val) ? 1 : Math.max(1, Math.min(70, val)));
              }}
              className="w-16 rounded-none bg-slate-950 px-2 py-1 text-slate-100 border border-slate-700 text-center font-mono font-bold"
            />
          </div>

          <button
            onClick={() => setShowSaveComparisonModal(true)}
            className="inline-flex items-center gap-1.5 rounded-none bg-amber-400 px-3 py-1 text-xs font-mono font-bold text-slate-950 hover:bg-amber-300 transition-colors"
          >
            <Bookmark size={13} /> Save comparison
          </button>

          <div className="flex items-center gap-3 ml-auto">
            <span
              style={{ borderColor: primaryColor }}
              className="inline-flex items-center gap-1.5 rounded-none bg-slate-950 border px-3 py-1 text-xs font-mono font-bold text-slate-100"
            >
              <span style={{ backgroundColor: primaryColor }} className="w-2 h-2"></span> Primary: Driver {driverCode}
            </span>
            <span
              style={{ borderColor: secondaryColor }}
              className="inline-flex items-center gap-1.5 rounded-none bg-slate-950 border px-3 py-1 text-xs font-mono font-bold text-slate-100"
            >
              <span style={{ backgroundColor: secondaryColor }} className="w-2 h-2"></span> Comparison: Driver {secondaryDriver}
            </span>
          </div>
        </div>
      )}

      {/* ── Main Dominant Centerpiece: Enlarged Track Map + HUD Live Readout ── */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Enlarged Track Map (Dominant Visual Centerpiece: h-[530px]) */}
        <div className="lg:col-span-3 border border-slate-800 bg-slate-surface p-5 border-l-2 border-l-slate-700 relative">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2.5">
              <h2 className="text-sm font-semibold tracking-tight text-slate-100 flex items-center gap-2">
                <Activity size={16} className="text-cyan-400" /> Circuit map and live position trace
              </h2>
              {circuit && (
                <span className="px-2 py-0.5 text-[10px] uppercase tracking-wider font-mono font-bold bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 rounded flex items-center gap-1">
                  <Compass size={11} className="text-cyan-400" /> {circuit} Interactive HUD
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              {/* Interactive View Mode Switcher */}
              <div className="flex items-center gap-1 bg-slate-950 p-1 border border-slate-800 rounded">
                <button
                  type="button"
                  onClick={() => setMapDisplayMode("sectors")}
                  className={`px-2.5 py-1 text-xs font-mono font-medium transition-all rounded ${
                    mapDisplayMode === "sectors"
                      ? "bg-slate-800 text-cyan-400 shadow-sm border border-cyan-500/30 font-semibold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Sectors
                </button>
                <button
                  type="button"
                  onClick={() => setMapDisplayMode("speed")}
                  className={`px-2.5 py-1 text-xs font-mono font-medium transition-all rounded ${
                    mapDisplayMode === "speed"
                      ? "bg-slate-800 text-amber-400 shadow-sm border border-amber-500/30 font-semibold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Speed Heatmap
                </button>
                <button
                  type="button"
                  onClick={() => setMapDisplayMode("braking")}
                  className={`px-2.5 py-1 text-xs font-mono font-medium transition-all rounded ${
                    mapDisplayMode === "braking"
                      ? "bg-slate-800 text-rose-400 shadow-sm border border-rose-500/30 font-semibold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Braking Zones
                </button>
              </div>

              <span className="text-xs font-mono text-cyan-400 tabular-nums bg-slate-950 px-2.5 py-1 border border-slate-800 rounded">
                {Math.round(activeDistance)}m / {Math.round(maxDistance)}m
              </span>
            </div>
          </div>

          {/* Quick-Jump Turn Bar for Circuit Corners */}
          {scaledCorners.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-2.5 pt-0.5 border-b border-slate-800/80 mb-3 scrollbar-none">
              <span className="text-[10px] font-mono uppercase text-slate-400 tracking-wider flex items-center gap-1 pr-1 shrink-0 font-semibold">
                <Crosshair size={12} className="text-cyan-400" /> Apex Jump:
              </span>
              {scaledCorners.map((c) => {
                const isHovered = hoveredCorner?.number === c.number && hoveredCorner?.letter === c.letter;
                return (
                  <button
                    key={`jump_t${c.number}${c.letter || ""}`}
                    type="button"
                    onClick={() => setActiveTime(c.time_seconds)}
                    onMouseEnter={() => setHoveredCorner(c)}
                    onMouseLeave={() => setHoveredCorner(null)}
                    className={`px-2 py-0.5 text-[11px] font-mono shrink-0 transition-all rounded border ${
                      isHovered
                        ? "bg-cyan-500 text-slate-950 font-bold border-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.6)]"
                        : "bg-slate-950 text-slate-300 border-slate-800 hover:border-cyan-500/50 hover:text-cyan-300"
                    }`}
                    title={`${c.turnName || `Turn ${c.number}${c.letter || ""}`}: ${c.speed} km/h (G${c.gear})`}
                  >
                    T{c.number}{c.letter || ""}
                  </button>
                );
              })}
            </div>
          )}

          <div className="relative h-[480px] w-full flex items-center justify-center bg-slate-950 border border-slate-800 overflow-hidden rounded">
            {/* Floating Corner Telemetry HUD Tooltip on Hover */}
            {hoveredCorner && (
              <div className="absolute top-3 right-3 z-30 w-64 bg-slate-900/95 border border-cyan-500/40 backdrop-blur-md p-3 shadow-2xl rounded text-xs pointer-events-none transition-all">
                <div className="flex items-center justify-between border-b border-slate-800 pb-1.5 mb-2">
                  <span className="font-mono font-bold text-cyan-400 flex items-center gap-1.5 truncate">
                    <Crosshair size={13} className="text-cyan-400 shrink-0" />
                    {hoveredCorner.turnName || `Turn ${hoveredCorner.number}`}
                  </span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 bg-cyan-950 text-cyan-300 border border-cyan-800 rounded shrink-0">
                    {hoveredCorner.label}
                  </span>
                </div>
                {hoveredCorner.turnNotes && (
                  <p className="text-[11px] text-slate-300 mb-2 leading-relaxed italic">
                    &ldquo;{hoveredCorner.turnNotes}&rdquo;
                  </p>
                )}
                <div className="grid grid-cols-2 gap-1.5 font-mono">
                  <div className="bg-slate-950/80 p-1.5 border border-slate-800 rounded">
                    <span className="text-[10px] text-slate-400 block">Apex Speed</span>
                    <span className="text-sm font-bold text-emerald-400">{hoveredCorner.speed} km/h</span>
                  </div>
                  <div className="bg-slate-950/80 p-1.5 border border-slate-800 rounded">
                    <span className="text-[10px] text-slate-400 block">Gear</span>
                    <span className="text-sm font-bold text-cyan-400">G{hoveredCorner.gear}</span>
                  </div>
                  <div className="bg-slate-950/80 p-1.5 border border-slate-800 rounded">
                    <span className="text-[10px] text-slate-400 block">Throttle</span>
                    <span className="text-sm font-bold text-slate-200">{hoveredCorner.throttle}%</span>
                  </div>
                  <div className="bg-slate-950/80 p-1.5 border border-slate-800 rounded">
                    <span className="text-[10px] text-slate-400 block">Brake State</span>
                    <span className={`text-sm font-bold ${hoveredCorner.brake > 0 ? "text-rose-400" : "text-slate-400"}`}>
                      {hoveredCorner.brake > 0 ? "Braking (100%)" : "Off (0%)"}
                    </span>
                  </div>
                </div>
                <div className="mt-2 text-[10px] font-mono text-cyan-400/80 text-center">
                  Click marker to snap playback & telemetry here
                </div>
              </div>
            )}

            {/* Dynamic Interactive Legend (Bottom-Left) */}
            <div className="absolute bottom-3 left-3 z-20 bg-slate-950/90 border border-slate-800 backdrop-blur-sm px-3 py-1.5 rounded shadow">
              {mapDisplayMode === "sectors" && (
                <div className="flex items-center gap-3 text-xs font-mono">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                    <span className="w-2.5 h-2.5 bg-[#E51072] shadow-[0_0_8px_rgba(229,16,114,0.6)]"></span> S1
                  </span>
                  <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                    <span className="w-2.5 h-2.5 bg-[#F7D502] shadow-[0_0_8px_rgba(247,213,2,0.6)]"></span> S2
                  </span>
                  <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                    <span className="w-2.5 h-2.5 bg-[#4399DF] shadow-[0_0_8px_rgba(67,153,223,0.6)]"></span> S3
                  </span>
                </div>
              )}

              {mapDisplayMode === "speed" && (
                <div className="flex items-center gap-2.5 text-[10px] font-mono">
                  <span className="text-slate-400 font-semibold mr-1">Speed:</span>
                  <span className="flex items-center gap-1 text-slate-200">
                    <span className="w-2 h-2 bg-[#3B82F6]"></span> &lt;110
                  </span>
                  <span className="flex items-center gap-1 text-slate-200">
                    <span className="w-2 h-2 bg-[#06B6D4]"></span> 180
                  </span>
                  <span className="flex items-center gap-1 text-slate-200">
                    <span className="w-2 h-2 bg-[#10B981]"></span> 235
                  </span>
                  <span className="flex items-center gap-1 text-slate-200">
                    <span className="w-2 h-2 bg-[#F59E0B]"></span> 285
                  </span>
                  <span className="flex items-center gap-1 text-slate-200">
                    <span className="w-2 h-2 bg-[#EC4899]"></span> &gt;285 km/h
                  </span>
                </div>
              )}

              {mapDisplayMode === "braking" && (
                <div className="flex items-center gap-3 text-xs font-mono">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                    <span className="w-2.5 h-2.5 bg-[#EF4444] shadow-[0_0_8px_rgba(239,68,68,0.7)]"></span> Heavy Braking
                  </span>
                  <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                    <span className="w-2.5 h-2.5 bg-[#22C55E]"></span> Full Throttle
                  </span>
                  <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                    <span className="w-2.5 h-2.5 bg-[#64748B]"></span> Coasting / Mid
                  </span>
                </div>
              )}
            </div>

            {/* SVG Track Map Canvas */}
            <svg
              viewBox="0 0 500 300"
              className="w-full h-full p-4 select-none cursor-crosshair"
              onClick={(e) => {
                const target = e.target as HTMLElement;
                if (target.tagName === "svg" || target.tagName === "path" || target.tagName === "line") {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const clickX = ((e.clientX - rect.left) / rect.width) * 500;
                  const clickY = ((e.clientY - rect.top) / rect.height) * 300;
                  if (mappedTrackPoints.length > 0) {
                    let bestDistSq = Infinity;
                    let bestTime = -1;
                    for (const pt of mappedTrackPoints) {
                      const d2 = (pt.nx - clickX) ** 2 + (pt.ny - clickY) ** 2;
                      if (d2 < bestDistSq) {
                        bestDistSq = d2;
                        bestTime = pt.time;
                      }
                    }
                    if (bestDistSq < 45 * 45 && bestTime >= 0) {
                      setActiveTime(bestTime);
                    }
                  }
                }
              }}
            >
              {/* Background Full Track Base Path Ribbon */}
              {fullTrackPath && (
                <path
                  d={fullTrackPath}
                  fill="none"
                  stroke="#0F172A"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {fullTrackPath && (
                <path
                  d={fullTrackPath}
                  fill="none"
                  stroke="#1E293B"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* MODE 1: Official F1 Sector Segments */}
              {mapDisplayMode === "sectors" && (
                <>
                  {s1SvgPath && (
                    <path
                      d={s1SvgPath}
                      fill="none"
                      stroke="#E51072"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  {s2SvgPath && (
                    <path
                      d={s2SvgPath}
                      fill="none"
                      stroke="#F7D502"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  {s3SvgPath && (
                    <path
                      d={s3SvgPath}
                      fill="none"
                      stroke="#4399DF"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                </>
              )}

              {/* MODE 2: Speed Heatmap Continuous Trace */}
              {mapDisplayMode === "speed" &&
                speedSegments.map((seg, idx) => (
                  <line
                    key={`spd_seg_${idx}`}
                    x1={seg.x1}
                    y1={seg.y1}
                    x2={seg.x2}
                    y2={seg.y2}
                    stroke={seg.color}
                    strokeWidth="3.4"
                    strokeLinecap="round"
                  />
                ))}

              {/* MODE 3: Braking Zones Trace */}
              {mapDisplayMode === "braking" && (
                <>
                  {brakingSegments
                    .filter((seg) => !seg.isBrake)
                    .map((seg, idx) => (
                      <line
                        key={`brk_norm_${idx}`}
                        x1={seg.x1}
                        y1={seg.y1}
                        x2={seg.x2}
                        y2={seg.y2}
                        stroke={seg.color}
                        strokeWidth="3.0"
                        strokeLinecap="round"
                      />
                    ))}
                  {brakingSegments
                    .filter((seg) => seg.isBrake)
                    .map((seg, idx) => (
                      <line
                        key={`brk_heavy_${idx}`}
                        x1={seg.x1}
                        y1={seg.y1}
                        x2={seg.x2}
                        y2={seg.y2}
                        stroke="#EF4444"
                        strokeWidth="5.5"
                        strokeLinecap="round"
                        className="drop-shadow-[0_0_6px_rgba(239,68,68,0.9)]"
                      />
                    ))}
                </>
              )}

              {/* Tick Lines for Clustered Corner Markers */}
              {scaledCorners
                .filter((c) => c.isClustered)
                .map((c, idx) => (
                  <line
                    key={`tick_line_${idx}`}
                    x1={c.cx}
                    y1={c.cy}
                    x2={c.textX}
                    y2={c.textY}
                    stroke={hoveredCorner?.number === c.number && hoveredCorner?.letter === c.letter ? "#06B6D4" : "#94A3B8"}
                    strokeWidth={hoveredCorner?.number === c.number && hoveredCorner?.letter === c.letter ? "1.2" : "0.8"}
                    strokeOpacity={hoveredCorner?.number === c.number && hoveredCorner?.letter === c.letter ? "1" : "0.5"}
                    strokeDasharray="2 2"
                  />
                ))}

              {/* Interactive Corner Turn Markers */}
              {scaledCorners.map((c, idx) => {
                const isHovered = hoveredCorner?.number === c.number && hoveredCorner?.letter === c.letter;
                return (
                  <g
                    key={`corner_marker_${idx}`}
                    onClick={() => setActiveTime(c.time_seconds)}
                    onMouseEnter={() => setHoveredCorner(c)}
                    onMouseLeave={() => setHoveredCorner(null)}
                    className="cursor-pointer group"
                  >
                    {/* Apex on-track anchor dot */}
                    <circle
                      cx={c.cx}
                      cy={c.cy}
                      r={isHovered ? "4" : "2.5"}
                      fill={isHovered ? "#06B6D4" : "#64748B"}
                      stroke="#020617"
                      strokeWidth="1"
                    />

                    {/* Pulse ring on hover */}
                    {isHovered && (
                      <circle
                        cx={c.cx}
                        cy={c.cy}
                        r="8"
                        fill="none"
                        stroke="#06B6D4"
                        strokeWidth="1.5"
                        strokeOpacity="0.8"
                      />
                    )}

                    {/* Text Label Badge Background */}
                    <rect
                      x={c.textX - (c.label.length * 4.5 + 4) / 2}
                      y={c.textY - 5.5}
                      width={c.label.length * 4.5 + 4}
                      height="11"
                      rx="2"
                      fill={isHovered ? "#06B6D4" : "#0F172A"}
                      stroke={isHovered ? "#22D3EE" : "#334155"}
                      strokeWidth="0.8"
                    />

                    {/* Corner Number/Letter */}
                    <text
                      x={c.textX}
                      y={c.textY}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="7"
                      fontWeight={isHovered ? "800" : "600"}
                      fill={isHovered ? "#020617" : "#F8FAFC"}
                      className="font-sans select-none pointer-events-none"
                    >
                      {c.label}
                    </text>
                  </g>
                );
              })}

              {/* Moving Position Dot & Label for Driver 1 (Primary) */}
              <g key={`primary_dot_${driverCode}`}>
                <circle
                  cx={dotX}
                  cy={dotY}
                  r="11"
                  fill="none"
                  stroke={primaryColor}
                  strokeWidth="1.5"
                  strokeOpacity="0.4"
                />
                <circle
                  cx={dotX}
                  cy={dotY}
                  r="6.5"
                  style={{ fill: primaryColor }}
                  className="stroke-slate-950 stroke-2"
                />
                <text
                  x={dotX + 9}
                  y={dotY - 7}
                  fontSize="8"
                  fontWeight="800"
                  fill={primaryColor}
                  stroke="#020617"
                  strokeWidth="2"
                  paintOrder="stroke"
                  className="font-mono select-none"
                >
                  {driverCode}
                </text>
              </g>

              {/* Moving Position Dot & Label for Driver 2 (Comparison Mode) */}
              {comparisonMode && comparisonData && secCurrentPoint && (
                <g key={`sec_dot_${secondaryDriver}`}>
                  <circle
                    cx={secDotX}
                    cy={secDotY}
                    r="11"
                    fill="none"
                    stroke={secondaryColor}
                    strokeWidth="1.5"
                    strokeOpacity="0.4"
                  />
                  <circle
                    cx={secDotX}
                    cy={secDotY}
                    r="6.5"
                    style={{ fill: secondaryColor }}
                    className="stroke-slate-950 stroke-2"
                  />
                  <text
                    x={secDotX + 9}
                    y={secDotY + 11}
                    fontSize="8"
                    fontWeight="800"
                    fill={secondaryColor}
                    stroke="#020617"
                    strokeWidth="2"
                    paintOrder="stroke"
                    className="font-mono select-none"
                  >
                    {secondaryDriver}
                  </text>
                </g>
              )}
            </svg>
          </div>
        </div>

        {/* Live Numeric Telemetry Readout HUD Panel (Side Column) */}
        <div className="lg:col-span-1 flex flex-col justify-between gap-4">
          <div className="border border-slate-800 bg-slate-surface p-4 space-y-4 flex-1 border-l-2 border-l-slate-700">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-sm font-semibold tracking-tight text-slate-100 flex items-center gap-2">
                <Cpu size={16} className="text-cyan-400" /> Telemetry HUD
              </h2>
              {comparisonMode && (
                <span className="text-[10px] font-mono text-amber-400 font-semibold">
                  Dual Sync
                </span>
              )}
            </div>

            {!comparisonMode ? (
              /* Single Driver HUD Readout Cards */
              <div className="space-y-3">
                <div className="rounded-none bg-slate-950 p-3.5 border border-slate-800 flex justify-between items-center">
                  <div>
                    <p className="text-[10px] text-slate-400 font-mono font-medium">Speed</p>
                    <p className="text-2xl font-semibold font-mono text-cyan-400 mt-0.5 tabular-nums">
                      {currentPoint?.speed || 0} <span className="text-xs text-slate-500 font-normal">km/h</span>
                    </p>
                  </div>
                  <Gauge size={22} className="text-cyan-500/40" />
                </div>

                <div className="rounded-none bg-slate-950 p-3.5 border border-slate-800 flex justify-between items-center">
                  <div>
                    <p className="text-[10px] text-slate-400 font-mono font-medium">Engine RPM</p>
                    <p className="text-2xl font-semibold font-mono text-emerald-400 mt-0.5 tabular-nums">
                      {currentPoint?.rpm || 0}
                    </p>
                  </div>
                  <Zap size={22} className="text-emerald-500/40" />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-none bg-slate-950 p-3 border border-slate-800">
                    <p className="text-[10px] text-slate-400 font-mono font-medium">Throttle</p>
                    <p className="text-xl font-semibold font-mono text-amber-400 mt-0.5 tabular-nums">
                      {currentPoint?.throttle || 0}%
                    </p>
                  </div>

                  <div className="rounded-none bg-slate-950 p-3 border border-slate-800">
                    <p className="text-[10px] text-slate-400 font-mono font-medium">Brake</p>
                    <p className="text-xl font-semibold font-mono text-red-400 mt-0.5 tabular-nums">
                      {currentPoint?.brake ? "100%" : "0%"}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-none bg-slate-950 p-3 border border-slate-800">
                    <p className="text-[10px] text-slate-400 font-mono font-medium">Gear</p>
                    <p className="text-xl font-semibold font-mono text-slate-100 mt-0.5 tabular-nums">
                      <span className="text-cyan-300 font-semibold">nGear {currentPoint?.gear || 0}</span>
                    </p>
                  </div>

                  <div className="rounded-none bg-slate-950 p-3 border border-slate-800">
                    <p className="text-[10px] text-slate-400 font-mono font-medium">DRS</p>
                    <p className="text-xs font-semibold font-mono mt-1">
                      {currentPoint?.drs ? (
                        <span className="sharp-tag bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                          OPEN
                        </span>
                      ) : (
                        <span className="text-slate-500">CLOSED</span>
                      )}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              /* Dual Comparative HUD Cards */
              <div className="space-y-3">
                <div style={{ borderColor: primaryColor }} className="rounded-none border bg-slate-950 p-3 space-y-1.5">
                  <div className="flex justify-between items-center text-xs font-semibold text-slate-100">
                    <span className="flex items-center gap-1.5">
                      <span style={{ backgroundColor: primaryColor }} className="w-2 h-2"></span>
                      Driver {driverCode}
                    </span>
                    <span className="font-mono text-slate-400">Lap #{lapNumber}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-center text-xs font-mono">
                    <div className="bg-slate-900 p-1 border border-slate-800">
                      <span className="text-[8px] text-slate-400 block font-sans">SPD</span>
                      <span className="font-semibold text-slate-100 tabular-nums">{currentPoint?.speed || 0}</span>
                    </div>
                    <div className="bg-slate-900 p-1 border border-slate-800">
                      <span className="text-[8px] text-slate-400 block font-sans">THR</span>
                      <span className="text-amber-400 font-semibold tabular-nums">{currentPoint?.throttle || 0}%</span>
                    </div>
                    <div className="bg-slate-900 p-1 border border-slate-800">
                      <span className="text-[8px] text-slate-400 block font-sans">BRK</span>
                      <span className="text-red-400 font-semibold tabular-nums">{currentPoint?.brake ? "100%" : "0%"}</span>
                    </div>
                  </div>
                </div>

                <div style={{ borderColor: secondaryColor }} className="rounded-none border bg-slate-950 p-3 space-y-1.5">
                  <div className="flex justify-between items-center text-xs font-semibold text-slate-100">
                    <span className="flex items-center gap-1.5">
                      <span style={{ backgroundColor: secondaryColor }} className="w-2 h-2"></span>
                      Driver {secondaryDriver}
                    </span>
                    <span className="font-mono text-slate-400">Lap #{secondaryLap}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-center text-xs font-mono">
                    <div className="bg-slate-900 p-1 border border-slate-800">
                      <span className="text-[8px] text-slate-400 block font-sans">SPD</span>
                      <span className="font-semibold text-slate-100 tabular-nums">{secCurrentPoint?.speed || 0}</span>
                    </div>
                    <div className="bg-slate-900 p-1 border border-slate-800">
                      <span className="text-[8px] text-slate-400 block font-sans">THR</span>
                      <span className="text-amber-300 font-semibold tabular-nums">{secCurrentPoint?.throttle || 0}%</span>
                    </div>
                    <div className="bg-slate-900 p-1 border border-slate-800">
                      <span className="text-[8px] text-slate-400 block font-sans">BRK</span>
                      <span className="text-rose-400 font-semibold tabular-nums">{secCurrentPoint?.brake ? "100%" : "0%"}</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-none bg-slate-950 p-3 border border-slate-800 flex justify-between items-center text-xs font-mono">
                  <span className="text-slate-400">Speed delta:</span>
                  <span
                    className={`font-semibold tabular-nums ${
                      (currentPoint?.speed || 0) >= (secCurrentPoint?.speed || 0) ? "text-cyan-400" : "text-amber-400"
                    }`}
                  >
                    {((currentPoint?.speed || 0) - (secCurrentPoint?.speed || 0)).toFixed(1)} km/h
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Integrated Playback Controls Bar (Directly below Map Centerpiece) ── */}
      <div className="border border-slate-800 bg-slate-surface p-4 border-l-2 border-l-cyan-400 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTime(0)}
            className="p-2 rounded-none border border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800 transition-colors"
            title="Reset to Start"
          >
            <RotateCcw size={16} />
          </button>

          <button
            onClick={() => setIsPlaying(!isPlaying)}
            className="flex items-center gap-2 rounded-none bg-cyan-400 px-4 py-2 text-xs font-mono font-bold text-slate-950 hover:bg-cyan-300 transition-colors"
          >
            {isPlaying ? <Pause size={16} /> : <Play size={16} />}
            {isPlaying ? "Pause Playback" : "Play Telemetry"}
          </button>

          <button
            onClick={() => setActiveTime(maxTime)}
            className="p-2 rounded-none border border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800 transition-colors"
            title="Jump to End"
          >
            <FastForward size={16} />
          </button>
        </div>

        {/* Distance Scrub Bar Slider */}
        <div className="flex-1 w-full max-w-xl flex items-center gap-3">
          <span className="text-xs font-mono text-slate-400">0m</span>
          <input
            type="range"
            min={0}
            max={maxDistance}
            value={activeDistance}
            onChange={(e) => {
              setIsPlaying(false);
              const targetDist = Number(e.target.value);
              if (points.length === 0) return;
              const matchedPt = points.reduce((prev, curr) =>
                Math.abs(curr.distance - targetDist) < Math.abs(prev.distance - targetDist) ? curr : prev
              );
              if (matchedPt) {
                setActiveTime(matchedPt.time_seconds);
              }
            }}
            className="w-full h-2 bg-slate-950 rounded-none appearance-none cursor-pointer accent-cyan-400 border border-slate-800"
          />
          <span className="text-xs font-mono text-slate-400 tabular-nums">{Math.round(maxDistance)}m</span>
        </div>

        {/* Speed Selector Buttons */}
        <div className="flex items-center gap-1 bg-slate-950 p-1 border border-slate-800">
          {[0.5, 1, 2, 5].map((spd) => (
            <button
              key={spd}
              onClick={() => setPlaybackSpeed(spd)}
              className={`px-2.5 py-1 text-xs font-semibold font-mono transition-colors ${
                playbackSpeed === spd ? "bg-cyan-400 text-slate-950 font-bold" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {spd}x
            </button>
          ))}
        </div>
      </div>

      {/* ── Repositioned Telemetry Chart Stack (Below Map & Controls) ── */}
      <div className="space-y-4">
        <h2 className="text-sm font-semibold tracking-tight text-slate-100 flex items-center gap-2">
          <Gauge size={16} className="text-cyan-400" /> Synced multi-channel telemetry stack
        </h2>

        {/* Speed Channel Chart */}
        <div className="border border-slate-800 bg-slate-surface p-4 relative border-l-2 border-l-cyan-400">
          <div className="flex justify-between items-center mb-2 font-mono">
            <span className="text-xs font-semibold text-cyan-300">Speed (km/h)</span>
            <span className="text-xs text-slate-400 tabular-nums">{currentPoint?.speed || 0} km/h</span>
          </div>

          <div
            className="relative h-28 w-full bg-slate-950 border border-slate-800 cursor-crosshair overflow-hidden"
            onClick={(e) => {
              if (points.length === 0) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const clickX = e.clientX - rect.left;
              const pct = clickX / rect.width;
              const targetDist = pct * maxDistance;
              const matchedPt = points.reduce((prev, curr) =>
                Math.abs(curr.distance - targetDist) < Math.abs(prev.distance - targetDist) ? curr : prev
              );
              if (matchedPt) {
                setActiveTime(matchedPt.time_seconds);
              }
            }}
          >
            <svg viewBox={`0 0 ${maxDistance} 350`} preserveAspectRatio="none" className="w-full h-full">
              <polyline
                fill="none"
                stroke={primaryColor}
                strokeWidth="2.5"
                points={points.map((p) => `${p.distance},${350 - p.speed}`).join(" ")}
              />
              {comparisonMode && comparisonData && comparisonData.secondary_telemetry?.telemetry_points && (
                <polyline
                  fill="none"
                  stroke={secondaryColor}
                  strokeWidth="2"
                  strokeDasharray="4 2"
                  points={comparisonData.secondary_telemetry.telemetry_points.map((p) => `${p.distance},${350 - p.speed}`).join(" ")}
                />
              )}
            </svg>

            <div
              style={{ left: `${(activeDistance / maxDistance) * 100}%` }}
              className="absolute top-0 bottom-0 w-0.5 bg-cyan-400 pointer-events-none"
            />
          </div>
        </div>

        {/* Time Delta Chart (fastf1.utils.delta_time) when comparison mode active */}
        {comparisonMode && comparisonData && comparisonData.time_delta_seconds && comparisonData.time_delta_seconds.length > 0 && (
          <div className="border border-amber-500/30 bg-slate-surface p-4 relative border-l-2 border-l-amber-500">
            <div className="flex justify-between items-center mb-2 font-mono">
              <span className="text-xs font-semibold text-amber-300">
                Time delta trace (seconds) — fastf1.utils.delta_time ({driverCode} vs {secondaryDriver})
              </span>
              <span className="text-xs text-amber-400">
                Above 0 line = {driverCode} ahead | Below 0 line = {secondaryDriver} ahead
              </span>
            </div>

            <div className="relative h-20 w-full bg-slate-950 border border-slate-800 cursor-crosshair overflow-hidden">
              <svg viewBox={`0 0 ${maxDistance} 100`} preserveAspectRatio="none" className="w-full h-full">
                <line x1="0" y1="50" x2={maxDistance} y2="50" stroke="#475569" strokeWidth="1" strokeDasharray="3 3" />
                <polyline
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="2"
                  points={comparisonData.aligned_distance.map((dist, idx) => {
                    const delta = comparisonData.time_delta_seconds[idx] || 0;
                    const clampedY = Math.max(5, Math.min(95, 50 - delta * 20));
                    return `${dist},${clampedY}`;
                  }).join(" ")}
                />
              </svg>

              <div
                style={{ left: `${(activeDistance / maxDistance) * 100}%` }}
                className="absolute top-0 bottom-0 w-0.5 bg-cyan-400 pointer-events-none"
              />
            </div>
          </div>
        )}

        {/* Throttle & Brake Channel Chart */}
        <div className="border border-slate-800 bg-slate-surface p-4 relative border-l-2 border-l-amber-500">
          <div className="flex justify-between items-center mb-2 font-mono">
            <span className="text-xs font-semibold text-amber-300">Throttle (%) & Brake (%)</span>
            <span className="text-xs text-slate-400 tabular-nums">
              {comparisonMode ? (
                <>
                  <span className="text-cyan-400 font-semibold">{driverCode}:</span> T:<span className="text-amber-400">{currentPoint?.throttle || 0}%</span> B:<span className="text-red-400">{currentPoint?.brake ? 100 : 0}%</span>
                  <span className="text-slate-500 mx-1.5">|</span>
                  <span className="text-amber-400 font-semibold">{secondaryDriver}:</span> T:<span className="text-amber-300">{secCurrentPoint?.throttle || 0}%</span> B:<span className="text-rose-400">{secCurrentPoint?.brake ? 100 : 0}%</span>
                </>
              ) : (
                <>
                  T: <span className="text-amber-400">{currentPoint?.throttle || 0}%</span> | B: <span className="text-red-400">{currentPoint?.brake ? 100 : 0}%</span>
                </>
              )}
            </span>
          </div>

          <div
            className="relative h-24 w-full bg-slate-950 border border-slate-800 cursor-crosshair overflow-hidden"
            onClick={(e) => {
              if (points.length === 0) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const clickX = e.clientX - rect.left;
              const pct = clickX / rect.width;
              const targetDist = pct * maxDistance;
              const matchedPt = points.reduce((prev, curr) =>
                Math.abs(curr.distance - targetDist) < Math.abs(prev.distance - targetDist) ? curr : prev
              );
              if (matchedPt) {
                setActiveTime(matchedPt.time_seconds);
              }
            }}
          >
            <svg viewBox={`0 0 ${maxDistance} 100`} preserveAspectRatio="none" className="w-full h-full">
              <polyline
                fill="none"
                stroke="#F59E0B"
                strokeWidth="2"
                points={points.map((p) => `${p.distance},${100 - p.throttle}`).join(" ")}
              />
              <polyline
                fill="none"
                stroke="#EF4444"
                strokeWidth="2"
                points={points.map((p) => `${p.distance},${100 - p.brake * 100}`).join(" ")}
              />

              {comparisonMode && comparisonData && comparisonData.secondary_telemetry?.telemetry_points && (
                <polyline
                  fill="none"
                  stroke="#FBBF24"
                  strokeWidth="1.5"
                  strokeDasharray="4 2"
                  points={comparisonData.secondary_telemetry.telemetry_points.map((p) => `${p.distance},${100 - p.throttle}`).join(" ")}
                />
              )}
              {comparisonMode && comparisonData && comparisonData.secondary_telemetry?.telemetry_points && (
                <polyline
                  fill="none"
                  stroke="#FB7185"
                  strokeWidth="1.5"
                  strokeDasharray="4 2"
                  points={comparisonData.secondary_telemetry.telemetry_points.map((p) => `${p.distance},${100 - p.brake * 100}`).join(" ")}
                />
              )}
            </svg>

            <div
              style={{ left: `${(activeDistance / maxDistance) * 100}%` }}
              className="absolute top-0 bottom-0 w-0.5 bg-cyan-400 pointer-events-none"
            />
          </div>
        </div>
      </div>

      {/* ── Lap Annotations & Saved Comparisons Grid Section ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
        {/* Feature 1: Lap Notes Panel */}
        <LapNotesPanel
          sessionId={resolvedParams.session}
          driver={driverCode}
          lapNumber={lapNumber}
          currentUser={currentUser}
        />

        {/* Feature 3: Saved Comparisons List */}
        <SavedComparisonsList />
      </div>

      {/* Save Comparison Modal */}
      <SaveComparisonModal
        isOpen={showSaveComparisonModal}
        onClose={() => setShowSaveComparisonModal(false)}
        season={season}
        circuit={circuit}
        sessionType={sessionType}
        driverA={driverCode}
        lapA={lapNumber}
        driverB={secondaryDriver}
        lapB={secondaryLap}
      />

      {/* ── Generate Report Modal ── */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg border border-slate-700 bg-slate-surface p-6 shadow-2xl space-y-4 border-l-2 border-l-cyan-400">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-semibold tracking-tight text-slate-100 flex items-center gap-2">
                <FileText size={16} className="text-cyan-400" /> Generate engineering performance report
              </h3>
              <button onClick={() => setShowReportModal(false)} className="text-slate-400 hover:text-slate-200">
                ✕
              </button>
            </div>

            {reportSuccess ? (
              <div className="bg-emerald-500/10 border border-emerald-500/30 p-4 text-emerald-300 text-xs font-mono flex items-center gap-2">
                <CheckCircle2 size={16} /> {reportSuccess}
              </div>
            ) : (
              <form onSubmit={handleGenerateReport} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Key performance findings & engineering notes:
                  </label>
                  <textarea
                    rows={4}
                    value={reportFindings}
                    onChange={(e) => setReportFindings(e.target.value)}
                    placeholder="Enter detailed lap observations, braking stability, corner exit speeds, or tire degradation analysis..."
                    className="w-full border border-slate-700 bg-slate-950 p-3 text-xs text-slate-100 font-mono focus:border-cyan-400 focus:outline-none"
                    required
                  />
                </div>

                <div className="bg-slate-950 p-3 border border-slate-800 text-xs font-mono text-slate-400 space-y-1">
                  <p>• Automatically records AuditLog action "report_generated"</p>
                  <p>• Triggers a Notification for driver user ({driverCode})</p>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2 font-mono">
                  <button
                    type="button"
                    onClick={() => setShowReportModal(false)}
                    className="border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={reportSubmitting}
                    className="bg-cyan-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
                  >
                    {reportSubmitting ? "Generating..." : "Submit Engineering Report"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
