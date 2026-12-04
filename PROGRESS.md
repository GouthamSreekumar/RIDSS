# RIDSS Development Progress

Last updated: 2026-08-16

## Database
- [x] PostgreSQL connection configured
- [x] Alembic initialized
- [x] All tables migrated
- [x] Roles, Permissions, RolePermission seeded

## Administrator Module
- [x] Dashboard API
- [x] User Management (CRUD)
- [x] Team Management
- [x] Roles & Permissions (DB-driven, with cache invalidation)
- [x] Race & Circuit Management
- [x] Notifications
- [x] Audit Logs (with auto-logging, incl. permission-change logging)
- [x] System Settings

## Administrator Module — System Health & Login History
- [x] LoginHistory table + migration
- [x] Login handler writes LoginHistory record on every successful login
- [x] CacheStatus table + pre-warm script updated to record last run
- [x] GET /api/v1/admin/system-health API (DB, cache, migrations, overall status)
- [x] System health page (color-coded status cards)
- [x] GET /api/v1/admin/users/{id}/login-history API
- [x] Login history added to existing user detail view
- [x] Verified Administrator-only access on both features

## Administrator Module — Bulk Actions, Templates, Retention, Export
- [x] Bulk user status endpoint + multi-select UI + per-user audit entries
- [x] Role duplication endpoint + UI + audit logging
- [x] Retention settings (table extension, settings UI, background pruning job)
- [x] Pruning job logs its own execution + record count to AuditLog
- [x] "Export Today" quick action + single-day date picker on Audit Logs




## Team Manager Module
- [x] Report table extended (data, team_id columns)
- [x] DriverVehicleAssignment table + constraints (one active pairing per driver/vehicle)
- [x] Dashboard API + page
- [x] Roster (driver-vehicle pairing) API + page
- [x] Team report generation + list + page (explicitly team-filtered)
- [x] Team-scoping enforced server-side on all endpoints
- [x] Audit logging: assign/unassign/report actions write to shared AuditLog table
- [x] Audit logging verified visible in Admin's Audit Logs screen (cross-role check)
- [x] Dashboard "recent activity" reads from shared AuditLog table (not a separate feed)
- [x] Driver notifications sent on assignment/unassignment
## Team Manager Module — Race Calendar
- [x] Shared FastF1 service function(s) for event schedule + filtered results reused/added
- [x] GET /api/v1/team-manager/calendar API (dynamic season, no hardcoded year)
- [x] Nationality flag mapping utility (static, frontend)
- [x] Calendar page: completed vs upcoming status, own-team driver results shown
- [x] Verified against a real completed race and a real upcoming race

## Team Manager Module — Season Comparison, Tenure, Staff Directory & Pairing History
- [x] Season comparison API (reuses shared FastF1 team-filtering function) + chart/stats UI
- [x] `team_since` column moved to `users` table via Alembic migration (`0011_user_team_since.py`) with data migration & removal from `drivers`
- [x] Fixed tenure label text to "On team since [date]" (removed erroneous "Team Manager since" role reference)
- [x] Fixed spurious Tsunoda default date bug (isolated test script DB mutation and cleared unrecorded driver dates)
- [x] Backend driver & staff endpoints (`PATCH /team-manager/drivers/{id}` & `PATCH /team-manager/staff/{user_id}`) handle updating & resetting `user.team_since`
- [x] New Staff Directory page (`/team-manager/staff`) listing all operational team personnel (excluding Administrator) with role badges & tenure
- [x] Staff Directory includes single-member and bulk tenure backfill modals (`BulkStaffTenureModal`)
- [x] Vehicle pairing history API (from existing DriverVehicleAssignment data)
- [x] In-context pairing history UI on Roster screen


## Notes / Decisions
- Database connection set up for PostgreSQL database `RIDSS` via `postgresql+asyncpg` for FastAPI async engine and `psycopg2-binary` for Alembic migrations.
- Primary keys standardized to UUID across all 15 core domain models (`roles`, `users`, `teams`, `drivers`, `vehicles`, `races`, `circuits`, `components`, `maintenances`, `notifications`, `reports`, `audit_logs`, `system_settings`, `permissions`, `role_permissions`) plus `driver_vehicle_assignments`.
- In-memory thread-safe `RBACCacheEngine` loaded on startup and invalidated synchronously inside `update_permissions()` transaction.
- Server-side permission check enforced via `require_permission(perm_key)` FastAPI dependency.
- Auto-audit logging service hook integrated across all administrative and team management write actions with detailed JSON diffs for security-sensitive permission mutations.
- Team Manager driver-vehicle pairings enforced in a single transaction with partial unique database indexes (`uq_active_driver_assignment`, `uq_active_vehicle_assignment`) preserving pairing history by deactivating previous pairings.
- Driver assignment mutations trigger direct user notifications in the shared `Notification` table.

## Race Engineer Module
- [x] Driver table extended (fastf1_driver_number, fastf1_code)
- [x] FastF1TelemetryProvider implemented + cache enabled + pre-warm script
- [x] Own-team-driver filtering enforced server-side
- [x] Tier 1 overview API + page (static, click-to-drill)
- [x] Tier 2 lap telemetry API + page (track map, synced charts, full playback)
- [x] Comparison mode (drivers or cross-season)
- [x] Engineering report generation (analysis summary, not raw arrays)
- [x] Audit logging verified visible in Admin's Audit Logs
- [x] Driver notification on report generation
- [x] Processed-analysis service layer exposed for Strategy Engineer
- [x] Circuit.track_geometry column and bacinger seed script removed
- [x] Track map rebuilt from get_circuit_info() + reference-lap outline (no DRS/speed-trap markers)
- [x] Tier 1 enriched: session.results header, sector times, Deleted/IsAccurate flags
- [x] Comparison mode uses fastf1.utils.delta_time() + fastf1.plotting colors

## Race Engineer Module — Lap Notes, Export, Saved Comparisons
- [x] LapNote table + create/fetch/delete API + Tier 2 notes panel UI
- [x] PDF export (reportlab + matplotlib chart regeneration) API + download button
- [x] Lap notes included in exported PDF
- [x] SavedComparison table + save/list/delete API
- [x] Saved comparisons UI (save action + list + reopen-and-refetch behavior)
- [x] Audit logging verified for note create/delete and export actions

## Driver Module
- [x] Dashboard API + page (season points, last result, recent notifications/reports)
- [x] Reports API + page (own reports only, detail view)
- [x] Session history API + page (season filter, reuses shared season-aware filtering)
- [x] Notifications API + page (own notifications, read-state tracking, deep-link to referenced content)
- [x] Notification-creation code in Race Engineer/Team Manager updated to store a reference (report_id/context) for deep-linking
- [x] Own-driver filtering verified server-side on every endpoint — no cross-driver data leakage
- [x] Design tokens consistent with Team Manager/Race Engineer

## Mechanic Module
- [x] get_vehicle_health() service function (computed roll-up from components)
- [x] Team Manager's assign_driver_to_vehicle() updated to block Critical vehicles, warn on Needs Attention
- [x] Dashboard API + page (health status counts, upcoming maintenance)
- [x] Vehicle list + component detail API + pages
- [x] Maintenance scheduling + status update + history API + pages
- [x] Audit logging verified for all write actions
- [x] Notification to Team Manager on vehicle reaching Critical health
- [x] Design tokens consistent with other modules

## Strategy Engineer Module
- [x] Confirmed reuse of Race Engineer's shared processed-data service function (no direct FastF1 calls)
- [x] calculate_tire_degradation() — excludes deleted/SC/VSC laps, linear fit per stint/compound
- [x] estimate_pit_window() — deterministic, configurable pit-loss constant, transparent reasoning shown
- [x] Historical cross-season review API + page
- [x] RaceStrategy table + create/view API + page
- [x] Strategy report generation (shared Report table, audit log, driver notification)
- [x] Strategy Engineer role/permissions scoped to strategy-only
## Strategy Engineer Module — Scenario Comparison & Weather
- [x] Scenario comparison API (computed from existing RaceStrategy + degradation data)
- [x] Scenario comparison UI (side-by-side plans, labeled as estimate)
- [x] Weather data threaded through from shared Race Engineer function to Strategy Engineer
- [x] Track temp/rainfall shown on tire analysis screen
- [x] Track temp shown alongside degradation rate on historical cross-season view
- [x] Next-season fallback and empty-state message for the event picker.

## Strategy Engineer — Degradation Model v2
- [x] In-laps, out-laps, race-start lap, IsAccurate=False excluded with visible reasons
- [x] Minimum-clean-laps rule (5) with "Insufficient clean laps" state
- [x] Configurable fuel effect setting (default 0.05 s/lap, labelled approximation)
- [x] Raw + fuel-corrected rates, model_version in API and report snapshots
- [x] UI shows corrected (primary) and raw (secondary) rates
- [x] Old reports preserved and labelled as earlier model
- [x] Downstream consumers verified (pit window, comparison, historical)

## Single-Team Reconciliation
- [x] Audit: team row count, null team_id users, how FastF1 team name is sourced
- [x] Team.singleton constraint + fastf1_team_name column (idempotent migration)
- [x] Non-admin users backfilled to the single team
- [x] FastF1 filtering uses fastf1_team_name, never the display name
- [x] Admin Team Profile page replaces Team Management (create/list/delete removed)
- [x] Team dropdown / assign-team removed; server assigns team on user creation
- [x] teams:create / teams:delete permissions removed
- [x] Multi-team wording and hardcoded team names removed
- [x] Verified: rename does not break driver matching; other modules unaffected

## Authentication — Branded Full-Screen Login Loading Screen (Red Bull Racing)
- [x] Copied `logo.svg` to `/public/brand/logo.svg`.
- [x] Copied `figma-preview.mp4` and `S5_final.png` to `/docs/reference/` (originals preserved at root pending user confirmation).
- [x] Extracted and analyzed frames from `figma-preview.mp4` with OpenCV to verify motion timing against the reference animation.
- [x] Built inline SVG React component `components/RedBullLogo.tsx` preserving all Figma IDs (`bull_left`, `bull_right`, `sun`, `word_red`, `word_bull`, `line`, `racing`), viewBox coordinate system, and layers.
- [x] Built global transition store and provider `features/auth/context/LoginTransitionContext.tsx` with React Context: `{ phase: "idle" | "playing", target: string | null, startedAt: number }` exposing `startLoginTransition(targetPath)` and `useLoginTransition()`.
- [x] Mounted `<LoginLoadingScreen />` in `LoginTransitionProvider` in `app/providers.tsx` within `app/layout.tsx` at `z-[9999]`, surviving route navigation and unmounting cleanly on completion without trapping focus.
- [x] Refactored `app/login/LoginPageClient.tsx` to call `startLoginTransition(dashboardPath)` and then `router.replace(dashboardPath)` immediately upon login success, completely covering the screen so the login page is never visible after clicking Sign in.
- [x] Implemented multi-condition readiness dismissal in `components/LoginLoadingScreen.tsx`:
  - Animation + hold >= 2.5s since `startedAt`.
  - `usePathname()` equals or starts with the target dashboard path.
  - Dashboard first-screen data loaded: `useIsFetching` (excluding non-blocking telemetry) is 0 continuously for 250ms debounced after route mount.
  - `document.fonts.ready` resolved.
  - Safety cap: 15s timeout with amber alert ("This is taking longer than usual.") displayed for 1.2s before 500ms fade-out.
  - Selenium-friendly signal: `data-state="playing"` while active, and `data-state="done"` during exit fade-out.
- [x] Non-blocking telemetry query tagging (`meta: { blocking: false }`) excluded from `useIsFetching` predicate:
  - `sessionOverview` in `app/(protected)/race-engineer/telemetry/page.tsx`
  - `lapTelemetry_v2` in `app/(protected)/race-engineer/telemetry/[session]/[driver]/[lap]/page.tsx`
  - `comparisonTelemetry_v2` in `app/(protected)/race-engineer/telemetry/[session]/[driver]/[lap]/page.tsx`
  - `tireAnalysis` in `app/(protected)/strategy-engineer/tire-analysis/page.tsx`
  - `historicalReview` in `app/(protected)/strategy-engineer/historical/page.tsx`
  - `strategyComparison` in `app/(protected)/strategy-engineer/strategies/page.tsx`
- [x] Disabled staggered entrance animations behind loader when arriving from login (`initial={phase === "idle" ? "hidden" : "visible"}`) in `admin/page.tsx` and `team-manager/page.tsx` to eliminate skeleton flicker or movement.
- [x] Verified with full Selenium test suite `selenium_tests/test_15_login_loading_screen.py` (14/14 tests passing) and `selenium_tests/test_01_login_success.py` (6/6 tests passing):
  - Slow 3G / delayed query holds loader on screen; never shows login page or empty skeletons.
  - Normal speed holds >= 2.5s and fades cleanly onto completed dashboards.
  - All 6 roles route properly; Race Engineer and Strategy Engineer do not wait on telemetry.
  - Failed login shows no loader; refresh on dashboard shows no loader; back button does not return to login.

### Assumptions:
1. **Asset retention**: `figma-preview.mp4` and `S5_final.png` were copied to `/docs/reference/` and the root copies retained as instructed until user confirmation.
2. **Global transition store technology**: Implemented via React Context (`LoginTransitionContext.tsx`) since the project does not use Zustand in `package.json`.
3. **Workspace messages**: Text under the logo ("Preparing the [Role] workspace") was removed per user request for all users/roles; screen reader accessibility is maintained via `aria-label="Loading"`.
4. **Non-blocking queries**: Tagged heavy session overview, lap comparison traces, tire degradation, and historical stint review queries in Race Engineer and Strategy Engineer with `meta: { blocking: false }`, while keeping essential first-screen overview queries (`["raceEngineerDashboard"]` and `["strategyEngineerDashboard"]`) blocking so users always land on complete dashboards.
5. **Timeout proceed behavior**: At 15.0s, the notice displays in amber for 1.2s before initiating the 500ms fade-out and setting phase to `"idle"`.

## Season Results Loader — FastF1 Integer Round Selection Fix
- **Bug:** `get_season_calendar_events` / `_fetch_single_race_results` loaded Round 1 repeatedly for every round across 2023–2026 (logging `events WARNING Correcting user input '<n>' to '<Round 1 EventName>'`), causing inflated / duplicated season totals (e.g. `176.0 = 22 × 8.0` pts with `0` wins in 2026; `946.0` in 2023; `1056.0` in 2024; `432.0` in 2025).
- **Root Cause:** `_load_session_results_only` passed `round_number` through `normalize_circuit_name(round_num_or_circuit, season)` (`backend/app/services/telemetry_provider.py`), whose integer branch returned `str(round_int)`. FastF1 treats string arguments to `fastf1.get_session(season, gp, session_type)` as fuzzy circuit-name searches rather than round numbers, so `"1"`, `"2"`, ... missed all track names and fuzzy-matched to index 0 (Round 1). Additionally, `session.load(...)` omitted `messages=False` and `_fetch_single_race_results` swallowed load failures into `[]`.
- **Fix:**
  - Updated `_load_session_results_only` (`backend/app/services/telemetry_provider.py`) to strictly require an `int` `round_number`, bypass `normalize_circuit_name`, call `fastf1.get_session(season_int, round_int, session_type)` directly, load with `laps=False, telemetry=False, weather=False, messages=False`, and capture thread-scoped FastF1 warnings — raising `FastF1EventMismatchError` on any `"Correcting user input"` warning or returned `RoundNumber` mismatch.
  - Updated `_fetch_single_race_results` to raise on failed/empty Race loads, handle DSQ/DNF cleanly, gate Sprint loads by weekend `EventFormat` + matching `RoundNumber`/`EventName`, and merge Sprint points without modifying Race finishing position.
  - Updated `get_season_calendar_events` and `_compute_season_stats` (`backend/app/api/v1/endpoints/team_manager.py`, optional additive `unavailable_rounds: List[int] = []` on `SeasonStats` in `backend/app/schemas/team_manager.py`) so failing rounds are skipped, excluded from completed-race points, and surfaced in `unavailable_rounds`.
  - Bumped in-memory key in `results_key()` (`backend/app/services/cache.py`) from `results` to `results_v2` so stale pre-fix entries are bypassed without deleting FastF1 disk cache.
- **Tests Added:** `backend/tests/test_season_results_loader.py` (with `backend/pytest.ini`), covering per-round schedule/event matching, varying round results, 2026 non-duplication assertion, `messages=False`, per-round cache isolation, Sprint-only point merging & mismatch rejection, fuzzy-match warning skipping (`unavailable_rounds`), zero-completed-rounds empty state, and real-cache 2026 integration check (all 6 pytest tests passing).
- **Unresolved / Flagged Items:**
  - String-based selectors (`get_session_overview`, `get_lap_telemetry`, `get_comparison`, `_extract_corners_and_rotation` fallback, and `KNOWN_CIRCUIT_MAP` `"barcelona" -> "Spanish Grand Prix"` vs 2026 R7 Barcelona / R14 Madrid) still pass circuit-name strings via `normalize_circuit_name` (reported only; untouched per scope).
  - `SeasonStats` in `backend/app/schemas/team_manager.py` gained one backward-compatible optional field `unavailable_rounds: List[int] = []` so skipped rounds are surfaced in the API response.

## Team Manager Season Dashboard — Extended Season Comparison
- **What Existed Before:** V1 `/team-manager/season-comparison` page (`"use client"`) backed by `GET /api/v1/team-manager/season-comparison` (`SeasonComparisonResponse`) and inline `_compute_season_stats` comparing 2 seasons via year toggle buttons, custom inline KPI cards (Avg Finish Position instead of Best Finish), a 2-line SVG chart without dash/marker differentiation, no grouped bar chart, no per-driver breakdown, and no `StatCard.tsx` shared component.
- **What Changed (Backend):**
  - Created `backend/app/services/season_summary.py` (`build_season_summary_from_events`, `compute_team_season_summary`, `compare_team_seasons`, `compute_legacy_season_stats`), moving aggregation out of the router and caching season summaries under `{season}:{team}:season_summary` (`12h` for completed past seasons, `15m` for current season). Concurrent comparison runs via `asyncio.gather(..., return_exceptions=True)` with per-season `unavailable_seasons` & `note` graceful degradation, plus `team_match_warning` when no driver rows match `fastf1_team_name`.
  - Added schemas `RoundPointsItem`, `DriverSeasonBreakdown`, `SeasonSummary`, `SeasonComparison` in `backend/app/schemas/team_manager.py`.
  - Added Team Manager-only endpoints in `backend/app/api/v1/endpoints/team_manager.py`:
    - `GET /api/v1/team-manager/seasons/summary?season=YYYY`
    - `GET /api/v1/team-manager/seasons/compare?seasons=2023,2024,2025`
    - Kept `GET /api/v1/team-manager/season-comparison` working as a thin wrapper (enforcing the same Team Manager-only guard).
    - Validated season queries strictly (`2023..current`, integer only, unique, max 4) returning FastAPI field-level `422` errors (`detail[0].loc = ["query", ...]`).
    - Enforced Team Manager role only via `_require_team_manager_seasons_access` on top of existing `teams:read` permission (Administrator and non-Team-Manager roles receive `403`, and `team_id` is scoped server-side).
  - Extended `backend/scripts/prewarm_cache.py` (`prewarm_phase_2_season_summaries` + default all-seasons loop) to warm schedules, results, and team season summaries across `2023..current`.
- **Definitions Used (Displayed On-Screen):**
  - **Win:** Race finishing position `1`.
  - **Podium:** Race finishing position `1–3`.
  - **Sprint:** Adds points only, never wins or podiums.
  - **DNF / DSQ:** Scores `0` Race points (`main_points = 0.0`, sprint points preserved if scored separately) and never counts as a finish/win/podium. Cumulative points accumulate per completed round; testing events excluded.
- **What Changed (Frontend):**
  - Extracted `frontend/components/ui/StatCard.tsx` supporting the sharp pit-wall layout (`variant="pitwall"`, default) and Admin overview style (`variant="admin"`), logging a dev console warning and rendering a neutral fallback icon if `icon` is omitted; updated `team-manager/page.tsx` and `admin/page.tsx` to use it.
  - Built reusable accessible SVG chart components: `frontend/components/charts/LineChart.tsx` (up to 4 series with distinct color + stroke dash + marker shape, direct end labels, legend, keyboard round navigation, live ARIA readout) and `frontend/components/charts/GroupedBarChart.tsx` (solid vs hatched bar patterns, value labels, keyboard focus).
  - Added `frontend/lib/formatters.ts` (`formatPoints`, `formatSignedDelta` preventing `"+-"` glitches) and updated `frontend/features/team-manager/api/teamManagerApi.ts`.
  - Built `/team-manager/seasons` (`page.tsx` Server Component + `SeasonsDashboardClient.tsx`) with dropdown-only multi-select (default current + previous season, max 4), 4 shared `StatCard`s (Total points, Wins, Podiums, Best finish with previous-season comparison), Points progression chart + table, Wins & podiums chart + table, Per-driver season breakdown table, loading skeletons, `EmptySectorHUD` empty state, partial-failure banner preserving selections, error state with retry, and Team Manager role enforcement denying Administrator/other roles.
  - Redirected `/team-manager/season-comparison` -> `/team-manager/seasons` and updated `frontend/components/team-manager/TeamManagerSidebar.tsx`.
- **Tests:**
  - Backend unit & integration tests: `backend/tests/test_season_results_loader.py` (6/6 passing) and `backend/tests/test_team_manager_seasons.py` (5/5 passing covering cumulative points, wins/podiums, sprint points-only, DNF/DSQ, mid-season driver swap, empty season, team-mismatch warning, `{season}:{team}:season_summary` cache + partial failure, 422 field errors, team scoping, and 403 for Administrator/Driver).
  - Frontend & Selenium POM tests: `tsc --noEmit` (0 errors) and `selenium_tests/test_16_team_manager_seasons.py` (4/4 passing covering cards/charts, two-series selection, no `"+-"`, Driver + Administrator denial, `EmptySectorHUD` empty state, `/season-comparison` redirect, and no regression across overview/roster/calendar/staff/admin).
- **Assumptions & Open Issues:**
  - `Admin` sidebar/workspace uses `WorkspaceRoleGuard` (unchanged globally to avoid breaking other modules), while `/team-manager/seasons` enforces Team Manager-only client denial in addition to backend `403`.
  - Unrelated screens noticed with non-pitwall styling or pre-existing patterns: `admin/page.tsx` (`rounded-xl` Admin cards — intentionally kept via `variant="admin"` to avoid regression in `test_14`); `backend/app/schemas/mechanic.py` emits Pydantic v1 `@validator` deprecation warnings during pytest.
  - FastF1 cold requests across multiple uncached rounds/seasons still respect upstream Jolpica/Ergast rate limits; pre-warming (`python -m scripts.prewarm_cache`) keeps runtime reads cached.

## Season Comparison Calendar Alignment & Per-Season Race Labels Fix
- **Bug:** The comparison table in `/team-manager/seasons` displayed a single shared `"Race (YYYY)"` column populated from the primary season only, and `LineChart` hover/focus readout displayed only the first series's `raceName` as a shared title. Because 21 of 24 rounds differ in event order between `2025` and `2026` (Rounds 4–24), `2025` points appeared under the wrong `2026` GP names.
- **Root Cause & Confirmation:** The backend `SeasonComparison` response already included per-season `race_name` values inside each `SeasonSummary.points_per_round`, but `RoundPointsItem` omitted `location` and `is_sprint`, and the frontend collapsed race labels onto the primary season. Points calculations were confirmed accurate (`2025 = 451.0` across 24 rounds, `2026 = 456.0` across 22 completed rounds).
- **Fix:**
  - Added `location: Optional[str] = None` and `is_sprint: bool = False` to `RoundPointsItem` (`backend/app/schemas/team_manager.py`, `backend/app/services/season_summary.py`, `frontend/features/team-manager/api/teamManagerApi.ts`) without changing points calculations.
  - Replaced the shared `"Race"` table column in `SeasonsDashboardClient.tsx` with per-season column groups (`Event` + `Pts (Cum.)`) showing each season's own `R{round} - {race_name}` and optional Sprint badge, and added an **"Align by: Round number | Grand Prix"** toggle (defaulting to `Round number` with a visible calendar-difference notice; `Grand Prix` mode normalizes venues via `normalizeGrandPrixKey` in `frontend/lib/formatters.ts` — keeping 2025 Barcelona separate from 2026 Madrid — and renders `—` where a season lacks an event).
  - Updated `LineChart.tsx` with an x-axis caption clarifying round-number alignment, fixed hover/focus readout to display every season's own race name, and stabilized readout height (`min-h-[54px]`) plus right label margin.
- **Tests Verified:**
  - `pytest tests/ -v` (`backend/tests/test_team_manager_seasons.py`, `test_season_results_loader.py`): **12 passed** (including `test_differing_calendars_preserve_per_season_race_names_locations_and_sprint`).
  - `tsc.cmd --noEmit`: **0 errors**.
  - `pytest selenium_tests/test_16_team_manager_seasons.py -v`: **5 passed** (including `test_calendar_alignment_round_vs_gp_and_per_season_tooltip`).

## Mechanic Interactive 2D Car Blueprint (Stage 1)
- **Step 0 Inventory & Architecture Choices (Option A):**
  - 20 canonical blueprint parts (`BLUEPRINT_PARTS`) organized across `aero`, `chassis`, `power_unit`, `drivetrain`, `suspension`, `brakes`, and `tyres`, shared 1:1 between backend (`backend/app/services/blueprint_registry.py`) and frontend (`frontend/features/mechanic/blueprintRegistry.ts`) so a Stage 2 3D renderer can reuse the same data contract and `part_key` mapping.
  - Seeded vehicle components (26 total across `RB20-01` and `RB20-02`) map cleanly without inventing synthetic DB rows: `ICE`, `Turbocharger (TC)`, and `MGU-H` roll up onto `power_unit`; `Energy Store (ES)` and `MGU-K` roll up onto `ers_store`; `Front & Rear Dampers / Suspension` maps to `suspension_front`; `Brake Discs & Calipers` maps to `brake_fl`; untracked parts (`halo`, `sidepods`, `suspension_rear`, `brake_fr/rl/rr`, `tyre_fl/fr/rl/rr`) report `status = "not_tracked"`.
- **Database Migration & Data Layer:**
  - Added nullable indexed `components.part_key` and nullable indexed `maintenances.component_id` FK (`ondelete="SET NULL"`) in `backend/app/models/component_maintenance.py` via idempotent Alembic migration `0015_blueprint_part_key.py` (`Total components: 26, unmapped: 0`).
  - Updated `backend/scripts/seed_mechanic_components.py` and component creation endpoints to assign `part_key` via `map_component_name_to_part_key`.
- **Backend Endpoint & Team Scoping:**
  - Added `GET /api/v1/mechanic/vehicles/{vehicle_id}/blueprint` (`backend/app/api/v1/endpoints/mechanic.py`), reusing `get_vehicle_health` roll-up logic and per-part worst-case severity roll-up (`critical > needs_attention > good > not_tracked`).
  - Hardened Mechanic vehicle/component/maintenance routes with `_verify_vehicle_team_access` (`404` missing vehicle, `403` cross-team access).
- **Frontend Blueprint & Accessibility:**
  - Built 100% original in-house open-wheel F1 wireframe SVG component `frontend/components/mechanic/F1BlueprintSVG.tsx` (Side & Top views, zero third-party images/logos/team liveries) with triple-encoded status signals (colour fill, SVG hatch/crosshatch/dash/solid pattern, and text tag `OK` / `ATTN` / `CRIT` / `N/T`).
  - Added tabbed `"2D Car Blueprint"` (default) and `"Component List"` UI in `frontend/app/(protected)/mechanic/vehicles/[id]/page.tsx` and `frontend/components/mechanic/VehicleBlueprintView.tsx`, with vehicle switcher, group & alert-only filters, fixed-slot side detail panel (zero layout shift), inline status mutation, extracted `ScheduleMaintenanceModal` pre-fill, keyboard focusability, hover/focus tooltip (`blueprint-tooltip`), and `aria-live` announcements (`blueprint-live-region`).
- **Known Gaps & Notices:**
  - `frontend/app/(protected)/mechanic/page.tsx` still renders inline stat cards instead of the shared `StatCard` component (left untouched as an unrelated screen).
- **Tests Verified:**
  - `backend/tests/test_mechanic_blueprint.py` + `test_team_manager_seasons.py` + `test_season_results_loader.py` (`pytest tests/ -v`): **15 passed**.
  - `tsc.cmd --noEmit`: **0 errors**.
  - `pytest selenium_tests/test_17_mechanic_blueprint.py -v`: **2 passed** (`test_hotspot_and_list_selection_filter_keyboard_critical_block_and_notification`, `test_unauthorized_roles_denied_and_existing_mechanic_screens_regression`).

## Mechanic 2D Blueprint Sheet Redraw (Single Aligned Orthographic Drawing)
- **Original Technical Artwork & Architecture:**
  - Authored 100% original open-wheel F1 technical linework (`frontend/components/mechanic/CarBlueprintArt.tsx`) separated from hotspot geometry (`frontend/components/mechanic/blueprintHotspots.ts`, keyed by registry hotspot ID) and composed inside one shared sheet (`viewBox="0 0 1000 680"`) in `frontend/components/mechanic/F1BlueprintSVG.tsx`.
  - Contains zero real team liveries, logos, sponsor marks, car numbers, or third-party assets.
  - Combines **Side Elevation (upper band)** and **Top Plan (lower band)** at 1:1 shared scale aligned along vertical X-datums (`RW TE 116`, `Rear Axle 228`, `Front Axle 724`, `Nose Tip 864`), removing the former far-side corner inset box since all four corners render directly in the Top Plan.
- **Drafting Detail, Status Overlays & Accessibility:**
  - Non-interactive `aria-hidden` art layer uses `vectorEffect="non-scaling-stroke"` light-grey/white line hierarchy (primary contours, secondary wing/louver/spoke detail, dashed internal cutaway subsystems).
  - Contoured hotspot outlines (`path` / `polygon` / `circle` / `rect`) render translucent dot/hatch/crosshatch status patterns + bold outlines (`not_tracked` keeps dashed outline and `fill="none"`), generous transparent hit envelopes (`>= 42` SVG units ensuring `>= 24px` rendered targets), non-overlapping exterior top/bottom callout rails connected via leader lines, and strict front-to-rear keyboard focus order.
  - Added optional `--bp-panel-bg` / `--bp-grid-line` CSS variables in `frontend/app/globals.css` (defaulting to current dark pit-wall surface tokens), `"Full sheet"` / `"Side view"` / `"Top view"` focus controls, `100% / 125% / 150%` responsive zoom + horizontal scroll, `"Show airflow arrows (illustrative)"` toggle (default OFF), and `?debug=hotspots` alignment overlay in `VehicleBlueprintView.tsx`.
- **Tests Verified:**
  - `pytest tests/ -v` (`backend/tests/test_mechanic_blueprint.py`, `test_season_results_loader.py`, `test_team_manager_seasons.py`): **16 passed** (added `test_hotspot_bounding_boxes_min_hit_area_alignment_and_label_clearances`).
  - `tsc.cmd --noEmit`: **0 errors**.
  - `pytest selenium_tests/test_17_mechanic_blueprint.py -v`: **2 passed** (`test_hotspot_and_list_selection_filter_keyboard_critical_block_and_notification`, `test_unauthorized_roles_denied_and_existing_mechanic_screens_regression`).

## Mechanic Extras — Phase A: Spare Parts Inventory
- **Tables & Migration (`backend/alembic/versions/0016_mechanic_spare_parts.py`):**
  - Added `spare_parts` (`spare_part_id`, `team_id`, `name`, nullable `part_number` with case-insensitive partial unique index per team, `part_key`, `quantity >= 0`, `low_stock_threshold >= 0`, `supplier`, `notes`, `active`, timestamps), `stock_movements` (`movement_id`, `spare_part_id`, signed non-zero `delta`, `reason`: `received | used_in_maintenance | adjustment | correction`, `note`, nullable `maintenance_id`, `user_id`, `created_at`), and `maintenance_part_usages` (`usage_id`, `maintenance_id`, `spare_part_id`, `quantity_planned >= 1`).
  - Seeded `spare_parts:manage` permission (`module = 'spare_parts'`) exclusively on the `Mechanic` role (visible in Admin Role Matrix; `Administrator` and all other roles receive `403`).
- **Service Layer & Concurrency Rules (`backend/app/services/spare_parts_service.py`):**
  - Enforced `require_mechanic_only_permission("spare_parts:manage")` + server-side `team_id` scoping (`404` missing, `403` cross-team / non-Mechanic).
  - All stock mutations execute via `apply_stock_movement()` using atomic conditional SQL `UPDATE spare_parts SET quantity = quantity + delta WHERE ... AND (quantity + delta) >= 0` + `StockMovement` insert inside the same transaction (blocking negative stock and concurrent overselling). Multi-part deductions sort `spare_part_id` ascending to prevent lock deadlocks.
  - Low-stock definition: `quantity <= low_stock_threshold` (`is_low_stock`).
  - **Stock deduction on completion:** Planned parts are selected when scheduling (showing a non-blocking low-stock/shortfall warning) and deducted atomically when maintenance transitions to `completed`. Insufficient stock blocks completion with HTTP `409` (`INSUFFICIENT_STOCK`) listing short parts, with an explicit audited override (`override_without_parts=True` + required `override_reason`, logged as `maintenance_completed_without_parts`).
  - Enforced mirrored rules on `MaintenanceCreate`: trimmed `description` (1–500 chars, no control chars), past dates rejected unless `log_as_completed=True`.
- **Endpoints (`backend/app/api/v1/endpoints/mechanic.py`):**
  - `GET/POST /api/v1/mechanic/spare-parts`, `PATCH /api/v1/mechanic/spare-parts/{id}`, `POST /archive`, `POST /restore`, `POST /receive`, `POST /adjust`, `GET /movements`; updated `GET /dashboard` (`low_stock_parts_count`) and maintenance endpoints (`planned_parts`).
- **Shared Validation, Form Fields & Frontend UI:**
  - Created `frontend/lib/validation.ts`, `frontend/components/forms/FormFields.tsx` (accessible RHF + Zod field primitives with ARIA errors), and `frontend/features/mechanic/schemas/mechanicSchemas.ts`.
  - Built `/mechanic/spare-parts` (`frontend/app/(protected)/mechanic/spare-parts/page.tsx`) with search, `part_key` filter, low-stock filter, archive/restore, stock progress bar + `Low stock` text tag, movement history drawer, and `<ForbiddenAccessCard />` denial for non-Mechanic roles; added shared `<StatCard />` Low-stock KPI on `/mechanic` dashboard, sidebar link in `MechanicSidebar.tsx`, planned-parts warning on `ScheduleMaintenanceModal.tsx`, and shortage override dialog on `mechanic/maintenance/page.tsx`.
- **Open Items / Assumptions Kept Explicit:**
  - Stock deducts upon completion (`completed`), not scheduling; overrides require explicit justification and write an audit entry.
  - Pre-existing inline health cards on `mechanic/page.tsx` remain untouched (only the new Low-stock card uses shared `StatCard`).
- **Tests Verified (Phase A):**
  - `pytest tests/ -v` (includes `tests/test_mechanic_spare_parts.py`): **21 passed**.
  - `tsc.cmd --noEmit`: **0 errors**.
  - `pytest selenium_tests/test_17_mechanic_blueprint.py selenium_tests/test_18_mechanic_spare_parts.py -v`: **4 passed**.

## Mechanic Extras — Phase B: Maintenance Templates & Checklists
- **Tables & Migration (`backend/alembic/versions/0017_mechanic_templates_checklists.py`):**
  - Added `maintenance_templates` (`template_id`, `team_id`, `name` 3–60 chars case-insensitively unique per team, `description` <=300, nullable `part_key`, nullable `estimated_minutes` 1–10080, `active`, timestamps), `maintenance_template_steps` (1–30 ordered steps per template, 3–200 chars, case-insensitively unique per template), `maintenance_template_parts` (default planned spare parts), and `maintenance_checklist_items` (`checklist_item_id`, `maintenance_id`, `position`, `text`, `done`, `done_by_user_id`, `done_at`), plus nullable `maintenances.source_template_id` and `maintenances.source_template_name`.
  - Seeded `maintenance_templates:manage` (`module = 'maintenance_templates'`) exclusively onto the `Mechanic` role (`Administrator` and all other roles receive `403`). Idempotent Alembic migration verified twice against PostgreSQL and SQLite.
- **Service Layer & Checklist Snapshot Rules (`backend/app/services/maintenance_templates_service.py`):**
  - Implemented template CRUD, `duplicate` (`(Copy)` / `(Copy N)` naming), `archive`/`restore` (soft archive, no hard-deletes), `copy_checklist_to_maintenance` (snapshot copied when scheduling so subsequent template edits leave existing work orders unaffected), `toggle_checklist_item` (records `done_by_user_id`, `done_by_name`, `done_at` + writes `AuditLog`; rejected with `400` once maintenance is `completed`), and `validate_checklist_before_completion` (returns `409 UNTICKED_CHECKLIST` unless `complete_with_unticked_checklist=True` with required `unticked_checklist_note`, logged as `maintenance_completed_with_unticked_checklist`).
- **Endpoints & Blueprint Integration (`backend/app/api/v1/endpoints/mechanic.py`):**
  - Added `GET/POST /api/v1/mechanic/templates`, `PATCH /api/v1/mechanic/templates/{template_id}`, `POST /duplicate`, `POST /archive`, `POST /restore`, `GET /api/v1/mechanic/maintenance/{maintenance_id}`, and `PATCH /api/v1/mechanic/maintenance/{maintenance_id}/checklist/{checklist_item_id}`.
  - Updated `GET /api/v1/mechanic/vehicles/{vehicle_id}/blueprint` so each part includes `matching_templates` (active templates for that `part_key`) and `matching_spare_parts` (active spare parts with stock/low-stock indicators).
- **Frontend UI & Validation (`frontend/`):**
  - Extended `frontend/lib/validation.ts` (`untickedCount`/`untickedItems` parsing), `frontend/features/mechanic/schemas/mechanicSchemas.ts` (`maintenanceTemplateSchema`), `frontend/features/mechanic/api/mechanicApi.ts`, and `frontend/components/mechanic/MechanicSidebar.tsx`.
  - Created `/mechanic/templates` (`frontend/app/(protected)/mechanic/templates/page.tsx`) with search, `part_key` filter, `Show archived` toggle, reorderable step builder (Up/Down/Add/Remove), default spare parts picker, Duplicate/Archive/Restore actions, `<EmptySectorHUD />`, `<StatCard />`, and `<ForbiddenAccessCard />`.
  - Updated `frontend/components/mechanic/ScheduleMaintenanceModal.tsx` (optional template selector pre-filling ordered checklist steps & default parts cleanly editable before submit), `frontend/app/(protected)/mechanic/maintenance/page.tsx` (`ChecklistDrawerModal` live progress & step attribution, template badge + progress in table, `complete-unticked-checklist-panel` confirmation flow alongside spare-part shortage override), and `frontend/components/mechanic/VehicleBlueprintView.tsx` (`matching_spare_parts` stock tags & `matching_templates` `"Schedule with template"` shortcut).
- **Tests Verified (Phase B):**
  - `pytest tests/ -v` (includes `tests/test_mechanic_templates.py`): **25 passed**.
  - `tsc.cmd --noEmit`: **0 errors**.
  - `pytest selenium_tests/test_17_mechanic_blueprint.py selenium_tests/test_18_mechanic_spare_parts.py selenium_tests/test_19_mechanic_templates.py -v`: **6 passed**.

## Mechanic Extras — Phase C: Maintenance Calendar
- **Service Layer & Endpoints (`backend/app/services/maintenance_calendar_service.py`, `backend/app/api/v1/endpoints/mechanic.py`, `backend/app/schemas/mechanic.py`):**
  - Added `GET /api/v1/mechanic/calendar` with `start`, `end` (validated <= 366 days, `end >= start`), `vehicle_id` (`_verify_vehicle_team_access` -> `404` / `403`), `status` (`scheduled | in_progress | completed | overdue | all`), and `part_key` filters. Computes server-side `is_overdue`, `has_short_parts`, KPI summary counts (`scheduled_count`, `in_progress_count`, `completed_count`, `overdue_count`, `short_parts_count`), and matching `Race` calendar markers within range.
  - Added `PATCH /api/v1/mechanic/maintenance/{maintenance_id}/reschedule` (`MaintenanceRescheduleRequest`) rejecting past dates (`422`) and `completed` records (`400`), enforcing team scoping (`403` / `404`), updating `maintenance_date` and optional trimmed `description`, and logging `AuditLog(action="maintenance_rescheduled")`.
  - Both endpoints strictly enforce `require_mechanic_only_permission` (`Administrator` and non-Mechanic roles receive `403`).
- **Frontend UI & Integration (`frontend/`):**
  - Added `Calendar` navigation item (`/mechanic/calendar`, `CalendarDays`) to `frontend/components/mechanic/MechanicSidebar.tsx`, extended `frontend/features/mechanic/schemas/mechanicSchemas.ts` (`rescheduleMaintenanceSchema`) and `frontend/features/mechanic/api/mechanicApi.ts` (`useMechanicCalendar`, `useRescheduleMaintenance`, plus `["maintenance-calendar"]` query invalidation across scheduling, status updates, and checklist toggles).
  - Created `/mechanic/calendar` (`frontend/app/(protected)/mechanic/calendar/page.tsx`) with month navigation (`Prev`, `Today`, `Next`), `Month` 7-column grid + `Agenda` list toggle, 4 shared `<StatCard />` KPIs (`Scheduled`, `In progress`, `Completed`, `Overdue work orders`), vehicle/status/subsystem filters, `<EmptySectorHUD />` empty state, quick `+` date scheduling pre-filling `<ScheduleMaintenanceModal />`, non-colour status badges (`SCH`, `WIP`, `DONE`, `OVERDUE`, `[SHORT]`), `CalendarEventModal` for inspecting & rescheduling open work orders, and `<ForbiddenAccessCard />` denial for non-Mechanic roles.
- **Tests Verified (Phase C):**
  - `pytest tests/ -v` (includes `tests/test_mechanic_calendar.py`): **27 passed**.
  - `tsc.cmd --noEmit`: **0 errors**.
  - `pytest selenium_tests/test_17_mechanic_blueprint.py selenium_tests/test_18_mechanic_spare_parts.py selenium_tests/test_19_mechanic_templates.py selenium_tests/test_20_mechanic_calendar.py -v`: **8 passed**.

## Date & Timezone Consistency Hardening (Calendar Month-Boundary + Step 3 Fixes + Step 4 Multi-TZ Suite)
- **Root Bug Fixed Initially (`33a1a0a040d777c9cf96be8ca76ba70b90f1d297`):**
  - `toLocalCalendarRangeForMonth` in `frontend/app/(protected)/mechanic/calendar/page.tsx` now sends explicit local grid boundary timestamps as ISO UTC strings (`gridStart.toISOString()` / `gridEnd.toISOString()`) instead of bare `YYYY-MM-DD` strings, which `parse_calendar_range` had interpreted as UTC midnight and clipped late-evening / cross-month-boundary local entries in non-UTC timezones such as IST (`UTC+05:30`).
- **Step 3 Audit Summary:**
  - Audited frontend and backend date construction, filtering, comparison, CSV/PDF export, telemetry schedules, tenure dates, retention pruning, and race markers. Key real bugs identified beyond the calendar grid: audit-log `"Export Today"` / Single Day / Range sending date-only bounds (plus CSV timestamps lacking `Z` and filenames using UTC date); `team_since` client validation using `new Date("YYYY-MM-DD")` (UTC midnight parsed inconsistently against local) and missing server-side future checks; maintenance `datetime-local` default computed via `.toISOString().slice(0, 16)` (UTC clock instead of local); calendar race markers emitting date-only strings; FastF1 naive `"YYYY-MM-DD HH:MM:SS"` event dates compared unevenly across telemetry/race/strategy endpoints; PDF lap-note timestamps lacking explicit `UTC` suffix.
  - Shared convention adopted: store instants as timezone-aware UTC datetimes and have clients send explicit browser-local day boundaries as UTC ISO strings (`localDayBoundsISO`); keep non-instant calendar dates (like `team_since`) as plain `YYYY-MM-DD` strings parsed and compared without timezone shifting.
- **Shared Frontend Date Helpers (`991683d9cef79e7a273007276e041c7c93cd9b9f`):**
  - Added `frontend/lib/dates.ts` (`localDayBoundsISO`, `parsePlainDate`, `todayLocalDateString`, `formatLocalDatetimeInput`) and `frontend/lib/dates.test.mjs`, verified under `TZ=Asia/Kolkata`, `TZ=America/Los_Angeles`, and `TZ=Pacific/Auckland` (`3 passed, 0 failed` in each TZ via `node --test`).
- **Fixes Applied & Pushed (One Commit Per Group):**
  1. **Audit Logs (`e091478132258abad227605c6d3d3ade4a80e42c`):** Updated `frontend/app/(protected)/admin/audit-logs/page.tsx` ("Export Today", Single Day, and Range) and `frontend/features/admin/api/adminApi.ts` to send `localDayBoundsISO` bounds and download filenames using `todayLocalDateString()`; updated `backend/app/api/v1/endpoints/audit_logs.py` to document its date-only UTC fallback and format exported CSV timestamps as ISO-8601 with explicit `Z` (`_format_utc_iso_z`). Added `backend/tests/test_audit_logs_tz.py`.
  2. **Tenure `team_since` (`450fa810d751525176af508f3c3d2e7382e605c1`):** Updated `frontend/app/(protected)/team-manager/staff/page.tsx` and `frontend/app/(protected)/team-manager/roster/page.tsx` (`parsePlainDate` + plain `<= todayLocalDateString()`, removing 4 pre-existing `any` lint errors via `extractApiError`). Added server-side `_validate_team_since_not_future` to `DriverUpdateSchema` and `StaffUpdateSchema` in `backend/app/schemas/team_manager.py` comparing against `datetime.now(timezone.utc).date() + timedelta(days=1)` — a documented **1-day server tolerance** so users in positive-offset timezones up to `UTC+14` are not falsely rejected when entering their local "today", while `UTC + 2 days` and beyond fail with standard field-level `422` validation errors. Added `backend/tests/test_tenure_dates.py`.
  3. **Maintenance Default Datetime (`a8d1d592cbc0004f7bc24a8cd0abd312213469dd`):** Replaced `.toISOString().slice(0, 16)` in `frontend/components/mechanic/ScheduleMaintenanceModal.tsx` and `frontend/app/(protected)/mechanic/calendar/page.tsx` with `formatLocalDatetimeInput`.
  4. **Calendar Race Markers (`deb8a4a2f0792869c651c4d5eee5e787d0a73cd7`):** Updated `backend/app/services/maintenance_calendar_service.py` and `backend/app/schemas/mechanic.py` to emit full UTC ISO timestamps (`...Z`) for `CalendarRaceMarker.event_date`, and updated `frontend/app/(protected)/mechanic/calendar/page.tsx` (`racesByDay`) to bucket markers by local calendar day key. Extended `backend/tests/test_mechanic_calendar.py`.
  5. **FastF1 Event-Date Normalization (`5cd149da7f9cc96bd6b380d96e7006c6ec952e65`):** Added `parse_event_datetime_utc` in `backend/app/services/telemetry_provider.py` (explicitly documenting that tz-naive `EventDate` fallbacks mean UTC midnight `00:00:00Z`) and normalized `get_event_schedule` and `get_season_calendar_events` outputs to ISO-8601 `...Z`; normalized `ev_dt` comparisons to UTC in `backend/app/api/v1/endpoints/race_engineer.py` and `backend/app/api/v1/endpoints/strategy_engineer.py`. Added `backend/tests/test_event_date_normalization.py`. Checked real cached 2025 (24 rounds) & 2026 (23 rounds) schedules: **0 rounds changed completed/upcoming classification** (only serialized `event_date` format changed from `YYYY-MM-DD HH:MM:SS` to `YYYY-MM-DDTHH:MM:SSZ`).
  6. **PDF Lap-Note Timestamps (`ed81ce257b3aae1e52d3e86cd63818ad620abe33`):** Added `format_note_timestamp_utc` in `backend/app/services/telemetry_export.py` so PDF lap-note timestamps normalize to UTC and carry an explicit `UTC` suffix (`Dec 04, 19:00 UTC`). Added `backend/tests/test_telemetry_export_utc.py`.
- **Intentionally Unchanged (Per Scope):** Season default year, maintenance `"not in the past"` validation (`> now UTC`), overdue status computation, Admin `/races`, and retention pruning logic.
- **Step 4 Multi-Timezone Selenium Suite (Local Only, Git-Ignored):**
  - Added `selenium_tests/test_21_multi_timezone_dates.py` (local-only under git-ignored `selenium_tests/`) using Chrome DevTools `Emulation.setTimezoneOverride` for `America/Los_Angeles`, `Pacific/Auckland`, and `Asia/Kolkata` covering:
    - Mechanic calendar rendering of events at local `23:30` last day of month, `00:30` first day of next month, and an explicit UTC-day-crossing mid-month time in the correct rendered day cells and active month grids.
    - Admin audit-log `"Export Today"` query bounds (`localDayBoundsISO`) and local-dated CSV filename (`ridss_audit_logs_<localToday>.csv`) with `Z` timestamps.
    - Team Manager staff tenure allowing today's browser-local date without false `"in the future"` rejection.
- **Assumptions Flagged:**
  - User-facing day boundaries (`"Export Today"`, calendar cells, default inputs, `team_since`) mean the logged-in user's browser timezone; downloaded/exported system artifacts (`CSV` audit timestamps, PDF lap notes) carry explicit `Z` / `UTC` labels.
  - Because `team_since` is stored as a timezone-less SQL `DATE` and the API accepts anonymous timezone-less `YYYY-MM-DD` strings, the server allows up to `UTC + 1 day` (`UTC+14`) so positive-offset clients are never falsely blocked; `UTC - 12` to `UTC + 14` client-side checks still strictly enforce `<= todayLocalDateString()`.
  - Chromium/Windows ICU resolves CDP `Emulation.setTimezoneOverride("Asia/Kolkata")` to canonical alias `"Asia/Calcutta"` (`UTC+05:30`); the test helper accepts this canonical alias.
- **Final Verification Counts:**
  - `pytest tests/ -v` (backend): **33 passed** (up from 27 baseline).
  - `node --test lib/dates.test.mjs` across `Asia/Kolkata`, `America/Los_Angeles`, `Pacific/Auckland`: **3 passed, 0 failed** per timezone.
  - `tsc.cmd --noEmit`: **0 errors**.
  - `npm.cmd run lint`: **75 errors / 127 warnings** (reduced from baseline 79 / 127).
  - `pytest selenium_tests/ -v`: **77 passed, 1 pre-existing fail** (`test_13_single_team_reconciliation_and_team_profile.py::TestSingleTeamReconciliationAndProfile::test_team_profile_navigation_and_ui_layout` failing on `LoginLoadingScreen` click intercept; all 68 baseline passing tests + all 9 new tests in `test_21_multi_timezone_dates.py` pass).
