"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Filter,
  History,
  Package,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Wrench,
  X,
} from "lucide-react";
import { Suspense, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { useSearchParams } from "next/navigation";
import {
  FormField,
  PitSelectInput,
  PitTextArea,
  PitTextInput,
} from "@/components/forms/FormFields";
import { ForbiddenAccessCard } from "@/components/auth/ForbiddenAccessCard";
import { EmptySectorHUD } from "@/components/ui/EmptySectorHUD";
import { StatCard } from "@/components/ui/StatCard";
import { fetchMe } from "@/features/auth/api/authApi";
import { getRouteForRole } from "@/features/auth/schemas/loginSchema";
import { useQuery } from "@tanstack/react-query";
import {
  useAdjustStock,
  useArchiveSparePart,
  useCreateSparePart,
  usePartMovements,
  useReceiveStock,
  useRestoreSparePart,
  useSpareParts,
  useUpdateSparePart,
  type SparePart,
} from "@/features/mechanic/api/mechanicApi";
import { BLUEPRINT_PARTS } from "@/features/mechanic/blueprintRegistry";
import {
  adjustStockSchema,
  receiveStockSchema,
  sparePartCreateSchema,
  sparePartEditSchema,
  type AdjustStockFormValues,
  type ReceiveStockFormValues,
  type SparePartCreateFormValues,
  type SparePartEditFormValues,
} from "@/features/mechanic/schemas/mechanicSchemas";
import { extractApiError } from "@/lib/validation";

const MOVEMENT_REASON_LABELS: Record<string, string> = {
  received: "Received",
  used_in_maintenance: "Used in maintenance",
  adjustment: "Adjustment",
  correction: "Correction",
};

function SparePartModal({
  mode,
  part,
  onClose,
}: {
  mode: "create" | "edit";
  part?: SparePart;
  onClose: () => void;
}) {
  const createMutation = useCreateSparePart();
  const updateMutation = useUpdateSparePart();
  const [serverErr, setServerErr] = useState("");

  const isCreate = mode === "create";
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<any>({
    resolver: zodResolver(isCreate ? sparePartCreateSchema : sparePartEditSchema) as any,
    mode: "onChange",
    defaultValues: isCreate
      ? {
          name: "",
          part_number: "",
          part_key: "",
          quantity: 0,
          low_stock_threshold: 2,
          supplier: "",
          notes: "",
        }
      : {
          name: part?.name ?? "",
          part_number: part?.part_number ?? "",
          part_key: part?.part_key ?? "",
          low_stock_threshold: part?.low_stock_threshold ?? 0,
          supplier: part?.supplier ?? "",
          notes: part?.notes ?? "",
        },
  });

  const onSubmit = handleSubmit((values) => {
    setServerErr("");
    if (isCreate) {
      const parsed = sparePartCreateSchema.parse(values);
      createMutation.mutate(parsed, {
        onSuccess: onClose,
        onError: (err) => setServerErr(extractApiError(err, "Failed to add spare part.").message),
      });
    } else if (part) {
      const parsed = sparePartEditSchema.parse(values);
      updateMutation.mutate(
        { sparePartId: part.spare_part_id, payload: parsed },
        {
          onSuccess: onClose,
          onError: (err) => setServerErr(extractApiError(err, "Failed to update spare part.").message),
        }
      );
    }
  });

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isCreate ? "Add spare part" : "Edit spare part"}
      data-testid="spare-part-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-lg border-2 border-slate-800 bg-slate-950 border-l-2 border-l-ferrari-red">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5 bg-slate-900/60">
          <div className="flex items-center gap-2">
            <Package size={16} className="text-ferrari-red" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-100">
              {isCreate ? "Register new spare part" : `Edit part — ${part?.name}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close spare part dialog"
            className="text-slate-500 hover:text-slate-200 transition-colors"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-4 p-5 font-sans" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              id="sp-name"
              label="Part name"
              required
              hint="2-80 chars"
              error={errors.name?.message as string | undefined}
            >
              <PitTextInput
                id="sp-name"
                data-testid="sp-name-input"
                placeholder="e.g. Front wing endplate"
                hasError={Boolean(errors.name)}
                errorId="sp-name-error"
                {...register("name")}
              />
            </FormField>

            <FormField
              id="sp-part-number"
              label="Part number"
              hint="Unique if set"
              error={errors.part_number?.message as string | undefined}
            >
              <PitTextInput
                id="sp-part-number"
                data-testid="sp-part-number-input"
                placeholder="e.g. RB20-FW-EP01"
                hasError={Boolean(errors.part_number)}
                errorId="sp-part-number-error"
                {...register("part_number")}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              id="sp-part-key"
              label="Blueprint subsystem"
              error={errors.part_key?.message as string | undefined}
            >
              <PitSelectInput
                id="sp-part-key"
                data-testid="sp-part-key-select"
                hasError={Boolean(errors.part_key)}
                errorId="sp-part-key-error"
                {...register("part_key")}
              >
                <option value="">Unlinked / general stock</option>
                {BLUEPRINT_PARTS.map((bp) => (
                  <option key={bp.part_key} value={bp.part_key}>
                    {bp.display_name} ({bp.part_key})
                  </option>
                ))}
              </PitSelectInput>
            </FormField>

            <FormField
              id="sp-supplier"
              label="Supplier"
              hint="Max 80 chars"
              error={errors.supplier?.message as string | undefined}
            >
              <PitTextInput
                id="sp-supplier"
                data-testid="sp-supplier-input"
                placeholder="e.g. Milton Keynes Composite"
                hasError={Boolean(errors.supplier)}
                errorId="sp-supplier-error"
                {...register("supplier")}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {isCreate ? (
              <FormField
                id="sp-quantity"
                label="Initial stock quantity"
                required
                error={(errors as any).quantity?.message as string | undefined}
              >
                <PitTextInput
                  id="sp-quantity"
                  type="number"
                  min={0}
                  step={1}
                  data-testid="sp-quantity-input"
                  hasError={Boolean((errors as any).quantity)}
                  errorId="sp-quantity-error"
                  {...register("quantity" as any)}
                />
              </FormField>
            ) : (
              <div className="border border-slate-800 bg-slate-900/60 px-3 py-2 font-mono text-xs">
                <span className="block text-[10px] text-slate-400">Current quantity</span>
                <span className="text-sm font-bold text-slate-100">{part?.quantity}</span>
                <span className="block text-[10px] text-slate-500 mt-0.5">
                  Use Receive / Adjust to change stock
                </span>
              </div>
            )}

            <FormField
              id="sp-threshold"
              label="Low-stock threshold"
              required
              error={errors.low_stock_threshold?.message as string | undefined}
            >
              <PitTextInput
                id="sp-threshold"
                type="number"
                min={0}
                step={1}
                data-testid="sp-threshold-input"
                hasError={Boolean(errors.low_stock_threshold)}
                errorId="sp-threshold-error"
                {...register("low_stock_threshold")}
              />
            </FormField>
          </div>

          <FormField
            id="sp-notes"
            label="Technical notes"
            hint="Max 500 chars"
            error={errors.notes?.message as string | undefined}
          >
            <PitTextArea
              id="sp-notes"
              rows={2}
              data-testid="sp-notes-input"
              placeholder="Specification, torque kit contents, or storage bay..."
              hasError={Boolean(errors.notes)}
              errorId="sp-notes-error"
              {...register("notes")}
            />
          </FormField>

          {serverErr && (
            <p role="alert" className="flex items-center gap-1.5 text-xs font-mono text-red-400">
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
              data-testid="sp-submit-btn"
              disabled={isPending}
              className="flex-1 border border-ferrari-red bg-ferrari-red py-2 text-xs font-mono font-semibold text-white hover:bg-ferrari-red/90 disabled:opacity-60 transition-colors"
            >
              {isPending ? "Saving…" : isCreate ? "Create spare part" : "Save changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ReceiveStockModal({ part, onClose }: { part: SparePart; onClose: () => void }) {
  const receiveMutation = useReceiveStock();
  const [serverErr, setServerErr] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ReceiveStockFormValues>({
    resolver: zodResolver(receiveStockSchema),
    mode: "onChange",
    defaultValues: { quantity: 1, note: "" },
  });

  const onSubmit = handleSubmit((values) => {
    setServerErr("");
    const parsed = receiveStockSchema.parse(values);
    receiveMutation.mutate(
      { sparePartId: part.spare_part_id, payload: parsed },
      {
        onSuccess: onClose,
        onError: (err) => setServerErr(extractApiError(err, "Failed to receive stock.").message),
      }
    );
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Receive spare part stock"
      data-testid="receive-stock-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-md border-2 border-slate-800 bg-slate-950 border-l-2 border-l-emerald-500">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5 bg-slate-900/60">
          <div className="flex items-center gap-2">
            <ArrowDownLeft size={16} className="text-emerald-400" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-100">Receive stock — {part.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receive stock dialog"
            className="text-slate-500 hover:text-slate-200"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <form onSubmit={onSubmit} className="space-y-4 p-5 font-sans" noValidate>
          <p className="text-xs font-mono text-slate-400">
            Current stock: <strong className="text-slate-100">{part.quantity}</strong> (Low-stock threshold:{" "}
            {part.low_stock_threshold})
          </p>
          <FormField
            id="recv-qty"
            label="Quantity received"
            required
            error={errors.quantity?.message}
          >
            <PitTextInput
              id="recv-qty"
              type="number"
              min={1}
              step={1}
              data-testid="recv-qty-input"
              hasError={Boolean(errors.quantity)}
              errorId="recv-qty-error"
              {...register("quantity")}
            />
          </FormField>
          <FormField
            id="recv-note"
            label="Delivery reference / note"
            hint="Optional, max 300 chars"
            error={errors.note?.message}
          >
            <PitTextInput
              id="recv-note"
              data-testid="recv-note-input"
              placeholder="e.g. Freight shipment batch #44"
              hasError={Boolean(errors.note)}
              errorId="recv-note-error"
              {...register("note")}
            />
          </FormField>
          {serverErr && (
            <p role="alert" className="flex items-center gap-1.5 text-xs font-mono text-red-400">
              <AlertCircle size={13} aria-hidden="true" /> {serverErr}
            </p>
          )}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 border border-slate-700 bg-slate-900 py-2 text-xs font-mono text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="recv-submit-btn"
              disabled={receiveMutation.isPending}
              className="flex-1 border border-emerald-500 bg-emerald-600 py-2 text-xs font-mono font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
            >
              {receiveMutation.isPending ? "Recording…" : "Confirm receipt"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AdjustStockModal({ part, onClose }: { part: SparePart; onClose: () => void }) {
  const adjustMutation = useAdjustStock();
  const [serverErr, setServerErr] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AdjustStockFormValues>({
    resolver: zodResolver(adjustStockSchema),
    mode: "onChange",
    defaultValues: { delta: -1, reason: "adjustment", note: "" },
  });

  const onSubmit = handleSubmit((values) => {
    setServerErr("");
    const parsed = adjustStockSchema.parse(values);
    adjustMutation.mutate(
      { sparePartId: part.spare_part_id, payload: parsed },
      {
        onSuccess: onClose,
        onError: (err) => setServerErr(extractApiError(err, "Failed to adjust stock.").message),
      }
    );
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Adjust spare part stock"
      data-testid="adjust-stock-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-md border-2 border-slate-800 bg-slate-950 border-l-2 border-l-amber">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5 bg-slate-900/60">
          <div className="flex items-center gap-2">
            <SlidersHorizontal size={16} className="text-amber" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-100">Adjust stock — {part.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close adjust stock dialog"
            className="text-slate-500 hover:text-slate-200"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <form onSubmit={onSubmit} className="space-y-4 p-5 font-sans" noValidate>
          <p className="text-xs font-mono text-slate-400">
            Current quantity: <strong className="text-slate-100">{part.quantity}</strong>. Resulting quantity cannot
            drop below 0.
          </p>
          <div className="grid grid-cols-2 gap-4">
            <FormField id="adj-delta" label="Signed delta" required error={errors.delta?.message}>
              <PitTextInput
                id="adj-delta"
                type="number"
                step={1}
                data-testid="adj-delta-input"
                hasError={Boolean(errors.delta)}
                errorId="adj-delta-error"
                {...register("delta")}
              />
            </FormField>
            <FormField id="adj-reason-type" label="Movement type" required error={errors.reason?.message}>
              <PitSelectInput
                id="adj-reason-type"
                data-testid="adj-type-select"
                hasError={Boolean(errors.reason)}
                errorId="adj-reason-type-error"
                {...register("reason")}
              >
                <option value="adjustment">Adjustment</option>
                <option value="correction">Stocktake correction</option>
              </PitSelectInput>
            </FormField>
          </div>
          <FormField
            id="adj-note"
            label="Audit reason"
            required
            hint="3-300 chars"
            error={errors.note?.message}
          >
            <PitTextArea
              id="adj-note"
              rows={2}
              data-testid="adj-note-input"
              placeholder="e.g. Damaged during transport inspection"
              hasError={Boolean(errors.note)}
              errorId="adj-note-error"
              {...register("note")}
            />
          </FormField>
          {serverErr && (
            <p role="alert" className="flex items-center gap-1.5 text-xs font-mono text-red-400">
              <AlertCircle size={13} aria-hidden="true" /> {serverErr}
            </p>
          )}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 border border-slate-700 bg-slate-900 py-2 text-xs font-mono text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="adj-submit-btn"
              disabled={adjustMutation.isPending}
              className="flex-1 border border-amber bg-amber/90 py-2 text-xs font-mono font-semibold text-slate-950 hover:bg-amber disabled:opacity-60"
            >
              {adjustMutation.isPending ? "Applying…" : "Apply adjustment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function MovementHistoryDrawer({ part, onClose }: { part: SparePart; onClose: () => void }) {
  const { data: movements = [], isLoading, error } = usePartMovements(part.spare_part_id);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Movement history for ${part.name}`}
      data-testid="movement-history-drawer"
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg h-full border-l-2 border-slate-800 bg-slate-950 flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4 bg-slate-900/60">
          <div>
            <div className="flex items-center gap-2">
              <History size={16} className="text-cyan-400" aria-hidden="true" />
              <h2 className="text-sm font-bold text-slate-100">Stock movement ledger</h2>
            </div>
            <p className="text-xs font-mono text-slate-400 mt-0.5">
              {part.name} {part.part_number ? `(${part.part_number})` : ""} · Qty: {part.quantity}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close movement history drawer"
            className="text-slate-500 hover:text-slate-200 p-1"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {isLoading ? (
            <p className="font-mono text-xs text-slate-400">Loading stock movements…</p>
          ) : error ? (
            <p role="alert" className="font-mono text-xs text-red-400">
              Failed to retrieve stock movement history.
            </p>
          ) : movements.length === 0 ? (
            <EmptySectorHUD
              title="No stock movements recorded"
              description="Receive or adjust stock to create immutable movement entries."
              sectorTag="LEDGER EMPTY"
            />
          ) : (
            movements.map((mv) => {
              const isPositive = mv.delta > 0;
              return (
                <div
                  key={mv.movement_id}
                  data-testid={`movement-row-${mv.reason}`}
                  className={`border border-slate-800 bg-slate-surface p-3.5 border-l-2 ${
                    isPositive ? "border-l-emerald-500" : "border-l-amber"
                  } space-y-1.5`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-xs font-bold ${
                        isPositive ? "text-emerald-400" : "text-amber"
                      }`}
                    >
                      {isPositive ? (
                        <ArrowDownLeft size={13} aria-hidden="true" />
                      ) : (
                        <ArrowUpRight size={13} aria-hidden="true" />
                      )}
                      {isPositive ? `+${mv.delta}` : mv.delta} units
                    </span>
                    <span className="border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-mono uppercase text-slate-300">
                      {MOVEMENT_REASON_LABELS[mv.reason] ?? mv.reason}
                    </span>
                  </div>
                  {mv.note && <p className="text-xs text-slate-200">{mv.note}</p>}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-400 pt-1">
                    <span>By: {mv.user_name ?? "Mechanic"}</span>
                    <span>{new Date(mv.created_at).toLocaleString()}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

function SparePartsContent() {
  const searchParams = useSearchParams();
  const initialLowOnly = searchParams.get("low_stock") === "true";

  const [search, setSearch] = useState("");
  const [partKeyFilter, setPartKeyFilter] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(initialLowOnly);
  const [includeArchived, setIncludeArchived] = useState(false);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editTarget, setEditTarget] = useState<SparePart | null>(null);
  const [receiveTarget, setReceiveTarget] = useState<SparePart | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<SparePart | null>(null);
  const [historyTarget, setHistoryTarget] = useState<SparePart | null>(null);

  const { data: me } = useQuery({ queryKey: ["me"], queryFn: fetchMe, retry: false });
  const { data: parts = [], isLoading, error } = useSpareParts({
    search: search.trim() || undefined,
    low_stock_only: lowStockOnly,
    part_key: partKeyFilter || undefined,
    include_archived: includeArchived,
  });

  const archiveMutation = useArchiveSparePart();
  const restoreMutation = useRestoreSparePart();

  const summaryStats = useMemo(() => {
    const activeParts = parts.filter((p) => p.active);
    const lowStock = activeParts.filter((p) => p.is_low_stock).length;
    const totalUnits = activeParts.reduce((acc, p) => acc + p.quantity, 0);
    return { activeCount: activeParts.length, lowStock, totalUnits };
  }, [parts]);

  const bpNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const bp of BLUEPRINT_PARTS) m.set(bp.part_key, bp.display_name);
    return m;
  }, []);

  if ((error as any)?.response?.status === 403 || (me && me.role !== "Mechanic")) {
    return (
      <div className="py-12 flex justify-center">
        <ForbiddenAccessCard
          moduleName="Spare Parts Inventory"
          requiredPermission="spare_parts:manage (Mechanic role only)"
          userRole={me?.role ?? "Unauthorized"}
          returnUrl={getRouteForRole(me?.role)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans" data-testid="spare-parts-page">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Spare parts inventory</h1>
          <p className="mt-1 text-xs text-slate-400">
            Track team spare parts, enforce minimum thresholds, and record immutable stock movements.
          </p>
        </div>
        <button
          type="button"
          data-testid="add-spare-part-btn"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-2 border border-ferrari-red bg-ferrari-red px-4 py-2 text-xs font-mono font-semibold text-white hover:bg-ferrari-red/90 transition-colors"
        >
          <Plus size={15} aria-hidden="true" /> Add spare part
        </button>
      </div>

      {/* KPI Cards (Shared StatCard) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          testId="sp-stat-active"
          label="Active SKU lines"
          value={summaryStats.activeCount}
          icon={Package}
          borderAccentClass="border-l-cyan-500"
          iconColorClass="text-cyan-400"
        />
        <StatCard
          testId="sp-stat-low"
          label="Low-stock alerts"
          value={summaryStats.lowStock}
          icon={AlertTriangle}
          borderAccentClass={summaryStats.lowStock > 0 ? "border-l-amber" : "border-l-emerald-500"}
          iconColorClass={summaryStats.lowStock > 0 ? "text-amber" : "text-emerald-400"}
          badge={
            summaryStats.lowStock > 0
              ? { text: "Low stock", alert: true }
              : { text: "Nominal", alert: false }
          }
        />
        <StatCard
          testId="sp-stat-units"
          label="Total units on hand"
          value={summaryStats.totalUnits}
          icon={Wrench}
          borderAccentClass="border-l-emerald-500"
          iconColorClass="text-emerald-400"
        />
      </div>

      {/* Filters Toolbar */}
      <div className="border border-slate-800 bg-slate-surface p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden="true" />
          <input
            type="text"
            aria-label="Search spare parts"
            data-testid="sp-search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by part name, part number, or supplier…"
            className="w-full border border-slate-700 bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-ferrari-red"
          />
        </div>

        <div className="flex items-center gap-2 min-w-[210px]">
          <Filter size={13} className="text-slate-500 shrink-0" aria-hidden="true" />
          <select
            aria-label="Filter by blueprint subsystem"
            data-testid="sp-part-key-filter"
            value={partKeyFilter}
            onChange={(e) => setPartKeyFilter(e.target.value)}
            className="w-full border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-ferrari-red"
          >
            <option value="">All blueprint parts</option>
            {BLUEPRINT_PARTS.map((bp) => (
              <option key={bp.part_key} value={bp.part_key}>
                {bp.display_name}
              </option>
            ))}
          </select>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-mono text-slate-200 cursor-pointer select-none border border-slate-800 bg-slate-900/70 px-3 py-2">
          <input
            type="checkbox"
            data-testid="sp-low-stock-filter"
            checked={lowStockOnly}
            onChange={(e) => setLowStockOnly(e.target.checked)}
            className="h-3.5 w-3.5 accent-amber"
          />
          <span>Low stock only</span>
        </label>

        <label className="inline-flex items-center gap-2 text-xs font-mono text-slate-300 cursor-pointer select-none border border-slate-800 bg-slate-900/70 px-3 py-2">
          <input
            type="checkbox"
            data-testid="sp-archived-filter"
            checked={includeArchived}
            onChange={(e) => setIncludeArchived(e.target.checked)}
            className="h-3.5 w-3.5 accent-slate-500"
          />
          <span>Show archived</span>
        </label>
      </div>

      {/* Inventory Table */}
      {isLoading ? (
        <div className="border border-slate-800 bg-slate-surface p-10 text-center font-mono text-xs text-slate-400">
          Loading spare parts inventory…
        </div>
      ) : error ? (
        <div role="alert" className="border border-red-500/40 bg-red-950/20 p-5 font-mono text-xs text-red-400">
          Failed to load spare parts inventory. Verify Mechanic clearance.
        </div>
      ) : parts.length === 0 ? (
        <div className="border border-slate-800 bg-slate-surface">
          <EmptySectorHUD
            title="No spare parts match the active filter"
            description="Register parts to track garage stock levels and attach required components to maintenance work orders."
            sectorTag="INVENTORY EMPTY"
            actionButton={
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="border border-ferrari-red bg-ferrari-red px-4 py-2 text-xs font-mono font-semibold text-white hover:bg-ferrari-red/90"
              >
                Add first spare part
              </button>
            }
          />
        </div>
      ) : (
        <div className="border border-slate-800 bg-slate-surface overflow-x-auto">
          <table className="w-full text-left" data-testid="spare-parts-table">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950 text-xs font-semibold text-slate-400">
                <th className="py-3 px-4">Part &amp; subsystem</th>
                <th className="py-3 px-4">Part number</th>
                <th className="py-3 px-4">Stock level</th>
                <th className="py-3 px-4">Supplier</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-xs">
              {parts.map((p) => {
                const denom = Math.max(p.low_stock_threshold * 2, p.quantity, 1);
                const pct = Math.min(100, Math.round((p.quantity / denom) * 100));
                return (
                  <tr
                    key={p.spare_part_id}
                    data-testid={`spare-part-row-${p.spare_part_id}`}
                    className={`border-l-2 transition-colors hover:bg-slate-900/40 ${
                      !p.active
                        ? "border-l-slate-700 opacity-65"
                        : p.is_low_stock
                          ? "border-l-amber"
                          : "border-l-emerald-500"
                    }`}
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-100">{p.name}</div>
                      {p.part_key && (
                        <div className="text-[11px] font-mono text-cyan-400 mt-0.5">
                          {bpNameMap.get(p.part_key) ?? p.part_key}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-300">
                      {p.part_number ?? <span className="text-slate-600">—</span>}
                    </td>
                    <td className="py-3.5 px-4 min-w-[170px]">
                      <div className="flex items-center gap-2 font-mono">
                        <span className="text-sm font-bold text-slate-100 tabular-nums">{p.quantity}</span>
                        <span className="text-[10px] text-slate-500">
                          / min {p.low_stock_threshold}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-28 bg-slate-800 overflow-hidden" aria-hidden="true">
                        <div
                          className={`h-full ${
                            p.quantity === 0
                              ? "bg-red-500"
                              : p.is_low_stock
                                ? "bg-amber"
                                : "bg-emerald-500"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-300">
                      {p.supplier ?? <span className="text-slate-600">—</span>}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        {!p.active ? (
                          <span className="sharp-tag border border-slate-700 bg-slate-900 text-slate-400">
                            <Archive size={11} aria-hidden="true" /> Archived
                          </span>
                        ) : p.is_low_stock ? (
                          <span
                            data-testid={`low-stock-tag-${p.spare_part_id}`}
                            className="sharp-tag border border-amber/60 bg-amber/15 text-amber"
                          >
                            <AlertTriangle size={11} aria-hidden="true" /> Low stock
                          </span>
                        ) : (
                          <span className="sharp-tag border border-emerald-500/40 bg-emerald-950/40 text-emerald-300">
                            <CheckCircle2 size={11} aria-hidden="true" /> In stock
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5 font-mono text-[11px]">
                        {p.active && (
                          <>
                            <button
                              type="button"
                              data-testid={`receive-btn-${p.spare_part_id}`}
                              onClick={() => setReceiveTarget(p)}
                              className="border border-emerald-500/50 bg-emerald-950/40 px-2 py-1 text-emerald-300 hover:bg-emerald-900/50"
                            >
                              Receive
                            </button>
                            <button
                              type="button"
                              data-testid={`adjust-btn-${p.spare_part_id}`}
                              onClick={() => setAdjustTarget(p)}
                              className="border border-amber/50 bg-amber/10 px-2 py-1 text-amber hover:bg-amber/20"
                            >
                              Adjust
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          data-testid={`history-btn-${p.spare_part_id}`}
                          onClick={() => setHistoryTarget(p)}
                          className="border border-slate-700 bg-slate-900 px-2 py-1 text-slate-300 hover:bg-slate-800"
                        >
                          History
                        </button>
                        <button
                          type="button"
                          data-testid={`edit-btn-${p.spare_part_id}`}
                          onClick={() => setEditTarget(p)}
                          className="border border-slate-700 bg-slate-900 px-2 py-1 text-slate-300 hover:bg-slate-800"
                        >
                          Edit
                        </button>
                        {p.active ? (
                          <button
                            type="button"
                            data-testid={`archive-btn-${p.spare_part_id}`}
                            disabled={archiveMutation.isPending}
                            onClick={() => archiveMutation.mutate(p.spare_part_id)}
                            className="border border-slate-700 bg-slate-900 px-2 py-1 text-slate-400 hover:border-red-500/50 hover:text-red-300"
                          >
                            Archive
                          </button>
                        ) : (
                          <button
                            type="button"
                            data-testid={`restore-btn-${p.spare_part_id}`}
                            disabled={restoreMutation.isPending}
                            onClick={() => restoreMutation.mutate(p.spare_part_id)}
                            className="inline-flex items-center gap-1 border border-cyan-500/50 bg-cyan-950/30 px-2 py-1 text-cyan-300 hover:bg-cyan-900/40"
                          >
                            <RotateCcw size={11} aria-hidden="true" /> Restore
                          </button>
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

      {/* Modals & Ledger Drawer */}
      {showCreateModal && (
        <SparePartModal mode="create" onClose={() => setShowCreateModal(false)} />
      )}
      {editTarget && (
        <SparePartModal mode="edit" part={editTarget} onClose={() => setEditTarget(null)} />
      )}
      {receiveTarget && (
        <ReceiveStockModal part={receiveTarget} onClose={() => setReceiveTarget(null)} />
      )}
      {adjustTarget && (
        <AdjustStockModal part={adjustTarget} onClose={() => setAdjustTarget(null)} />
      )}
      {historyTarget && (
        <MovementHistoryDrawer part={historyTarget} onClose={() => setHistoryTarget(null)} />
      )}
    </div>
  );
}

export default function SparePartsPage() {
  return (
    <Suspense fallback={<div className="p-8 font-mono text-xs text-slate-500">Loading spare parts inventory…</div>}>
      <SparePartsContent />
    </Suspense>
  );
}
