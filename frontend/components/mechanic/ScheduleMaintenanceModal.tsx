"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ClipboardList,
  Plus,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { formatLocalDatetimeInput } from "@/lib/dates";
import {
  FormField,
  PitSelectInput,
  PitTextArea,
  PitTextInput,
} from "@/components/forms/FormFields";
import {
  useMaintenanceTemplates,
  useMechanicVehicles,
  useScheduleMaintenance,
  useSpareParts,
  useVehicleComponents,
  type MaintenanceTemplate,
  type PlannedPartUsageInput,
} from "@/features/mechanic/api/mechanicApi";
import {
  scheduleMaintenanceSchema,
  type ScheduleMaintenanceFormValues,
} from "@/features/mechanic/schemas/mechanicSchemas";
import { extractApiError } from "@/lib/validation";

interface ScheduleMaintenanceModalProps {
  onClose: () => void;
  defaultVehicleId?: string;
  defaultComponentId?: string;
  defaultDescription?: string;
  defaultDateStr?: string;
  defaultTemplateId?: string;
}

export function ScheduleMaintenanceModal({
  onClose,
  defaultVehicleId,
  defaultComponentId,
  defaultDescription,
  defaultDateStr,
  defaultTemplateId,
}: ScheduleMaintenanceModalProps) {
  const { data: vehicles = [] } = useMechanicVehicles();
  const { data: spareParts = [] } = useSpareParts({ include_archived: false });
  const { data: templates = [] } = useMaintenanceTemplates({ include_archived: false });
  const scheduleMutation = useScheduleMaintenance();

  const [selectedTemplateId, setSelectedTemplateId] = useState(defaultTemplateId || "");
  const [checklistItems, setChecklistItems] = useState<string[]>([]);
  const [newStepText, setNewStepText] = useState("");
  const [plannedParts, setPlannedParts] = useState<PlannedPartUsageInput[]>([]);
  const [pickerPartId, setPickerPartId] = useState("");
  const [pickerQty, setPickerQty] = useState(1);
  const [serverErr, setServerErr] = useState("");
  const appliedDefaultTplRef = useRef(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<ScheduleMaintenanceFormValues>({
    resolver: zodResolver(scheduleMaintenanceSchema),
    mode: "onChange",
    defaultValues: {
      vehicle_id: defaultVehicleId || "",
      component_id: defaultComponentId || "",
      maintenance_date:
        defaultDateStr || formatLocalDatetimeInput(new Date(Date.now() + 86400000)),
      description: defaultDescription || "",
      log_as_completed: false,
    },
  });

  const applyTemplateToForm = (tpl: MaintenanceTemplate) => {
    const orderedSteps = [...tpl.steps]
      .sort((a, b) => a.position - b.position)
      .map((s) => s.text);
    setChecklistItems(orderedSteps);
    setPlannedParts(
      tpl.default_parts.map((dp) => ({
        spare_part_id: dp.spare_part_id,
        quantity_planned: dp.quantity_planned,
      }))
    );
    const currentDesc = getValues("description")?.trim() ?? "";
    if (!currentDesc) {
      setValue("description", tpl.description?.trim() || `${tpl.name} service`, {
        shouldValidate: true,
      });
    }
  };

  useEffect(() => {
    if (defaultTemplateId && !appliedDefaultTplRef.current && templates.length > 0) {
      const tpl = templates.find((t) => t.template_id === defaultTemplateId);
      if (tpl) {
        appliedDefaultTplRef.current = true;
        setSelectedTemplateId(tpl.template_id);
        applyTemplateToForm(tpl);
      }
    }
  }, [defaultTemplateId, templates]);

  const handleSelectTemplate = (tplId: string) => {
    setSelectedTemplateId(tplId);
    if (!tplId) {
      setChecklistItems([]);
      setPlannedParts([]);
      return;
    }
    const tpl = templates.find((t) => t.template_id === tplId);
    if (tpl) {
      applyTemplateToForm(tpl);
    }
  };

  const handleAddChecklistStep = () => {
    const trimmed = newStepText.trim();
    if (trimmed.length < 3 || checklistItems.length >= 30) return;
    setChecklistItems((prev) => [...prev, trimmed]);
    setNewStepText("");
  };

  const handleMoveChecklistStep = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= checklistItems.length) return;
    setChecklistItems((prev) => {
      const next = [...prev];
      const tmp = next[idx];
      next[idx] = next[target];
      next[target] = tmp;
      return next;
    });
  };

  const vehicleId = watch("vehicle_id");
  const { data: vehicleDetail } = useVehicleComponents(vehicleId);
  const components = vehicleDetail?.components ?? [];

  const partsMap = useMemo(() => {
    const m = new Map<string, (typeof spareParts)[number]>();
    for (const p of spareParts) m.set(p.spare_part_id, p);
    return m;
  }, [spareParts]);

  const plannedWarnings = useMemo(() => {
    return plannedParts
      .map((pp) => {
        const sp = partsMap.get(pp.spare_part_id);
        if (!sp) return null;
        const wouldShort = sp.quantity < pp.quantity_planned;
        const low = sp.is_low_stock;
        if (!wouldShort && !low) return null;
        return {
          name: sp.name,
          available: sp.quantity,
          planned: pp.quantity_planned,
          wouldShort,
          low,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [plannedParts, partsMap]);

  const handleAddPart = () => {
    if (!pickerPartId || pickerQty < 1) return;
    setPlannedParts((prev) => {
      const idx = prev.findIndex((p) => p.spare_part_id === pickerPartId);
      if (idx >= 0) {
        return prev.map((p, i) =>
          i === idx ? { ...p, quantity_planned: p.quantity_planned + pickerQty } : p
        );
      }
      return [...prev, { spare_part_id: pickerPartId, quantity_planned: pickerQty }];
    });
    setPickerPartId("");
    setPickerQty(1);
  };

  const onSubmit = handleSubmit((values) => {
    setServerErr("");
    const cleanedSteps = checklistItems.map((s) => s.trim()).filter((s) => s.length > 0);
    scheduleMutation.mutate(
      {
        vehicle_id: values.vehicle_id,
        component_id: values.component_id || undefined,
        maintenance_date: new Date(values.maintenance_date).toISOString(),
        description: values.description.trim(),
        log_as_completed: Boolean(values.log_as_completed),
        planned_parts: plannedParts,
        source_template_id: selectedTemplateId || undefined,
        checklist_items: cleanedSteps,
      },
      {
        onSuccess: onClose,
        onError: (err) => setServerErr(extractApiError(err, "Failed to schedule maintenance.").message),
      }
    );
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Schedule maintenance work order"
      data-testid="schedule-maintenance-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 overflow-y-auto"
    >
      <div className="w-full max-w-lg border-2 border-slate-800 bg-slate-950 border-l-2 border-l-ferrari-red my-auto">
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

        <form onSubmit={onSubmit} className="space-y-4 p-5 font-sans" noValidate>
          {/* Optional Maintenance Template picker */}
          <div className="border border-slate-800 bg-slate-900/40 p-3 space-y-1.5">
            <label
              htmlFor="maint-template-select"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-200"
            >
              <ClipboardList size={13} className="text-ferrari-red" aria-hidden="true" />
              Apply maintenance template (optional)
            </label>
            <select
              id="maint-template-select"
              data-testid="maint-template-select"
              value={selectedTemplateId}
              onChange={(e) => handleSelectTemplate(e.target.value)}
              className="w-full border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-ferrari-red"
            >
              <option value="">No template — custom work order</option>
              {templates.map((tpl) => (
                <option key={tpl.template_id} value={tpl.template_id}>
                  {tpl.name} ({tpl.step_count} steps
                  {tpl.default_parts.length > 0 ? `, ${tpl.default_parts.length} parts` : ""})
                </option>
              ))}
            </select>
          </div>

          <FormField
            id="maint-vehicle-select"
            label="Target vehicle"
            required
            error={errors.vehicle_id?.message}
          >
            <PitSelectInput
              id="maint-vehicle-select"
              data-testid="maint-vehicle-select"
              hasError={Boolean(errors.vehicle_id)}
              errorId="maint-vehicle-select-error"
              {...register("vehicle_id", {
                onChange: () => setValue("component_id", ""),
              })}
            >
              <option value="">Select a car from garage…</option>
              {vehicles.map((v) => (
                <option key={v.vehicle_id} value={v.vehicle_id}>
                  {v.chassis} ({v.engine}) — Health: {v.health_status.toUpperCase()}
                </option>
              ))}
            </PitSelectInput>
          </FormField>

          {vehicleId && (
            <FormField
              id="maint-component-select"
              label="Target component (optional)"
              error={errors.component_id?.message}
            >
              <PitSelectInput
                id="maint-component-select"
                data-testid="maint-component-select"
                {...register("component_id")}
              >
                <option value="">Vehicle-wide / unlinked work order</option>
                {components.map((c) => (
                  <option key={c.component_id} value={c.component_id}>
                    {c.component_name} ({c.status})
                  </option>
                ))}
              </PitSelectInput>
            </FormField>
          )}

          <div className="space-y-2">
            <FormField
              id="maint-date-input"
              label="Scheduled date & time"
              required
              error={errors.maintenance_date?.message}
            >
              <PitTextInput
                id="maint-date-input"
                type="datetime-local"
                data-testid="maint-date-input"
                hasError={Boolean(errors.maintenance_date)}
                errorId="maint-date-input-error"
                {...register("maintenance_date")}
              />
            </FormField>

            <label className="inline-flex items-center gap-2 text-[11px] font-mono text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                data-testid="maint-log-completed-checkbox"
                className="h-3.5 w-3.5 accent-emerald-500"
                {...register("log_as_completed")}
              />
              <span>Log as already completed (permits past date &amp; deducts parts now)</span>
            </label>
          </div>

          <FormField
            id="maint-description-input"
            label="Work order description"
            required
            hint="1-500 chars"
            error={errors.description?.message}
          >
            <PitTextArea
              id="maint-description-input"
              rows={3}
              data-testid="maint-description-input"
              placeholder="E.g., Replace brake pads & inspect MGU-K energy storage units..."
              hasError={Boolean(errors.description)}
              errorId="maint-description-input-error"
              {...register("description")}
            />
          </FormField>

          {/* Planned Spare Parts (deducted on completion) */}
          <div className="border border-slate-800 bg-slate-900/50 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">
                Planned spare parts (optional)
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                Deducted upon completion
              </span>
            </div>

            <div className="flex gap-2">
              <select
                aria-label="Select spare part to plan"
                data-testid="maint-part-picker"
                value={pickerPartId}
                onChange={(e) => setPickerPartId(e.target.value)}
                className="flex-1 border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-ferrari-red"
              >
                <option value="">Choose spare part…</option>
                {spareParts.map((sp) => (
                  <option key={sp.spare_part_id} value={sp.spare_part_id}>
                    {sp.name} — Qty {sp.quantity}
                    {sp.is_low_stock ? " [LOW STOCK]" : ""}
                  </option>
                ))}
              </select>
              <input
                type="number"
                aria-label="Planned part quantity"
                data-testid="maint-part-qty"
                min={1}
                step={1}
                value={pickerQty}
                onChange={(e) => setPickerQty(Math.max(1, Number(e.target.value) || 1))}
                className="w-20 border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-ferrari-red"
              />
              <button
                type="button"
                data-testid="maint-add-part-btn"
                onClick={handleAddPart}
                disabled={!pickerPartId}
                className="border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-mono font-semibold text-slate-100 hover:bg-slate-700 disabled:opacity-40"
              >
                <Plus size={13} aria-hidden="true" />
              </button>
            </div>

            {plannedParts.length > 0 && (
              <ul className="space-y-1.5">
                {plannedParts.map((pp) => {
                  const sp = partsMap.get(pp.spare_part_id);
                  const short = sp ? sp.quantity < pp.quantity_planned : false;
                  return (
                    <li
                      key={pp.spare_part_id}
                      className="flex items-center justify-between border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs font-mono"
                    >
                      <span className="text-slate-200">
                        {sp?.name ?? pp.spare_part_id} × {pp.quantity_planned}
                        {short && (
                          <span className="ml-2 text-[10px] text-amber font-bold">
                            (Stock: {sp?.quantity ?? 0} — short at completion)
                          </span>
                        )}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${sp?.name ?? "part"}`}
                        onClick={() =>
                          setPlannedParts((prev) =>
                            prev.filter((item) => item.spare_part_id !== pp.spare_part_id)
                          )
                        }
                        className="text-slate-500 hover:text-red-400"
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {plannedWarnings.length > 0 && (
              <div
                role="status"
                data-testid="maint-planned-parts-warning"
                className="border border-amber/40 bg-amber/10 px-3 py-2 text-[11px] font-mono text-amber flex items-start gap-2"
              >
                <AlertTriangle size={14} className="shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <span className="font-bold">Low stock / potential shortfall notice:</span>{" "}
                  {plannedWarnings
                    .map(
                      (w) =>
                        `${w.name} (${w.wouldShort ? `need ${w.planned}, only ${w.available} available` : `low stock: ${w.available}`})`
                    )
                    .join("; ")}
                  . Scheduling remains allowed; restock before completion or use an audited override.
                </div>
              </div>
            )}
          </div>

          {/* Checklist steps snapshot for this work order */}
          <div className="border border-slate-800 bg-slate-900/50 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">
                Work-order checklist ({checklistItems.length}/30)
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                Snapshot saved with order
              </span>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                aria-label="Add checklist step"
                data-testid="maint-add-step-input"
                value={newStepText}
                onChange={(e) => setNewStepText(e.target.value)}
                placeholder="Add custom checklist step (3-200 chars)…"
                className="flex-1 border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-ferrari-red"
              />
              <button
                type="button"
                data-testid="maint-add-step-btn"
                onClick={handleAddChecklistStep}
                disabled={newStepText.trim().length < 3 || checklistItems.length >= 30}
                className="border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-mono text-slate-100 hover:bg-slate-700 disabled:opacity-40"
              >
                <Plus size={13} aria-hidden="true" />
              </button>
            </div>

            {checklistItems.length > 0 && (
              <ul className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {checklistItems.map((step, idx) => (
                  <li
                    key={idx}
                    className="flex items-center gap-1.5 border border-slate-800 bg-slate-950 px-2 py-1 text-xs font-mono text-slate-200"
                  >
                    <span className="text-slate-500 w-5 shrink-0">{idx + 1}.</span>
                    <input
                      type="text"
                      aria-label={`Edit work-order checklist step ${idx + 1}`}
                      data-testid={`maint-checklist-step-${idx}`}
                      value={step}
                      onChange={(e) =>
                        setChecklistItems((prev) =>
                          prev.map((item, i) => (i === idx ? e.target.value : item))
                        )
                      }
                      className="flex-1 bg-transparent text-xs font-mono text-slate-100 focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label={`Move work-order step ${idx + 1} up`}
                      disabled={idx === 0}
                      onClick={() => handleMoveChecklistStep(idx, -1)}
                      className="text-slate-400 hover:text-slate-200 disabled:opacity-30"
                    >
                      <ArrowUp size={12} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move work-order step ${idx + 1} down`}
                      disabled={idx === checklistItems.length - 1}
                      onClick={() => handleMoveChecklistStep(idx, 1)}
                      className="text-slate-400 hover:text-slate-200 disabled:opacity-30"
                    >
                      <ArrowDown size={12} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove work-order step ${idx + 1}`}
                      onClick={() =>
                        setChecklistItems((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-slate-500 hover:text-red-400"
                    >
                      <Trash2 size={12} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {serverErr && (
            <p role="alert" className="flex items-center gap-1.5 text-xs text-red-400 font-mono">
              <AlertCircle size={13} aria-hidden="true" /> {serverErr}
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
