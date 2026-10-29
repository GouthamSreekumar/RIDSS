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
