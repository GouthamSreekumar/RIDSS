"use client";

import { useState } from "react";
import { AlertCircle, Wrench, X } from "lucide-react";
import {
  useMechanicVehicles,
  useScheduleMaintenance,
  useVehicleComponents,
} from "@/features/mechanic/api/mechanicApi";

interface ScheduleMaintenanceModalProps {
  onClose: () => void;
  defaultVehicleId?: string;
  defaultComponentId?: string;
  defaultDescription?: string;
}

export function ScheduleMaintenanceModal({
  onClose,
  defaultVehicleId,
  defaultComponentId,
  defaultDescription,
}: ScheduleMaintenanceModalProps) {
  const { data: vehicles = [] } = useMechanicVehicles();
  const scheduleMutation = useScheduleMaintenance();

  const [vehicleId, setVehicleId] = useState(defaultVehicleId || "");
  const [componentId, setComponentId] = useState(defaultComponentId || "");
  const [dateStr, setDateStr] = useState(
    new Date(Date.now() + 86400000).toISOString().slice(0, 16)
  );
  const [description, setDescription] = useState(defaultDescription || "");
  const [err, setErr] = useState("");

  const { data: vehicleDetail } = useVehicleComponents(vehicleId);
  const components = vehicleDetail?.components ?? [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");

    if (!vehicleId) {
      setErr("Please select a target vehicle.");
      return;
    }

    scheduleMutation.mutate(
      {
        vehicle_id: vehicleId,
        component_id: componentId || undefined,
        maintenance_date: new Date(dateStr).toISOString(),
        description,
      },
      {
        onSuccess: () => {
          onClose();
        },
        onError: (error: any) => {
          setErr(error.response?.data?.detail ?? "Failed to schedule maintenance.");
        },
      }
    );
  };

  const inputCls =
    "w-full border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-ferrari-red transition-colors";
  const labelCls = "mb-1 block text-xs font-semibold text-slate-400";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Schedule maintenance work order"
      data-testid="schedule-maintenance-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-md border-2 border-slate-800 bg-slate-950 border-l-2 border-l-ferrari-red">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5 bg-slate-900/60">
          <div className="flex items-center gap-2">
            <Wrench size={16} className="text-ferrari-red" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-100">Schedule maintenance work order</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close maintenance modal"
            className="text-slate-500 hover:text-slate-300 transition-colors"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5 font-sans">
          <div>
            <label htmlFor="maint-vehicle-select" className={labelCls}>
              Target vehicle
            </label>
            <select
              id="maint-vehicle-select"
              data-testid="maint-vehicle-select"
              className={inputCls}
              value={vehicleId}
              onChange={(e) => {
                setVehicleId(e.target.value);
                setComponentId("");
              }}
              required
            >
              <option value="">Select a car from garage…</option>
              {vehicles.map((v) => (
                <option key={v.vehicle_id} value={v.vehicle_id}>
                  {v.chassis} ({v.engine}) — Health: {v.health_status.toUpperCase()}
                </option>
              ))}
            </select>
          </div>

          {vehicleId && (
            <div>
              <label htmlFor="maint-component-select" className={labelCls}>
                Target component (optional)
              </label>
              <select
                id="maint-component-select"
                data-testid="maint-component-select"
                className={inputCls}
                value={componentId}
                onChange={(e) => setComponentId(e.target.value)}
              >
                <option value="">Vehicle-wide / unlinked work order</option>
                {components.map((c) => (
                  <option key={c.component_id} value={c.component_id}>
                    {c.component_name} ({c.status})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="maint-date-input" className={labelCls}>
              Scheduled date & time
            </label>
            <input
              id="maint-date-input"
              data-testid="maint-date-input"
              type="datetime-local"
              className={inputCls}
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              required
            />
          </div>

          <div>
            <label htmlFor="maint-description-input" className={labelCls}>
              Work order description
            </label>
            <textarea
              id="maint-description-input"
              data-testid="maint-description-input"
              rows={3}
              className={inputCls}
              placeholder="E.g., Replace brake pads & inspect MGU-K energy storage units..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>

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
              type="submit"
              data-testid="maint-submit-btn"
              disabled={scheduleMutation.isPending}
              className="flex-1 border border-ferrari-red bg-ferrari-red py-2 text-xs font-mono font-semibold text-white hover:bg-ferrari-red/90 disabled:opacity-60 transition-colors"
            >
              {scheduleMutation.isPending ? "Scheduling…" : "Confirm schedule"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
