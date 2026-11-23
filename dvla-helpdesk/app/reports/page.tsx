"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Download,
  Printer,
  Star,
  RotateCcw,
  ShieldCheck,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Ticket,
  TrendingUp,
  Loader2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { TICKET_PRIORITIES, TICKET_STATUSES } from "@/lib/constants";

interface ReportPayload {
  kpis: {
    total: number;
    open: number;
    inProgress: number;
    pendingUser: number;
    resolved: number;
    closed: number;
    completedTotal: number;
    slaBreached: number;
    slaCompliancePct: number;
    resolutionRatePct: number;
    avgResolutionHours: number | null;
    avgRating: number | null;
    ratedCount: number;
  };
  byStatus: Array<{ name: string; count: number; color: string }>;
  byPriority: Array<{ name: string; count: number }>;
  byCategory: Array<{ name: string; count: number }>;
  dailyTrend: Array<{ date: string; logged: number; resolved: number }>;
  stationBreakdown: Array<{
    name: string;
    total: number;
    open: number;
    resolved: number;
    breached: number;
    compliancePct: number;
  }>;
  technicianStats: Array<{
    name: string;
    resolved: number;
    active: number;
    avgHours: number | null;
    avgRating: number | null;
  }>;
  tickets: Array<{
    id: number;
    ticket_number: string;
    title: string;
    category: string;
    priority: string;
    status: string;
    station_name: string;
    assigned_to_name: string | null;
    created_at: string;
    rating: number | null;
  }>;
  filterOptions: {
    stations: string[];
    categories: string[];
    technicians: string[];
  };
}

const PRIO_COLORS: Record<string, string> = {
  Critical: "bg-red-500",
  High: "bg-orange-500",
  Medium: "bg-amber-400",
  Low: "bg-slate-400",
};

function fmtDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export default function ReportsPage() {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [station, setStation] = useState("all");
  const [category, setCategory] = useState("all");
  const [priority, setPriority] = useState("all");
  const [status, setStatus] = useState("all");
  const [technician, setTechnician] = useState("all");
  const [activePreset, setActivePreset] = useState<string>("all");

  const [data, setData] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const buildQueryString = useCallback(() => {
    const p = new URLSearchParams();
    if (dateFrom) p.set("dateFrom", dateFrom);
    if (dateTo) p.set("dateTo", dateTo);
    if (station !== "all") p.set("station", station);
    if (category !== "all") p.set("category", category);
    if (priority !== "all") p.set("priority", priority);
    if (status !== "all") p.set("status", status);
    if (technician !== "all") p.set("technician", technician);
    return p.toString();
  }, [dateFrom, dateTo, station, category, priority, status, technician]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildQueryString();
      const res = await fetch(`/api/reports${qs ? `?${qs}` : ""}`, { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [load]);

  const applyDatePreset = (preset: string) => {
    setActivePreset(preset);
    const today = new Date();
    if (preset === "all") {
      setDateFrom("");
      setDateTo("");
    } else if (preset === "today") {
      const s = fmtDate(today);
      setDateFrom(s);
      setDateTo(s);
    } else if (preset === "7d") {
      const start = new Date(today.getTime() - 6 * 86400000);
      setDateFrom(fmtDate(start));
      setDateTo(fmtDate(today));
    } else if (preset === "30d") {
      const start = new Date(today.getTime() - 29 * 86400000);
      setDateFrom(fmtDate(start));
      setDateTo(fmtDate(today));
    } else if (preset === "year") {
      setDateFrom(`${today.getFullYear()}-01-01`);
      setDateTo(fmtDate(today));
    }
  };

  const resetFilters = () => {
    setActivePreset("all");
    setDateFrom("");
    setDateTo("");
    setStation("all");
    setCategory("all");
    setPriority("all");
    setStatus("all");
    setTechnician("all");
  };

  const exportUrl = `/api/reports/export${buildQueryString() ? `?${buildQueryString()}` : ""}`;
  const maxTrend = Math.max(1, ...(data?.dailyTrend || []).map((d) => d.logged));

  return (
    <AppShell
      title="Dynamic SLA & Operations Report"
      subtitle="Filter live by date range, station, category, priority, and technician"
    >
      {/* Dynamic Filter & Action Bar */}
      <div className="print:hidden bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 mb-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "all", label: "All Time" },
              { id: "today", label: "Today" },
              { id: "7d", label: "Last 7 Days" },
              { id: "30d", label: "Last 30 Days" },
              { id: "year", label: "This Year" },
            ].map((p) => (
              <button
                key={p.id}
                onClick={() => applyDatePreset(p.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  activePreset === p.id
                    ? "bg-[#004D2C] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print / PDF
            </button>
            <a
              href={exportUrl}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#004D2C] hover:bg-[#006B3F] text-white text-xs font-semibold shadow-xs"
            >
              <Download className="w-3.5 h-3.5" /> Export Excel
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">From Date</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setActivePreset("custom");
                setDateFrom(e.target.value);
              }}
              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">To Date</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setActivePreset("custom");
                setDateTo(e.target.value);
              }}
              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Station</label>
            <select
              value={station}
              onChange={(e) => setStation(e.target.value)}
              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="all">All Stations</option>
              {(data?.filterOptions.stations || []).map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="all">All Categories</option>
              {(data?.filterOptions.categories || []).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Priority / Status</label>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="px-2 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="all">Prio</option>
                {TICKET_PRIORITIES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="px-2 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="all">Status</option>
                {TICKET_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Technician</label>
            <select
              value={technician}
              onChange={(e) => setTechnician(e.target.value)}
              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="all">All Technicians</option>
              <option value="unassigned">Unassigned</option>
              {(data?.filterOptions.technicians || []).map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {loading && !data ? (
        <div className="py-20 flex items-center justify-center text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* 6 Responsive KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>Total</span>
                <Ticket className="w-3.5 h-3.5 text-slate-400" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">{data?.kpis.total ?? 0}</div>
              <div className="text-[10px] text-slate-400">Matching filters</div>
            </div>

            <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#004D2C]">
                <span>SLA Compliance</span>
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              </div>
              <div className="text-2xl font-extrabold text-[#004D2C] mt-1">
                {data?.kpis.slaCompliancePct ?? 100}%
              </div>
              <div className="text-[10px] text-slate-400">Within target</div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>Resolved Rate</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">
                {data?.kpis.resolutionRatePct ?? 0}%
              </div>
              <div className="text-[10px] text-slate-400">{data?.kpis.completedTotal ?? 0} closed/resolved</div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>Avg Fix Time</span>
                <Clock className="w-3.5 h-3.5 text-blue-600" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">
                {data?.kpis.avgResolutionHours !== null && data?.kpis.avgResolutionHours !== undefined
                  ? `${data.kpis.avgResolutionHours}h`
                  : "—"}
              </div>
              <div className="text-[10px] text-slate-400">Mean time to resolve</div>
            </div>

            <div className="bg-white rounded-2xl border border-red-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-[11px] font-semibold text-red-600">
                <span>SLA Breached</span>
                <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
              </div>
              <div className="text-2xl font-extrabold text-red-600 mt-1">{data?.kpis.slaBreached ?? 0}</div>
              <div className="text-[10px] text-red-400">Past deadline</div>
            </div>

            <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-[11px] font-semibold text-amber-700">
                <span>Satisfaction</span>
                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">
                {data?.kpis.avgRating ? `${data.kpis.avgRating}/5` : "—"}
              </div>
              <div className="text-[10px] text-slate-400">{data?.kpis.ratedCount ?? 0} ratings</div>
            </div>
          </div>

          {/* Trend Chart + Status & Priority Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Daily Ticket Volume Trend */}
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-[#004D2C]" /> Ticket Volume Trend
                  </h2>
                  <p className="text-xs text-slate-500">Logged vs Resolved tickets by day</p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-semibold">
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#004D2C]" /> Logged
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#EAB308]" /> Resolved
                  </span>
                </div>
              </div>

              {(data?.dailyTrend?.length || 0) === 0 ? (
                <div className="h-44 flex items-center justify-center text-xs text-slate-400">
                  No data for selected filters
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <div className="h-48 flex items-end gap-3 min-w-[360px] pt-4 pb-1 px-1">
                    {(data?.dailyTrend || []).map((d) => {
                      const loggedH = Math.max(8, Math.round((d.logged / maxTrend) * 140));
                      const resolvedH = d.resolved > 0 ? Math.max(8, Math.round((d.resolved / maxTrend) * 140)) : 0;
                      return (
                        <div key={d.date} className="flex-1 flex flex-col items-center gap-1.5">
                          <div className="flex items-end gap-1 h-[145px]">
                            <div
                              title={`Logged: ${d.logged}`}
                              className="w-4 sm:w-5 rounded-t-md bg-[#004D2C] transition-all duration-300"
                              style={{ height: `${loggedH}px` }}
                            />
                            <div
                              title={`Resolved: ${d.resolved}`}
                              className="w-4 sm:w-5 rounded-t-md bg-[#EAB308] transition-all duration-300"
                              style={{ height: `${resolvedH}px` }}
                            />
                          </div>
                          <span className="text-[10px] font-mono text-slate-500">{d.date.slice(5)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Status & Priority Mix */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-5">
              <div>
                <h2 className="text-sm font-bold text-slate-900 mb-3">Status Distribution</h2>
                <div className="h-3 rounded-full bg-slate-100 overflow-hidden flex mb-3">
                  {(data?.byStatus || []).map((s) => {
                    const pct = data?.kpis.total ? (s.count / data.kpis.total) * 100 : 0;
                    return pct > 0 ? (
                      <div key={s.name} className={s.color} style={{ width: `${pct}%` }} title={`${s.name}: ${s.count}`} />
                    ) : null;
                  })}
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {(data?.byStatus || []).map((s) => (
                    <div key={s.name} className="flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded-lg">
                      <span className="inline-flex items-center gap-1.5 text-slate-600 truncate">
                        <span className={`w-2 h-2 rounded-full ${s.color}`} />
                        {s.name}
                      </span>
                      <span className="font-bold text-slate-900">{s.count}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <h2 className="text-sm font-bold text-slate-900 mb-3">By Priority</h2>
                <div className="space-y-2">
                  {(data?.byPriority || []).map((p) => {
                    const pct = data?.kpis.total ? Math.round((p.count / data.kpis.total) * 100) : 0;
                    return (
                      <div key={p.name}>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="font-semibold text-slate-700">{p.name}</span>
                          <span className="text-slate-500">{p.count} ({pct}%)</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div className={`h-full rounded-full ${PRIO_COLORS[p.name]}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Station Performance + Technician Leaderboard */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100">
                <h2 className="text-sm font-bold text-slate-900">Station SLA Breakdown</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                    <tr>
                      <th className="px-4 py-3">Station</th>
                      <th className="px-3 py-3 text-right">Total</th>
                      <th className="px-3 py-3 text-right">Open</th>
                      <th className="px-3 py-3 text-right">Resolved</th>
                      <th className="px-4 py-3 text-right">SLA %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data?.stationBreakdown || []).map((s) => (
                      <tr key={s.name}>
                        <td className="px-4 py-2.5 font-semibold text-slate-800">{s.name}</td>
                        <td className="px-3 py-2.5 text-right font-bold">{s.total}</td>
                        <td className="px-3 py-2.5 text-right text-amber-700">{s.open}</td>
                        <td className="px-3 py-2.5 text-right text-emerald-700">{s.resolved}</td>
                        <td className="px-4 py-2.5 text-right">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              s.compliancePct >= 90
                                ? "bg-emerald-50 text-emerald-700"
                                : s.compliancePct >= 70
                                ? "bg-amber-50 text-amber-700"
                                : "bg-red-50 text-red-700"
                            }`}
                          >
                            {s.compliancePct}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100">
                <h2 className="text-sm font-bold text-slate-900">Technician Performance</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                    <tr>
                      <th className="px-4 py-3">Technician</th>
                      <th className="px-3 py-3 text-right">Resolved</th>
                      <th className="px-3 py-3 text-right">Active</th>
                      <th className="px-3 py-3 text-right">Avg Time</th>
                      <th className="px-4 py-3 text-right">Rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data?.technicianStats || []).map((t) => (
                      <tr key={t.name}>
                        <td className="px-4 py-2.5 font-semibold text-slate-800">{t.name}</td>
                        <td className="px-3 py-2.5 text-right font-bold text-emerald-700">{t.resolved}</td>
                        <td className="px-3 py-2.5 text-right text-slate-600">{t.active}</td>
                        <td className="px-3 py-2.5 text-right text-slate-600">
                          {t.avgHours !== null ? `${t.avgHours}h` : "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold text-amber-600">
                          {t.avgRating ? `★ ${t.avgRating}` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Detailed Filtered Tickets Preview */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                Detailed Ticket Log ({data?.tickets.length ?? 0} shown)
              </h2>
              <span className="text-[11px] text-slate-400">Newest first</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Ticket #</th>
                    <th className="px-4 py-3">Subject</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Station</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Technician</th>
                    <th className="px-4 py-3">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.tickets || []).map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-2.5 font-mono font-bold text-[#004D2C] whitespace-nowrap">
                        {t.ticket_number}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900 max-w-xs truncate">{t.title}</td>
                      <td className="px-4 py-2.5 text-slate-600">{t.category}</td>
                      <td className="px-4 py-2.5 text-slate-600">{t.station_name}</td>
                      <td className="px-4 py-2.5 font-semibold">{t.priority}</td>
                      <td className="px-4 py-2.5">{t.status}</td>
                      <td className="px-4 py-2.5 text-slate-600">{t.assigned_to_name || "Unassigned"}</td>
                      <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{t.created_at?.slice(0, 16)}</td>
                    </tr>
                  ))}
                  {(data?.tickets?.length || 0) === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                        No tickets match the current report filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
