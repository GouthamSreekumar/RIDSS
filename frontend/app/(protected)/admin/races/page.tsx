"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity, AlertCircle, Calendar, CheckCircle2, Clock, Flag, Globe, MapPin, Plus, Ruler, Search, Trash2, Trophy, X,
} from "lucide-react";
import { useState } from "react";
import {
  createCircuit, createRace, deleteCircuit, deleteRace,
  fetchCircuits, fetchRaces,
  type Circuit, type CircuitCreate, type Race, type RaceCreate,
} from "@/features/admin/api/adminApi";

const inputCls = "w-full rounded-lg border border-slate-700 bg-graphite-800 px-3 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-ferrari-red focus:border-transparent transition-all";
const labelCls = "mb-1.5 block text-xs font-semibold uppercase tracking-widest text-slate-500";

// ── Create Race Modal ──────────────────────────────────────────────────────────

function CreateRaceModal({
  onClose, circuits,
}: {
  onClose: () => void;
  circuits: Circuit[];
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<RaceCreate>({
    race_name: "", circuit_id: "", race_date: "", season: new Date().getFullYear(),
  });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [err, setErr] = useState("");

  const isNameValid = form.race_name.trim().length >= 3;
  const isCircuitValid = Boolean(form.circuit_id);
  const isDateValid = Boolean(form.race_date);
  const isSeasonValid = form.season >= 1950 && form.season <= 2100;
  const isFormValid = isNameValid && isCircuitValid && isDateValid && isSeasonValid;

  const mutation = useMutation({
    mutationFn: createRace,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-races"] });
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      onClose();
    },
    onError: (e: Error & { response?: { data?: { detail?: string } } }) => {
      setErr(e.response?.data?.detail ?? "Failed to create race.");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ race_name: true, circuit_id: true, race_date: true, season: true });
    if (!isFormValid) {
      setErr("Please ensure all fields are valid before saving.");
      return;
    }
    setErr("");
    mutation.mutate({ ...form, race_name: form.race_name.trim(), race_date: new Date(form.race_date).toISOString() });
  };

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
    >
      <motion.div
        initial={{ scale: 0.95, y: 16 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 16 }}
        className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-surface shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <h2 className="text-sm font-bold text-slate-100">Add Race Event</h2>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300"><X size={18} /></button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
          <div>
            <div className="flex items-center justify-between">
              <label className={labelCls}>Race Name</label>
              {touched.race_name && isNameValid && (
                <span className="flex items-center gap-1 text-[11px] font-medium text-success-green">
                  <CheckCircle2 size={12} /> Valid
                </span>
              )}
            </div>
            <input
              className={`w-full rounded-lg border bg-graphite-800 px-3 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none transition-all ${
                touched.race_name && !isNameValid
                  ? "border-amber-500/60 bg-amber-500/5 focus:border-amber-500"
                  : touched.race_name && isNameValid
                  ? "border-emerald-500/60 bg-emerald-500/5 focus:border-emerald-500"
                  : "border-slate-700 hover:border-slate-500 focus:border-ferrari-red focus:ring-1 focus:ring-ferrari-red"
              }`}
              placeholder="e.g. Monaco Grand Prix"
              value={form.race_name}
              onBlur={() => setTouched(t => ({ ...t, race_name: true }))}
              onChange={e => {
                setTouched(t => ({ ...t, race_name: true }));
                setForm(f => ({ ...f, race_name: e.target.value }));
              }}
              required
            />
            {touched.race_name && !isNameValid && (
              <p className="mt-1 flex items-center gap-1 text-xs text-amber-400">
                <AlertCircle size={12} /> Race name must be at least 3 characters.
              </p>
            )}
          </div>

          <div>
            <label className={labelCls}>Circuit</label>
            <select
              className={inputCls + " appearance-none"}
              value={form.circuit_id}
              onChange={e => setForm(f => ({ ...f, circuit_id: e.target.value }))}
              required
            >
              <option value="">Select circuit…</option>
              {circuits.map(c => <option key={c.circuit_id} value={c.circuit_id}>{c.circuit_name} ({c.country})</option>)}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Race Date</label>
              <input
                type="datetime-local"
                className={inputCls}
                value={form.race_date}
                onChange={e => setForm(f => ({ ...f, race_date: e.target.value }))}
                required
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label className={labelCls}>Season</label>
                {isSeasonValid && (
                  <span className="flex items-center gap-1 text-[11px] font-medium text-success-green">
                    <CheckCircle2 size={12} />
                  </span>
                )}
              </div>
              <input
                type="number"
                className={inputCls}
                value={form.season}
                min={1950}
                max={2100}
                onKeyDown={(e) => {
                  if (['e', 'E', '+', '-'].includes(e.key)) {
                    e.preventDefault();
                  }
                }}
                onChange={e => {
                  const cleaned = e.target.value.replace(/[^0-9]/g, '');
                  setForm(f => ({ ...f, season: parseInt(cleaned, 10) || 0 }));
                }}
                required
              />
            </div>
          </div>

          {err && <p className="flex items-center gap-2 text-xs text-red-400"><AlertCircle size={12} /> {err}</p>}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg border border-slate-700 py-2.5 text-sm text-slate-400 hover:text-slate-200 transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="flex-1 rounded-lg bg-ferrari-red py-2.5 text-sm font-semibold text-white hover:bg-ferrari-red/90 disabled:opacity-60 transition-all"
            >
              {mutation.isPending ? "Adding…" : "Add Race"}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

// ── Create Circuit Modal ───────────────────────────────────────────────────────

function CreateCircuitModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CircuitCreate>({ circuit_name: "", country: "", length: 0 });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [err, setErr] = useState("");

  const NAME_REGEX = /^[A-Za-z\s'-]+$/;
  const isNameValid = form.circuit_name.trim().length >= 3;
  const isCountryFormatValid = form.country.trim().length === 0 || NAME_REGEX.test(form.country.trim());
  const isCountryValid = form.country.trim().length >= 2 && NAME_REGEX.test(form.country.trim());
  const isLengthValid = form.length >= 0.1 && form.length <= 30;
  const isFormValid = isNameValid && isCountryValid && isLengthValid;

  const mutation = useMutation({
    mutationFn: createCircuit,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-circuits"] });
      onClose();
    },
    onError: (e: Error & { response?: { data?: { detail?: string } } }) => {
      setErr(e.response?.data?.detail ?? "Failed to create circuit.");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ circuit_name: true, country: true, length: true });
    if (!isFormValid) {
      setErr("Please ensure all circuit fields meet required ranges.");
      return;
    }
    setErr("");
    mutation.mutate({
      circuit_name: form.circuit_name.trim(),
      country: form.country.trim(),
      length: Number(form.length),
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
    >
      <motion.div
        initial={{ scale: 0.95, y: 16 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 16 }}
        className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-surface shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <h2 className="text-sm font-bold text-slate-100">Add Circuit</h2>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300"><X size={18} /></button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
          <div>
            <div className="flex items-center justify-between">
              <label className={labelCls}>Circuit Name</label>
              {touched.circuit_name && isNameValid && (
                <span className="flex items-center gap-1 text-[11px] font-medium text-success-green">
                  <CheckCircle2 size={12} /> Valid
                </span>
              )}
            </div>
            <input
              className={`w-full rounded-lg border bg-graphite-800 px-3 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none transition-all ${
                touched.circuit_name && !isNameValid
                  ? "border-amber-500/60 bg-amber-500/5 focus:border-amber-500"
                  : touched.circuit_name && isNameValid
                  ? "border-emerald-500/60 bg-emerald-500/5 focus:border-emerald-500"
                  : "border-slate-700 hover:border-slate-500 focus:border-ferrari-red focus:ring-1 focus:ring-ferrari-red"
              }`}
              placeholder="e.g. Circuit de Monaco"
              value={form.circuit_name}
              onBlur={() => setTouched(t => ({ ...t, circuit_name: true }))}
              onChange={e => {
                setTouched(t => ({ ...t, circuit_name: true }));
                setForm(f => ({ ...f, circuit_name: e.target.value }));
              }}
              required
            />
            {touched.circuit_name && !isNameValid && (
              <p className="mt-1 flex items-center gap-1 text-xs text-amber-400">
                <AlertCircle size={12} /> Circuit name must be at least 3 characters.
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className={labelCls}>Country</label>
              {touched.country && isCountryValid && (
                <span className="flex items-center gap-1 text-[11px] font-medium text-success-green">
                  <CheckCircle2 size={12} /> Valid
                </span>
              )}
            </div>
            <input
              className={`w-full rounded-lg border bg-graphite-800 px-3 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none transition-all ${
                touched.country && !isCountryValid
                  ? "border-amber-500/60 bg-amber-500/5 focus:border-amber-500"
                  : touched.country && isCountryValid
                  ? "border-emerald-500/60 bg-emerald-500/5 focus:border-emerald-500"
                  : "border-slate-700 hover:border-slate-500 focus:border-ferrari-red focus:ring-1 focus:ring-ferrari-red"
              }`}
              placeholder="e.g. Monaco"
              value={form.country}
              onBlur={() => setTouched(t => ({ ...t, country: true }))}
              onKeyDown={(e) => {
                if (!/[a-zA-Z\s'-]/.test(e.key) && !['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.key)) {
                  e.preventDefault();
                }
              }}
              onChange={e => {
                const val = e.target.value.replace(/[^a-zA-Z\s'-]/g, '');
                setTouched(t => ({ ...t, country: true }));
                setForm(f => ({ ...f, country: val }));
              }}
              required
            />
            {touched.country && !isCountryValid && (
              <p className="mt-1 flex items-center gap-1 text-xs text-amber-400">
                <AlertCircle size={12} />
                {!isCountryFormatValid
                  ? "Country name can only contain alphabets (letters, spaces, hyphens)."
                  : "Country must be at least 2 characters."}
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className={labelCls}>Length (km)</label>
              {touched.length && isLengthValid && (
                <span className="flex items-center gap-1 text-[11px] font-medium text-success-green">
                  <CheckCircle2 size={12} /> Valid
                </span>
              )}
            </div>
            <input
              type="number"
              step="0.001"
              min="0.1"
              max="30"
              className={`w-full rounded-lg border bg-graphite-800 px-3 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none transition-all ${
                touched.length && !isLengthValid
                  ? "border-amber-500/60 bg-amber-500/5 focus:border-amber-500"
                  : touched.length && isLengthValid
                  ? "border-emerald-500/60 bg-emerald-500/5 focus:border-emerald-500"
                  : "border-slate-700 hover:border-slate-500 focus:border-ferrari-red focus:ring-1 focus:ring-ferrari-red"
              }`}
              placeholder="e.g. 3.337"
              value={form.length || ""}
              onBlur={() => setTouched(t => ({ ...t, length: true }))}
              onKeyDown={(e) => {
                if (['e', 'E', '+', '-'].includes(e.key)) {
                  e.preventDefault();
                }
              }}
              onChange={e => {
                const parsed = parseFloat(e.target.value);
                setTouched(t => ({ ...t, length: true }));
                setForm(f => ({ ...f, length: isNaN(parsed) ? 0 : Math.max(0, parsed) }));
              }}
              required
            />
            {touched.length && !isLengthValid && (
              <p className="mt-1 flex items-center gap-1 text-xs text-amber-400">
                <AlertCircle size={12} /> Length must be between 0.1 and 30 km.
              </p>
            )}
          </div>

          {err && <p className="flex items-center gap-2 text-xs text-red-400"><AlertCircle size={12} /> {err}</p>}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg border border-slate-700 py-2.5 text-sm text-slate-400 hover:text-slate-200 transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="flex-1 rounded-lg bg-ferrari-red py-2.5 text-sm font-semibold text-white hover:bg-ferrari-red/90 disabled:opacity-60 transition-all"
            >
              {mutation.isPending ? "Adding…" : "Add Circuit"}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────────

type TabKey = "races" | "circuits";
const SEASONS: (number | "all")[] = ["all", 2026, 2025, 2024, 2023];

export default function RacesPage() {
  const [tab, setTab] = useState<TabKey>("races");
  const [selectedSeason, setSelectedSeason] = useState<number | "all">(2024);
  const [searchQuery, setSearchQuery] = useState("");
  const [showAddRace, setShowAddRace] = useState(false);
  const [showAddCircuit, setShowAddCircuit] = useState(false);
  const queryClient = useQueryClient();

  const { data: races = [], isLoading: racesLoading } = useQuery({
    queryKey: ["admin-races", selectedSeason],
    queryFn: () => fetchRaces(selectedSeason === "all" ? undefined : selectedSeason),
  });

  const { data: circuits = [], isLoading: circuitsLoading } = useQuery({
    queryKey: ["admin-circuits"],
    queryFn: fetchCircuits,
  });

  const deleteRaceMutation = useMutation({
    mutationFn: (r: Race) => deleteRace(r.race_id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-races"] });
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    },
  });

  const deleteCircuitMutation = useMutation({
    mutationFn: (c: Circuit) => deleteCircuit(c.circuit_id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-circuits"] }),
  });

  const isLoading = tab === "races" ? racesLoading : circuitsLoading;
  const now = new Date();

  // Search filter
  const filteredRaces = races.filter((race) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const rName = (race.race_name || "").toLowerCase();
    const cName = (race.circuit?.circuit_name || "").toLowerCase();
    const country = (race.circuit?.country || "").toLowerCase();
    const seasonStr = String(race.season);
    return rName.includes(q) || cName.includes(q) || country.includes(q) || seasonStr.includes(q);
  });

  const filteredCircuits = circuits.filter((circuit) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (circuit.circuit_name || "").toLowerCase().includes(q) ||
      (circuit.country || "").toLowerCase().includes(q)
    );
  });

  // Circuit race frequency
  const circuitRaceCounts: Record<string, number> = {};
  for (const r of races) {
    if (r.circuit_id) {
      circuitRaceCounts[r.circuit_id] = (circuitRaceCounts[r.circuit_id] || 0) + 1;
    }
  }

  const completedCount = races.filter((r) => new Date(r.race_date) < now).length;
  const upcomingCount = races.filter((r) => new Date(r.race_date) >= now).length;

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100 flex items-center gap-2.5">
            <Calendar className="text-ferrari-red" size={24} /> Races & Circuits
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Official FIA Formula 1 race calendar across seasons 2023–2026 and circuit registry.
          </p>
        </div>
        <button
          onClick={() => (tab === "races" ? setShowAddRace(true) : setShowAddCircuit(true))}
          className="flex items-center justify-center gap-2 rounded-lg bg-ferrari-red px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-ferrari-red/20 hover:bg-ferrari-red/90 transition-all shrink-0"
        >
          <Plus size={16} /> {tab === "races" ? "Add Race" : "Add Circuit"}
        </button>
      </div>

      {/* KPI Stats Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-800 bg-slate-surface p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Total Races</span>
            <Flag size={14} className="text-ferrari-red" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-slate-100">{races.length}</div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {selectedSeason === "all" ? "All registered seasons" : `Season ${selectedSeason} calendar`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-surface p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Completed</span>
            <CheckCircle2 size={14} className="text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-emerald-400">{completedCount}</div>
          <p className="text-[11px] text-slate-500 mt-0.5">Results archived in telemetry</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-surface p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Upcoming</span>
            <Clock size={14} className="text-cyan-400" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-cyan-400">{upcomingCount}</div>
          <p className="text-[11px] text-slate-500 mt-0.5">Scheduled on race calendar</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-surface p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Active Circuits</span>
            <Globe size={14} className="text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-slate-100">{circuits.length}</div>
          <p className="text-[11px] text-slate-500 mt-0.5">Global Grade-1 FIA venues</p>
        </div>
      </div>

      {/* Control Bar: Tabs, Season Selector, and Search Input */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border border-slate-800 bg-slate-surface p-3 rounded-xl">
        <div className="flex flex-wrap items-center gap-2">
          {/* Main Module Tabs (Races vs Circuits) */}
          <div className="flex gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1">
            {(["races", "circuits"] as TabKey[]).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider transition-all ${
                  tab === t
                    ? "bg-slate-800 text-slate-100 shadow-sm"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Season Filter Selector (Visible for Races tab) */}
          {tab === "races" && (
            <div className="flex items-center bg-slate-950 border border-slate-800 p-1 rounded-lg">
              <span className="text-[11px] font-mono text-slate-500 uppercase tracking-widest px-2.5">
                Season
              </span>
              {SEASONS.map((year) => (
                <button
                  key={year}
                  onClick={() => setSelectedSeason(year)}
                  className={`px-3 py-1 text-xs font-mono font-medium transition-all rounded ${
                    selectedSeason === year
                      ? "bg-ferrari-red text-white shadow-sm font-semibold"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
                  }`}
                >
                  {year === "all" ? "All" : year}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Real-time Search Box */}
        <div className="relative min-w-[240px] max-w-sm w-full lg:w-auto">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            placeholder={tab === "races" ? "Search race, circuit, country…" : "Search circuit or country…"}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-slate-800 bg-slate-950 pl-9 pr-8 py-2 text-xs text-slate-200 placeholder-slate-600 focus:border-ferrari-red focus:outline-none focus:ring-1 focus:ring-ferrari-red transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {isLoading ? (
        <div className="flex h-56 flex-col items-center justify-center gap-3 border border-slate-800 bg-slate-surface rounded-xl">
          <Activity size={28} className="animate-pulse text-ferrari-red" />
          <p className="text-xs font-mono text-slate-500">Loading race schedule & circuit records…</p>
        </div>
      ) : tab === "races" ? (
        filteredRaces.length === 0 ? (
          <div className="flex h-56 flex-col items-center justify-center gap-2 border border-slate-800 bg-slate-surface rounded-xl text-slate-500 p-8 text-center">
            <Flag size={32} className="text-slate-600" />
            <p className="text-sm font-medium text-slate-300">No race events found.</p>
            <p className="text-xs text-slate-500">
              {searchQuery ? `No races match "${searchQuery}". Try clearing the search.` : "No races scheduled for this season."}
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-800 bg-slate-surface overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-900/60 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                    <th className="py-3 pl-4 pr-2 w-12 text-center">#</th>
                    <th className="py-3 px-4">Grand Prix Event</th>
                    <th className="py-3 px-4">Circuit Venue</th>
                    <th className="py-3 px-4">Race Date</th>
                    <th className="py-3 px-4">Season</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 pr-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-sans">
                  {filteredRaces.map((race, idx) => {
                    const isPast = new Date(race.race_date) < now;
                    return (
                      <tr key={race.race_id} className="hover:bg-slate-800/30 transition-colors group">
                        <td className="py-3.5 pl-4 pr-2 text-center text-xs font-mono text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <Flag size={14} className="text-ferrari-red shrink-0" />
                            <span className="text-sm font-semibold text-slate-100 group-hover:text-white">
                              {race.race_name}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col">
                            <span className="text-xs font-medium text-slate-300">
                              {race.circuit?.circuit_name ?? "—"}
                            </span>
                            {race.circuit?.country && (
                              <span className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                                <MapPin size={10} className="text-slate-600" />
                                {race.circuit.country} {race.circuit.length ? `• ${race.circuit.length} km` : ""}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5 text-xs font-mono text-slate-300">
                            <Calendar size={12} className="text-slate-500" />
                            {new Date(race.race_date).toLocaleDateString("en-GB", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-xs font-mono font-semibold text-slate-300">
                            {race.season}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          {isPast ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
                              <CheckCircle2 size={11} /> Completed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-400">
                              <Clock size={11} /> Upcoming
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 pr-4 text-right">
                          <button
                            onClick={() => {
                              if (confirm(`Delete "${race.race_name}" (${race.season})?`)) {
                                deleteRaceMutation.mutate(race);
                              }
                            }}
                            title="Delete Race"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-red-500/10 hover:text-red-400 transition-all opacity-70 group-hover:opacity-100"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        /* Circuits tab */
        filteredCircuits.length === 0 ? (
          <div className="flex h-56 flex-col items-center justify-center gap-2 border border-slate-800 bg-slate-surface rounded-xl text-slate-500 p-8 text-center">
            <Globe size={32} className="text-slate-600" />
            <p className="text-sm font-medium text-slate-300">No circuits found.</p>
            <p className="text-xs text-slate-500">
              {searchQuery ? `No circuits match "${searchQuery}".` : "No circuits in the database yet."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCircuits.map((circuit) => {
              const hostedCount = circuitRaceCounts[circuit.circuit_id] || 0;
              return (
                <motion.div
                  key={circuit.circuit_id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="group relative rounded-xl border border-slate-800 bg-slate-surface p-5 transition-all hover:border-slate-700 hover:shadow-md"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-ferrari-red/10 ring-1 ring-ferrari-red/20 text-ferrari-red">
                        <Globe size={18} />
                      </div>
                      <div>
                        <p className="font-semibold text-slate-100 text-sm leading-tight">
                          {circuit.circuit_name}
                        </p>
                        <div className="flex items-center gap-1 mt-1 text-slate-400">
                          <MapPin size={11} className="text-slate-500" />
                          <span className="text-xs">{circuit.country}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        if (confirm(`Delete "${circuit.circuit_name}"?`)) {
                          deleteCircuitMutation.mutate(circuit);
                        }
                      }}
                      className="opacity-0 group-hover:opacity-100 rounded-md p-1.5 text-slate-500 hover:bg-red-500/10 hover:text-red-400 transition-all"
                      title="Delete Circuit"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                    <div className="flex items-center gap-1.5">
                      <Ruler size={12} className="text-slate-500" />
                      <span className="font-mono text-slate-300">{circuit.length.toFixed(3)} km</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Trophy size={12} className="text-amber-400/80" />
                      <span className="text-slate-400">{hostedCount} Grand Prix</span>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )
      )}

      {/* Modals */}
      <AnimatePresence>
        {showAddRace && <CreateRaceModal onClose={() => setShowAddRace(false)} circuits={circuits} />}
        {showAddCircuit && <CreateCircuitModal onClose={() => setShowAddCircuit(false)} />}
      </AnimatePresence>
    </div>
  );
}

