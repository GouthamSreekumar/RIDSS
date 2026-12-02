/**
 * Mirrored central blueprint part registry matching backend `app/services/blueprint_registry.py`.
 * Stage 2 (3D) can reuse these keys and group taxonomy independently of 2D SVG coordinates.
 */

export type BlueprintGroup =
  | "aero"
  | "power"
  | "chassis"
  | "braking"
  | "suspension"
  | "tyres";

export interface BlueprintPartRegistryItem {
  part_key: string;
  display_name: string;
  group: BlueprintGroup;
  hotspots: {
    side: string;
    top: string;
  };
}

export const BLUEPRINT_GROUP_LABELS: Record<BlueprintGroup, string> = {
  aero: "Aero",
  power: "Power unit & drivetrain",
  chassis: "Chassis & hydraulics",
  braking: "Braking",
  suspension: "Suspension",
  tyres: "Tyres & wheels",
};

export const BLUEPRINT_PARTS: readonly BlueprintPartRegistryItem[] = [
  { part_key: "front_wing", display_name: "Front wing assembly", group: "aero", hotspots: { side: "hotspot-side-front_wing", top: "hotspot-top-front_wing" } },
  { part_key: "rear_wing", display_name: "Rear wing & DRS", group: "aero", hotspots: { side: "hotspot-side-rear_wing", top: "hotspot-top-rear_wing" } },
  { part_key: "floor_diffuser", display_name: "Floor & Venturi diffuser", group: "aero", hotspots: { side: "hotspot-side-floor_diffuser", top: "hotspot-top-floor_diffuser" } },
  { part_key: "sidepods", display_name: "Sidepods & cooling inlets", group: "aero", hotspots: { side: "hotspot-side-sidepods", top: "hotspot-top-sidepods" } },
  { part_key: "halo", display_name: "Halo cockpit protection", group: "chassis", hotspots: { side: "hotspot-side-halo", top: "hotspot-top-halo" } },
  { part_key: "hydraulics", display_name: "Hydraulic actuation system", group: "chassis", hotspots: { side: "hotspot-side-hydraulics", top: "hotspot-top-hydraulics" } },
  { part_key: "power_unit", display_name: "Power unit (ICE / TC / MGU-H)", group: "power", hotspots: { side: "hotspot-side-power_unit", top: "hotspot-top-power_unit" } },
  { part_key: "ers_store", display_name: "Energy store & MGU-K", group: "power", hotspots: { side: "hotspot-side-ers_store", top: "hotspot-top-ers_store" } },
  { part_key: "control_electronics", display_name: "Control electronics (CE)", group: "power", hotspots: { side: "hotspot-side-control_electronics", top: "hotspot-top-control_electronics" } },
  { part_key: "gearbox", display_name: "8-speed transmission", group: "power", hotspots: { side: "hotspot-side-gearbox", top: "hotspot-top-gearbox" } },
  { part_key: "suspension_front", display_name: "Front suspension & dampers", group: "suspension", hotspots: { side: "hotspot-side-suspension_front", top: "hotspot-top-suspension_front" } },
  { part_key: "suspension_rear", display_name: "Rear suspension & dampers", group: "suspension", hotspots: { side: "hotspot-side-suspension_rear", top: "hotspot-top-suspension_rear" } },
  { part_key: "brake_fl", display_name: "Front-left brake assembly", group: "braking", hotspots: { side: "hotspot-side-brake_fl", top: "hotspot-top-brake_fl" } },
  { part_key: "brake_fr", display_name: "Front-right brake assembly", group: "braking", hotspots: { side: "hotspot-side-brake_fr", top: "hotspot-top-brake_fr" } },
  { part_key: "brake_rl", display_name: "Rear-left brake assembly", group: "braking", hotspots: { side: "hotspot-side-brake_rl", top: "hotspot-top-brake_rl" } },
  { part_key: "brake_rr", display_name: "Rear-right brake assembly", group: "braking", hotspots: { side: "hotspot-side-brake_rr", top: "hotspot-top-brake_rr" } },
  { part_key: "tyre_fl", display_name: "Front-left tyre & wheel", group: "tyres", hotspots: { side: "hotspot-side-tyre_fl", top: "hotspot-top-tyre_fl" } },
  { part_key: "tyre_fr", display_name: "Front-right tyre & wheel", group: "tyres", hotspots: { side: "hotspot-side-tyre_fr", top: "hotspot-top-tyre_fr" } },
  { part_key: "tyre_rl", display_name: "Rear-left tyre & wheel", group: "tyres", hotspots: { side: "hotspot-side-tyre_rl", top: "hotspot-top-tyre_rl" } },
  { part_key: "tyre_rr", display_name: "Rear-right tyre & wheel", group: "tyres", hotspots: { side: "hotspot-side-tyre_rr", top: "hotspot-top-tyre_rr" } },
] as const;
