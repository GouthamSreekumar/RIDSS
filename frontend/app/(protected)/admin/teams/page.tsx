"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Building2,
  CheckCircle2,
  ExternalLink,
  Info,
  Radio,
  Save,
  Shield,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  fetchAdminTeamProfile,
  updateAdminTeamProfile,
  type TeamProfile,
  type TeamProfileUpdate,
} from "@/features/admin/api/adminApi";

export default function TeamProfilePage() {
  const queryClient = useQueryClient();

  const { data: profile, isLoading, error: fetchError } = useQuery<TeamProfile>({
    queryKey: ["admin-team-profile"],
    queryFn: fetchAdminTeamProfile,
  });

  const [form, setForm] = useState<TeamProfileUpdate>({
    team_name: "",
    principal: "",
    headquarters: "",
    fastf1_team_name: "",
  });

  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setForm({
        team_name: profile.team_name || "",
        principal: profile.principal || "",
        headquarters: profile.headquarters || "",
        fastf1_team_name: profile.fastf1_team_name || "",
      });
    }
  }, [profile]);

  const updateMutation = useMutation({
    mutationFn: (payload: TeamProfileUpdate) => updateAdminTeamProfile(payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(["admin-team-profile"], updated);
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      setSaveSuccess(true);
      setErrorMessage(null);
      setTimeout(() => setSaveSuccess(false), 4000);
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    onError: (err: any) => {
      const msg = err.response?.data?.detail ?? "Failed to update team profile.";
      setErrorMessage(typeof msg === "string" ? msg : JSON.stringify(msg));
      setSaveSuccess(false);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!form.team_name || !form.team_name.trim()) {
      setErrorMessage("Team name cannot be empty.");
      return;
    }
    if (!form.fastf1_team_name || !form.fastf1_team_name.trim()) {
      setErrorMessage("FastF1 match string cannot be empty.");
      return;
    }

    const NAME_REGEX = /^[A-Za-z\s'-]+$/;
    if (form.principal && form.principal.trim().length > 0 && !NAME_REGEX.test(form.principal.trim())) {
      setErrorMessage("Principal name can only contain alphabetic characters (letters, spaces, hyphens).");
      return;
    }

    updateMutation.mutate({
      team_name: form.team_name.trim(),
      principal: form.principal?.trim() || undefined,
      headquarters: form.headquarters?.trim() || undefined,
      fastf1_team_name: form.fastf1_team_name.trim(),
    });
  };

  const inputCls =
    "w-full rounded-lg border border-slate-700 bg-graphite-800 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-ferrari-red focus:border-transparent transition-all";
  const labelCls = "mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400";

  if (isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Activity size={32} className="animate-pulse text-ferrari-red" />
      </div>
    );
  }

  if (fetchError || !profile) {
    return (
      <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-6 text-center text-red-400">
        <AlertCircle size={32} className="mx-auto mb-2 text-red-500" />
        <h2 className="text-lg font-bold">Failed to load team profile</h2>
        <p className="mt-1 text-sm text-slate-400">
          Make sure your administrator account has active session privileges.
        </p>
      </div>
    );
  }

  const roleOrder = [
    "Driver",
    "Race Engineer",
    "Strategy Engineer",
    "Mechanic",
    "Team Manager",
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* ── Page Header ── */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">Team Profile & Operations</h1>
          <p className="mt-1 text-sm text-slate-400">
            Configure constructor identity, FastF1 telemetry link identifier, and view active crew distribution.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-surface px-3 py-1.5 text-xs font-medium text-slate-300">
          <Shield size={14} className="text-amber" />
          <span>Single-Team Enforced</span>
        </div>
      </div>

      {/* ── Info Notice ── */}
      <div className="flex items-start gap-3 rounded-xl border border-blue-500/20 bg-blue-500/5 p-4 text-xs text-blue-300">
        <Info size={16} className="mt-0.5 shrink-0 text-blue-400" />
        <p className="leading-relaxed">
          RIDSS operates in a unified single-constructor architecture. All operational personnel (Drivers, Engineers,
          Mechanics, Team Managers) belong to this constructor. User accounts with operational roles are automatically assigned here.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* ── Left 2 Cols: Editable Form ── */}
        <div className="space-y-6 lg:col-span-2">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Identity Card */}
            <div className="rounded-xl border border-slate-800 bg-slate-surface p-6 shadow-sm">
              <div className="mb-5 flex items-center gap-2.5 border-b border-slate-800 pb-4">
                <Building2 size={18} className="text-ferrari-red" />
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                  Constructor Identity
                </h2>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="team_name" className={labelCls}>
                      Team Display Name <span className="text-ferrari-red">*</span>
                    </label>
                    {form.team_name && form.team_name.trim().length >= 2 && (
                      <span className="flex items-center gap-1 text-[11px] font-medium text-success-green">
                        <CheckCircle2 size={12} /> Valid
                      </span>
                    )}
                  </div>
                  <input
                    id="team_name"
                    type="text"
                    className={`w-full rounded-lg border bg-graphite-800 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none transition-all ${
                      form.team_name && form.team_name.trim().length < 2
                        ? "border-amber-500/60 bg-amber-500/5 focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                        : form.team_name && form.team_name.trim().length >= 2
                        ? "border-emerald-500/60 bg-emerald-500/5 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                        : "border-slate-700 hover:border-slate-500 focus:border-ferrari-red focus:ring-1 focus:ring-ferrari-red"
                    }`}
                    placeholder="e.g. Oracle Red Bull Racing"
                    value={form.team_name}
                    onChange={(e) => setForm((prev) => ({ ...prev, team_name: e.target.value }))}
                    required
                  />
                  {form.team_name && form.team_name.trim().length < 2 ? (
                    <p className="mt-1 flex items-center gap-1 text-xs text-amber-400">
                      <AlertCircle size={12} /> Team name must be at least 2 characters.
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-500">
                      The primary constructor name displayed on headers, HUD telemetry, and reports.
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="principal" className={labelCls}>
                        Team Principal
                      </label>
                      {form.principal && form.principal.trim().length >= 2 && /^[A-Za-z\s'-]+$/.test(form.principal.trim()) && (
                        <span className="flex items-center gap-1 text-[11px] font-medium text-success-green">
                          <CheckCircle2 size={12} /> Valid
                        </span>
                      )}
                    </div>
                    <input
                      id="principal"
                      type="text"
                      className={`w-full rounded-lg border bg-graphite-800 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none transition-all ${
                        form.principal && (form.principal.trim().length < 2 || !/^[A-Za-z\s'-]+$/.test(form.principal.trim()))
                          ? "border-amber-500/60 bg-amber-500/5 focus:border-amber-500"
                          : form.principal && form.principal.trim().length >= 2 && /^[A-Za-z\s'-]+$/.test(form.principal.trim())
                          ? "border-emerald-500/60 bg-emerald-500/5 focus:border-emerald-500"
                          : "border-slate-700 hover:border-slate-500 focus:border-ferrari-red focus:ring-1 focus:ring-ferrari-red"
                      }`}
                      placeholder="e.g. Christian Horner"
                      value={form.principal ?? ""}
                      onKeyDown={(e) => {
                        if (!/[a-zA-Z\s'-]/.test(e.key) && !['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.key)) {
                          e.preventDefault();
                        }
                      }}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[^a-zA-Z\s'-]/g, '');
                        setForm((prev) => ({ ...prev, principal: val }));
                      }}
                    />
                    {form.principal && !/^[A-Za-z\s'-]+$/.test(form.principal.trim()) ? (
                      <p className="mt-1 text-xs text-amber-400 flex items-center gap-1">
                        <AlertCircle size={12} /> Principal name can only contain alphabets (letters, spaces, hyphens).
                      </p>
                    ) : form.principal && form.principal.trim().length < 2 ? (
                      <p className="mt-1 text-xs text-amber-400 flex items-center gap-1">
                        <AlertCircle size={12} /> Principal name must be at least 2 characters if provided.
                      </p>
                    ) : null}
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="headquarters" className={labelCls}>
                        Headquarters
                      </label>
                      {form.headquarters && form.headquarters.trim().length >= 2 && (
                        <span className="flex items-center gap-1 text-[11px] font-medium text-success-green">
                          <CheckCircle2 size={12} /> Valid
                        </span>
                      )}
                    </div>
                    <input
                      id="headquarters"
                      type="text"
                      className={`w-full rounded-lg border bg-graphite-800 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none transition-all ${
                        form.headquarters && form.headquarters.trim().length < 2
                          ? "border-amber-500/60 bg-amber-500/5 focus:border-amber-500"
                          : form.headquarters && form.headquarters.trim().length >= 2
                          ? "border-emerald-500/60 bg-emerald-500/5 focus:border-emerald-500"
                          : "border-slate-700 hover:border-slate-500 focus:border-ferrari-red focus:ring-1 focus:ring-ferrari-red"
                      }`}
                      placeholder="e.g. Milton Keynes, United Kingdom"
                      value={form.headquarters ?? ""}
                      onChange={(e) => setForm((prev) => ({ ...prev, headquarters: e.target.value }))}
                    />
                    {form.headquarters && form.headquarters.trim().length < 2 && (
                      <p className="mt-1 text-xs text-amber-400 flex items-center gap-1">
                        <AlertCircle size={12} /> Headquarters must be at least 2 characters if provided.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* FastF1 Decoupled Identity Card */}
            <div className="rounded-xl border border-slate-800 bg-slate-surface p-6 shadow-sm">
              <div className="mb-5 flex items-center gap-2.5 border-b border-slate-800 pb-4">
                <Radio size={18} className="text-cyan-400" />
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                  FastF1 Telemetry & Roster Match String
                </h2>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="fastf1_team_name" className={labelCls}>
                      FastF1 Constructor Identifier <span className="text-ferrari-red">*</span>
                    </label>
                    {form.fastf1_team_name && form.fastf1_team_name.trim().length >= 2 && (
                      <span className="flex items-center gap-1 text-[11px] font-medium text-success-green">
                        <CheckCircle2 size={12} /> Valid Match Key
                      </span>
                    )}
                  </div>
                  <input
                    id="fastf1_team_name"
                    type="text"
                    className={`w-full rounded-lg border bg-graphite-800 px-3.5 py-2.5 text-sm font-mono text-slate-100 placeholder-slate-600 focus:outline-none transition-all ${
                      form.fastf1_team_name && form.fastf1_team_name.trim().length < 2
                        ? "border-amber-500/60 bg-amber-500/5 focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                        : form.fastf1_team_name && form.fastf1_team_name.trim().length >= 2
                        ? "border-emerald-500/60 bg-emerald-500/5 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                        : "border-slate-700 hover:border-slate-500 focus:border-ferrari-red focus:ring-1 focus:ring-ferrari-red"
                    }`}
                    placeholder="e.g. Oracle Red Bull Racing or Red Bull Racing"
                    value={form.fastf1_team_name}
                    onChange={(e) => setForm((prev) => ({ ...prev, fastf1_team_name: e.target.value }))}
                    required
                  />
                  {form.fastf1_team_name && form.fastf1_team_name.trim().length < 2 && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-amber-400">
                      <AlertCircle size={12} /> FastF1 identifier cannot be blank or whitespace.
                    </p>
                  )}
                </div>

                <div className="flex items-start gap-2.5 rounded-lg border border-amber/30 bg-amber/5 p-3.5 text-xs text-amber/90">
                  <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber" />
                  <p className="leading-relaxed">
                    <strong>Critical:</strong> Driver matching, FastF1 session queries, and telemetry filtering depend on this exact identifier.
                    Must match official FastF1 constructor records. Changing this affects live telemetry sync and historical session comparisons.
                  </p>
                </div>
              </div>
            </div>

            {/* Status alerts */}
            {saveSuccess && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-400"
              >
                <CheckCircle2 size={16} /> Team profile updated successfully. Audit log recorded.
              </motion.div>
            )}

            {errorMessage && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-2 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs font-medium text-red-400"
              >
                <AlertCircle size={16} /> {errorMessage}
              </motion.div>
            )}

            {/* Submit Bar */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="submit"
                disabled={updateMutation.isPending}
                className="flex items-center gap-2 rounded-lg bg-ferrari-red px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-ferrari-red/20 transition-all hover:bg-ferrari-red/90 disabled:opacity-50"
              >
                {updateMutation.isPending ? (
                  <>
                    <Activity size={16} className="animate-spin" /> Saving...
                  </>
                ) : (
                  <>
                    <Save size={16} /> Save Team Profile
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* ── Right Col: Read-Only Operational Crew Summary ── */}
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-800 bg-slate-surface p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Users size={18} className="text-amber" />
                <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                  Active Crew Allocation
                </h3>
              </div>
              <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-semibold text-slate-300">
                Total: {profile.total_members}
              </span>
            </div>

            <p className="mb-4 text-xs text-slate-400">
              Operational crew automatically assigned to this constructor:
            </p>

            <div className="divide-y divide-slate-800/60 rounded-lg border border-slate-800 bg-graphite-900/40">
              {roleOrder.map((roleName) => {
                const count = profile.member_counts_by_role?.[roleName] ?? 0;
                return (
                  <div key={roleName} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                    <span className="font-medium text-slate-300">{roleName}</span>
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                        count > 0 ? "bg-slate-800 text-slate-200" : "bg-slate-900 text-slate-600"
                      }`}
                    >
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 border-t border-slate-800/80 pt-4">
              <Link
                href="/admin/users"
                className="flex items-center justify-center gap-2 rounded-lg border border-slate-700/80 bg-slate-800/40 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white"
              >
                <span>Manage Users & Roster</span>
                <ExternalLink size={12} />
              </Link>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-graphite-900/60 p-4 text-[11px] text-slate-500">
            <span className="font-semibold text-slate-400">System Architecture Note:</span>
            <p className="mt-1 leading-relaxed">
              Platform administrators operate without team scoping (<code className="text-slate-400">team_id = NULL</code>)
              to maintain system oversight, while all racing telemetry and vehicle data are isolated to the active constructor.
            </p>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
