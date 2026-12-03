"use client";

import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Filter,
  HelpCircle,
  Package,
  Plus,
  RefreshCw,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  F1BlueprintSVG,
  type BlueprintViewMode,
} from "@/components/mechanic/F1BlueprintSVG";
import { ScheduleMaintenanceModal } from "@/components/mechanic/ScheduleMaintenanceModal";
import { EmptySectorHUD } from "@/components/ui/EmptySectorHUD";
import {
  useMechanicVehicles,
  useUpdateComponentStatus,
  useVehicleBlueprint,
  type BlueprintPart,
  type BlueprintPartStatus,
} from "@/features/mechanic/api/mechanicApi";
import {
  BLUEPRINT_GROUP_LABELS,
  type BlueprintGroup,
} from "@/features/mechanic/blueprintRegistry";

const COMPONENT_STATUS_OPTIONS = [
  { value: "good", label: "Good" },
  { value: "needs_attention", label: "Needs Attention" },
  { value: "worn", label: "Worn" },
  { value: "critical", label: "Critical" },
  { value: "replaced", label: "Replaced" },
  { value: "new", label: "New" },
];

function StatusBadge({ status }: { status: BlueprintPartStatus }) {
  if (status === "critical") {
    return (
      <span className="inline-flex items-center gap-1 border-2 border-red-500 bg-red-950/60 px-2 py-0.5 text-[10px] font-mono font-bold text-red-300">
        <ShieldAlert size={11} aria-hidden="true" />
        <span>CRIT · Critical</span>
      </span>
    );
  }
  if (status === "needs_attention") {
    return (
      <span className="inline-flex items-center gap-1 border border-dashed border-amber bg-amber/15 px-2 py-0.5 text-[10px] font-mono font-bold text-amber">
        <AlertTriangle size={11} aria-hidden="true" />
        <span>ATTN · Attention</span>
      </span>
    );
  }
  if (status === "good") {
    return (
      <span className="inline-flex items-center gap-1 border border-emerald-500/60 bg-emerald-950/40 px-2 py-0.5 text-[10px] font-mono font-bold text-emerald-300">
        <CheckCircle2 size={11} aria-hidden="true" />
        <span>OK · Good</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 border border-dotted border-slate-600 bg-slate-900 px-2 py-0.5 text-[10px] font-mono text-slate-400">
      <HelpCircle size={11} aria-hidden="true" />
      <span>N/T · Not tracked</span>
    </span>
  );
}

interface VehicleBlueprintViewProps {
  vehicleId: string;
  onRequestAddComponent: (defaultName?: string, defaultPartKey?: string) => void;
}

export function VehicleBlueprintView({
  vehicleId,
  onRequestAddComponent,
}: VehicleBlueprintViewProps) {
  const router = useRouter();
  const { data: vehicles = [] } = useMechanicVehicles();
  const {
    data: blueprint,
    isLoading,
    isError,
    error,
    refetch,
  } = useVehicleBlueprint(vehicleId);
  const updateMutation = useUpdateComponentStatus();

  const [viewMode, setViewMode] = useState<BlueprintViewMode>("all");
  const [zoomPercent, setZoomPercent] = useState<100 | 125 | 150>(100);
  const [showAirflow, setShowAirflow] = useState(false);
  const [showAllLabels, setShowAllLabels] = useState(false);
  const [debugHotspots, setDebugHotspots] = useState(false);
  const [groupFilter, setGroupFilter] = useState<string>("all");
  const [onlyAlerts, setOnlyAlerts] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      setDebugHotspots(params.get("debug") === "hotspots");
    }
  }, []);
  const [selectedPartKey, setSelectedPartKey] = useState<string | null>(null);
  const [hoveredPart, setHoveredPart] = useState<BlueprintPart | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<{
    componentId: string;
    msg: string;
    type: "success" | "error";
  } | null>(null);
  const [scheduleTarget, setScheduleTarget] = useState<{
    vehicleId: string;
    componentId?: string;
    description: string;
    templateId?: string;
  } | null>(null);

  const parts = blueprint?.parts ?? [];

  const filteredParts = useMemo(() => {
    return parts.filter((p) => {
      if (groupFilter !== "all" && p.group !== groupFilter) return false;
      if (onlyAlerts && p.status !== "needs_attention" && p.status !== "critical") {
        return false;
      }
      return true;
    });
  }, [parts, groupFilter, onlyAlerts]);

  const highlightedKeys = useMemo(() => {
    return new Set(filteredParts.map((p) => p.part_key));
  }, [filteredParts]);

  const selectedPart = useMemo(() => {
    if (!selectedPartKey) return null;
    return parts.find((p) => p.part_key === selectedPartKey) ?? null;
  }, [parts, selectedPartKey]);

  const totalTrackedComponents = useMemo(() => {
    const mappedCount = parts.reduce((acc, p) => acc + p.components.length, 0);
    return mappedCount + (blueprint?.unmapped_components.length ?? 0);
  }, [parts, blueprint?.unmapped_components]);

  const handleStatusUpdate = (componentId: string, newStatus: string) => {
    setStatusFeedback(null);
    updateMutation.mutate(
      { componentId, status: newStatus },
      {
        onSuccess: () => {
          setStatusFeedback({
            componentId,
            msg: `Updated to ${newStatus.replace("_", " ").toUpperCase()}`,
            type: "success",
          });
        },
        onError: (err: any) => {
          setStatusFeedback({
            componentId,
            msg: err?.response?.data?.detail ?? "Status update failed.",
            type: "error",
          });
        },
      }
    );
  };

  if (isLoading) {
    return (
      <div data-testid="blueprint-loading" className="space-y-4" aria-busy="true">
        <div className="h-14 border border-slate-800 bg-slate-surface animate-pulse" />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <div className="xl:col-span-2 h-80 border border-slate-800 bg-slate-surface animate-pulse" />
          <div className="h-80 border border-slate-800 bg-slate-surface animate-pulse" />
        </div>
      </div>
    );
  }

  if (isError || !blueprint) {
    return (
      <div
        role="alert"
        data-testid="blueprint-error"
        className="border border-red-500/40 bg-red-950/20 p-5 border-l-2 border-l-red-500 font-mono text-xs text-red-300 space-y-3"
      >
        <div className="flex items-center gap-2 font-bold text-red-400">
          <AlertCircle size={16} aria-hidden="true" />
          <span>Unable to load vehicle 2D blueprint</span>
        </div>
        <p className="text-slate-300">
          {(error as any)?.response?.data?.detail ?? "Failed to retrieve blueprint telemetry for this chassis."}
        </p>
        <button
          type="button"
          onClick={() => refetch()}
          className="inline-flex items-center gap-1.5 border border-red-500/50 bg-red-950/50 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-900/50"
        >
          <RefreshCw size={13} aria-hidden="true" /> Retry
        </button>
      </div>
    );
  }

  if (totalTrackedComponents === 0) {
    return (
      <div data-testid="blueprint-empty" className="border border-slate-800 bg-slate-surface">
        <EmptySectorHUD
          title="No components tracked on this vehicle"
          description="Register components for this chassis to light up the interactive 2D blueprint hotspots."
          sectorTag="BLUEPRINT EMPTY"
          actionButton={
            <button
              type="button"
              onClick={() => onRequestAddComponent()}
              className="border border-ferrari-red bg-ferrari-red px-4 py-2 text-xs font-mono font-semibold text-white hover:bg-ferrari-red/90"
            >
              Add first component
            </button>
          }
        />
      </div>
    );
  }

  const tooltipPart = hoveredPart ?? selectedPart;

  return (
    <div data-testid="vehicle-blueprint-view" className="space-y-4">
      {/* Live region announcing keyboard / pointer selection for screen readers */}
      <div
        aria-live="polite"
        data-testid="blueprint-live-region"
        className="sr-only"
      >
        {selectedPart
          ? `Selected ${selectedPart.display_name}. Status: ${selectedPart.status.replace("_", " ")}.${
              selectedPart.is_blocking_assignment ? " Blocks driver assignment." : ""
            }`
          : "No subsystem selected."}
      </div>

      {/* ── Controls Toolbar ── */}
      <div className="border border-slate-800 bg-slate-surface p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          {/* Vehicle Selector */}
          <div className="flex items-center gap-2">
            <label htmlFor="blueprint-vehicle-select" className="text-xs font-mono text-slate-400">
              Vehicle
            </label>
            <select
              id="blueprint-vehicle-select"
              data-testid="blueprint-vehicle-select"
              value={vehicleId}
              onChange={(e) => router.push(`/mechanic/vehicles/${e.target.value}`)}
              className="border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus-visible:outline-2 focus-visible:outline-ferrari-red"
            >
              {vehicles.length > 0 ? (
                vehicles.map((v) => (
                  <option key={v.vehicle_id} value={v.vehicle_id}>
                    {v.chassis} ({v.health_status.replace("_", " ").toUpperCase()})
                  </option>
                ))
              ) : (
                <option value={blueprint.vehicle_id}>{blueprint.chassis}</option>
              )}
            </select>
          </div>

          {/* Sheet Elevation Focus Switch */}
          <div
            role="group"
            aria-label="Blueprint sheet elevation focus"
            className="inline-flex border border-slate-700 bg-slate-950 p-0.5 text-xs font-mono"
          >
            <button
              type="button"
              data-testid="blueprint-view-all"
              aria-pressed={viewMode === "all"}
              onClick={() => setViewMode("all")}
              className={`px-2.5 py-1 transition-colors focus-visible:outline-2 focus-visible:outline-ferrari-red ${
                viewMode === "all"
                  ? "bg-ferrari-red text-white font-semibold"
                  : "text-slate-300 hover:bg-slate-800"
              }`}
            >
              Full sheet
            </button>
            <button
              type="button"
              data-testid="blueprint-view-side"
              aria-pressed={viewMode === "side"}
              onClick={() => setViewMode("side")}
              className={`px-2.5 py-1 transition-colors focus-visible:outline-2 focus-visible:outline-ferrari-red ${
                viewMode === "side"
                  ? "bg-ferrari-red text-white font-semibold"
                  : "text-slate-300 hover:bg-slate-800"
              }`}
            >
              Side view
            </button>
            <button
              type="button"
              data-testid="blueprint-view-top"
              aria-pressed={viewMode === "top"}
              onClick={() => setViewMode("top")}
              className={`px-2.5 py-1 transition-colors focus-visible:outline-2 focus-visible:outline-ferrari-red ${
                viewMode === "top"
                  ? "bg-ferrari-red text-white font-semibold"
                  : "text-slate-300 hover:bg-slate-800"
              }`}
            >
              Top view
            </button>
          </div>

          {/* Responsive Sheet Zoom */}
          <div
            role="group"
            aria-label="Blueprint zoom control"
            className="inline-flex border border-slate-700 bg-slate-950 p-0.5 text-[11px] font-mono"
          >
            {([100, 125, 150] as const).map((pct) => (
              <button
                key={pct}
                type="button"
                data-testid={`blueprint-zoom-${pct}`}
                aria-pressed={zoomPercent === pct}
                onClick={() => setZoomPercent(pct)}
                className={`px-2 py-1 transition-colors focus-visible:outline-2 focus-visible:outline-ferrari-red ${
                  zoomPercent === pct
                    ? "bg-slate-800 text-slate-100 font-semibold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {pct}%
              </button>
            ))}
          </div>

          {/* Group Filter */}
          <div className="flex items-center gap-2">
            <Filter size={13} className="text-slate-400" aria-hidden="true" />
            <label htmlFor="blueprint-group-filter" className="text-xs font-mono text-slate-400">
              Group
            </label>
            <select
              id="blueprint-group-filter"
              data-testid="blueprint-group-filter"
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className="border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus-visible:outline-2 focus-visible:outline-ferrari-red"
            >
              <option value="all">All groups ({parts.length})</option>
              {(Object.keys(BLUEPRINT_GROUP_LABELS) as BlueprintGroup[]).map((grp) => (
                <option key={grp} value={grp}>
                  {BLUEPRINT_GROUP_LABELS[grp]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Alert & Illustrative Airflow Toggles */}
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-2 text-xs font-mono text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              data-testid="blueprint-filter-alerts"
              checked={onlyAlerts}
              onChange={(e) => setOnlyAlerts(e.target.checked)}
              className="h-3.5 w-3.5 accent-ferrari-red"
            />
            <span>Show only Needs Attention &amp; Critical</span>
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-mono text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              data-testid="blueprint-labels-toggle"
              checked={showAllLabels}
              onChange={(e) => setShowAllLabels(e.target.checked)}
              className="h-3.5 w-3.5 accent-ferrari-red"
            />
            <span>Show all part labels</span>
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-mono text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              data-testid="blueprint-airflow-toggle"
              checked={showAirflow}
              onChange={(e) => setShowAirflow(e.target.checked)}
              className="h-3.5 w-3.5 accent-cyan-500"
            />
            <span>Show airflow arrows (illustrative)</span>
          </label>
          {debugHotspots && (
            <span className="border border-fuchsia-500/60 bg-fuchsia-950/40 px-2 py-0.5 text-[10px] font-mono font-bold text-fuchsia-300">
              DEBUG: HOTSPOTS
            </span>
          )}
        </div>
      </div>

      {/* ── Legend ── */}
      <div
        data-testid="blueprint-legend"
        aria-label="Blueprint status legend"
        className="border border-slate-800 bg-slate-surface px-4 py-2.5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-mono"
      >
        <span className="text-slate-400 font-semibold">Legend:</span>
        <span className="inline-flex items-center gap-1.5 text-emerald-300">
          <span className="inline-block h-3 w-4 border border-emerald-500 bg-emerald-500/20" aria-hidden="true" />
          OK · Solid green (Good)
        </span>
        <span className="inline-flex items-center gap-1.5 text-amber">
          <span className="inline-block h-3 w-4 border border-dashed border-amber bg-amber/20" aria-hidden="true" />
          ATTN · Dashed hatch amber (Needs Attention)
        </span>
        <span className="inline-flex items-center gap-1.5 text-red-300">
          <span className="inline-block h-3 w-4 border-2 border-red-500 bg-red-500/25" aria-hidden="true" />
          CRIT · Double crosshatch red (Critical — Blocks Assignment)
        </span>
        <span className="inline-flex items-center gap-1.5 text-slate-400">
          <span className="inline-block h-3 w-4 border border-dashed border-slate-500 bg-transparent" aria-hidden="true" />
          N/T · Dashed outline, no fill (Not tracked)
        </span>
      </div>

      {/* ── Main Split Grid (SVG + Synced List + Reserved Detail Column) ── */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3 items-start">
        {/* Left 2 Columns: Interactive SVG + Tooltip + Synced Parts List */}
        <div className="xl:col-span-2 space-y-4">
          <div className="border border-slate-800 bg-slate-surface p-3 space-y-2">
            <div className="w-full overflow-x-auto">
              <div style={{ width: `${zoomPercent}%`, minWidth: "100%" }}>
                <F1BlueprintSVG
                  focusMode={viewMode}
                  parts={parts}
                  selectedPartKey={selectedPartKey}
                  hoveredPartKey={hoveredPart?.part_key ?? null}
                  highlightedPartKeys={highlightedKeys}
                  showAirflow={showAirflow}
                  showAllLabels={showAllLabels}
                  debugHotspots={debugHotspots}
                  onSelectPart={(k) => setSelectedPartKey(k)}
                  onHoverPart={setHoveredPart}
                />
              </div>
            </div>

            {/* Tooltip / Hover & Focus Readout */}
            <div
              data-testid="blueprint-tooltip"
              className="min-h-[38px] border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-xs flex flex-wrap items-center justify-between gap-2"
            >
              {tooltipPart ? (
                <>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-semibold text-slate-100">{tooltipPart.display_name}</span>
                    <StatusBadge status={tooltipPart.status} />
                    {tooltipPart.is_blocking_assignment && (
                      <span className="text-[10px] font-bold text-red-400 border border-red-500/40 bg-red-950/40 px-1.5 py-0.5">
                        BLOCKS DRIVER ASSIGNMENT
                      </span>
                    )}
                  </div>
                  <span className="text-slate-400 text-[11px]">
                    {tooltipPart.next_due_date
                      ? `Next due: ${new Date(tooltipPart.next_due_date).toLocaleDateString()}`
                      : "Next due: None scheduled"}
                  </span>
                </>
              ) : (
                <span className="text-slate-500">
                  Hover or focus any blueprint hotspot (or choose from the parts list below) to inspect subsystem status.
                </span>
              )}
            </div>
          </div>

          {/* Synced Accessible Parts List */}
          <section className="border border-slate-800 bg-slate-surface">
            <div className="border-b border-slate-800 px-4 py-2.5 bg-slate-900/60 flex items-center justify-between">
              <h2 className="text-xs font-mono font-bold text-slate-200">
                Blueprint subsystem index ({filteredParts.length} / {parts.length})
              </h2>
              <span className="text-[11px] font-mono text-slate-400">
                Synced with 2D hotspots
              </span>
            </div>

            {filteredParts.length === 0 ? (
              <div className="p-6 text-center text-xs font-mono text-slate-400">
                No parts match the active subsystem filter.
              </div>
            ) : (
              <ul
                data-testid="blueprint-parts-list"
                className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:gap-px bg-slate-800/60"
              >
                {filteredParts.map((part) => {
                  const isSelected = selectedPartKey === part.part_key;
                  return (
                    <li key={part.part_key} className="bg-slate-surface">
                      <button
                        type="button"
                        data-testid={`part-list-item-${part.part_key}`}
                        aria-pressed={isSelected}
                        onClick={() => setSelectedPartKey(part.part_key)}
                        className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-ferrari-red ${
                          isSelected
                            ? "bg-slate-900 border-l-2 border-l-ferrari-red"
                            : "hover:bg-slate-900/60 border-l-2 border-l-transparent"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-100 truncate">
                            {part.display_name}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400 flex items-center gap-2">
                            <span>{BLUEPRINT_GROUP_LABELS[part.group as BlueprintGroup] ?? part.group}</span>
                            {part.is_blocking_assignment && (
                              <span className="text-red-400 font-bold">· Blocks assignment</span>
                            )}
                          </div>
                        </div>
                        <StatusBadge status={part.status} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* Right Column: Reserved Detail Panel (zero layout shift on click) */}
        <aside
          data-testid="blueprint-detail-panel"
          aria-label="Selected subsystem details"
          className="border border-slate-800 bg-slate-surface p-5 space-y-4 min-h-[420px]"
        >
          {selectedPart ? (
            <>
              <div className="border-b border-slate-800 pb-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-slate-400">
                      {BLUEPRINT_GROUP_LABELS[selectedPart.group as BlueprintGroup] ?? selectedPart.group}
                    </span>
                    <h3
                      data-testid="detail-part-title"
                      className="text-base font-bold text-slate-100"
                    >
                      {selectedPart.display_name}
                    </h3>
                  </div>
                  <StatusBadge status={selectedPart.status} />
                </div>

                {selectedPart.is_blocking_assignment && (
                  <div
                    role="alert"
                    data-testid="detail-blocking-banner"
                    className="border border-red-500/40 bg-red-950/30 p-2.5 text-xs font-mono text-red-300 border-l-2 border-l-red-500 flex items-start gap-2"
                  >
                    <ShieldAlert size={14} className="shrink-0 mt-0.5 text-red-400" aria-hidden="true" />
                    <span>
                      Critical vehicle status — driver assignment in Team Manager Roster is blocked until resolved.
                    </span>
                  </div>
                )}
              </div>

              {/* Maintenance Dates & Counts */}
              <div className="grid grid-cols-3 gap-2 border border-slate-800 bg-slate-950 p-3 text-xs font-mono">
                <div>
                  <span className="text-[10px] text-slate-500 block">Last service</span>
                  <span className="text-slate-200">
                    {selectedPart.last_maintenance_date
                      ? new Date(selectedPart.last_maintenance_date).toLocaleDateString()
                      : "—"}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">Next due</span>
                  <span className="text-slate-200">
                    {selectedPart.next_due_date
                      ? new Date(selectedPart.next_due_date).toLocaleDateString()
                      : "None"}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">Open orders</span>
                  <span className="text-slate-100 font-bold">{selectedPart.open_maintenance_count}</span>
                </div>
              </div>

              {/* Linked DB Component(s) & Inline Status Control */}
              {selectedPart.components.length > 0 ? (
                <div className="space-y-3">
                  <h4 className="text-xs font-mono font-semibold text-slate-300">
                    Tracked component(s)
                  </h4>
                  {selectedPart.components.map((comp, idx) => (
                    <div
                      key={comp.component_id}
                      className="border border-slate-800 bg-slate-950 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono font-semibold text-slate-100">
                          {comp.component_name}
                        </span>
                        <span className="text-[10px] font-mono uppercase text-slate-400">
                          {comp.status.replace("_", " ")}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <label
                          htmlFor={`status-select-${comp.component_id}`}
                          className="text-[11px] font-mono text-slate-400 shrink-0"
                        >
                          Update status
                        </label>
                        <select
                          id={`status-select-${comp.component_id}`}
                          data-testid={idx === 0 ? "detail-status-select" : `detail-status-select-${comp.component_id}`}
                          disabled={updateMutation.isPending}
                          value={comp.status}
                          onChange={(e) => handleStatusUpdate(comp.component_id, e.target.value)}
                          className="w-full border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus-visible:outline-2 focus-visible:outline-ferrari-red"
                        >
                          {COMPONENT_STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {statusFeedback && statusFeedback.componentId === comp.component_id && (
                        <p
                          role={statusFeedback.type === "error" ? "alert" : "status"}
                          className={`text-[11px] font-mono ${
                            statusFeedback.type === "success" ? "text-emerald-400" : "text-red-400"
                          }`}
                        >
                          {statusFeedback.msg}
                        </p>
                      )}
                    </div>
                  ))}

                  <button
                    type="button"
                    data-testid="detail-schedule-maintenance-btn"
                    onClick={() =>
                      setScheduleTarget({
                        vehicleId: blueprint.vehicle_id,
                        componentId: selectedPart.components[0]?.component_id,
                        description: `Inspection & service: ${selectedPart.display_name}`,
                      })
                    }
                    className="w-full flex items-center justify-center gap-2 border border-ferrari-red bg-ferrari-red py-2 text-xs font-mono font-semibold text-white hover:bg-ferrari-red/90 transition-colors"
                  >
                    <Wrench size={13} aria-hidden="true" />
                    Schedule maintenance
                  </button>
                </div>
              ) : (
                <div className="border border-slate-800 bg-slate-950 p-4 space-y-3 text-xs font-mono text-slate-400">
                  <p>
                    This subsystem currently has no tracked component record on{" "}
                    <span className="text-slate-200">{blueprint.chassis}</span>.
                  </p>
                  <button
                    type="button"
                    data-testid="detail-add-part-component-btn"
                    onClick={() =>
                      onRequestAddComponent(selectedPart.display_name, selectedPart.part_key)
                    }
                    className="w-full flex items-center justify-center gap-1.5 border border-slate-700 bg-slate-900 py-2 text-xs font-semibold text-slate-100 hover:border-ferrari-red"
                  >
                    <Plus size={13} aria-hidden="true" />
                    Add component for this part
                  </button>
                </div>
              )}

              {/* Matching Spare Parts for this Subsystem */}
              {selectedPart.matching_spare_parts && selectedPart.matching_spare_parts.length > 0 && (
                <div
                  data-testid="detail-matching-spare-parts"
                  className="border-t border-slate-800 pt-3 space-y-2"
                >
                  <h4 className="text-xs font-mono font-semibold text-slate-300 flex items-center gap-1.5">
                    <Package size={12} className="text-cyan-400" aria-hidden="true" />
                    Matching spare parts ({selectedPart.matching_spare_parts.length})
                  </h4>
                  <ul className="space-y-1.5 text-xs font-mono">
                    {selectedPart.matching_spare_parts.map((sp) => (
                      <li
                        key={sp.spare_part_id}
                        className="flex items-center justify-between gap-2 border border-slate-800 bg-slate-950 px-2.5 py-2"
                      >
                        <div className="min-w-0">
                          <div className="text-slate-100 truncate">{sp.name}</div>
                          {sp.part_number && (
                            <div className="text-[10px] text-slate-500">{sp.part_number}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[11px] text-slate-300">Qty {sp.quantity}</span>
                          {sp.quantity === 0 ? (
                            <span className="border border-red-500/50 bg-red-950/50 px-1.5 py-0.5 text-[10px] text-red-300 font-bold">
                              Out of stock
                            </span>
                          ) : sp.is_low_stock ? (
                            <span className="border border-amber/50 bg-amber/15 px-1.5 py-0.5 text-[10px] text-amber font-bold">
                              Low stock
                            </span>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Matching Maintenance Templates */}
              {selectedPart.matching_templates && selectedPart.matching_templates.length > 0 && (
                <div
                  data-testid="detail-matching-templates"
                  className="border-t border-slate-800 pt-3 space-y-2"
                >
                  <h4 className="text-xs font-mono font-semibold text-slate-300 flex items-center gap-1.5">
                    <ClipboardList size={12} className="text-ferrari-red" aria-hidden="true" />
                    Maintenance templates ({selectedPart.matching_templates.length})
                  </h4>
                  <ul className="space-y-2 text-xs font-mono">
                    {selectedPart.matching_templates.map((tpl) => (
                      <li
                        key={tpl.template_id}
                        className="border border-slate-800 bg-slate-950 p-2.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-100">{tpl.name}</span>
                          <span className="text-[10px] text-slate-400">
                            {tpl.step_count} steps
                            {tpl.estimated_minutes ? ` · ${tpl.estimated_minutes}m` : ""}
                          </span>
                        </div>
                        <button
                          type="button"
                          data-testid={`blueprint-schedule-template-${tpl.template_id}`}
                          onClick={() =>
                            setScheduleTarget({
                              vehicleId: blueprint.vehicle_id,
                              componentId: selectedPart.components[0]?.component_id,
                              description: tpl.description?.trim() || `${tpl.name}: ${selectedPart.display_name}`,
                              templateId: tpl.template_id,
                            })
                          }
                          className="w-full flex items-center justify-center gap-1.5 border border-cyan-500/50 bg-cyan-950/30 py-1.5 text-[11px] font-semibold text-cyan-300 hover:bg-cyan-900/40 transition-colors"
                        >
                          <ClipboardList size={12} aria-hidden="true" />
                          Schedule with template
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Recent Part Maintenance History */}
              <div className="border-t border-slate-800 pt-3 space-y-2">
                <h4 className="text-xs font-mono font-semibold text-slate-300 flex items-center gap-1.5">
                  <Calendar size={12} className="text-cyan-400" aria-hidden="true" />
                  Recent maintenance history
                </h4>
                {selectedPart.recent_maintenance.length > 0 ? (
                  <ul className="space-y-1.5 text-xs font-mono">
                    {selectedPart.recent_maintenance.map((m) => (
                      <li
                        key={m.maintenance_id}
                        className="border border-slate-800 bg-slate-950 p-2 space-y-0.5"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-200 uppercase font-bold">{m.status}</span>
                          <span className="text-slate-400 inline-flex items-center gap-1">
                            <Clock size={10} aria-hidden="true" />
                            {new Date(m.maintenance_date).toLocaleDateString()}
                          </span>
                        </div>
                        {m.description && (
                          <p className="text-[11px] font-sans text-slate-400">{m.description}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11px] font-mono text-slate-500">
                    No part-specific maintenance orders recorded yet.
                  </p>
                )}
              </div>
            </>
          ) : (
            <div className="flex h-full min-h-[340px] flex-col items-center justify-center text-center space-y-2 text-xs font-mono text-slate-400 px-4">
              <Wrench size={20} className="text-slate-600" aria-hidden="true" />
              <p className="text-slate-200 font-semibold">Select a vehicle subsystem</p>
              <p className="text-[11px] text-slate-500">
                Click any hotspot on the 2D car blueprint or choose a subsystem from the index list to view maintenance history, update status, or schedule a work order.
              </p>
            </div>
          )}
        </aside>
      </div>

      {/* Inline Pre-filled Schedule Maintenance Modal */}
      {scheduleTarget && (
        <ScheduleMaintenanceModal
          defaultVehicleId={scheduleTarget.vehicleId}
          defaultComponentId={scheduleTarget.componentId}
          defaultDescription={scheduleTarget.description}
          defaultTemplateId={scheduleTarget.templateId}
          onClose={() => setScheduleTarget(null)}
        />
      )}
    </div>
  );
}
