"""
Central Blueprint Part Registry & Backfill Mapping.

This module is the single backend source of truth mapping canonical `part_key`
identifiers to display metadata, subsystem group, and view-specific SVG hotspot IDs.
Stage 2 (3D) can reuse `BLUEPRINT_PARTS` without changing Component persistence.
"""
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple


@dataclass(frozen=True)
class BlueprintPartSpec:
    part_key: str
    display_name: str
    group: str  # aero | power | chassis | braking | suspension | tyres
    side_hotspot_id: str
    top_hotspot_id: str


BLUEPRINT_GROUPS: Tuple[str, ...] = (
    "aero",
    "power",
    "chassis",
    "braking",
    "suspension",
    "tyres",
)

# Canonical 20-part generic open-wheel car registry
BLUEPRINT_PARTS: Tuple[BlueprintPartSpec, ...] = (
    BlueprintPartSpec("front_wing", "Front wing assembly", "aero", "hotspot-side-front_wing", "hotspot-top-front_wing"),
    BlueprintPartSpec("rear_wing", "Rear wing & DRS", "aero", "hotspot-side-rear_wing", "hotspot-top-rear_wing"),
    BlueprintPartSpec("floor_diffuser", "Floor & Venturi diffuser", "aero", "hotspot-side-floor_diffuser", "hotspot-top-floor_diffuser"),
    BlueprintPartSpec("sidepods", "Sidepods & cooling inlets", "aero", "hotspot-side-sidepods", "hotspot-top-sidepods"),
    BlueprintPartSpec("halo", "Halo cockpit protection", "chassis", "hotspot-side-halo", "hotspot-top-halo"),
    BlueprintPartSpec("hydraulics", "Hydraulic actuation system", "chassis", "hotspot-side-hydraulics", "hotspot-top-hydraulics"),
    BlueprintPartSpec("power_unit", "Power unit (ICE / TC / MGU-H)", "power", "hotspot-side-power_unit", "hotspot-top-power_unit"),
    BlueprintPartSpec("ers_store", "Energy store & MGU-K", "power", "hotspot-side-ers_store", "hotspot-top-ers_store"),
    BlueprintPartSpec("control_electronics", "Control electronics (CE)", "power", "hotspot-side-control_electronics", "hotspot-top-control_electronics"),
    BlueprintPartSpec("gearbox", "8-speed transmission", "power", "hotspot-side-gearbox", "hotspot-top-gearbox"),
    BlueprintPartSpec("suspension_front", "Front suspension & dampers", "suspension", "hotspot-side-suspension_front", "hotspot-top-suspension_front"),
    BlueprintPartSpec("suspension_rear", "Rear suspension & dampers", "suspension", "hotspot-side-suspension_rear", "hotspot-top-suspension_rear"),
    BlueprintPartSpec("brake_fl", "Front-left brake assembly", "braking", "hotspot-side-brake_fl", "hotspot-top-brake_fl"),
    BlueprintPartSpec("brake_fr", "Front-right brake assembly", "braking", "hotspot-side-brake_fr", "hotspot-top-brake_fr"),
    BlueprintPartSpec("brake_rl", "Rear-left brake assembly", "braking", "hotspot-side-brake_rl", "hotspot-top-brake_rl"),
    BlueprintPartSpec("brake_rr", "Rear-right brake assembly", "braking", "hotspot-side-brake_rr", "hotspot-top-brake_rr"),
    BlueprintPartSpec("tyre_fl", "Front-left tyre & wheel", "tyres", "hotspot-side-tyre_fl", "hotspot-top-tyre_fl"),
    BlueprintPartSpec("tyre_fr", "Front-right tyre & wheel", "tyres", "hotspot-side-tyre_fr", "hotspot-top-tyre_fr"),
    BlueprintPartSpec("tyre_rl", "Rear-left tyre & wheel", "tyres", "hotspot-side-tyre_rl", "hotspot-top-tyre_rl"),
    BlueprintPartSpec("tyre_rr", "Rear-right tyre & wheel", "tyres", "hotspot-side-tyre_rr", "hotspot-top-tyre_rr"),
)

BLUEPRINT_PARTS_BY_KEY: Dict[str, BlueprintPartSpec] = {p.part_key: p for p in BLUEPRINT_PARTS}

# Exact seeded names + common aliases -> part_key
EXACT_NAME_TO_PART_KEY: Dict[str, str] = {
    "front wing assembly": "front_wing",
    "front wing": "front_wing",
    "rear wing & drs mechanism": "rear_wing",
    "rear wing & drs": "rear_wing",
    "rear wing": "rear_wing",
    "drs actuator": "rear_wing",
    "floor & diffuser venturi tunnels": "floor_diffuser",
    "floor & venturi diffuser": "floor_diffuser",
    "floor": "floor_diffuser",
    "diffuser": "floor_diffuser",
    "sidepods": "sidepods",
    "sidepods & cooling inlets": "sidepods",
    "halo": "halo",
    "halo cockpit protection": "halo",
    "hydraulic actuation system": "hydraulics",
    "hydraulics": "hydraulics",
    "ice (internal combustion engine)": "power_unit",
    "internal combustion engine": "power_unit",
    "turbocharger (tc)": "power_unit",
    "mgu-h (heat motor generator)": "power_unit",
    "power unit": "power_unit",
    "energy store (es)": "ers_store",
    "mgu-k (kinetic motor generator)": "ers_store",
    "energy store & mgu-k": "ers_store",
    "control electronics (ce)": "control_electronics",
    "control electronics": "control_electronics",
    "8-speed seamless transmission": "gearbox",
    "8-speed transmission": "gearbox",
    "gearbox": "gearbox",
    "front & rear dampers / suspension": "suspension_front",
    "front suspension & dampers": "suspension_front",
    "front suspension": "suspension_front",
    "rear suspension & dampers": "suspension_rear",
    "rear suspension": "suspension_rear",
    "brake discs & calipers": "brake_fl",
    "front-left brake assembly": "brake_fl",
    "front-right brake assembly": "brake_fr",
    "rear-left brake assembly": "brake_rl",
    "rear-right brake assembly": "brake_rr",
    "front-left tyre & wheel": "tyre_fl",
    "front-right tyre & wheel": "tyre_fr",
    "rear-left tyre & wheel": "tyre_rl",
    "rear-right tyre & wheel": "tyre_rr",
}


def map_component_name_to_part_key(component_name: Optional[str]) -> Optional[str]:
    """Deterministically maps a component_name string to a canonical part_key, or None if unmapped."""
    if not component_name:
        return None
    low = " ".join(str(component_name).strip().lower().split())
    if low in EXACT_NAME_TO_PART_KEY:
        return EXACT_NAME_TO_PART_KEY[low]

    if "front wing" in low:
        return "front_wing"
    if "rear wing" in low or "drs" in low:
        return "rear_wing"
    if "floor" in low or "diffuser" in low or "venturi" in low:
        return "floor_diffuser"
    if "sidepod" in low:
        return "sidepods"
    if "halo" in low:
        return "halo"
    if "hydraulic" in low:
        return "hydraulics"
    if "ice" in low or "combustion" in low or "turbocharger" in low or "mgu-h" in low or "power unit" in low:
        return "power_unit"
    if "energy store" in low or "mgu-k" in low or "ers" in low or "battery" in low:
        return "ers_store"
    if "control electronics" in low:
        return "control_electronics"
    if "transmission" in low or "gearbox" in low:
        return "gearbox"
    if "rear" in low and "suspension" in low:
        return "suspension_rear"
    if "suspension" in low or "damper" in low:
        return "suspension_front"
    if "brake" in low:
        if "front" in low and "right" in low or "fr" in low.split():
            return "brake_fr"
        if "rear" in low and "left" in low or "rl" in low.split():
            return "brake_rl"
        if "rear" in low and "right" in low or "rr" in low.split():
            return "brake_rr"
        return "brake_fl"
    if "tyre" in low or "tire" in low or "wheel" in low:
        if "front" in low and "right" in low or "fr" in low.split():
            return "tyre_fr"
        if "rear" in low and "left" in low or "rl" in low.split():
            return "tyre_rl"
        if "rear" in low and "right" in low or "rr" in low.split():
            return "tyre_rr"
        return "tyre_fl"
    return None


def rollup_part_status(raw_statuses: List[str]) -> str:
    """
    Normalizes one or more Component.status values into blueprint tier:
    'critical' > 'needs_attention' > 'good' > 'not_tracked'.
    Consistent with `app.services.mechanic_health.get_vehicle_health`.
    """
    if not raw_statuses:
        return "not_tracked"
    lows = {(s or "").strip().lower() for s in raw_statuses}
    if "critical" in lows:
        return "critical"
    if "needs_attention" in lows or "worn" in lows:
        return "needs_attention"
    return "good"
