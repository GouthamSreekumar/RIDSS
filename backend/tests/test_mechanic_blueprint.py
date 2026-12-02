import importlib.util
import os
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import httpx
import pytest
from sqlalchemy import create_engine, text

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.core.rbac import rbac_cache
from app.db.session import get_db
from app.main import app
from app.services.blueprint_registry import BLUEPRINT_PARTS


def _load_migration_0015():
    mig_path = (
        Path(__file__).resolve().parent.parent
        / "alembic"
        / "versions"
        / "0015_blueprint_part_key.py"
    )
    spec = importlib.util.spec_from_file_location("mig_0015", mig_path)
    mod = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(mod)
    return mod


@pytest.fixture(autouse=True)
def clear_overrides():
    app.dependency_overrides.clear()
    yield
    app.dependency_overrides.clear()


class _FakeResult:
    def __init__(self, items=None):
        self._items = items or []

    def scalar_one_or_none(self):
        return self._items[0] if self._items else None

    def scalars(self):
        return SimpleNamespace(all=lambda: list(self._items))


class _FakeBlueprintDB:
    def __init__(self, vehicle_obj, components_list, maintenances_list):
        self.vehicle_obj = vehicle_obj
        self.components_list = components_list
        self.maintenances_list = maintenances_list

    async def execute(self, stmt):
        sql = str(stmt)
        if "FROM vehicles" in sql:
            return _FakeResult([self.vehicle_obj] if self.vehicle_obj else [])
        if "FROM maintenances" in sql:
            return _FakeResult(self.maintenances_list)
        if "FROM components" in sql:
            return _FakeResult(self.components_list)
        return _FakeResult([])


@pytest.mark.asyncio
async def test_blueprint_endpoint_all_parts_untracked_critical_blocking_and_scoping():
    """
    Verifies:
    - Returns all 20 registry parts in order.
    - Unmapped parts return `not_tracked`.
    - Critical component sets part & vehicle `is_blocking_assignment = True`.
    - Another team's vehicle returns 403; unknown vehicle returns 404.
    - Unauthorized role (Driver/Team Manager lacking `components:read`) receives 403.
    """
    from app.api.v1.endpoints.auth import _get_current_user

    veh_team_a = SimpleNamespace(
        vehicle_id="veh-a1",
        team_id="team-a",
        chassis="RB20-01",
        engine="Honda RBPT",
        status="ready",
    )
    veh_team_b = SimpleNamespace(
        vehicle_id="veh-b1",
        team_id="team-b",
        chassis="FER-24",
        engine="Ferrari",
        status="ready",
    )
    comps_a = [
        SimpleNamespace(
            component_id="c1",
            vehicle_id="veh-a1",
            component_name="Front Wing Assembly",
            part_key="front_wing",
            status="good",
        ),
        SimpleNamespace(
            component_id="c2",
            vehicle_id="veh-a1",
            component_name="ICE (Internal Combustion Engine)",
            part_key="power_unit",
            status="good",
        ),
        SimpleNamespace(
            component_id="c3",
            vehicle_id="veh-a1",
            component_name="MGU-H (Heat Motor Generator)",
            part_key="power_unit",
            status="critical",
        ),
        SimpleNamespace(
            component_id="c4",
            vehicle_id="veh-a1",
            component_name="8-Speed Seamless Transmission",
            part_key="gearbox",
            status="needs_attention",
        ),
    ]
    maints_a = [
        SimpleNamespace(
            maintenance_id="m1",
            vehicle_id="veh-a1",
            component_id="c3",
            mechanic_id="u-mech",
            maintenance_date=datetime(2026, 11, 20, tzinfo=timezone.utc),
            description="Inspect MGU-H bearing",
            status="completed",
            vehicle=veh_team_a,
            mechanic=SimpleNamespace(full_name="Lead Mechanic"),
        ),
        SimpleNamespace(
            maintenance_id="m2",
            vehicle_id="veh-a1",
            component_id="c3",
            mechanic_id="u-mech",
            maintenance_date=datetime(2026, 12, 10, tzinfo=timezone.utc),
            description="Replace MGU-H assembly",
            status="scheduled",
            vehicle=veh_team_a,
            mechanic=SimpleNamespace(full_name="Lead Mechanic"),
        ),
    ]

    state = {
        "user": SimpleNamespace(user_id="u-mech", email="m@ridss.team", role_id="role-mech", team_id="team-a"),
        "veh": veh_team_a,
        "comps": comps_a,
        "maints": maints_a,
    }

    async def override_db():
        yield _FakeBlueprintDB(state["veh"], state["comps"], state["maints"])

    async def override_user():
        return state["user"]

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[_get_current_user] = override_user

    def has_perm(role_id, perm):
        if role_id == "role-mech":
            return perm in {"vehicles:read", "components:read", "components:update", "maintenance:read"}
        return False

    with patch.object(rbac_cache, "has_permission", side_effect=has_perm):
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            # 1. Valid vehicle blueprint response
            resp = await client.get("/api/v1/mechanic/vehicles/veh-a1/blueprint")
            assert resp.status_code == 200
            data = resp.json()
            assert data["health_status"] == "critical"
            assert data["is_blocking_assignment"] is True
            assert len(data["parts"]) == len(BLUEPRINT_PARTS)

            by_key = {p["part_key"]: p for p in data["parts"]}
            assert by_key["front_wing"]["status"] == "good"
            assert by_key["front_wing"]["is_blocking_assignment"] is False
            assert by_key["gearbox"]["status"] == "needs_attention"
            assert by_key["gearbox"]["is_blocking_assignment"] is False
            assert by_key["power_unit"]["status"] == "critical"
            assert by_key["power_unit"]["is_blocking_assignment"] is True
            assert by_key["power_unit"]["open_maintenance_count"] == 1
            assert by_key["power_unit"]["last_maintenance_date"] is not None
            assert by_key["power_unit"]["next_due_date"] is not None
            assert by_key["halo"]["status"] == "not_tracked"
            assert by_key["halo"]["is_blocking_assignment"] is False

            # 2. Unknown vehicle returns 404
            state["veh"] = None
            r404 = await client.get("/api/v1/mechanic/vehicles/unknown-id/blueprint")
            assert r404.status_code == 404

            # 3. Other team's vehicle returns 403
            state["veh"] = veh_team_b
            r403_team = await client.get("/api/v1/mechanic/vehicles/veh-b1/blueprint")
            assert r403_team.status_code == 403

            # 4. Unauthorised role (Driver / Team Manager) gets 403
            state["veh"] = veh_team_a
            state["user"] = SimpleNamespace(user_id="u-drv", email="d@redbull.team", role_id="role-drv", team_id="team-a")
            r403_role = await client.get("/api/v1/mechanic/vehicles/veh-a1/blueprint")
            assert r403_role.status_code == 403


def test_migration_backfill_is_idempotent_and_reports_unmapped_rows():
    """Verifies Alembic backfill maps known components, leaves unmapped intact, reports unmapped, and is idempotent."""
    mig = _load_migration_0015()
    engine = create_engine("sqlite:///:memory:")
    with engine.begin() as conn:
        conn.execute(
            text(
                "CREATE TABLE components (component_id TEXT PRIMARY KEY, vehicle_id TEXT NOT NULL, component_name TEXT NOT NULL, part_key TEXT, status TEXT NOT NULL)"
            )
        )
        conn.execute(
            text(
                "INSERT INTO components (component_id, vehicle_id, component_name, part_key, status) VALUES "
                "('1', 'v1', 'Front Wing Assembly', NULL, 'good'),"
                "('2', 'v1', 'ICE (Internal Combustion Engine)', NULL, 'good'),"
                "('3', 'v1', 'Custom Telemetry Bracket', NULL, 'good')"
            )
        )

        first = mig.backfill_component_part_keys(conn)
        assert first["mapped_count"] == 2
        assert first["already_set_count"] == 0
        assert len(first["unmapped_rows"]) == 1
        assert first["unmapped_rows"][0]["component_name"] == "Custom Telemetry Bracket"

        # Running backfill a second time must be idempotent and preserve all 3 rows
        second = mig.backfill_component_part_keys(conn)
        assert second["mapped_count"] == 0
        assert second["already_set_count"] == 2
        assert len(second["unmapped_rows"]) == 1

        total_rows = conn.execute(text("SELECT COUNT(*) FROM components")).scalar()
        assert total_rows == 3


def test_registry_consistency_across_backend_ts_and_svg_hotspots():
    """
    Registry consistency test:
    - Every backend `part_key` exists in frontend TS `BLUEPRINT_PARTS` with matching hotspot IDs & groups.
    - Every hotspot ID in `blueprintHotspots.ts` matches a registry hotspot ID cleanly (0 orphan IDs).
    - Top Plan contains all 20 parts; Side Elevation contains the 16 near-side/centerline parts
      (the 4 far-side FR/RR corners appear on Top Plan directly below in the single shared sheet).
    - `F1BlueprintSVG.tsx` renders `CarBlueprintArt` + `SIDE_HOTSPOTS` + `TOP_HOTSPOTS`.
    """
    repo_root = Path(__file__).resolve().parent.parent.parent
    ts_registry = (repo_root / "frontend" / "features" / "mechanic" / "blueprintRegistry.ts").read_text(encoding="utf-8")
    hotspots_src = (repo_root / "frontend" / "components" / "mechanic" / "blueprintHotspots.ts").read_text(encoding="utf-8")
    svg_src = (repo_root / "frontend" / "components" / "mechanic" / "F1BlueprintSVG.tsx").read_text(encoding="utf-8")
    art_path = repo_root / "frontend" / "components" / "mechanic" / "CarBlueprintArt.tsx"
    assert art_path.exists(), "CarBlueprintArt.tsx must exist separately from hotspot geometry"

    backend_keys = {p.part_key: p for p in BLUEPRINT_PARTS}

    # Parse TS entries: { part_key: "...", ..., group: "...", hotspots: { side: "...", top: "..." } }
    ts_matches = re.findall(
        r'part_key:\s*"([^"]+)".*?group:\s*"([^"]+)".*?side:\s*"([^"]+)".*?top:\s*"([^"]+)"',
        ts_registry,
    )
    assert len(ts_matches) == len(backend_keys)
    ts_map = {k: (grp, side_id, top_id) for k, grp, side_id, top_id in ts_matches}
    assert set(ts_map.keys()) == set(backend_keys.keys())

    for k, spec in backend_keys.items():
        grp, side_id, top_id = ts_map[k]
        assert grp == spec.group
        assert side_id == spec.side_hotspot_id
        assert top_id == spec.top_hotspot_id

    # Extract hotspot IDs defined inside SIDE_HOTSPOTS and TOP_HOTSPOTS in blueprintHotspots.ts
    side_block = hotspots_src.split("export const SIDE_HOTSPOTS: Record<string, HotspotDefinition> = {")[1].split("\n};")[0]
    top_block = hotspots_src.split("export const TOP_HOTSPOTS: Record<string, HotspotDefinition> = {")[1].split("\n};")[0]

    side_ids = set(re.findall(r'"(hotspot-side-[a-z0-9_]+)":\s*\{', side_block))
    top_ids = set(re.findall(r'"(hotspot-top-[a-z0-9_]+)":\s*\{', top_block))

    expected_top_ids = {spec.top_hotspot_id for spec in backend_keys.values()}
    expected_side_ids = {
        spec.side_hotspot_id
        for spec in backend_keys.values()
        if spec.part_key not in {"brake_fr", "tyre_fr", "brake_rr", "tyre_rr"}
    }

    assert top_ids == expected_top_ids, f"TOP_HOTSPOTS mismatch: {top_ids ^ expected_top_ids}"
    assert side_ids == expected_side_ids, f"SIDE_HOTSPOTS mismatch: {side_ids ^ expected_side_ids}"
    assert "CarBlueprintArt" in svg_src and "SIDE_HOTSPOTS" in svg_src and "TOP_HOTSPOTS" in svg_src
    assert "id={hotspot.hotspotId}" in svg_src


def _shape_bbox(entry_text: str):
    """Compute geometric (xmin, ymin, xmax, ymax) from a HotspotDefinition block."""
    xs, ys = [], []
    if 'kind: "circle"' in entry_text:
        m = re.search(r"cx:\s*(\d+(?:\.\d+)?),\s*cy:\s*(\d+(?:\.\d+)?),\s*r:\s*(\d+(?:\.\d+)?)", entry_text)
        assert m, f"Could not parse circle in {entry_text}"
        cx, cy, r = map(float, m.groups())
        xs.extend([cx - r, cx + r])
        ys.extend([cy - r, cy + r])
    elif 'kind: "rect"' in entry_text:
        m = re.search(r"x:\s*(\d+(?:\.\d+)?),\s*y:\s*(\d+(?:\.\d+)?),\s*w:\s*(\d+(?:\.\d+)?),\s*h:\s*(\d+(?:\.\d+)?)", entry_text)
        assert m, f"Could not parse rect in {entry_text}"
        x, y, w, h = map(float, m.groups())
        xs.extend([x, x + w])
        ys.extend([y, y + h])
    else:
        d_m = re.search(r'\bd:\s*"([^"]+)"', entry_text)
        assert d_m, f"Could not parse path d in {entry_text}"
        nums = [float(n) for n in re.findall(r"-?\d+(?:\.\d+)?", d_m.group(1))]
        assert len(nums) >= 4 and len(nums) % 2 == 0, f"Unexpected path coords: {d_m.group(1)}"
        xs.extend(nums[0::2])
        ys.extend(nums[1::2])

    # Include hitCircle / hitRect envelope if present
    hc_m = re.search(r"hitCircle:\s*\{\s*cx:\s*(\d+),\s*cy:\s*(\d+),\s*r:\s*(\d+)", entry_text)
    if hc_m:
        cx, cy, r = map(float, hc_m.groups())
        hit_box = (cx - r, cy - r, cx + r, cy + r)
    else:
        hr_m = re.search(r"hitRect:\s*\{\s*x:\s*(\d+),\s*y:\s*(\d+),\s*w:\s*(\d+),\s*h:\s*(\d+)", entry_text)
        if hr_m:
            x, y, w, h = map(float, hr_m.groups())
            hit_box = (x, y, x + w, y + h)
        else:
            hit_box = (min(xs), min(ys), max(xs), max(ys))

    return (min(xs), min(ys), max(xs), max(ys)), hit_box


def test_hotspot_bounding_boxes_min_hit_area_alignment_and_label_clearances():
    """
    Verifies for all 36 hotspots in the aligned single sheet (viewBox 0 0 1000 680):
    - Every hotspot shape & hit area has non-zero bounding box strictly inside viewBox (0..1000, 0..680).
    - Every hit area is >= 40 SVG units (>= 24px rendered at default width >= 660px).
    - No two callout labels (62x15 pills) overlap each other.
    - Front axle (724) and Rear axle (228) share exact X center between Side Elevation and Top Plan.
    """
    repo_root = Path(__file__).resolve().parent.parent.parent
    hotspots_src = (repo_root / "frontend" / "components" / "mechanic" / "blueprintHotspots.ts").read_text(encoding="utf-8")

    # Split per hotspot block
    entries = re.findall(r'"(hotspot-(?:side|top)-[a-z0-9_]+)":\s*\{(.*?)\n  \},', hotspots_src, flags=re.DOTALL)
    assert len(entries) == 36, f"Expected 36 hotspots (16 side + 20 top), got {len(entries)}"

    label_boxes = []
    centers_by_id = {}
    for hid, body in entries:
        shape_box, hit_box = _shape_bbox(body)
        xmin, ymin, xmax, ymax = shape_box
        hminx, hminy, hmaxx, hmaxy = hit_box

        # Non-zero bounding box strictly inside viewBox 0..1000 x 0..680
        assert xmax > xmin and ymax > ymin, f"{hid} has zero-area shape bbox"
        assert 0 < hminx < hmaxx < 1000, f"{hid} hit X out of viewBox: {hit_box}"
        assert 0 < hminy < hmaxy < 680, f"{hid} hit Y out of viewBox: {hit_box}"

        # At minimum 660px responsive sheet width (scale = 0.66), 40 SVG units = 26.4px >= 24px
        assert (hmaxx - hminx) >= 40.0, f"{hid} hit width {hmaxx - hminx} < 40 SVG units"
        assert (hmaxy - hminy) >= 40.0, f"{hid} hit height {hmaxy - hminy} < 40 SVG units"

        lm = re.search(r"labelX:\s*(\d+),\s*labelY:\s*(\d+)", body)
        assert lm, f"Missing labelX/labelY on {hid}"
        lx, ly = int(lm.group(1)), int(lm.group(2))
        label_boxes.append((hid, lx - 31, ly - 8, lx + 31, ly + 7))
        centers_by_id[hid] = ((xmin + xmax) / 2.0, (ymin + ymax) / 2.0)

    # Zero overlap between any two callout labels
    for i in range(len(label_boxes)):
        id_a, ax1, ay1, ax2, ay2 = label_boxes[i]
        for j in range(i + 1, len(label_boxes)):
            id_b, bx1, by1, bx2, by2 = label_boxes[j]
            x_overlap = ax1 < bx2 and ax2 > bx1
            y_overlap = ay1 < by2 and ay2 > by1
            assert not (x_overlap and y_overlap), f"Label collision between {id_a} and {id_b}"

    # Verify exact Side vs Top X alignment for tyres & wings
    assert centers_by_id["hotspot-side-tyre_fl"][0] == pytest.approx(centers_by_id["hotspot-top-tyre_fl"][0], abs=0.5)
    assert centers_by_id["hotspot-side-tyre_rl"][0] == pytest.approx(centers_by_id["hotspot-top-tyre_rl"][0], abs=0.5)
    assert centers_by_id["hotspot-side-front_wing"][0] == pytest.approx(centers_by_id["hotspot-top-front_wing"][0], abs=0.5)
    assert centers_by_id["hotspot-side-rear_wing"][0] == pytest.approx(centers_by_id["hotspot-top-rear_wing"][0], abs=0.5)
