"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Download,
  Printer,
  BarChart3,
  Filter,
  TrendingUp,
  PieChart,
  Truck,
  Building2,
  Users,
  CheckCircle2,
  RotateCcw,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PaginationBar } from "@/components/ui/PaginationBar";
import { SERVICE_TYPES } from "@/lib/constants";

interface ReportData {
  summary: {
    total_batches: number;
    total_exported: number;
    total_prepared: number;
    total_confirmed: number;
    total_non_conforming: number;
    picked_up: number;
    pending_pickup: number;
    picked_up_cards: number;
    pending_pickup_cards: number;
  };
  monthlyTrend: {
    month: string;
    batches: number;
    prepared_records: number;
    confirmed_prints: number;
    non_conforming_cards: number;
  }[];
  byStation: {
    station_name: string;
    batches: number;
    cards_exported: number;
    prepared_records: number;
    confirmed_prints: number;
    non_conforming_cards: number;
    picked_up: number;
  }[];
  byOfficer: {
    production_officer: string;
    batches: number;
    confirmed_prints: number;
    non_conforming_cards: number;
  }[];
  byServiceType: {
    service_type: string;
    batches: number;
    confirmed_prints: number;
  }[];
  filters: {
    stations: string[];
    officers: string[];
  };
}

const DONUT_COLORS = [
  "#004D2C",
  "#EAB308",
  "#0EA5E9",
  "#10B981",
  "#6366F1",
  "#F97316",
  "#EC4899",
  "#64748B",
];

function formatMonthLabel(ym: string): string {
  const parts = ym.split("-");
  if (parts.length !== 2) return ym;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const idx = Number(parts[1]) - 1;
  return `${months[idx] || parts[1]} '${parts[0].slice(2)}`;
}

export default function ReportsPage() {
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [station, setStation] = useState("ALL");
  const [serviceType, setServiceType] = useState("ALL");
  const [officer, setOfficer] = useState("ALL");

  // Interactive chart states
  const [trendMode, setTrendMode] = useState<"combo" | "bar">("combo");
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);

  // Table pagination
  const [stPage, setStPage] = useState(1);
  const [stPageSize, setStPageSize] = useState(15);
  const [offPage, setOffPage] = useState(1);
  const [offPageSize, setOffPageSize] = useState(15);

  const loadReports = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    if (station !== "ALL") params.set("station", station);
    if (serviceType !== "ALL") params.set("service_type", serviceType);
    if (officer !== "ALL") params.set("officer", officer);

    try {
      const res = await fetch(`/api/reports?${params.toString()}`);
      if (res.ok) {
        setData(await res.json());
        setStPage(1);
        setOffPage(1);
      }
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, station, serviceType, officer]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const applyPreset = (days: number | "ALL" | "YTD") => {
    const now = new Date();
    if (days === "ALL") {
      setDateFrom("");
      setDateTo("");
      return;
    }
    if (days === "YTD") {
      setDateFrom(`${now.getFullYear()}-01-01`);
      setDateTo(now.toISOString().slice(0, 10));
      return;
    }
    const start = new Date(now.getTime() - days * 86400 * 1000);
    setDateFrom(start.toISOString().slice(0, 10));
    setDateTo(now.toISOString().slice(0, 10));
  };

  const resetFilters = () => {
    setDateFrom("");
    setDateTo("");
    setStation("ALL");
    setServiceType("ALL");
    setOfficer("ALL");
  };

  const exportParams = new URLSearchParams();
  if (dateFrom) exportParams.set("dateFrom", dateFrom);
  if (dateTo) exportParams.set("dateTo", dateTo);
  if (station !== "ALL") exportParams.set("station", station);
  if (serviceType !== "ALL") exportParams.set("service_type", serviceType);
  if (officer !== "ALL") exportParams.set("officer", officer);

  const trendPoints = useMemo(() => (data?.monthlyTrend || []).slice(-14), [data]);
  const maxTrendVal = useMemo(
    () => Math.max(10, ...trendPoints.map((m) => Number(m.confirmed_prints || 0))),
    [trendPoints]
  );

  // SVG dimensions for Monthly Confirmed Prints Trend
  const chartW = 860;
  const chartH = 260;
  const padL = 56;
  const padR = 24;
  const padT = 24;
  const padB = 42;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const trendCoords = useMemo(() => {
    const n = trendPoints.length;
    return trendPoints.map((pt, i) => {
      const x = n === 1 ? padL + innerW / 2 : padL + (i / (n - 1)) * innerW;
      const val = Number(pt.confirmed_prints || 0);
      const y = padT + innerH - (val / maxTrendVal) * innerH;
      const ncVal = Number(pt.non_conforming_cards || 0);
      const yNc = padT + innerH - (ncVal / maxTrendVal) * innerH;
      return { ...pt, x, y, yNc, val, ncVal };
    });
  }, [trendPoints, innerW, innerH, maxTrendVal]);

  const areaPath = useMemo(() => {
    if (trendCoords.length === 0) return "";
    const line = trendCoords
      .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(" ");
    const last = trendCoords[trendCoords.length - 1];
    const first = trendCoords[0];
    return `${line} L ${last.x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${first.x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;
  }, [trendCoords, innerH]);

  const linePath = useMemo(() => {
    if (trendCoords.length === 0) return "";
    return trendCoords
      .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(" ");
  }, [trendCoords]);

  // Donut segments for Service Type
  const serviceSegments = useMemo(() => {
    const list = data?.byServiceType || [];
    const total = list.reduce((s, x) => s + Number(x.confirmed_prints || 0), 0) || 1;
    let cumulative = 0;
    return list.map((item, idx) => {
      const val = Number(item.confirmed_prints || 0);
      const pct = (val / total) * 100;
      const start = cumulative;
      cumulative += pct;
      return {
        ...item,
        val,
        pct,
        start,
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
      };
    });
  }, [data]);

  const stationRows = data?.byStation || [];
  const top10Stations = useMemo(() => stationRows.slice(0, 10), [stationRows]);
  const maxStationConfirmed = Math.max(1, ...top10Stations.map((s) => Number(s.confirmed_prints || 0)));

  const pagedStations = useMemo(
    () => stationRows.slice((stPage - 1) * stPageSize, stPage * stPageSize),
    [stationRows, stPage, stPageSize]
  );

  const officerRows = data?.byOfficer || [];
  const top8Officers = useMemo(() => officerRows.slice(0, 8), [officerRows]);
  const maxOfficerConfirmed = Math.max(1, ...top8Officers.map((o) => Number(o.confirmed_prints || 0)));

  const pagedOfficers = useMemo(
    () => officerRows.slice((offPage - 1) * offPageSize, offPage * offPageSize),
    [officerRows, offPage, offPageSize]
  );

  const officerTotals = useMemo(
    () =>
      officerRows.reduce(
        (acc, o) => ({
          batches: acc.batches + Number(o.batches || 0),
          confirmed: acc.confirmed + Number(o.confirmed_prints || 0),
        }),
        { batches: 0, confirmed: 0 }
      ),
    [officerRows]
  );

  const activeHover =
    hoveredMonthIdx !== null && trendCoords[hoveredMonthIdx] ? trendCoords[hoveredMonthIdx] : null;

  const yieldPct =
    data && Number(data.summary.total_prepared) > 0
      ? Number(((Number(data.summary.total_confirmed) / Number(data.summary.total_prepared)) * 100).toFixed(1))
      : 100;
  const pickupRatePct =
    data && Number(data.summary.total_batches) > 0
      ? Number(((Number(data.summary.picked_up) / Number(data.summary.total_batches)) * 100).toFixed(1))
      : 0;

  return (
    <AppShell
      title="Dynamic Production Reports"
      subtitle="Interactive trends, station yield analytics, service mix, and arranged Excel exports"
      actions={
        <>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl no-print"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / PDF
          </button>
          <a
            href={`/api/reports/export?${exportParams.toString()}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#004D2C] hover:bg-[#006B3F] rounded-xl no-print"
          >
            <Download className="w-3.5 h-3.5" />
            Export Arranged Excel
          </a>
        </>
      }
    >
      <div className="space-y-6">
        {/* Filters */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3 no-print">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <Filter className="w-4 h-4 text-[#004D2C]" />
              Report Filters &amp; Date Range
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: "All Time", val: "ALL" as const },
                { label: "Year to Date", val: "YTD" as const },
                { label: "Last 90d", val: 90 },
                { label: "Last 30d", val: 30 },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p.val)}
                  className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-[#004D2C] text-slate-700"
                >
                  {p.label}
                </button>
              ))}
              {(dateFrom || dateTo || station !== "ALL" || serviceType !== "ALL" || officer !== "ALL") && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
            />
            <select
              value={station}
              onChange={(e) => setStation(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
            >
              <option value="ALL">All Stations</option>
              {(data?.filters.stations || []).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
            >
              <option value="ALL">All Service Types</option>
              {SERVICE_TYPES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <select
              value={officer}
              onChange={(e) => setOfficer(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
            >
              <option value="ALL">All Production Officers</option>
              {(data?.filters.officers || []).map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading && !data ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            Generating dynamic report...
          </div>
        ) : data ? (
          <>
            {/* Summary KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              {[
                { label: "Total Batches", value: Number(data.summary.total_batches).toLocaleString(), tone: "text-slate-900" },
                { label: "Cards Exported", value: Number(data.summary.total_exported).toLocaleString(), tone: "text-slate-900" },
                { label: "Prepared Records", value: Number(data.summary.total_prepared).toLocaleString(), tone: "text-slate-900" },
                { label: "Confirmed Prints", value: Number(data.summary.total_confirmed).toLocaleString(), tone: "text-emerald-700" },
                { label: "Non-Conforming", value: Number(data.summary.total_non_conforming).toLocaleString(), tone: "text-rose-600" },
              ].map((k) => (
                <div key={k.label} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">{k.label}</div>
                  <div className={`text-xl sm:text-2xl font-bold mt-1 ${k.tone}`}>{k.value}</div>
                </div>
              ))}
            </div>

            {/* 1. REDESIGNED MONTHLY CONFIRMED PRINTS TREND (Interactive Area/Line & Bar Combo) */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-[#004D2C]" />
                    Monthly Confirmed Prints Trend
                  </h2>
                  <p className="text-xs text-slate-500">
                    Hover any month to inspect confirmed prints, non-conforming cards, and batch volume
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  {activeHover && (
                    <div className="hidden sm:flex items-center gap-3 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
                      <span className="font-bold text-[#004D2C]">{formatMonthLabel(activeHover.month)}</span>
                      <span className="text-emerald-800 font-semibold">
                        {activeHover.val.toLocaleString()} confirmed
                      </span>
                      <span className="text-rose-600 font-semibold">
                        {activeHover.ncVal.toLocaleString()} non-conf.
                      </span>
                      <span className="text-slate-500">{activeHover.batches} batches</span>
                    </div>
                  )}

                  <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 no-print">
                    <button
                      type="button"
                      onClick={() => setTrendMode("combo")}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                        trendMode === "combo" ? "bg-[#004D2C] text-white" : "text-slate-600"
                      }`}
                    >
                      Area Trend
                    </button>
                    <button
                      type="button"
                      onClick={() => setTrendMode("bar")}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                        trendMode === "bar" ? "bg-[#004D2C] text-white" : "text-slate-600"
                      }`}
                    >
                      Columns
                    </button>
                  </div>
                </div>
              </div>

              {trendCoords.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  No dated production records available for this filter range.
                </div>
              ) : (
                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${chartW} ${chartH}`}
                    className="w-full min-w-[600px] h-auto select-none"
                    role="img"
                    aria-label="Monthly Confirmed Prints Trend"
                  >
                    <defs>
                      <linearGradient id="dvlaTrendGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#004D2C" stopOpacity="0.28" />
                        <stop offset="100%" stopColor="#004D2C" stopOpacity="0.02" />
                      </linearGradient>
                    </defs>

                    {/* Horizontal Gridlines & Y-axis labels */}
                    {[0, 0.25, 0.5, 0.75, 1].map((step) => {
                      const y = padT + innerH - step * innerH;
                      const labelVal = Math.round(maxTrendVal * step);
                      return (
                        <g key={step}>
                          <line
                            x1={padL}
                            y1={y}
                            x2={chartW - padR}
                            y2={y}
                            stroke="#E2E8F0"
                            strokeDasharray={step === 0 ? undefined : "4 4"}
                          />
                          <text
                            x={padL - 8}
                            y={y + 4}
                            textAnchor="end"
                            className="fill-slate-400 text-[10px] font-medium"
                          >
                            {labelVal >= 1000 ? `${(labelVal / 1000).toFixed(1)}k` : labelVal}
                          </text>
                        </g>
                      );
                    })}

                    {trendMode === "combo" ? (
                      <>
                        <path d={areaPath} fill="url(#dvlaTrendGrad)" />
                        <path
                          d={linePath}
                          fill="none"
                          stroke="#004D2C"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        {trendCoords.map((pt, i) => {
                          const isHov = hoveredMonthIdx === i;
                          return (
                            <g
                              key={pt.month}
                              onMouseEnter={() => setHoveredMonthIdx(i)}
                              onMouseLeave={() => setHoveredMonthIdx(null)}
                              className="cursor-pointer"
                            >
                              {isHov && (
                                <line
                                  x1={pt.x}
                                  y1={padT}
                                  x2={pt.x}
                                  y2={padT + innerH}
                                  stroke="#004D2C"
                                  strokeOpacity="0.25"
                                  strokeDasharray="3 3"
                                />
                              )}
                              <circle
                                cx={pt.x}
                                cy={pt.y}
                                r={isHov ? 6 : 4}
                                fill={isHov ? "#EAB308" : "#004D2C"}
                                stroke="#FFFFFF"
                                strokeWidth="2"
                              />
                              <text
                                x={pt.x}
                                y={pt.y - 10}
                                textAnchor="middle"
                                className={`text-[10px] font-bold ${isHov ? "fill-[#004D2C]" : "fill-slate-600"}`}
                              >
                                {pt.val >= 1000 ? `${(pt.val / 1000).toFixed(1)}k` : pt.val}
                              </text>
                              <text
                                x={pt.x}
                                y={chartH - 14}
                                textAnchor="middle"
                                className="fill-slate-500 text-[10px] font-semibold"
                              >
                                {formatMonthLabel(pt.month)}
                              </text>
                            </g>
                          );
                        })}
                      </>
                    ) : (
                      trendCoords.map((pt, i) => {
                        const barW = Math.min(38, Math.max(14, innerW / Math.max(1, trendCoords.length) - 14));
                        const barH = Math.max(3, padT + innerH - pt.y);
                        const isHov = hoveredMonthIdx === i;
                        return (
                          <g
                            key={pt.month}
                            onMouseEnter={() => setHoveredMonthIdx(i)}
                            onMouseLeave={() => setHoveredMonthIdx(null)}
                            className="cursor-pointer"
                          >
                            <rect
                              x={pt.x - barW / 2}
                              y={pt.y}
                              width={barW}
                              height={barH}
                              rx={6}
                              fill={isHov ? "#006B3F" : "#004D2C"}
                            />
                            <text
                              x={pt.x}
                              y={pt.y - 6}
                              textAnchor="middle"
                              className="fill-slate-700 text-[10px] font-bold"
                            >
                              {pt.val >= 1000 ? `${(pt.val / 1000).toFixed(1)}k` : pt.val}
                            </text>
                            <text
                              x={pt.x}
                              y={chartH - 14}
                              textAnchor="middle"
                              className="fill-slate-500 text-[10px] font-semibold"
                            >
                              {formatMonthLabel(pt.month)}
                            </text>
                          </g>
                        );
                      })
                    )}
                  </svg>
                </div>
              )}
            </div>

            {/* 2. DYNAMIC ANALYTICS ROW: Service Type Donut + Quality & Dispatch Gauges */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Service Type Donut */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <h2 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <PieChart className="w-4 h-4 text-[#004D2C]" />
                  Service Type Mix
                </h2>
                <div className="flex flex-col sm:flex-row items-center gap-5">
                  <svg viewBox="0 0 120 120" className="w-32 h-32 shrink-0 -rotate-90">
                    <circle cx="60" cy="60" r="44" fill="none" stroke="#F1F5F9" strokeWidth="18" />
                    {serviceSegments.map((seg) => {
                      const circ = 2 * Math.PI * 44;
                      const dash = (seg.pct / 100) * circ;
                      const offset = -(seg.start / 100) * circ;
                      return (
                        <circle
                          key={seg.service_type}
                          cx="60"
                          cy="60"
                          r="44"
                          fill="none"
                          stroke={seg.color}
                          strokeWidth="18"
                          strokeDasharray={`${dash} ${circ}`}
                          strokeDashoffset={offset}
                        />
                      );
                    })}
                  </svg>
                  <div className="flex-1 w-full space-y-2">
                    {serviceSegments.slice(0, 6).map((seg) => (
                      <div key={seg.service_type} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: seg.color }}
                          />
                          <span className="font-semibold text-slate-700 truncate">{seg.service_type}</span>
                        </div>
                        <span className="font-bold text-slate-900 shrink-0 ml-2">
                          {seg.pct.toFixed(1)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Dispatch & Pickup Completion */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 mb-1 flex items-center gap-2">
                    <Truck className="w-4 h-4 text-[#004D2C]" />
                    Dispatch &amp; Pick Up Status
                  </h2>
                  <p className="text-xs text-slate-500 mb-4">
                    Collected batches vs. cards still awaiting pickup
                  </p>

                  <div className="flex items-end justify-between mb-2">
                    <span className="text-2xl font-extrabold text-[#004D2C]">{pickupRatePct}%</span>
                    <span className="text-xs font-semibold text-slate-500">
                      {Number(data.summary.picked_up).toLocaleString()} / {Number(data.summary.total_batches).toLocaleString()} batches
                    </span>
                  </div>
                  <div className="w-full h-3.5 bg-amber-100 rounded-full overflow-hidden flex">
                    <div
                      className="h-full bg-[#004D2C] transition-all"
                      style={{ width: `${Math.min(100, pickupRatePct)}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 mt-5 pt-4 border-t border-slate-100 text-xs">
                  <div className="p-2.5 rounded-xl bg-emerald-50/70">
                    <div className="text-[10px] font-semibold uppercase text-emerald-700">Picked Up Cards</div>
                    <div className="text-base font-bold text-emerald-900 mt-0.5">
                      {Number(data.summary.picked_up_cards || 0).toLocaleString()}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-50">
                    <div className="text-[10px] font-semibold uppercase text-amber-700">Pending Cards</div>
                    <div className="text-base font-bold text-amber-900 mt-0.5">
                      {Number(data.summary.pending_pickup_cards || 0).toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>

              {/* Quality Yield vs Defect Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 mb-1 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#004D2C]" />
                    Print Yield &amp; Quality Rate
                  </h2>
                  <p className="text-xs text-slate-500 mb-4">
                    Confirmed prints relative to prepared records
                  </p>

                  <div className="flex items-end justify-between mb-2">
                    <span className="text-2xl font-extrabold text-emerald-700">{yieldPct}%</span>
                    <span className="text-xs font-semibold text-rose-600">
                      {Number(data.summary.total_non_conforming).toLocaleString()} non-conforming
                    </span>
                  </div>
                  <div className="w-full h-3.5 bg-rose-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 transition-all"
                      style={{ width: `${Math.min(100, yieldPct)}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 mt-5 pt-4 border-t border-slate-100 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-50">
                    <div className="text-[10px] font-semibold uppercase text-slate-500">Prepared</div>
                    <div className="text-base font-bold text-slate-900 mt-0.5">
                      {Number(data.summary.total_prepared).toLocaleString()}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-emerald-50/70">
                    <div className="text-[10px] font-semibold uppercase text-emerald-700">Confirmed</div>
                    <div className="text-base font-bold text-emerald-900 mt-0.5">
                      {Number(data.summary.total_confirmed).toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. TOP 10 STATIONS & TOP OFFICERS VISUAL CHARTS */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <h2 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#004D2C]" />
                  Top 10 Stations by Confirmed Prints
                </h2>
                <div className="space-y-3">
                  {top10Stations.map((st) => {
                    const conf = Number(st.confirmed_prints || 0);
                    const prep = Number(st.prepared_records || 0);
                    const pct = Math.max(4, Math.round((conf / maxStationConfirmed) * 100));
                    const stYield = prep > 0 ? Math.min(100, Math.round((conf / prep) * 100)) : 100;
                    return (
                      <div key={st.station_name}>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-bold text-slate-800">{st.station_name}</span>
                          <span className="text-slate-600">
                            <strong className="text-emerald-700">{conf.toLocaleString()}</strong> · {stYield}% yield
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#004D2C] rounded-full transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <h2 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#004D2C]" />
                  Top Production Officers Leaderboard
                </h2>
                <div className="space-y-3">
                  {top8Officers.map((o) => {
                    const conf = Number(o.confirmed_prints || 0);
                    const pct = Math.max(4, Math.round((conf / maxOfficerConfirmed) * 100));
                    return (
                      <div key={o.production_officer}>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-semibold text-slate-800 truncate pr-2">
                            {o.production_officer}
                          </span>
                          <span className="text-slate-600 shrink-0">
                            <strong className="text-slate-900">{conf.toLocaleString()}</strong> ({o.batches} batches)
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-amber-500 rounded-full transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 4. DETAILED STATION & OFFICER TABLES WITH TOTALS & PAGINATION */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
                <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-sm text-slate-900 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#004D2C]" />
                  Station Production Performance ({stationRows.length} Stations)
                </div>
                <div className="overflow-x-auto flex-1">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2.5">Station</th>
                        <th className="px-4 py-2.5 text-right">Batches</th>
                        <th className="px-4 py-2.5 text-right">Exported</th>
                        <th className="px-4 py-2.5 text-right">Prepared</th>
                        <th className="px-4 py-2.5 text-right">Confirmed</th>
                        <th className="px-4 py-2.5 text-right">Non-Conf.</th>
                        <th className="px-4 py-2.5 text-right">Picked Up</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pagedStations.map((s) => (
                        <tr key={s.station_name} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-bold text-slate-900">{s.station_name}</td>
                          <td className="px-4 py-2.5 text-right">{Number(s.batches).toLocaleString()}</td>
                          <td className="px-4 py-2.5 text-right">{Number(s.cards_exported).toLocaleString()}</td>
                          <td className="px-4 py-2.5 text-right">{Number(s.prepared_records).toLocaleString()}</td>
                          <td className="px-4 py-2.5 text-right font-bold text-emerald-700">
                            {Number(s.confirmed_prints).toLocaleString()}
                          </td>
                          <td className="px-4 py-2.5 text-right text-rose-600 font-semibold">
                            {Number(s.non_conforming_cards).toLocaleString()}
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-600">
                            {s.picked_up}/{s.batches}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-emerald-50/80 border-t-2 border-[#004D2C]/20 font-bold text-[#004D2C]">
                      <tr>
                        <td className="px-4 py-3 uppercase">Grand Total ({stationRows.length} Stations)</td>
                        <td className="px-4 py-3 text-right">{Number(data.summary.total_batches).toLocaleString()}</td>
                        <td className="px-4 py-3 text-right">{Number(data.summary.total_exported).toLocaleString()}</td>
                        <td className="px-4 py-3 text-right">{Number(data.summary.total_prepared).toLocaleString()}</td>
                        <td className="px-4 py-3 text-right text-emerald-800">{Number(data.summary.total_confirmed).toLocaleString()}</td>
                        <td className="px-4 py-3 text-right text-rose-700">{Number(data.summary.total_non_conforming).toLocaleString()}</td>
                        <td className="px-4 py-3 text-right">
                          {Number(data.summary.picked_up).toLocaleString()}/{Number(data.summary.total_batches).toLocaleString()}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <PaginationBar
                  page={stPage}
                  totalPages={Math.max(1, Math.ceil(stationRows.length / stPageSize))}
                  totalItems={stationRows.length}
                  pageSize={stPageSize}
                  onPageChange={setStPage}
                  onPageSizeChange={setStPageSize}
                  pageSizeOptions={[10, 15, 25, 50]}
                  itemLabel="stations"
                />
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
                <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-sm text-slate-900">
                  Production Officer Output ({officerRows.length})
                </div>
                <div className="overflow-x-auto flex-1">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2.5">Officer</th>
                        <th className="px-4 py-2.5 text-right">Batches</th>
                        <th className="px-4 py-2.5 text-right">Confirmed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pagedOfficers.map((o) => (
                        <tr key={o.production_officer} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-semibold text-slate-800">{o.production_officer}</td>
                          <td className="px-4 py-2.5 text-right">{Number(o.batches).toLocaleString()}</td>
                          <td className="px-4 py-2.5 text-right font-bold text-emerald-700">
                            {Number(o.confirmed_prints).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-emerald-50/80 border-t-2 border-[#004D2C]/20 font-bold text-[#004D2C]">
                      <tr>
                        <td className="px-4 py-3 uppercase">Total</td>
                        <td className="px-4 py-3 text-right">{officerTotals.batches.toLocaleString()}</td>
                        <td className="px-4 py-3 text-right text-emerald-800">{officerTotals.confirmed.toLocaleString()}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <PaginationBar
                  page={offPage}
                  totalPages={Math.max(1, Math.ceil(officerRows.length / offPageSize))}
                  totalItems={officerRows.length}
                  pageSize={offPageSize}
                  onPageChange={setOffPage}
                  onPageSizeChange={setOffPageSize}
                  pageSizeOptions={[10, 15, 25]}
                  itemLabel="officers"
                />
              </div>
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
