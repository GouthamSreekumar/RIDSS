"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  Flag,
  LayoutGrid,
  List,
  Package,
  Play,
  Plus,
  Wrench,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { formatLocalDatetimeInput, parsePlainDate, todayLocalDateString } from "@/lib/dates";
import { ForbiddenAccessCard } from "@/components/auth/ForbiddenAccessCard";
import {
  FormField,
  PitTextArea,
  PitTextInput,
} from "@/components/forms/FormFields";
import { ScheduleMaintenanceModal } from "@/components/mechanic/ScheduleMaintenanceModal";
import { EmptySectorHUD } from "@/components/ui/EmptySectorHUD";
import { StatCard } from "@/components/ui/StatCard";
import { fetchMe } from "@/features/auth/api/authApi";
import { getRouteForRole } from "@/features/auth/schemas/loginSchema";
import {
  useMechanicCalendar,
  useMechanicVehicles,
  useRescheduleMaintenance,
  useUpdateMaintenanceStatus,
  type MaintenanceCalendarItem,
} from "@/features/mechanic/api/mechanicApi";
import { BLUEPRINT_PARTS } from "@/features/mechanic/blueprintRegistry";
import {
  rescheduleMaintenanceSchema,
  type RescheduleMaintenanceFormValues,
} from "@/features/mechanic/schemas/mechanicSchemas";
import { extractApiError } from "@/lib/validation";

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function toLocalIsoDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function toLocalCalendarRangeForMonth(year: number, monthIndex: number) {
  const firstOfMonth = new Date(year, monthIndex, 1, 0, 0, 0, 0);
  // Monday=0 .. Sunday=6
  const leadDays = (firstOfMonth.getDay() + 6) % 7;
  const gridStart = new Date(year, monthIndex, 1 - leadDays, 0, 0, 0, 0);
  const lastOfMonth = new Date(year, monthIndex + 1, 0, 0, 0, 0, 0);
  const trailDays = 6 - ((lastOfMonth.getDay() + 6) % 7);
  const gridEnd = new Date(year, monthIndex + 1, trailDays, 23, 59, 59, 999);

  const days: Date[] = [];
  const cursor = new Date(gridStart);
  while (cursor <= gridEnd) {
    days.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  return {
    days,
    startStr: gridStart.toISOString(),
    endStr: gridEnd.toISOString(),
    monthLabel: firstOfMonth.toLocaleString("en-US", {
      month: "long",
      year: "numeric",
    }),
  };
}

function getStatusBadgeProps(item: MaintenanceCalendarItem) {
  if (item.is_overdue) {
    return {
      shortTag: "OVERDUE",
      cls: "border-red-500/60 bg-red-950/60 text-red-200 border-l-2 border-l-red-500",
    };
  }
  if (item.status === "in_progress") {
    return {
      shortTag: "WIP",
      cls: "border-amber/50 bg-amber/15 text-amber border-l-2 border-l-amber",
    };
  }
  if (item.status === "completed") {
    return {
      shortTag: "DONE",
      cls: "border-emerald-500/40 bg-emerald-950/40 text-emerald-300 border-l-2 border-l-emerald-500",
    };
  }
  return {
    shortTag: "SCH",
    cls: "border-cyan-500/40 bg-cyan-950/40 text-cyan-200 border-l-2 border-l-cyan-400",
  };
}

function CalendarEventModal({
  item,
  onClose,
}: {
  item: MaintenanceCalendarItem;
  onClose: () => void;
}) {
  const rescheduleMutation = useRescheduleMaintenance();
  const updateStatusMutation = useUpdateMaintenanceStatus();
  const [serverErr, setServerErr] = useState("");

  const isCompleted = item.status === "completed";
  const localDatetimeDefault = useMemo(() => {
    const d = new Date(item.maintenance_date);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`;
  }, [item.maintenance_date]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RescheduleMaintenanceFormValues>({
    resolver: zodResolver(rescheduleMaintenanceSchema) as any,
    mode: "onChange",
    defaultValues: {
      maintenance_date: localDatetimeDefault,
      description: item.description ?? "",
    },
  });

  const onSubmit = handleSubmit((values) => {
    setServerErr("");
    rescheduleMutation.mutate(
      {
        maintenanceId: item.maintenance_id,
        payload: {
          maintenance_date: new Date(values.maintenance_date).toISOString(),
          description: values.description ? values.description.trim() : null,
        },
      },
      {
        onSuccess: onClose,
        onError: (err) =>
          setServerErr(extractApiError(err, "Failed to reschedule work order.").message),
      }
    );
  });

  const handleStartWork = () => {
    setServerErr("");
    updateStatusMutation.mutate(
      { maintenanceId: item.maintenance_id, payload: { status: "in_progress" } },
      {
        onSuccess: onClose,
        onError: (err) =>
          setServerErr(extractApiError(err, "Failed to start work order.").message),
      }
    );
  };

  const badge = getStatusBadgeProps(item);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Work-order schedule details"
      data-testid="calendar-event-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 overflow-y-auto"
    >
      <div className="w-full max-w-lg border-2 border-slate-800 bg-slate-950 border-l-2 border-l-ferrari-red my-auto">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5 bg-slate-900/60">
          <div className="flex items-center gap-2">
            <CalendarDays size={16} className="text-ferrari-red" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-100">Work-order schedule</h2>
            <span className={`px-1.5 py-0.5 text-[10px] font-mono font-bold ${badge.cls}`}>
              {badge.shortTag}
            </span>
          </div>
          <button
            type="button"
            aria-label="Close work-order schedule modal"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-300 transition-colors"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4 font-sans text-xs">
          <div className="grid grid-cols-2 gap-3 border border-slate-800 bg-slate-900/40 p-3 font-mono">
            <div>
              <span className="text-[10px] text-slate-400 block">Vehicle</span>
              <span className="font-bold text-slate-100">{item.vehicle_chassis ?? "Car"}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block">Assigned mechanic</span>
              <span className="text-slate-200">{item.mechanic_name ?? "Mechanic Staff"}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block">Component / subsystem</span>
              <span className="text-slate-200">{item.component_name ?? "Vehicle-wide"}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block">Checklist progress</span>
              <span className="text-slate-200">
                {(item.checklist_total_count ?? 0) > 0
                  ? `${item.checklist_done_count ?? 0}/${item.checklist_total_count} ticked`
                  : "None attached"}
              </span>
            </div>
          </div>

          {item.source_template_name && (
            <div className="text-[11px] font-mono text-cyan-300 border border-cyan-500/30 bg-cyan-950/30 px-2.5 py-1.5">
              Template: {item.source_template_name}
            </div>
          )}

          {item.planned_parts && item.planned_parts.length > 0 && (
            <div className="border border-slate-800 bg-slate-900/40 p-3 space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                <Package size={12} className="text-cyan-400" aria-hidden="true" />
                Planned spare parts
              </div>
              <ul className="space-y-1 font-mono text-[11px]">
                {item.planned_parts.map((pp) => (
                  <li key={pp.usage_id} className="flex items-center justify-between text-slate-200">
                    <span>
                      {pp.part_name} × {pp.quantity_planned}
                    </span>
                    <span className={pp.would_be_short ? "text-amber font-bold" : "text-slate-400"}>
                      Stock: {pp.current_stock}
                      {pp.would_be_short ? " [SHORT]" : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {isCompleted ? (
            <div className="border border-emerald-500/30 bg-emerald-950/20 p-3 text-xs font-mono text-emerald-300 space-y-1">
              <div className="font-bold">Completed work order</div>
              <p className="text-slate-300">{item.description}</p>
              <p className="text-[11px] text-slate-400">
                Completed records are locked and cannot be rescheduled.
              </p>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="space-y-3 border-t border-slate-800 pt-3" noValidate>
              <div className="text-xs font-semibold text-slate-200">Reschedule work order</div>
              <FormField
                id="resched-date-input"
                label="New scheduled date & time"
                required
                error={errors.maintenance_date?.message}
              >
                <PitTextInput
                  id="resched-date-input"
                  type="datetime-local"
                  data-testid="resched-date-input"
                  hasError={Boolean(errors.maintenance_date)}
                  errorId="resched-date-input-error"
                  {...register("maintenance_date")}
                />
              </FormField>

              <FormField
                id="resched-desc-input"
                label="Work order description"
                hint="1-500 chars"
                error={errors.description?.message}
              >
                <PitTextArea
                  id="resched-desc-input"
                  rows={2}
                  data-testid="resched-desc-input"
                  hasError={Boolean(errors.description)}
                  errorId="resched-desc-input-error"
                  {...register("description")}
                />
              </FormField>

              {serverErr && (
                <p role="alert" className="flex items-center gap-1.5 text-xs font-mono text-red-400">
                  <AlertCircle size={13} aria-hidden="true" /> {serverErr}
                </p>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                {item.status === "scheduled" && (
                  <button
                    type="button"
                    data-testid="calendar-start-work-btn"
                    onClick={handleStartWork}
                    disabled={updateStatusMutation.isPending}
                    className="inline-flex items-center gap-1.5 border border-amber/50 bg-amber/10 px-3 py-2 text-xs font-mono font-semibold text-amber hover:bg-amber/20"
                  >
                    <Play size={12} aria-hidden="true" />
                    Start Work
                  </button>
                )}
                <Link
                  href={`/mechanic/maintenance?vehicle_id=${item.vehicle_id}`}
                  className="inline-flex items-center gap-1.5 border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-mono text-slate-200 hover:bg-slate-800"
                >
                  Open in Maintenance
                </Link>
                <button
                  type="submit"
                  data-testid="resched-submit-btn"
                  disabled={rescheduleMutation.isPending}
                  className="ml-auto border border-ferrari-red bg-ferrari-red px-4 py-2 text-xs font-mono font-semibold text-white hover:bg-ferrari-red/90 disabled:opacity-60"
                >
                  {rescheduleMutation.isPending ? "Saving…" : "Save schedule"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function MechanicCalendarPage() {
  const now = new Date();
  const [cursorYear, setCursorYear] = useState(now.getFullYear());
  const [cursorMonth, setCursorMonth] = useState(now.getMonth());
  const [viewMode, setViewMode] = useState<"month" | "agenda">("month");
  const [vehicleFilter, setVehicleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [partFilter, setPartFilter] = useState("");

  const [scheduleDefaultDate, setScheduleDefaultDate] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<MaintenanceCalendarItem | null>(null);

  const monthData = useMemo(
    () => toLocalCalendarRangeForMonth(cursorYear, cursorMonth),
    [cursorYear, cursorMonth]
  );

  const { data: me } = useQuery({ queryKey: ["auth-me"], queryFn: fetchMe });
  const { data: vehicles = [] } = useMechanicVehicles();
  const {
    data: calendarData,
    isLoading,
    error,
  } = useMechanicCalendar({
    start: monthData.startStr,
    end: monthData.endStr,
    vehicle_id: vehicleFilter || undefined,
    status: statusFilter !== "all" ? statusFilter : undefined,
    part_key: partFilter || undefined,
  });

  const eventsByDay = useMemo(() => {
    const map = new Map<string, MaintenanceCalendarItem[]>();
    for (const item of calendarData?.items ?? []) {
      const key = toLocalIsoDateKey(new Date(item.maintenance_date));
      const arr = map.get(key) ?? [];
      arr.push(item);
      map.set(key, arr);
    }
    return map;
  }, [calendarData]);

  const racesByDay = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const r of calendarData?.race_events ?? []) {
      const parsed = parsePlainDate(r.event_date) ?? new Date(r.event_date);
      if (Number.isNaN(parsed.getTime())) continue;
      const key = todayLocalDateString(parsed);
      const arr = map.get(key) ?? [];
      arr.push(r.race_name);
      map.set(key, arr);
    }
    return map;
  }, [calendarData]);

  const forbidden =
    (error as any)?.response?.status === 403 || (me && me.role !== "Mechanic");

  if (forbidden) {
    return (
      <div className="p-6">
        <ForbiddenAccessCard
          requiredPermission="maintenance:read"
          userRole={me?.role}
          moduleName="Maintenance calendar"
          returnUrl={getRouteForRole(me?.role ?? "Mechanic")}
        />
      </div>
    );
  }

  const todayKey = toLocalIsoDateKey(new Date());
  const summary = calendarData?.summary ?? {
    total_in_range: 0,
    scheduled_count: 0,
    in_progress_count: 0,
    completed_count: 0,
    overdue_count: 0,
    short_parts_count: 0,
  };

  const shiftMonth = (delta: number) => {
    const d = new Date(cursorYear, cursorMonth + delta, 1);
    setCursorYear(d.getFullYear());
    setCursorMonth(d.getMonth());
  };

  const filterActive = Boolean(vehicleFilter || statusFilter !== "all" || partFilter);

  return (
    <div data-testid="mechanic-calendar-page" className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-slate-400">
            Pit garage schedule &amp; turnaround timeline
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-100">
            Maintenance calendar
          </h1>
        </div>

        <button
          type="button"
          data-testid="calendar-schedule-btn"
          onClick={() =>
            setScheduleDefaultDate(
              formatLocalDatetimeInput(new Date(Date.now() + 86400000))
            )
          }
          className="flex items-center gap-2 border border-ferrari-red bg-ferrari-red px-4 py-2 text-xs font-mono font-semibold text-white hover:bg-ferrari-red/90 transition-colors"
        >
          <Plus size={14} aria-hidden="true" />
          Schedule work order
        </button>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Scheduled"
          value={summary.scheduled_count}
          subtext="Open in current grid"
          icon={CalendarDays}
          borderAccentClass="border-l-cyan-500"
          iconColorClass="text-cyan-400"
          testId="stat-calendar-scheduled"
        />
        <StatCard
          label="In progress"
          value={summary.in_progress_count}
          subtext="Active bay jobs"
          icon={Wrench}
          borderAccentClass="border-l-amber"
          iconColorClass="text-amber"
          testId="stat-calendar-wip"
        />
        <StatCard
          label="Completed"
          value={summary.completed_count}
          subtext="Signed off in window"
          icon={CheckCircle2}
          borderAccentClass="border-l-emerald-500"
          iconColorClass="text-emerald-400"
          testId="stat-calendar-completed"
        />
        <StatCard
          label="Overdue work orders"
          value={summary.overdue_count}
          subtext={summary.short_parts_count > 0 ? `${summary.short_parts_count} with part shortages` : "On-time garage pace"}
          icon={AlertTriangle}
          borderAccentClass={summary.overdue_count > 0 ? "border-l-red-500" : "border-l-slate-600"}
          iconColorClass={summary.overdue_count > 0 ? "text-red-400" : "text-slate-400"}
          badge={
            summary.overdue_count > 0
              ? { text: "Past due", alert: true }
              : undefined
          }
          testId="stat-calendar-overdue"
        />
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-800 bg-slate-900/60 p-3.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Previous month"
            data-testid="calendar-prev-month-btn"
            onClick={() => shiftMonth(-1)}
            className="border border-slate-700 bg-slate-950 p-1.5 text-slate-200 hover:bg-slate-800"
          >
            <ChevronLeft size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid="calendar-today-btn"
            onClick={() => {
              const t = new Date();
              setCursorYear(t.getFullYear());
              setCursorMonth(t.getMonth());
            }}
            className="border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-mono text-slate-200 hover:bg-slate-800"
          >
            Today
          </button>
          <button
            type="button"
            aria-label="Next month"
            data-testid="calendar-next-month-btn"
            onClick={() => shiftMonth(1)}
            className="border border-slate-700 bg-slate-950 p-1.5 text-slate-200 hover:bg-slate-800"
          >
            <ChevronRight size={14} aria-hidden="true" />
          </button>
          <h2
            data-testid="calendar-month-label"
            className="ml-2 text-sm font-mono font-bold text-slate-100"
          >
            {monthData.monthLabel}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Filter size={13} className="text-slate-400" aria-hidden="true" />
          <select
            aria-label="Filter calendar by vehicle"
            data-testid="calendar-vehicle-filter"
            value={vehicleFilter}
            onChange={(e) => setVehicleFilter(e.target.value)}
            className="border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-ferrari-red"
          >
            <option value="">All vehicles</option>
            {vehicles.map((v) => (
              <option key={v.vehicle_id} value={v.vehicle_id}>
                {v.chassis}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter calendar by status"
            data-testid="calendar-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-ferrari-red"
          >
            <option value="all">All statuses</option>
            <option value="scheduled">Scheduled</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
            <option value="overdue">Overdue only</option>
          </select>

          <select
            aria-label="Filter calendar by subsystem"
            data-testid="calendar-part-filter"
            value={partFilter}
            onChange={(e) => setPartFilter(e.target.value)}
            className="border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-ferrari-red"
          >
            <option value="">All subsystems</option>
            {BLUEPRINT_PARTS.map((bp) => (
              <option key={bp.part_key} value={bp.part_key}>
                {bp.display_name}
              </option>
            ))}
          </select>

          <div className="flex border border-slate-700 bg-slate-950 p-0.5 font-mono text-[11px]">
            <button
              type="button"
              data-testid="calendar-view-month"
              onClick={() => setViewMode("month")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 ${
                viewMode === "month"
                  ? "bg-ferrari-red text-white font-semibold"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <LayoutGrid size={12} aria-hidden="true" />
              Month
            </button>
            <button
              type="button"
              data-testid="calendar-view-agenda"
              onClick={() => setViewMode("agenda")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 ${
                viewMode === "agenda"
                  ? "bg-ferrari-red text-white font-semibold"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <List size={12} aria-hidden="true" />
              Agenda
            </button>
          </div>
        </div>
      </div>

      {/* Calendar Body */}
      {isLoading ? (
        <div className="border border-slate-800 bg-slate-900/40 p-10 text-center text-xs font-mono text-slate-400">
          Loading maintenance calendar…
        </div>
      ) : viewMode === "month" ? (
        <div
          data-testid="calendar-month-grid"
          className="border border-slate-800 bg-slate-950 overflow-x-auto"
        >
          <div className="min-w-[840px]">
            <div className="grid grid-cols-7 border-b border-slate-800 bg-slate-900/70">
              {WEEKDAY_LABELS.map((wd) => (
                <div
                  key={wd}
                  className="px-3 py-2 text-[11px] font-mono font-bold uppercase tracking-wider text-slate-400 border-r last:border-r-0 border-slate-800"
                >
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 divide-x divide-y divide-slate-800/80">
              {monthData.days.map((dayDate) => {
                const isoDay = toLocalIsoDateKey(dayDate);
                const inMonth = dayDate.getMonth() === cursorMonth;
                const isToday = isoDay === todayKey;
                const isPastDay = isoDay < todayKey;
                const dayEvents = eventsByDay.get(isoDay) ?? [];
                const dayRaces = racesByDay.get(isoDay) ?? [];

                return (
                  <div
                    key={isoDay}
                    data-testid={`calendar-day-${isoDay}`}
                    className={`min-h-[126px] p-2 flex flex-col gap-1.5 ${
                      inMonth ? "bg-slate-950" : "bg-slate-900/30 opacity-65"
                    } ${isToday ? "ring-1 ring-inset ring-ferrari-red/70 bg-slate-900/60" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-xs font-mono font-bold ${
                            isToday ? "text-ferrari-red" : "text-slate-300"
                          }`}
                        >
                          {dayDate.getDate()}
                        </span>
                        {isToday && (
                          <span className="border border-ferrari-red/50 bg-ferrari-red/15 px-1 py-0 text-[9px] font-mono font-bold text-ferrari-red">
                            TODAY
                          </span>
                        )}
                      </div>

                      {!isPastDay && (
                        <button
                          type="button"
                          aria-label={`Schedule maintenance on ${isoDay}`}
                          data-testid={`calendar-quick-add-${isoDay}`}
                          onClick={() => setScheduleDefaultDate(`${isoDay}T09:00`)}
                          className="border border-slate-800 bg-slate-900 p-0.5 text-slate-400 hover:text-white hover:border-ferrari-red transition-colors"
                        >
                          <Plus size={11} aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    {dayRaces.map((rName, rIdx) => (
                      <div
                        key={rIdx}
                        className="flex items-center gap-1 border border-ferrari-red/30 bg-ferrari-red/10 px-1.5 py-0.5 text-[9px] font-mono text-slate-200 truncate"
                      >
                        <Flag size={9} className="text-ferrari-red shrink-0" aria-hidden="true" />
                        <span className="truncate">{rName}</span>
                      </div>
                    ))}

                    <div className="space-y-1">
                      {dayEvents.map((ev) => {
                        const badge = getStatusBadgeProps(ev);
                        return (
                          <button
                            key={ev.maintenance_id}
                            type="button"
                            data-testid={`calendar-event-${ev.maintenance_id}`}
                            onClick={() => setSelectedEvent(ev)}
                            className={`w-full text-left border px-1.5 py-1 text-[10px] font-mono transition-opacity hover:opacity-90 ${badge.cls}`}
                          >
                            <div className="flex items-center justify-between gap-1 font-bold">
                              <span>
                                {badge.shortTag} · {ev.vehicle_chassis ?? "Car"}
                              </span>
                              {ev.has_short_parts && (
                                <span className="text-[9px] text-amber">[SHORT]</span>
                              )}
                            </div>
                            <div className="truncate font-sans text-[11px] text-slate-100">
                              {ev.description || "Work order"}
                            </div>
                            {(ev.checklist_total_count ?? 0) > 0 && (
                              <div className="text-[9px] text-slate-400">
                                Checklist {ev.checklist_done_count ?? 0}/{ev.checklist_total_count}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div
          data-testid="calendar-agenda-view"
          className="border border-slate-800 bg-slate-950"
        >
          {(calendarData?.items.length ?? 0) === 0 ? (
            <EmptySectorHUD
              title={
                filterActive
                  ? "No maintenance matches your filters"
                  : `No work orders in ${monthData.monthLabel}`
              }
              description={
                filterActive
                  ? "Clear active vehicle, status, or subsystem filters to view scheduled pit work."
                  : "Schedule a vehicle inspection or overhaul on any upcoming date."
              }
              filterActive={filterActive}
              onClearFilter={() => {
                setVehicleFilter("");
                setStatusFilter("all");
                setPartFilter("");
              }}
              clearFilterLabel="Reset calendar filters"
              actionButton={
                !filterActive && (
                  <button
                    type="button"
                    onClick={() =>
                      setScheduleDefaultDate(
                        formatLocalDatetimeInput(new Date(Date.now() + 86400000))
                      )
                    }
                    className="border border-ferrari-red bg-ferrari-red px-4 py-2 text-xs font-mono font-semibold text-white hover:bg-ferrari-red/90"
                  >
                    Schedule work order
                  </button>
                )
              }
            />
          ) : (
            <ul className="divide-y divide-slate-800">
              {(calendarData?.items ?? []).map((ev) => {
                const badge = getStatusBadgeProps(ev);
                return (
                  <li
                    key={ev.maintenance_id}
                    data-testid={`agenda-item-${ev.maintenance_id}`}
                    className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-900/40"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                        <span className={`px-2 py-0.5 text-[10px] font-bold border ${badge.cls}`}>
                          {badge.shortTag}
                        </span>
                        <span className="font-bold text-slate-100">
                          {ev.vehicle_chassis ?? "Car"}
                        </span>
                        {ev.component_name && (
                          <span className="border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300">
                            {ev.component_name}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <Clock size={11} aria-hidden="true" />
                          {new Date(ev.maintenance_date).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-xs text-slate-200">{ev.description}</p>
                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-slate-400">
                        <span>Mechanic: {ev.mechanic_name ?? "Mechanic Staff"}</span>
                        {(ev.checklist_total_count ?? 0) > 0 && (
                          <span>
                            · Checklist {ev.checklist_done_count ?? 0}/{ev.checklist_total_count}
                          </span>
                        )}
                        {ev.has_short_parts && (
                          <span className="text-amber font-bold">· Spare parts short</span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid={`agenda-manage-btn-${ev.maintenance_id}`}
                      onClick={() => setSelectedEvent(ev)}
                      className="border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-mono text-slate-100 hover:border-ferrari-red"
                    >
                      {ev.status === "completed" ? "Inspect" : "Reschedule / details"}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {scheduleDefaultDate && (
        <ScheduleMaintenanceModal
          defaultDateStr={scheduleDefaultDate}
          defaultVehicleId={vehicleFilter || undefined}
          onClose={() => setScheduleDefaultDate(null)}
        />
      )}

      {selectedEvent && (
        <CalendarEventModal
          item={selectedEvent}
          onClose={() => setSelectedEvent(null)}
        />
      )}
    </div>
  );
}
