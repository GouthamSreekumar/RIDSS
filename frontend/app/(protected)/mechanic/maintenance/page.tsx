"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ClipboardList,
  Clock,
  Filter,
  Package,
  Plus,
  Wrench,
  X,
} from "lucide-react";
import {
  useMaintenanceDetail,
  useMaintenanceHistory,
  useMechanicVehicles,
  useToggleChecklistItem,
  useUpdateMaintenanceStatus,
  useVehicleComponents,
  type MaintenanceItem,
} from "@/features/mechanic/api/mechanicApi";
import { ScheduleMaintenanceModal as ScheduleModal } from "@/components/mechanic/ScheduleMaintenanceModal";
import {
  extractApiError,
  type ShortPartDetail,
  type UntickedItemDetail,
} from "@/lib/validation";

// ── Checklist Drawer / Modal ──────────────────────────────────────────────────
function ChecklistDrawerModal({
  maintenanceId,
  onClose,
}: {
  maintenanceId: string;
  onClose: () => void;
}) {
  const { data: detail, isLoading } = useMaintenanceDetail(maintenanceId);
  const toggleMutation = useToggleChecklistItem();
  const [toggleErr, setToggleErr] = useState("");

  const items = detail?.checklist_items ?? [];
  const doneCount = detail?.checklist_done_count ?? 0;
  const totalCount = detail?.checklist_total_count ?? items.length;
  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  const isCompleted = detail?.status === "completed";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Work-order checklist"
      data-testid="checklist-drawer-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-lg border-2 border-slate-800 bg-slate-950 border-l-2 border-l-cyan-500 p-5 space-y-4 font-sans">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <ClipboardList size={16} className="text-cyan-400" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-100">Work-order checklist</h3>
          </div>
          <button
            type="button"
            aria-label="Close checklist drawer"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-300 transition-colors"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {isLoading || !detail ? (
          <div className="py-8 text-center text-xs font-mono text-slate-400">
            Loading checklist steps…
          </div>
        ) : (
          <>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono font-bold text-slate-100">
                  {detail.vehicle_chassis ?? "Vehicle"}
                </span>
                {detail.source_template_name && (
                  <span className="border border-cyan-500/40 bg-cyan-950/40 px-2 py-0.5 text-[10px] font-mono text-cyan-300">
                    Template: {detail.source_template_name}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300">{detail.description}</p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-slate-300 font-semibold">
                  {doneCount} of {totalCount} steps complete
                </span>
                <span className="text-slate-400">{pct}%</span>
              </div>
              <div className="h-1.5 w-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    doneCount === totalCount && totalCount > 0 ? "bg-emerald-500" : "bg-cyan-500"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>

            {items.length === 0 ? (
              <p className="text-xs font-mono text-slate-500 py-4 text-center">
                No checklist steps attached to this work order.
              </p>
            ) : (
              <ul className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {items.map((step) => (
                  <li
                    key={step.checklist_item_id}
                    className={`border p-2.5 text-xs font-mono transition-colors ${
                      step.done
                        ? "border-emerald-500/30 bg-emerald-950/20 text-slate-200"
                        : "border-slate-800 bg-slate-900/60 text-slate-200"
                    }`}
                  >
                    <label
                      className={`flex items-start gap-2.5 ${
                        isCompleted ? "cursor-default" : "cursor-pointer"
                      }`}
                    >
                      <input
                        type="checkbox"
                        data-testid={`checklist-item-checkbox-${step.position}`}
                        checked={step.done}
                        disabled={isCompleted || toggleMutation.isPending}
                        onChange={(e) => {
                          setToggleErr("");
                          toggleMutation.mutate(
                            {
                              maintenanceId: detail.maintenance_id,
                              checklistItemId: step.checklist_item_id,
                              done: e.target.checked,
                            },
                            {
                              onError: (err) =>
                                setToggleErr(
                                  extractApiError(err, "Failed to update checklist step.").message
                                ),
                            }
                          );
                        }}
                        className="mt-0.5 h-4 w-4 accent-emerald-500 shrink-0"
                      />
                      <div className="flex-1 space-y-1">
                        <div className={step.done ? "line-through text-slate-400" : "text-slate-100"}>
                          {step.position}. {step.text}
                        </div>
                        {step.done && step.done_at && (
                          <div className="text-[10px] text-emerald-400">
                            Checked by {step.done_by_name ?? "Mechanic"} at{" "}
                            {new Date(step.done_at).toLocaleString()}
                          </div>
                        )}
                      </div>
                    </label>
                  </li>
                ))}
              </ul>
            )}

            {toggleErr && (
              <p role="alert" className="flex items-center gap-1.5 text-xs font-mono text-red-400">
                <AlertCircle size={13} aria-hidden="true" /> {toggleErr}
              </p>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={onClose}
                className="border border-slate-700 bg-slate-900 px-4 py-1.5 text-xs font-mono text-slate-200 hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ── Complete Task Modal (Suggested Component Status Update + Part Deduction) ─
function CompleteTaskModal({
  item,
  onClose,
}: {
  item: MaintenanceItem;
  onClose: () => void;
}) {
  const { data: vehicleDetail } = useVehicleComponents(item.vehicle_id);
  const updateMutation = useUpdateMaintenanceStatus();

  const [selectedCompId, setSelectedCompId] = useState(item.component_id || "");
  const [newCompStatus, setNewCompStatus] = useState("good");
  const [err, setErr] = useState("");
  const [shortParts, setShortParts] = useState<ShortPartDetail[]>([]);
  const [overrideWithoutParts, setOverrideWithoutParts] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [untickedItems, setUntickedItems] = useState<UntickedItemDetail[]>([]);
  const [completeWithUnticked, setCompleteWithUnticked] = useState(false);
  const [untickedNote, setUntickedNote] = useState("");

  const handleComplete = () => {
    setErr("");
    if (overrideWithoutParts && overrideReason.trim().length < 3) {
      setErr("Override justification must be at least 3 characters.");
      return;
    }
    if (completeWithUnticked && untickedNote.trim().length < 3) {
      setErr("Unticked checklist completion note must be at least 3 characters.");
      return;
    }

    updateMutation.mutate(
      {
        maintenanceId: item.maintenance_id,
        payload: {
          status: "completed",
          component_id: selectedCompId || undefined,
          new_component_status: selectedCompId ? newCompStatus : undefined,
          override_without_parts: overrideWithoutParts,
          override_reason: overrideWithoutParts ? overrideReason.trim() : undefined,
          complete_with_unticked_checklist: completeWithUnticked,
          unticked_checklist_note: completeWithUnticked ? untickedNote.trim() : undefined,
        },
      },
      {
        onSuccess: () => {
          onClose();
        },
        onError: (error: any) => {
          const parsed = extractApiError(error, "Failed to mark maintenance as completed.");
          setErr(parsed.message);
          if (parsed.shortParts && parsed.shortParts.length > 0) {
            setShortParts(parsed.shortParts);
          }
          if (parsed.untickedItems && parsed.untickedItems.length > 0) {
            setUntickedItems(parsed.untickedItems);
          }
        },
      }
    );
  };

  const inputCls =
    "w-full border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-ferrari-red transition-colors";

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
    >
      <motion.div
        initial={{ scale: 0.98, y: 8 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.98, y: 8 }}
        className="w-full max-w-md border-2 border-slate-800 bg-slate-950 border-l-2 border-l-emerald-500 p-5 space-y-4 font-sans"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-400" />
            <h3 className="text-sm font-bold text-slate-100">Complete Maintenance Work</h3>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300 transition-colors">
            <X size={16} />
          </button>
        </div>

        <p className="text-xs text-slate-300">
          Work Order: <strong className="text-slate-100">{item.description}</strong> on car{" "}
          <strong className="text-slate-100">{item.vehicle_chassis}</strong>.
        </p>

        {/* Suggested Component Status Update Section */}
        <div className="border border-slate-800 bg-slate-900/80 p-3.5 space-y-3">
          <label className="block text-xs font-semibold text-emerald-400">
            Suggested Action: Update Related Component Status
          </label>
          <p className="text-[11px] text-slate-400">
            Select a component serviced during this maintenance to confirm its updated health status (or leave unselected).
          </p>

          <div>
            <select
              className={inputCls}
              value={selectedCompId}
              onChange={(e) => setSelectedCompId(e.target.value)}
            >
              <option value="">No component status change required</option>
              {vehicleDetail?.components.map((c) => (
                <option key={c.component_id} value={c.component_id}>
                  {c.component_name} (Current: {c.status.toUpperCase()})
                </option>
              ))}
            </select>
          </div>

          {selectedCompId && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-400">New Component Status</label>
              <select
                className={inputCls}
                value={newCompStatus}
                onChange={(e) => setNewCompStatus(e.target.value)}
              >
                <option value="good">Set to GOOD (Optimal / Repaired)</option>
                <option value="replaced">Set to REPLACED (Fresh Component)</option>
                <option value="needs_attention">Set to NEEDS ATTENTION</option>
              </select>
            </div>
          )}
        </div>

        {/* Planned Spare Parts Deduction Preview */}
        {item.planned_parts && item.planned_parts.length > 0 && (
          <div className="border border-slate-800 bg-slate-900/60 p-3 space-y-2">
            <p className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Package size={13} className="text-cyan-400" aria-hidden="true" />
              Planned parts to deduct on completion
            </p>
            <ul className="space-y-1 text-[11px] font-mono">
              {item.planned_parts.map((pp) => (
                <li key={pp.usage_id} className="flex items-center justify-between text-slate-200">
                  <span>{pp.part_name} × {pp.quantity_planned}</span>
                  <span className={pp.would_be_short ? "text-red-400 font-bold" : "text-slate-400"}>
                    On hand: {pp.current_stock}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Checklist progress banner */}
        {(item.checklist_total_count ?? 0) > 0 && (
          <div className="border border-slate-800 bg-slate-900/60 px-3 py-2 text-[11px] font-mono flex items-center justify-between">
            <span className="text-slate-300 flex items-center gap-1.5">
              <CheckSquare size={12} className="text-cyan-400" aria-hidden="true" />
              Checklist progress
            </span>
            <span
              className={
                (item.checklist_done_count ?? 0) === (item.checklist_total_count ?? 0)
                  ? "text-emerald-400 font-bold"
                  : "text-amber font-bold"
              }
            >
              {item.checklist_done_count ?? 0} of {item.checklist_total_count} ticked
            </span>
          </div>
        )}

        {/* Unticked Checklist Block + Audited Completion Note */}
        {untickedItems.length > 0 && (
          <div
            role="alert"
            data-testid="complete-unticked-checklist-panel"
            className="border border-amber/50 bg-amber/10 p-3.5 space-y-2.5"
          >
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-amber">
              <AlertTriangle size={14} aria-hidden="true" />
              <span>Unticked checklist steps remain ({untickedItems.length})</span>
            </div>
            <ul className="space-y-1 text-[11px] font-mono text-slate-200 max-h-24 overflow-y-auto">
              {untickedItems.map((ui) => (
                <li key={ui.checklist_item_id}>
                  • {ui.position}. {ui.text}
                </li>
              ))}
            </ul>

            <label className="flex items-center gap-2 text-xs font-mono text-amber cursor-pointer pt-1">
              <input
                type="checkbox"
                data-testid="complete-with-unticked-checkbox"
                checked={completeWithUnticked}
                onChange={(e) => setCompleteWithUnticked(e.target.checked)}
                className="h-3.5 w-3.5 accent-amber"
              />
              <span>Complete with unticked steps (audited note)</span>
            </label>

            {completeWithUnticked && (
              <div>
                <label
                  htmlFor="unticked-checklist-note-input"
                  className="block text-[11px] font-semibold text-slate-300 mb-1"
                >
                  Required note explaining skipped steps (min 3 chars)
                </label>
                <input
                  id="unticked-checklist-note-input"
                  data-testid="unticked-checklist-note-input"
                  type="text"
                  value={untickedNote}
                  onChange={(e) => setUntickedNote(e.target.value)}
                  placeholder="e.g. Torque check verified separately on track pad"
                  className={inputCls}
                />
              </div>
            )}
          </div>
        )}

        {/* Insufficient Stock Block + Audited Override Option */}
        {shortParts.length > 0 && (
          <div
            role="alert"
            data-testid="complete-insufficient-stock-panel"
            className="border border-red-500/50 bg-red-950/30 p-3.5 space-y-2.5"
          >
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-red-300">
              <AlertTriangle size={14} aria-hidden="true" />
              <span>Completion blocked — insufficient spare parts</span>
            </div>
            <ul className="space-y-1 text-[11px] font-mono text-red-200">
              {shortParts.map((sp) => (
                <li key={sp.spare_part_id}>
                  • {sp.name}: need {sp.requested}, available {sp.available} (short {sp.shortfall})
                </li>
              ))}
            </ul>

            <label className="flex items-center gap-2 text-xs font-mono text-amber cursor-pointer pt-1">
              <input
                type="checkbox"
                data-testid="override-without-parts-checkbox"
                checked={overrideWithoutParts}
                onChange={(e) => setOverrideWithoutParts(e.target.checked)}
                className="h-3.5 w-3.5 accent-amber"
              />
              <span>Complete without deducting parts (audited override)</span>
            </label>

            {overrideWithoutParts && (
              <div>
                <label htmlFor="override-reason-input" className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Required audit justification (min 3 chars)
                </label>
                <input
                  id="override-reason-input"
                  data-testid="override-reason-input"
                  type="text"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="e.g. Installed refurbished trackside kit; restock pending"
                  className={inputCls}
                />
              </div>
            )}
          </div>
        )}

        {err && (
          <p role="alert" className="flex items-center gap-1.5 text-xs text-red-400 font-mono">
            <AlertCircle size={13} aria-hidden="true" /> {err}
          </p>
        )}

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 border border-slate-700 bg-slate-900 py-2 text-xs font-mono text-slate-300 hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="confirm-completion-btn"
            onClick={handleComplete}
            disabled={updateMutation.isPending}
            className="flex-1 border border-emerald-500 bg-emerald-600 py-2 text-xs font-mono font-semibold text-white hover:bg-emerald-500 disabled:opacity-60 transition-colors"
          >
            {updateMutation.isPending ? "Updating…" : overrideWithoutParts ? "Override & complete" : "Confirm Completion"}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ── Main Page Content ───────────────────────────────────────────────────────
function MechanicMaintenanceContent() {
  const searchParams = useSearchParams();
  const filterVehicleId = searchParams.get("vehicle_id") || "";

  const [selectedVehicle, setSelectedVehicle] = useState(filterVehicleId);
  const [statusFilter, setStatusFilter] = useState("all");
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [completeTarget, setCompleteTarget] = useState<MaintenanceItem | null>(null);
  const [checklistTargetId, setChecklistTargetId] = useState<string | null>(null);

  const { data: vehicles = [] } = useMechanicVehicles();
  const { data: history = [], isLoading, error } = useMaintenanceHistory(selectedVehicle || undefined);
  const updateStatusMutation = useUpdateMaintenanceStatus();

  const filteredHistory = history.filter((item) => {
    if (statusFilter === "all") return true;
    return item.status === statusFilter;
  });

  const handleStartWork = (item: MaintenanceItem) => {
    updateStatusMutation.mutate({
      maintenanceId: item.maintenance_id,
      payload: { status: "in_progress" },
    });
  };

  return (
    <div className="space-y-6 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Garage Maintenance Work Orders</h1>
          <p className="mt-1 text-xs text-slate-400">
            Schedule work orders, transition tasks from Scheduled to Completed, and verify component fixes.
          </p>
        </div>
        <button
          onClick={() => setShowScheduleModal(true)}
          className="flex items-center gap-2 border border-ferrari-red bg-ferrari-red px-4 py-2 text-xs font-semibold text-white hover:bg-ferrari-red/90 transition-colors"
        >
          <Plus size={15} /> Schedule Maintenance
        </button>
      </div>

      {/* Filter & Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3 border border-slate-800 bg-slate-surface p-4">
        {/* Vehicle Filter */}
        <div className="flex items-center gap-2 flex-1">
          <Filter size={14} className="text-slate-500 shrink-0" />
          <select
            value={selectedVehicle}
            onChange={(e) => setSelectedVehicle(e.target.value)}
            className="w-full border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-ferrari-red transition-colors"
          >
            <option value="">All Garage Cars</option>
            {vehicles.map((v) => (
              <option key={v.vehicle_id} value={v.vehicle_id}>
                {v.chassis} ({v.engine})
              </option>
            ))}
          </select>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex border border-slate-700 bg-slate-900 p-0.5 text-xs font-mono">
          {["all", "scheduled", "in_progress", "completed"].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 capitalize transition-colors ${
                statusFilter === st
                  ? "bg-ferrari-red font-semibold text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {st.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      {/* Maintenance History Table */}
      {isLoading ? (
        <div className="flex h-64 items-center justify-center gap-2 font-mono text-xs text-slate-500">
          <Activity size={20} className="animate-pulse text-ferrari-red" />
          <span>Loading maintenance logs & work order history…</span>
        </div>
      ) : error ? (
        <div className="border border-red-500/30 bg-red-950/20 p-6 font-mono text-xs text-red-400 flex items-center gap-3">
          <AlertCircle size={20} />
          <span>Failed to load maintenance records. Please try again.</span>
        </div>
      ) : (
        <div className="border border-slate-800 bg-slate-surface">
          <div className="border-b border-slate-800 px-5 py-3.5 flex items-center justify-between bg-slate-900/60">
            <h2 className="text-sm font-bold text-slate-200 font-mono">
              Maintenance Work Orders ({filteredHistory.length})
            </h2>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="flex h-44 flex-col items-center justify-center gap-2 text-slate-500 font-mono text-xs">
              <Calendar size={20} />
              <p>No maintenance logs match the selected vehicle or status filter.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-950 text-xs font-semibold text-slate-400">
                    <th className="py-3 px-5">Target Vehicle</th>
                    <th className="py-3 px-5">Scheduled Date</th>
                    <th className="py-3 px-5">Description</th>
                    <th className="py-3 px-5">Assigned Mechanic</th>
                    <th className="py-3 px-5">Status</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 text-xs">
                  {filteredHistory.map((item) => {
                    const isScheduled = item.status === "scheduled";
                    const isInProgress = item.status === "in_progress";
                    const isCompleted = item.status === "completed";

                    return (
                      <tr key={item.maintenance_id} className="hover:bg-slate-900/50 transition-colors">
                        <td className="py-4 px-5 font-mono font-bold text-slate-100">
                          {item.vehicle_chassis ?? "Car"}
                        </td>
                        <td className="py-4 px-5 font-mono text-slate-300">
                          <span className="flex items-center gap-1">
                            <Clock size={12} className="text-slate-500" />
                            {new Date(item.maintenance_date).toLocaleString()}
                          </span>
                        </td>
                        <td className="py-4 px-5 text-slate-200 max-w-xs space-y-1">
                          <div className="truncate font-medium">{item.description || "N/A"}</div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {item.source_template_name && (
                              <span className="border border-cyan-500/40 bg-cyan-950/30 px-1.5 py-0.5 text-[10px] font-mono text-cyan-300">
                                TPL: {item.source_template_name}
                              </span>
                            )}
                            {(item.checklist_total_count ?? 0) > 0 && (
                              <span
                                className={`border px-1.5 py-0.5 text-[10px] font-mono ${
                                  (item.checklist_done_count ?? 0) === item.checklist_total_count
                                    ? "border-emerald-500/40 bg-emerald-950/30 text-emerald-300"
                                    : "border-slate-700 bg-slate-900 text-slate-300"
                                }`}
                              >
                                Checklist {item.checklist_done_count ?? 0}/{item.checklist_total_count}
                              </span>
                            )}
                          </div>
                          {item.planned_parts && item.planned_parts.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {item.planned_parts.map((pp) => (
                                <span
                                  key={pp.usage_id}
                                  className={`border px-1.5 py-0.5 text-[10px] font-mono ${
                                    pp.would_be_short && item.status !== "completed"
                                      ? "border-amber/50 bg-amber/10 text-amber"
                                      : "border-slate-700 bg-slate-900 text-slate-300"
                                  }`}
                                >
                                  {pp.part_name} × {pp.quantity_planned}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-4 px-5 font-mono text-slate-400">
                          {item.mechanic_name ?? "Mechanic Staff"}
                        </td>
                        <td className="py-4 px-5">
                          <span
                            className={`border px-2.5 py-1 text-[11px] font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1 ${
                              isInProgress
                                ? "border-amber/40 bg-amber/10 text-amber"
                                : isCompleted
                                ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-400"
                                : "border-cyan-500/40 bg-cyan-950/40 text-cyan-400"
                            }`}
                          >
                            {item.status.replace("_", " ")}
                          </span>
                        </td>
                        <td className="py-4 px-5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {(item.checklist_total_count ?? 0) > 0 && (
                              <button
                                type="button"
                                data-testid={`open-checklist-btn-${item.maintenance_id}`}
                                onClick={() => setChecklistTargetId(item.maintenance_id)}
                                className="inline-flex items-center gap-1 border border-cyan-500/40 bg-cyan-950/30 px-2.5 py-1 text-xs font-mono font-semibold text-cyan-300 hover:bg-cyan-900/40 transition-colors"
                              >
                                <ClipboardList size={12} aria-hidden="true" />
                                Checklist ({item.checklist_done_count ?? 0}/{item.checklist_total_count})
                              </button>
                            )}

                            {isScheduled && (
                              <>
                                <button
                                  onClick={() => handleStartWork(item)}
                                  disabled={updateStatusMutation.isPending}
                                  className="border border-amber/50 bg-amber/10 px-3 py-1 text-xs font-mono font-semibold text-amber hover:bg-amber/20 transition-colors"
                                >
                                  Start Work
                                </button>
                                <button
                                  data-testid={`complete-work-btn-${item.maintenance_id}`}
                                  onClick={() => setCompleteTarget(item)}
                                  className="border border-emerald-500/60 bg-emerald-950/40 px-2.5 py-1 text-xs font-mono font-semibold text-emerald-300 hover:bg-emerald-900/50 transition-colors"
                                >
                                  Complete
                                </button>
                              </>
                            )}

                            {isInProgress && (
                              <button
                                data-testid={`complete-work-btn-${item.maintenance_id}`}
                                onClick={() => setCompleteTarget(item)}
                                className="border border-emerald-500 bg-emerald-600 px-3 py-1 text-xs font-mono font-semibold text-white hover:bg-emerald-500 transition-colors"
                              >
                                Complete Task
                              </button>
                            )}

                            {isCompleted && (item.checklist_total_count ?? 0) === 0 && (
                              <span className="text-[11px] font-mono text-slate-500 italic">No action needed</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Schedule Modal */}
      <AnimatePresence>
        {showScheduleModal && (
          <ScheduleModal
            defaultVehicleId={selectedVehicle}
            onClose={() => setShowScheduleModal(false)}
          />
        )}
      </AnimatePresence>

      {/* Complete Task Dialog */}
      <AnimatePresence>
        {completeTarget && (
          <CompleteTaskModal
            item={completeTarget}
            onClose={() => setCompleteTarget(null)}
          />
        )}
      </AnimatePresence>

      {/* Checklist Drawer Modal */}
      {checklistTargetId && (
        <ChecklistDrawerModal
          maintenanceId={checklistTargetId}
          onClose={() => setChecklistTargetId(null)}
        />
      )}
    </div>
  );
}

export default function MechanicMaintenancePage() {
  return (
    <Suspense fallback={<div className="p-8 font-mono text-xs text-slate-500">Loading maintenance portal…</div>}>
      <MechanicMaintenanceContent />
    </Suspense>
  );
}

