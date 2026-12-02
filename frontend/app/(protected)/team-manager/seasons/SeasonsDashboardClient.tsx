"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  Award,
  Flag,
  Info,
  RefreshCw,
  Trophy,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";
import { ForbiddenAccessCard } from "@/components/auth/ForbiddenAccessCard";
import { GroupedBarChart, type GroupedBarGroup } from "@/components/charts/GroupedBarChart";
import { LineChart, type LineSeries } from "@/components/charts/LineChart";
import { EmptySectorHUD } from "@/components/ui/EmptySectorHUD";
import { StatCard } from "@/components/ui/StatCard";
import { fetchMe } from "@/features/auth/api/authApi";
import { getRouteForRole } from "@/features/auth/schemas/loginSchema";
import {
  useSeasonsCompare,
  type RoundPointsItem,
  type SeasonSummary,
} from "@/features/team-manager/api/teamManagerApi";
import {
  formatPoints,
  formatSignedDelta,
  normalizeGrandPrixKey,
} from "@/lib/formatters";

const SERIES_STYLES: Array<{
  color: string;
  dashArray?: string;
  marker: "circle" | "square" | "diamond" | "triangle";
  patternLabel: string;
}> = [
  { color: "#ff1801", dashArray: undefined, marker: "circle", patternLabel: "solid" },
  { color: "#22d3ee", dashArray: "6 4", marker: "square", patternLabel: "dashed" },
  { color: "#f59e0b", dashArray: "2 3", marker: "diamond", patternLabel: "dotted" },
  { color: "#10b981", dashArray: "8 3 2 3", marker: "triangle", patternLabel: "dash-dot" },
];

const BORDER_ACCENTS = [
  "border-l-ferrari-red",
  "border-l-cyan-400",
  "border-l-amber",
  "border-l-emerald-400",
];

function getDefaultSeasons(): [number, number, null, null] {
  const current = new Date().getFullYear();
  const cappedCurrent = Math.max(2023, current);
  const previous = cappedCurrent > 2023 ? cappedCurrent - 1 : 2023;
  return [cappedCurrent, cappedCurrent > 2023 ? previous : 2023, null, null];
}

export function SeasonsDashboardClient() {
  const { data: user, isLoading: userLoading } = useQuery({
    queryKey: ["me"],
    queryFn: fetchMe,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const [slots, setSlots] = useState<[number, number | null, number | null, number | null]>(() => {
    const [cur, prev] = getDefaultSeasons();
    return [cur, cur !== prev ? prev : null, null, null];
  });
  const [selectedDriverSeason, setSelectedDriverSeason] = useState<number | null>(null);
  const [alignBy, setAlignBy] = useState<"round" | "gp">("round");

  const selectedSeasons = useMemo(() => {
    const out: number[] = [];
    for (const s of slots) {
      if (s !== null && !out.includes(s)) {
        out.push(s);
      }
    }
    return out;
  }, [slots]);

  const isTeamManager = Boolean(user && user.role === "Team Manager");

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
  } = useSeasonsCompare(selectedSeasons, isTeamManager);

  const availableSeasons = useMemo(() => {
    if (data?.available_seasons && data.available_seasons.length > 0) {
      return [...data.available_seasons].sort((a, b) => b - a);
    }
    const cur = Math.max(2023, new Date().getFullYear());
    const list: number[] = [];
    for (let y = cur; y >= 2023; y--) list.push(y);
    return list;
  }, [data?.available_seasons]);

  const summaries: SeasonSummary[] = data?.seasons ?? [];

  const maxRounds = useMemo(() => {
    let highest = 0;
    for (const s of summaries) {
      for (const p of s.points_per_round) {
        if (p.round > highest) highest = p.round;
      }
    }
    return highest || 1;
  }, [summaries]);

  const gpAlignedRows = useMemo(() => {
    const rowMap = new Map<
      string,
      {
        key: string;
        label: string;
        orderHint: number;
        bySeason: Record<number, RoundPointsItem | null>;
      }
    >();

    // Seed keys in primary season order first, then append unique venues from comparison seasons
    summaries.forEach((s, sIdx) => {
      s.points_per_round.forEach((p, pIdx) => {
        const { key, label } = normalizeGrandPrixKey(p.race_name, p.location);
        if (!rowMap.has(key)) {
          rowMap.set(key, {
            key,
            label,
            orderHint: sIdx * 100 + pIdx,
            bySeason: {},
          });
        }
        const entry = rowMap.get(key)!;
        entry.bySeason[s.season] = p;
      });
    });

    return Array.from(rowMap.values());
  }, [summaries]);

  if (!userLoading && user && user.role !== "Team Manager") {
    return (
      <div data-testid="seasons-forbidden" className="py-12 flex justify-center">
        <ForbiddenAccessCard
          moduleName="Team Manager Season Analytics"
          requiredPermission="Team Manager Clearance"
          userRole={user.role}
          returnUrl={getRouteForRole(user.role)}
        />
      </div>
    );
  }

  const primarySummary = summaries.find((s) => s.season === slots[0]) ?? summaries[0];
  const prevTargetYear = primarySummary ? primarySummary.season - 1 : slots[0] - 1;
  const baselineSummary =
    summaries.find((s) => s.season === prevTargetYear) ??
    summaries.find((s) => s.season !== primarySummary?.season) ??
    null;

  const activeDriverSeasonYear =
    selectedDriverSeason && summaries.some((s) => s.season === selectedDriverSeason)
      ? selectedDriverSeason
      : primarySummary?.season ?? slots[0];
  const activeDriverSummary = summaries.find((s) => s.season === activeDriverSeasonYear) ?? primarySummary;

  const handleSlotChange = (index: 0 | 1 | 2 | 3, rawValue: string) => {
    setSlots((prev) => {
      const next: [number, number | null, number | null, number | null] = [...prev] as [
        number,
        number | null,
        number | null,
        number | null,
      ];
      if (rawValue === "none") {
        if (index !== 0) next[index] = null;
      } else {
        const yr = Number(rawValue);
        if (Number.isInteger(yr)) {
          next[index] = yr;
        }
      }
      return next;
    });
  };

  // Line chart series (up to 4 seasons aligned by round)
  const lineSeries: LineSeries[] = summaries.map((s, idx) => {
    const style = SERIES_STYLES[idx % SERIES_STYLES.length];
    return {
      id: String(s.season),
      label:
        s.total_rounds > s.rounds_completed
          ? `${s.season} (${s.rounds_completed}/${s.total_rounds} R)`
          : String(s.season),
      color: style.color,
      dashArray: style.dashArray,
      marker: style.marker,
      points: s.points_per_round.map((p) => ({
        x: p.round,
        y: p.cumulative_points,
        racePoints: p.points,
        raceName: p.race_name,
        location: p.location,
        isSprint: Boolean(p.is_sprint),
        isCompleted: p.is_completed,
      })),
    };
  });

  // Grouped bar chart groups for wins & podiums per season
  const barGroups: GroupedBarGroup[] = summaries.map((s) => ({
    label: String(s.season),
    subLabel: `${s.rounds_completed} ${s.rounds_completed === 1 ? "round" : "rounds"}`,
    bars: [
      {
        key: "wins",
        label: "Wins",
        value: s.wins,
        color: "#ff1801",
        pattern: "solid",
      },
      {
        key: "podiums",
        label: "Podiums",
        value: s.podiums,
        color: "#22d3ee",
        pattern: "hatched",
      },
    ],
  }));

  const totalCompletedAcrossSelected = summaries.reduce((acc, s) => acc + s.rounds_completed, 0);
  const partialMessages: string[] = [];
  if (data?.note) partialMessages.push(data.note);
  for (const s of summaries) {
    if (s.total_rounds > s.rounds_completed && s.rounds_completed > 0) {
      partialMessages.push(
        `Season ${s.season} is partial (${s.rounds_completed}/${s.total_rounds} completed rounds).`
      );
    }
  }

  const bestFinishText =
    primarySummary?.best_finish !== null && primarySummary?.best_finish !== undefined
      ? `P${primarySummary.best_finish}`
      : "N/A";
  const bestFinishSubtext =
    baselineSummary && baselineSummary.best_finish !== null && baselineSummary.best_finish !== undefined
      ? `${baselineSummary.season}: P${baselineSummary.best_finish}`
      : "No baseline finish";

  return (
    <div className="space-y-6 font-sans" data-testid="seasons-dashboard">
      {/* ── Header & Season Multi-Select Dropdowns ── */}
      <div className="flex flex-col gap-4 border-b border-slate-800 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="border border-ferrari-red/40 bg-ferrari-red/10 px-2 py-0.5 text-[10px] font-mono font-semibold text-ferrari-red">
              Team analytics
            </span>
            {data?.team_name && (
              <span className="text-xs text-slate-400 font-mono">
                {data.team_name} ({data.fastf1_team_name})
              </span>
            )}
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-100">
            Team season dashboard
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Cumulative points progression, race wins, podiums, and per-driver constructor output across seasons.
          </p>
        </div>

        {/* Dropdown pickers only (max 4 seasons, no duplicates) */}
        <fieldset
          aria-label="Season comparison selectors"
          className="grid grid-cols-2 gap-2 sm:grid-cols-4 border border-slate-800 bg-slate-surface p-3"
        >
          {([0, 1, 2, 3] as const).map((slotIdx) => {
            const currentVal = slots[slotIdx];
            const takenInOtherSlots = new Set(
              slots.filter((v, idx) => idx !== slotIdx && v !== null)
            );
            const labelText =
              slotIdx === 0
                ? "Primary season"
                : slotIdx === 1
                ? "Compare 2"
                : `Compare ${slotIdx + 1}`;
            return (
              <div key={slotIdx} className="flex flex-col gap-1">
                <label
                  htmlFor={`season-select-${slotIdx}`}
                  className="text-[11px] font-mono text-slate-400"
                >
                  {labelText}
                </label>
                <select
                  id={`season-select-${slotIdx}`}
                  data-testid={`season-select-${slotIdx}`}
                  value={currentVal === null ? "none" : String(currentVal)}
                  onChange={(e) => handleSlotChange(slotIdx, e.target.value)}
                  className={`border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus-visible:outline-2 focus-visible:outline-ferrari-red border-l-2 ${BORDER_ACCENTS[slotIdx]}`}
                >
                  {slotIdx !== 0 && <option value="none">None</option>}
                  {availableSeasons.map((yr) => (
                    <option
                      key={yr}
                      value={yr}
                      disabled={takenInOtherSlots.has(yr)}
                    >
                      {yr}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </fieldset>
      </div>

      {/* ── Definitions Banner ── */}
      <section
        data-testid="season-definitions"
        aria-label="Scoring definitions"
        className="border border-slate-800 bg-slate-surface px-4 py-3 text-xs text-slate-300 flex flex-wrap items-center gap-x-6 gap-y-1.5"
      >
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-100">
          <Info size={14} className="text-cyan-400" aria-hidden="true" />
          Definitions:
        </span>
        <span><strong className="text-slate-100">Win:</strong> Race finishing position 1</span>
        <span><strong className="text-slate-100">Podium:</strong> Race finishing position 1–3</span>
        <span><strong className="text-slate-100">Sprint:</strong> Adds points only (no wins or podiums)</span>
        <span><strong className="text-slate-100">DNF / DSQ:</strong> Scores 0 Race points; cumulative per completed round; testing excluded</span>
      </section>

      {/* ── Partial / Unavailable Season Notice ── */}
      {partialMessages.length > 0 && !isLoading && (
        <div
          role="status"
          data-testid="seasons-partial-banner"
          className="border border-amber/40 bg-amber/10 p-3.5 text-xs font-mono text-amber border-l-2 border-l-amber flex items-start gap-2.5"
        >
          <AlertTriangle size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            {partialMessages.map((msg, i) => (
              <p key={i}>{msg}</p>
            ))}
          </div>
        </div>
      )}

      {/* ── State Routing: Loading / Error / Empty / Dashboard ── */}
      {userLoading || isLoading || (isTeamManager && !data && !isError) ? (
        <div data-testid="seasons-loading" className="space-y-5" aria-busy="true">
          <div className="border border-slate-800 bg-slate-surface px-4 py-2.5 text-xs font-mono text-slate-400">
            Loading FastF1 season results (cold loads across seasons may take several seconds)…
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-28 border border-slate-800 bg-slate-surface animate-pulse" />
            ))}
          </div>
          <div className="h-72 border border-slate-800 bg-slate-surface animate-pulse" />
          <div className="h-56 border border-slate-800 bg-slate-surface animate-pulse" />
        </div>
      ) : isError ? (
        <div
          role="alert"
          data-testid="seasons-error"
          className="border border-red-500/40 bg-red-950/20 p-5 border-l-2 border-l-red-500 text-xs font-mono text-red-300 space-y-3"
        >
          <div className="flex items-center gap-2 font-bold text-red-400">
            <AlertCircle size={16} aria-hidden="true" />
            <span>Failed to load team season comparison data</span>
          </div>
          <p className="text-slate-300">
            {(error as Error)?.message || "FastF1 season results could not be retrieved right now. Your selected seasons remain intact."}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-2 border border-red-500/50 bg-red-950/50 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-900/50 focus-visible:outline-2 focus-visible:outline-red-400"
          >
            <RefreshCw size={13} aria-hidden="true" /> Retry query
          </button>
        </div>
      ) : summaries.length === 0 || totalCompletedAcrossSelected === 0 ? (
        <div data-testid="seasons-empty">
          <EmptySectorHUD
            title="No completed race results available"
            description="Selected season(s) currently have zero completed Grand Prix rounds or results could not be retrieved."
            filterActive
            onClearFilter={() => refetch()}
            clearFilterLabel="Reload seasons"
            sectorTag="NO COMPLETED ROUNDS"
          />
        </div>
      ) : (
        <div className="space-y-6">
          {/* ── Shared KPI Stat Cards ── */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              testId="stat-total-points"
              label={`Total points (${primarySummary?.season})`}
              value={formatPoints(primarySummary?.total_points)}
              icon={Trophy}
              borderAccentClass="border-l-ferrari-red"
              iconColorClass="text-amber"
              subtext={
                baselineSummary && primarySummary
                  ? `${baselineSummary.season}: ${formatPoints(baselineSummary.total_points)} (${formatSignedDelta(
                      primarySummary.total_points,
                      baselineSummary.total_points,
                      " pts"
                    )})`
                  : `${primarySummary?.rounds_completed ?? 0} completed rounds`
              }
            />
            <StatCard
              testId="stat-wins"
              label={`Wins (${primarySummary?.season})`}
              value={primarySummary?.wins ?? 0}
              icon={Flag}
              borderAccentClass="border-l-emerald-500"
              iconColorClass="text-emerald-400"
              subtext={
                baselineSummary && primarySummary
                  ? `${baselineSummary.season}: ${baselineSummary.wins} (${formatSignedDelta(
                      primarySummary.wins,
                      baselineSummary.wins
                    )})`
                  : "Race position 1"
              }
            />
            <StatCard
              testId="stat-podiums"
              label={`Podiums (${primarySummary?.season})`}
              value={primarySummary?.podiums ?? 0}
              icon={Award}
              borderAccentClass="border-l-cyan-500"
              iconColorClass="text-cyan-400"
              subtext={
                baselineSummary && primarySummary
                  ? `${baselineSummary.season}: ${baselineSummary.podiums} (${formatSignedDelta(
                      primarySummary.podiums,
                      baselineSummary.podiums
                    )})`
                  : "Race positions 1–3"
              }
            />
            <StatCard
              testId="stat-best-finish"
              label={`Best finish (${primarySummary?.season})`}
              value={bestFinishText}
              icon={Zap}
              borderAccentClass="border-l-amber"
              iconColorClass="text-ferrari-red"
              subtext={bestFinishSubtext}
            />
          </div>

          {/* ── Points Progression Line Chart + Table Alternative ── */}
          <section className="border border-slate-800 bg-slate-surface p-5 space-y-5">
            <LineChart
              testId="points-progression-chart"
              series={lineSeries}
              maxX={maxRounds}
              title="Cumulative points progression by round"
              caption="X-axis is aligned by round number (R1–R24), not race — calendars differ between seasons. Hover or focus any round to inspect each season's race name."
              ariaLabel={`Cumulative constructor points progression by round comparing ${summaries.map((s) => s.season).join(", ")}`}
            />

            <div className="border-t border-slate-800 pt-4 space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-xs font-semibold text-slate-200">
                    {alignBy === "round" ? "Round-by-round points table" : "Grand Prix comparison table"}
                  </h2>
                  <p
                    data-testid="calendar-diff-note"
                    className="text-[11px] font-mono text-slate-400 mt-0.5"
                  >
                    Calendars differ between seasons. Round number pairs R1–R{maxRounds}; switch to Grand Prix to align matching venues.
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Align comparison table by"
                  className="inline-flex items-center border border-slate-700 bg-slate-950 p-0.5 text-xs font-mono self-start"
                >
                  <span className="px-2 text-[11px] text-slate-400">Align by:</span>
                  <button
                    type="button"
                    data-testid="align-by-round"
                    aria-pressed={alignBy === "round"}
                    onClick={() => setAlignBy("round")}
                    className={`px-2.5 py-1 transition-colors focus-visible:outline-2 focus-visible:outline-ferrari-red ${
                      alignBy === "round"
                        ? "bg-ferrari-red text-white font-semibold"
                        : "text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    Round number
                  </button>
                  <button
                    type="button"
                    data-testid="align-by-gp"
                    aria-pressed={alignBy === "gp"}
                    onClick={() => setAlignBy("gp")}
                    className={`px-2.5 py-1 transition-colors focus-visible:outline-2 focus-visible:outline-ferrari-red ${
                      alignBy === "gp"
                        ? "bg-ferrari-red text-white font-semibold"
                        : "text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    Grand Prix
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-800">
                <table
                  data-testid="points-progression-table"
                  className="w-full text-left text-xs font-mono"
                >
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950 text-slate-300">
                      <th rowSpan={2} className="py-2 px-3 align-bottom border-r border-slate-800">
                        {alignBy === "round" ? "Round" : "Grand Prix"}
                      </th>
                      {summaries.map((s) => (
                        <th
                          key={`th-group-${s.season}`}
                          colSpan={2}
                          className="py-2 px-3 text-center border-r border-slate-800 last:border-r-0 text-slate-100"
                        >
                          {s.season}
                        </th>
                      ))}
                    </tr>
                    <tr className="border-b border-slate-800 bg-slate-950 text-slate-400 text-[11px]">
                      {summaries.map((s) => (
                        <th
                          key={`th-race-${s.season}`}
                          className="py-1.5 px-3 font-sans font-semibold"
                        >
                          Event
                        </th>
                      )).reduce<React.ReactNode[]>((acc, thEl, idx) => {
                        const s = summaries[idx];
                        acc.push(thEl);
                        acc.push(
                          <th
                            key={`th-pts-${s.season}`}
                            className="py-1.5 px-3 text-right border-r border-slate-800 last:border-r-0"
                          >
                            Pts (Cum.)
                          </th>
                        );
                        return acc;
                      }, [])}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {alignBy === "round"
                      ? Array.from({ length: maxRounds }, (_, idx) => idx + 1).map((rNum) => (
                          <tr key={`row-round-${rNum}`} data-testid={`table-row-r${rNum}`} className="hover:bg-slate-900/50">
                            <td className="py-2 px-3 text-slate-400 border-r border-slate-800 font-bold">
                              R{rNum}
                            </td>
                            {summaries.flatMap((s) => {
                              const pt = s.points_per_round.find((p) => p.round === rNum);
                              return [
                                <td
                                  key={`ev-${s.season}-${rNum}`}
                                  data-testid={`cell-event-${s.season}-r${rNum}`}
                                  className="py-2 px-3 font-sans text-slate-200"
                                >
                                  {pt ? (
                                    <span className="inline-flex items-center gap-1.5 flex-wrap">
                                      <span className="font-mono text-slate-400">R{pt.round} -</span>
                                      <span>{pt.race_name}</span>
                                      {pt.is_sprint && (
                                        <span className="border border-amber/40 bg-amber/10 px-1 py-0 text-[10px] font-mono text-amber">
                                          Sprint
                                        </span>
                                      )}
                                    </span>
                                  ) : (
                                    <span className="text-slate-600 font-mono">—</span>
                                  )}
                                </td>,
                                <td
                                  key={`pts-${s.season}-${rNum}`}
                                  data-testid={`cell-pts-${s.season}-r${rNum}`}
                                  className="py-2 px-3 text-right text-slate-200 border-r border-slate-800 last:border-r-0 whitespace-nowrap"
                                >
                                  {pt ? (
                                    pt.is_completed ? (
                                      <span>
                                        +{formatPoints(pt.points)}{" "}
                                        <span className="text-slate-500">({formatPoints(pt.cumulative_points)})</span>
                                      </span>
                                    ) : (
                                      <span className="text-slate-500 text-[11px]">Upcoming</span>
                                    )
                                  ) : (
                                    <span className="text-slate-600">—</span>
                                  )}
                                </td>,
                              ];
                            })}
                          </tr>
                        ))
                      : gpAlignedRows.map((gpRow) => (
                          <tr key={`row-gp-${gpRow.key}`} data-testid={`table-row-gp-${gpRow.key}`} className="hover:bg-slate-900/50">
                            <td className="py-2 px-3 font-sans font-medium text-slate-200 border-r border-slate-800">
                              {gpRow.label}
                            </td>
                            {summaries.flatMap((s) => {
                              const pt = gpRow.bySeason[s.season] ?? null;
                              return [
                                <td
                                  key={`ev-${s.season}-${gpRow.key}`}
                                  data-testid={`cell-event-${s.season}-${gpRow.key}`}
                                  className="py-2 px-3 font-sans text-slate-200"
                                >
                                  {pt ? (
                                    <span className="inline-flex items-center gap-1.5 flex-wrap">
                                      <span className="font-mono text-slate-400">R{pt.round} -</span>
                                      <span>{pt.race_name}</span>
                                      {pt.is_sprint && (
                                        <span className="border border-amber/40 bg-amber/10 px-1 py-0 text-[10px] font-mono text-amber">
                                          Sprint
                                        </span>
                                      )}
                                    </span>
                                  ) : (
                                    <span
                                      data-testid={`cell-empty-${s.season}-${gpRow.key}`}
                                      aria-label="Event not on season calendar"
                                      className="text-slate-600 font-mono"
                                    >
                                      —
                                    </span>
                                  )}
                                </td>,
                                <td
                                  key={`pts-${s.season}-${gpRow.key}`}
                                  data-testid={`cell-pts-${s.season}-${gpRow.key}`}
                                  className="py-2 px-3 text-right text-slate-200 border-r border-slate-800 last:border-r-0 whitespace-nowrap"
                                >
                                  {pt ? (
                                    pt.is_completed ? (
                                      <span>
                                        +{formatPoints(pt.points)}{" "}
                                        <span className="text-slate-500">({formatPoints(pt.cumulative_points)})</span>
                                      </span>
                                    ) : (
                                      <span className="text-slate-500 text-[11px]">Upcoming</span>
                                    )
                                  ) : (
                                    <span className="text-slate-600">—</span>
                                  )}
                                </td>,
                              ];
                            })}
                          </tr>
                        ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* ── Wins & Podiums Grouped Bar Chart + Per-Driver Breakdown ── */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {/* Left: Wins & Podiums Grouped Bars + Table */}
            <section className="border border-slate-800 bg-slate-surface p-5 space-y-4">
              <GroupedBarChart
                testId="wins-podiums-chart"
                groups={barGroups}
                title="Wins and podiums per season"
                ariaLabel={`Grouped bar chart of wins and podiums for ${summaries.map((s) => s.season).join(", ")}`}
              />

              <div className="overflow-x-auto border border-slate-800">
                <table
                  data-testid="wins-podiums-table"
                  className="w-full text-left text-xs font-mono"
                >
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950 text-slate-400">
                      <th className="py-2 px-3">Season</th>
                      <th className="py-2 px-3 text-right">Completed</th>
                      <th className="py-2 px-3 text-right">Points</th>
                      <th className="py-2 px-3 text-right">Wins</th>
                      <th className="py-2 px-3 text-right">Podiums</th>
                      <th className="py-2 px-3 text-right">Best</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {summaries.map((s) => (
                      <tr key={`sum-${s.season}`}>
                        <td className="py-2 px-3 font-bold text-slate-100">{s.season}</td>
                        <td className="py-2 px-3 text-right text-slate-300">
                          {s.rounds_completed}/{s.total_rounds}
                        </td>
                        <td className="py-2 px-3 text-right text-slate-100">{formatPoints(s.total_points)}</td>
                        <td className="py-2 px-3 text-right text-slate-200">{s.wins}</td>
                        <td className="py-2 px-3 text-right text-slate-200">{s.podiums}</td>
                        <td className="py-2 px-3 text-right text-slate-300">
                          {s.best_finish !== null && s.best_finish !== undefined ? `P${s.best_finish}` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Right: Per-driver Breakdown for a Selected Season */}
            <section
              data-testid="driver-breakdown-section"
              className="border border-slate-800 bg-slate-surface p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-100">
                    Per-driver season breakdown
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Includes mid-season lineup changes recorded directly in session results.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="driver-breakdown-season-select"
                    className="text-xs font-mono text-slate-400"
                  >
                    Season
                  </label>
                  <select
                    id="driver-breakdown-season-select"
                    data-testid="driver-breakdown-season-select"
                    value={String(activeDriverSeasonYear)}
                    onChange={(e) => setSelectedDriverSeason(Number(e.target.value))}
                    className="border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-mono text-slate-100 focus-visible:outline-2 focus-visible:outline-ferrari-red"
                  >
                    {summaries.map((s) => (
                      <option key={`drv-opt-${s.season}`} value={s.season}>
                        {s.season}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {activeDriverSummary && activeDriverSummary.per_driver.length > 0 ? (
                <div className="overflow-x-auto border border-slate-800">
                  <table
                    data-testid="driver-breakdown-table"
                    className="w-full text-left text-xs font-mono"
                  >
                    <thead>
                      <tr className="border-b border-slate-800 bg-slate-950 text-slate-400">
                        <th className="py-2.5 px-4">Driver</th>
                        <th className="py-2.5 px-4 text-right">Points</th>
                        <th className="py-2.5 px-4 text-right">Wins</th>
                        <th className="py-2.5 px-4 text-right">Podiums</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {activeDriverSummary.per_driver.map((d) => (
                        <tr key={d.driver_code} className="hover:bg-slate-900/50">
                          <td className="py-2.5 px-4">
                            <span className="font-bold text-slate-100">{d.driver_code}</span>
                            {d.full_name && (
                              <span className="ml-2 font-sans text-slate-400">{d.full_name}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right font-bold text-slate-100">
                            {formatPoints(d.points)}
                          </td>
                          <td className="py-2.5 px-4 text-right text-slate-200">{d.wins}</td>
                          <td className="py-2.5 px-4 text-right text-slate-200">{d.podiums}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptySectorHUD
                  title={`No driver points recorded for ${activeDriverSeasonYear}`}
                  description={
                    activeDriverSummary?.team_match_warning ??
                    "No team driver results matched for this season."
                  }
                  sectorTag="NO DRIVER RESULTS"
                />
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
