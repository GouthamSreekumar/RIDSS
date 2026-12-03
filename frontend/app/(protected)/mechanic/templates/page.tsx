"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  Archive,
  ArrowDown,
  ArrowUp,
  CheckSquare,
  ClipboardList,
  Clock,
  Copy,
  Filter,
  Package,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { ForbiddenAccessCard } from "@/components/auth/ForbiddenAccessCard";
import {
  FormField,
  PitSelectInput,
  PitTextArea,
  PitTextInput,
} from "@/components/forms/FormFields";
import { EmptySectorHUD } from "@/components/ui/EmptySectorHUD";
import { StatCard } from "@/components/ui/StatCard";
import { fetchMe } from "@/features/auth/api/authApi";
import { getRouteForRole } from "@/features/auth/schemas/loginSchema";
import {
  useArchiveTemplate,
  useCreateTemplate,
  useDuplicateTemplate,
  useMaintenanceTemplates,
  useRestoreTemplate,
  useSpareParts,
  useUpdateTemplate,
  type MaintenanceTemplate,
  type PlannedPartUsageInput,
} from "@/features/mechanic/api/mechanicApi";
import { BLUEPRINT_PARTS } from "@/features/mechanic/blueprintRegistry";
import {
  maintenanceTemplateSchema,
  type MaintenanceTemplateFormValues,
} from "@/features/mechanic/schemas/mechanicSchemas";
import { extractApiError } from "@/lib/validation";

const PART_LABEL_MAP = new Map<string, string>(
  BLUEPRINT_PARTS.map((p) => [p.part_key, p.display_name])
);

function TemplateFormModal({
  mode,
  template,
  onClose,
}: {
  mode: "create" | "edit";
  template?: MaintenanceTemplate;
  onClose: () => void;
}) {
  const createMutation = useCreateTemplate();
  const updateMutation = useUpdateTemplate();
  const { data: spareParts = [] } = useSpareParts({ include_archived: false });
  const [serverErr, setServerErr] = useState("");

  const [stepsList, setStepsList] = useState<string[]>(() =>
    template && template.steps.length > 0
      ? [...template.steps].sort((a, b) => a.position - b.position).map((s) => s.text)
      : [""]
  );

  const [defaultParts, setDefaultParts] = useState<PlannedPartUsageInput[]>(() =>
    template
      ? template.default_parts.map((dp) => ({
          spare_part_id: dp.spare_part_id,
          quantity_planned: dp.quantity_planned,
        }))
      : []
  );
  const [pickerPartId, setPickerPartId] = useState("");
  const [pickerQty, setPickerQty] = useState(1);

  const isCreate = mode === "create";

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<MaintenanceTemplateFormValues>({
    resolver: zodResolver(maintenanceTemplateSchema) as any,
    mode: "onChange",
    defaultValues: {
      name: template?.name ?? "",
      description: template?.description ?? "",
      part_key: template?.part_key ?? "",
      estimated_minutes: template?.estimated_minutes ?? "",
      steps:
        template && template.steps.length > 0
          ? [...template.steps].sort((a, b) => a.position - b.position).map((s) => s.text)
          : [""],
    },
  });

  const sparePartsMap = useMemo(() => {
    const m = new Map<string, (typeof spareParts)[number]>();
    for (const sp of spareParts) m.set(sp.spare_part_id, sp);
    return m;
  }, [spareParts]);

  const syncSteps = (next: string[]) => {
    setStepsList(next);
    setValue("steps", next, { shouldValidate: true, shouldDirty: true });
  };

  const handleStepChange = (idx: number, val: string) => {
    const next = stepsList.map((s, i) => (i === idx ? val : s));
    syncSteps(next);
  };

  const handleAddStep = () => {
    if (stepsList.length >= 30) return;
    syncSteps([...stepsList, ""]);
  };

  const handleRemoveStep = (idx: number) => {
    if (stepsList.length <= 1) return;
    syncSteps(stepsList.filter((_, i) => i !== idx));
  };

  const handleMoveStep = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= stepsList.length) return;
    const next = [...stepsList];
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    syncSteps(next);
  };

  const handleAddDefaultPart = () => {
    if (!pickerPartId || pickerQty < 1) return;
    setDefaultParts((prev) => {
      const existingIdx = prev.findIndex((p) => p.spare_part_id === pickerPartId);
      if (existingIdx >= 0) {
        return prev.map((p, i) =>
          i === existingIdx ? { ...p, quantity_planned: p.quantity_planned + pickerQty } : p
        );
      }
      return [...prev, { spare_part_id: pickerPartId, quantity_planned: pickerQty }];
    });
    setPickerPartId("");
    setPickerQty(1);
  };

  const onSubmit = handleSubmit((values) => {
    setServerErr("");
    const parsed = maintenanceTemplateSchema.parse(values);
    const payload = {
      name: parsed.name,
      description: parsed.description,
      part_key: parsed.part_key,
      estimated_minutes: parsed.estimated_minutes,
      steps: parsed.steps,
      default_parts: defaultParts,
    };

    if (isCreate) {
      createMutation.mutate(payload, {
        onSuccess: onClose,
        onError: (err) => setServerErr(extractApiError(err, "Failed to create template.").message),
      });
    } else if (template) {
      updateMutation.mutate(
        { templateId: template.template_id, payload },
        {
          onSuccess: onClose,
          onError: (err) => setServerErr(extractApiError(err, "Failed to update template.").message),
        }
      );
    }
  });

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isCreate ? "Create maintenance template" : "Edit maintenance template"}
      data-testid="template-form-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 overflow-y-auto"
    >
      <div className="w-full max-w-2xl border-2 border-slate-800 bg-slate-950 border-l-2 border-l-ferrari-red my-auto">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5 bg-slate-900/60">
          <div className="flex items-center gap-2">
            <ClipboardList size={16} className="text-ferrari-red" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-100">
              {isCreate ? "Create maintenance template" : `Edit template: ${template?.name}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close template modal"
            className="text-slate-500 hover:text-slate-300 transition-colors"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-4 p-5 font-sans" noValidate>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              id="tpl-name-input"
              label="Template name"
              required
              hint="3-60 chars"
              error={errors.name?.message}
            >
              <PitTextInput
                id="tpl-name-input"
                data-testid="tpl-name-input"
                placeholder="E.g., Front brake overhaul"
                hasError={Boolean(errors.name)}
                errorId="tpl-name-input-error"
                {...register("name")}
              />
            </FormField>

            <FormField
              id="tpl-part-key-select"
              label="Linked blueprint subsystem"
              error={errors.part_key?.message}
            >
              <PitSelectInput
                id="tpl-part-key-select"
                data-testid="tpl-part-key-select"
                hasError={Boolean(errors.part_key)}
                errorId="tpl-part-key-select-error"
                {...register("part_key")}
              >
                <option value="">General / no blueprint subsystem</option>
                {BLUEPRINT_PARTS.map((bp) => (
                  <option key={bp.part_key} value={bp.part_key}>
                    {bp.display_name} ({bp.group})
                  </option>
                ))}
              </PitSelectInput>
            </FormField>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <FormField
                id="tpl-description-input"
                label="Procedure notes"
                hint="Optional, max 300"
                error={errors.description?.message}
              >
                <PitTextArea
                  id="tpl-description-input"
                  rows={2}
                  data-testid="tpl-description-input"
                  placeholder="Standard service notes and safety reminders..."
                  hasError={Boolean(errors.description)}
                  errorId="tpl-description-input-error"
                  {...register("description")}
                />
              </FormField>
            </div>
            <FormField
              id="tpl-minutes-input"
              label="Estimated duration (min)"
              hint="1-10080"
              error={errors.estimated_minutes?.message}
            >
              <PitTextInput
                id="tpl-minutes-input"
                type="number"
                min={1}
                max={10080}
                step={1}
                data-testid="tpl-minutes-input"
                placeholder="45"
                hasError={Boolean(errors.estimated_minutes)}
                errorId="tpl-minutes-input-error"
                {...register("estimated_minutes")}
              />
            </FormField>
          </div>

          {/* Checklist steps builder */}
          <div className="border border-slate-800 bg-slate-900/40 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-200">
                  Ordered checklist steps *
                </span>
                <span className="text-[11px] font-mono text-slate-400">
                  ({stepsList.length}/30 steps, 3-200 chars each)
                </span>
              </div>
              <button
                type="button"
                data-testid="tpl-add-step-btn"
                onClick={handleAddStep}
                disabled={stepsList.length >= 30}
                className="flex items-center gap-1 border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-mono text-slate-200 hover:bg-slate-700 disabled:opacity-40"
              >
                <Plus size={12} aria-hidden="true" />
                Add step
              </button>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {stepsList.map((stepVal, idx) => {
                const stepError = Array.isArray(errors.steps)
                  ? (errors.steps[idx] as any)?.message
                  : undefined;
                return (
                  <div key={idx} className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="w-6 text-right text-[11px] font-mono text-slate-400 shrink-0">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        aria-label={`Checklist step ${idx + 1}`}
                        data-testid={`tpl-step-input-${idx}`}
                        value={stepVal}
                        onChange={(e) => handleStepChange(idx, e.target.value)}
                        placeholder={`Step ${idx + 1} action (3-200 chars)…`}
                        className={`flex-1 border bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none ${
                          stepError
                            ? "border-red-500"
                            : "border-slate-700 focus:border-ferrari-red"
                        }`}
                      />
                      <button
                        type="button"
                        aria-label={`Move step ${idx + 1} up`}
                        data-testid={`tpl-step-up-${idx}`}
                        disabled={idx === 0}
                        onClick={() => handleMoveStep(idx, -1)}
                        className="border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-30"
                      >
                        <ArrowUp size={12} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move step ${idx + 1} down`}
                        data-testid={`tpl-step-down-${idx}`}
                        disabled={idx === stepsList.length - 1}
                        onClick={() => handleMoveStep(idx, 1)}
                        className="border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-30"
                      >
                        <ArrowDown size={12} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove step ${idx + 1}`}
                        data-testid={`tpl-step-remove-${idx}`}
                        disabled={stepsList.length <= 1}
                        onClick={() => handleRemoveStep(idx)}
                        className="border border-slate-700 bg-slate-900 p-1.5 text-slate-400 hover:text-red-400 disabled:opacity-30"
                      >
                        <Trash2 size={12} aria-hidden="true" />
                      </button>
                    </div>
                    {stepError && (
                      <p
                        role="alert"
                        className="pl-8 text-[11px] font-mono text-red-400"
                      >
                        {stepError}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {typeof errors.steps?.message === "string" && (
              <p
                role="alert"
                data-testid="tpl-steps-error"
                className="flex items-center gap-1.5 text-xs font-mono text-red-400"
              >
                <AlertCircle size={12} aria-hidden="true" /> {errors.steps.message}
              </p>
            )}
            {typeof (errors.steps as any)?.root?.message === "string" && (
              <p
                role="alert"
                data-testid="tpl-steps-error"
                className="flex items-center gap-1.5 text-xs font-mono text-red-400"
              >
                <AlertCircle size={12} aria-hidden="true" /> {(errors.steps as any).root.message}
              </p>
            )}
          </div>

          {/* Default spare parts */}
          <div className="border border-slate-800 bg-slate-900/40 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">
                Default spare parts (optional)
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                Pre-filled when scheduling
              </span>
            </div>

            <div className="flex gap-2">
              <select
                aria-label="Select default spare part"
                data-testid="tpl-part-picker"
                value={pickerPartId}
                onChange={(e) => setPickerPartId(e.target.value)}
                className="flex-1 border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-ferrari-red"
              >
                <option value="">Choose active spare part…</option>
                {spareParts.map((sp) => (
                  <option key={sp.spare_part_id} value={sp.spare_part_id}>
                    {sp.name} — Qty {sp.quantity}
                    {sp.is_low_stock ? " [LOW STOCK]" : ""}
                  </option>
                ))}
              </select>
              <input
                type="number"
                aria-label="Default spare part quantity"
                data-testid="tpl-part-qty"
                min={1}
                step={1}
                value={pickerQty}
                onChange={(e) => setPickerQty(Math.max(1, Number(e.target.value) || 1))}
                className="w-20 border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-ferrari-red"
              />
              <button
                type="button"
                data-testid="tpl-add-part-btn"
                onClick={handleAddDefaultPart}
                disabled={!pickerPartId}
                className="border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-mono text-slate-100 hover:bg-slate-700 disabled:opacity-40"
              >
                <Plus size={13} aria-hidden="true" />
              </button>
            </div>

            {defaultParts.length > 0 && (
              <ul className="space-y-1.5">
                {defaultParts.map((dp) => {
                  const sp = sparePartsMap.get(dp.spare_part_id);
                  return (
                    <li
                      key={dp.spare_part_id}
                      className="flex items-center justify-between border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-200"
                    >
                      <span>
                        {sp?.name ?? dp.spare_part_id} × {dp.quantity_planned}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove default part ${sp?.name ?? "part"}`}
                        onClick={() =>
                          setDefaultParts((prev) =>
                            prev.filter((item) => item.spare_part_id !== dp.spare_part_id)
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
          </div>

          {serverErr && (
            <p
              role="alert"
              data-testid="tpl-server-error"
              className="flex items-center gap-1.5 text-xs font-mono text-red-400"
            >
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
              data-testid="tpl-submit-btn"
              disabled={isPending}
              className="flex-1 border border-ferrari-red bg-ferrari-red py-2 text-xs font-mono font-semibold text-white hover:bg-ferrari-red/90 disabled:opacity-60 transition-colors"
            >
              {isPending
                ? "Saving…"
                : isCreate
                  ? "Create template"
                  : "Save changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function MaintenanceTemplatesPage() {
  const [search, setSearch] = useState("");
  const [partFilter, setPartFilter] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<MaintenanceTemplate | null>(null);
  const [actionError, setActionError] = useState("");

  const { data: me } = useQuery({ queryKey: ["auth-me"], queryFn: fetchMe });
  const {
    data: templates = [],
    isLoading,
    error,
  } = useMaintenanceTemplates({
    search: search.trim() || undefined,
    part_key: partFilter || undefined,
    include_archived: showArchived,
  });

  const duplicateMutation = useDuplicateTemplate();
  const archiveMutation = useArchiveTemplate();
  const restoreMutation = useRestoreTemplate();

  const stats = useMemo(() => {
    const activeCount = templates.filter((t) => t.active).length;
    const archivedCount = templates.filter((t) => !t.active).length;
    const totalSteps = templates.reduce((acc, t) => acc + t.step_count, 0);
    return {
      total: templates.length,
      activeCount,
      archivedCount,
      totalSteps,
    };
  }, [templates]);

  const forbidden =
    (error as any)?.response?.status === 403 || (me && me.role !== "Mechanic");

  if (forbidden) {
    return (
      <div className="p-6">
        <ForbiddenAccessCard
          requiredPermission="maintenance_templates:manage"
          userRole={me?.role}
          moduleName="Maintenance templates"
          returnUrl={getRouteForRole(me?.role ?? "Mechanic")}
        />
      </div>
    );
  }

  const filterActive = Boolean(search.trim() || partFilter || showArchived);

  return (
    <div data-testid="templates-page" className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-slate-400">
            Pit garage standard procedures
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-100">
            Maintenance templates
          </h1>
        </div>

        <button
          type="button"
          data-testid="create-template-btn"
          onClick={() => {
            setActionError("");
            setShowCreateModal(true);
          }}
          className="flex items-center gap-2 border border-ferrari-red bg-ferrari-red px-4 py-2 text-xs font-mono font-semibold text-white hover:bg-ferrari-red/90 transition-colors"
        >
          <Plus size={14} aria-hidden="true" />
          New template
        </button>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Visible templates"
          value={stats.total}
          subtext="Team standard library"
          icon={ClipboardList}
          borderAccentClass="border-l-slate-500"
          iconColorClass="text-slate-400"
        />
        <StatCard
          label="Active templates"
          value={stats.activeCount}
          subtext="Ready for scheduling"
          icon={CheckSquare}
          borderAccentClass="border-l-emerald-500"
          iconColorClass="text-emerald-400"
        />
        <StatCard
          label="Checklist steps"
          value={stats.totalSteps}
          subtext="Across loaded templates"
          icon={Wrench}
          borderAccentClass="border-l-amber"
          iconColorClass="text-amber"
        />
        <StatCard
          label="Archived templates"
          value={stats.archivedCount}
          subtext={showArchived ? "Included in list" : "Toggle filter to inspect"}
          icon={Archive}
          borderAccentClass="border-l-red-500"
          iconColorClass="text-red-400"
        />
      </div>

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center gap-3 border border-slate-800 bg-slate-900/60 p-3.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Search templates"
            data-testid="templates-search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search template name or description…"
            className="w-full border border-slate-700 bg-slate-950 pl-8 pr-3 py-1.5 text-xs font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-ferrari-red"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter size={13} className="text-slate-400" aria-hidden="true" />
          <select
            aria-label="Filter by blueprint subsystem"
            data-testid="templates-part-filter"
            value={partFilter}
            onChange={(e) => setPartFilter(e.target.value)}
            className="border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-ferrari-red"
          >
            <option value="">All blueprint subsystems</option>
            {BLUEPRINT_PARTS.map((bp) => (
              <option key={bp.part_key} value={bp.part_key}>
                {bp.display_name}
              </option>
            ))}
          </select>
        </div>

        <label className="inline-flex items-center gap-2 border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs font-mono text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            data-testid="templates-show-archived"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="h-3.5 w-3.5 accent-ferrari-red"
          />
          <span>Show archived</span>
        </label>
      </div>

      {actionError && (
        <div
          role="alert"
          className="border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs font-mono text-red-400 flex items-center gap-2"
        >
          <AlertCircle size={14} aria-hidden="true" /> {actionError}
        </div>
      )}

      {/* Templates Grid */}
      {isLoading ? (
        <div className="border border-slate-800 bg-slate-900/40 p-8 text-center text-xs font-mono text-slate-400">
          Loading maintenance templates…
        </div>
      ) : templates.length === 0 ? (
        <div className="border border-slate-800 bg-slate-900/40">
          <EmptySectorHUD
            title={filterActive ? "No templates match active filters" : "No maintenance templates yet"}
            description={
              filterActive
                ? "Try clearing your search or subsystem filter to inspect existing templates."
                : "Create repeatable step-by-step inspection and overhaul procedures for pit crew work orders."
            }
            filterActive={filterActive}
            onClearFilter={() => {
              setSearch("");
              setPartFilter("");
              setShowArchived(false);
            }}
            clearFilterLabel="Reset template filters"
            actionButton={
              !filterActive && (
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="border border-ferrari-red bg-ferrari-red px-4 py-2 text-xs font-mono font-semibold text-white hover:bg-ferrari-red/90"
                >
                  Create first template
                </button>
              )
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {templates.map((tpl) => {
            const partLabel = tpl.part_key
              ? PART_LABEL_MAP.get(tpl.part_key) ?? tpl.part_key
              : null;
            return (
              <div
                key={tpl.template_id}
                data-testid={`template-card-${tpl.template_id}`}
                className={`border border-slate-800 bg-slate-900/60 p-4 space-y-3 border-l-2 ${
                  tpl.active ? "border-l-emerald-500" : "border-l-slate-500 opacity-80"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-bold text-slate-100">{tpl.name}</h2>
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-mono border ${
                          tpl.active
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                            : "border-slate-600 bg-slate-800 text-slate-300"
                        }`}
                      >
                        {tpl.active ? "Active" : "Archived"}
                      </span>
                      {partLabel && (
                        <span className="px-1.5 py-0.5 text-[10px] font-mono border border-slate-700 bg-slate-950 text-slate-300">
                          {partLabel}
                        </span>
                      )}
                    </div>
                    {tpl.description && (
                      <p className="text-xs text-slate-400">{tpl.description}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
                    {tpl.estimated_minutes && (
                      <span className="inline-flex items-center gap-1 border border-slate-800 bg-slate-950 px-2 py-0.5">
                        <Clock size={11} aria-hidden="true" /> {tpl.estimated_minutes} min
                      </span>
                    )}
                    <span className="border border-slate-800 bg-slate-950 px-2 py-0.5 text-slate-200">
                      {tpl.step_count} {tpl.step_count === 1 ? "step" : "steps"}
                    </span>
                  </div>
                </div>

                {/* Ordered steps preview */}
                <div className="border border-slate-800/80 bg-slate-950/70 p-2.5 space-y-1">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                    Checklist procedure
                  </div>
                  <ol className="space-y-1 text-xs font-mono text-slate-300">
                    {tpl.steps.slice(0, 5).map((s) => (
                      <li key={s.step_id} className="flex items-start gap-2">
                        <span className="text-slate-500 w-4 shrink-0">{s.position}.</span>
                        <span>{s.text}</span>
                      </li>
                    ))}
                    {tpl.steps.length > 5 && (
                      <li className="text-[11px] text-slate-500 pl-6">
                        +{tpl.steps.length - 5} more steps…
                      </li>
                    )}
                  </ol>
                </div>

                {/* Default parts preview */}
                {tpl.default_parts.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <Package size={11} aria-hidden="true" /> Parts:
                    </span>
                    {tpl.default_parts.map((dp) => (
                      <span
                        key={dp.template_part_id}
                        className={`border px-2 py-0.5 ${
                          dp.is_low_stock
                            ? "border-amber/50 bg-amber/10 text-amber"
                            : "border-slate-700 bg-slate-950 text-slate-200"
                        }`}
                      >
                        {dp.part_name} × {dp.quantity_planned}
                        {dp.is_low_stock ? " (Low stock)" : ""}
                      </span>
                    ))}
                  </div>
                )}

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-800 pt-2.5">
                  <button
                    type="button"
                    data-testid={`template-edit-btn-${tpl.template_id}`}
                    onClick={() => {
                      setActionError("");
                      setEditingTemplate(tpl);
                    }}
                    className="border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-mono text-slate-200 hover:bg-slate-800"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    data-testid={`template-duplicate-btn-${tpl.template_id}`}
                    disabled={duplicateMutation.isPending}
                    onClick={() => {
                      setActionError("");
                      duplicateMutation.mutate(tpl.template_id, {
                        onError: (err) =>
                          setActionError(extractApiError(err, "Failed to duplicate template.").message),
                      });
                    }}
                    className="inline-flex items-center gap-1 border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-mono text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                  >
                    <Copy size={11} aria-hidden="true" /> Duplicate
                  </button>
                  {tpl.active ? (
                    <button
                      type="button"
                      data-testid={`template-archive-btn-${tpl.template_id}`}
                      disabled={archiveMutation.isPending}
                      onClick={() => {
                        setActionError("");
                        archiveMutation.mutate(tpl.template_id, {
                          onError: (err) =>
                            setActionError(extractApiError(err, "Failed to archive template.").message),
                        });
                      }}
                      className="inline-flex items-center gap-1 border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-mono text-slate-300 hover:text-amber hover:border-amber/50 disabled:opacity-50"
                    >
                      <Archive size={11} aria-hidden="true" /> Archive
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid={`template-restore-btn-${tpl.template_id}`}
                      disabled={restoreMutation.isPending}
                      onClick={() => {
                        setActionError("");
                        restoreMutation.mutate(tpl.template_id, {
                          onError: (err) =>
                            setActionError(extractApiError(err, "Failed to restore template.").message),
                        });
                      }}
                      className="inline-flex items-center gap-1 border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-mono text-emerald-400 hover:bg-emerald-500/20 disabled:opacity-50"
                    >
                      <RotateCcw size={11} aria-hidden="true" /> Restore
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showCreateModal && (
        <TemplateFormModal
          mode="create"
          onClose={() => setShowCreateModal(false)}
        />
      )}

      {editingTemplate && (
        <TemplateFormModal
          mode="edit"
          template={editingTemplate}
          onClose={() => setEditingTemplate(null)}
        />
      )}
    </div>
  );
}
