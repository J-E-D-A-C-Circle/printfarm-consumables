"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  Truck,
  Building2,
  Plus,
  Download,
  Upload,
  ArrowRight,
  Clock,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RecordModal } from "@/components/production/RecordModal";
import { ImportExcelModal } from "@/components/production/ImportExcelModal";

interface DashboardData {
  kpi: {
    total_batches: number;
    total_exported: number;
    total_prepared: number;
    total_confirmed: number;
    total_non_conforming: number;
    picked_up_batches: number;
    pending_pickup_batches: number;
    active_stations: number;
    yield_rate: number;
    defect_rate: number;
  };
  topStations: {
    station_name: string;
    batches: number;
    confirmed_prints: number;
    non_conforming_cards: number;
    prepared_records: number;
  }[];
  byServiceType: {
    service_type: string;
    batches: number;
    confirmed_prints: number;
  }[];
  topOfficers: {
    production_officer: string;
    batches: number;
    confirmed_prints: number;
    non_conforming_cards: number;
  }[];
  recentRecords: {
    id: number;
    station_name: string;
    service_type: string;
    date_range: string;
    confirmed_prints: number;
    non_conforming_cards: number;
    production_officer: string;
    date_brought: string | null;
    pickup_name: string | null;
    pickup_date: string | null;
  }[];
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/dashboard");
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const maxStationPrints = Math.max(
    1,
    ...(data?.topStations.map((s) => Number(s.confirmed_prints)) || [1])
  );

  return (
    <AppShell
      title="Card Production Dashboard"
      subtitle="DVLA National Driver's License Card Production & Dispatch Overview"
      actions={
        <>
          <button
            type="button"
            onClick={() => setShowImport(true)}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl"
          >
            <Upload className="w-3.5 h-3.5" />
            Import Excel
          </button>
          <a
            href="/api/reports/export"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#004D2C] bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-xl"
          >
            <Download className="w-3.5 h-3.5" />
            Arranged Excel
          </a>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#004D2C] hover:bg-[#006B3F] rounded-xl shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Log Batch
          </button>
        </>
      }
    >
      {loading && !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white rounded-2xl border border-slate-200" />
          ))}
        </div>
      ) : data ? (
        <div className="space-y-6">
          {/* KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Confirmed Prints
                </span>
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#004D2C] flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3 text-2xl sm:text-3xl font-bold text-slate-900">
                {data.kpi.total_confirmed.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-slate-500 flex items-center justify-between">
                <span>Prepared: {data.kpi.total_prepared.toLocaleString()}</span>
                <span className="font-semibold text-emerald-700">{data.kpi.yield_rate}% yield</span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Total Batches
                </span>
                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                  <CreditCard className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3 text-2xl sm:text-3xl font-bold text-slate-900">
                {data.kpi.total_batches.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-slate-500 flex items-center justify-between">
                <span>Exported: {data.kpi.total_exported.toLocaleString()}</span>
                <span className="font-semibold text-slate-700">{data.kpi.active_stations} stations</span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Non-Conforming Cards
                </span>
                <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3 text-2xl sm:text-3xl font-bold text-rose-700">
                {data.kpi.total_non_conforming.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-slate-500 flex items-center justify-between">
                <span>Defect / Reprint rate</span>
                <span className="font-semibold text-rose-600">{data.kpi.defect_rate}%</span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Dispatch & Pick Up
                </span>
                <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
                  <Truck className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3 text-2xl sm:text-3xl font-bold text-slate-900">
                {data.kpi.picked_up_batches.toLocaleString()}
                <span className="text-sm font-medium text-slate-400 ml-1.5">picked up</span>
              </div>
              <div className="mt-1 text-xs text-slate-500 flex items-center justify-between">
                <span>Awaiting collection</span>
                <span className="font-semibold text-amber-700">
                  {data.kpi.pending_pickup_batches.toLocaleString()} pending
                </span>
              </div>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Top Stations */}
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#004D2C]" />
                    Top Producing Stations
                  </h2>
                  <p className="text-xs text-slate-500">Confirmed license cards printed per DVLA station</p>
                </div>
                <Link
                  href="/stations"
                  className="text-xs font-semibold text-[#004D2C] hover:underline flex items-center gap-1"
                >
                  All Station Sheets <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="space-y-3">
                {data.topStations.map((st) => {
                  const pct = Math.max(4, Math.round((Number(st.confirmed_prints) / maxStationPrints) * 100));
                  return (
                    <Link
                      key={st.station_name}
                      href={`/records?station=${encodeURIComponent(st.station_name)}&view=station`}
                      className="block group"
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-slate-800 group-hover:text-[#004D2C]">
                          {st.station_name}
                        </span>
                        <span className="text-slate-600 font-medium">
                          {Number(st.confirmed_prints).toLocaleString()} cards · {st.batches} batches
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#004D2C] group-hover:bg-[#006B3F] rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* Service Type & Officers */}
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <h2 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#004D2C]" />
                  Service Type Breakdown
                </h2>
                <div className="space-y-2.5">
                  {data.byServiceType.map((s) => (
                    <div
                      key={s.service_type}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100"
                    >
                      <div>
                        <div className="text-xs font-bold text-slate-800">{s.service_type}</div>
                        <div className="text-[11px] text-slate-500">{s.batches} batches</div>
                      </div>
                      <div className="text-sm font-bold text-[#004D2C]">
                        {Number(s.confirmed_prints).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <h2 className="text-sm font-bold text-slate-900 mb-3">Top Production Officers</h2>
                <div className="space-y-2">
                  {data.topOfficers.slice(0, 5).map((o) => (
                    <div
                      key={o.production_officer}
                      className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0"
                    >
                      <span className="font-medium text-slate-700 truncate pr-2">
                        {o.production_officer}
                      </span>
                      <span className="font-bold text-slate-900 shrink-0">
                        {Number(o.confirmed_prints).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Recent Production Records */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#004D2C]" />
                  Most Recent Production Batches
                </h2>
                <p className="text-xs text-slate-500">Latest card batches logged across all DVLA stations</p>
              </div>
              <Link
                href="/records"
                className="text-xs font-semibold text-[#004D2C] hover:underline flex items-center gap-1"
              >
                View All Records <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Date Brought</th>
                    <th className="px-4 py-3">Station</th>
                    <th className="px-4 py-3">Service</th>
                    <th className="px-4 py-3">Date Range</th>
                    <th className="px-4 py-3 text-right">Confirmed</th>
                    <th className="px-4 py-3 text-right">Non-Conf.</th>
                    <th className="px-4 py-3">Officer</th>
                    <th className="px-4 py-3">Pickup Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recentRecords.map((r) => {
                    const picked = Boolean(r.pickup_name || r.pickup_date);
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3 font-medium text-slate-600 whitespace-nowrap">
                          {r.date_brought || "—"}
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-900 whitespace-nowrap">
                          {r.station_name}
                        </td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-[#004D2C]">
                            {r.service_type}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                          {r.date_range || "—"}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-emerald-700">
                          {Number(r.confirmed_prints).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-rose-600">
                          {Number(r.non_conforming_cards).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                          {r.production_officer}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {picked ? (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700">
                              Picked Up {r.pickup_date ? `(${r.pickup_date})` : ""}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700">
                              Pending Pickup
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-emerald-50/70 border-t-2 border-[#004D2C]/20 font-bold text-[#004D2C]">
                  <tr>
                    <td colSpan={4} className="px-4 py-3 uppercase text-[11px] tracking-wider">
                      Recent Batches Total ({data.recentRecords.length} rows)
                    </td>
                    <td className="px-4 py-3 text-right text-emerald-800">
                      {data.recentRecords
                        .reduce((s, r) => s + Number(r.confirmed_prints || 0), 0)
                        .toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right text-rose-700">
                      {data.recentRecords
                        .reduce((s, r) => s + Number(r.non_conforming_cards || 0), 0)
                        .toLocaleString()}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {showAdd && (
        <RecordModal onClose={() => setShowAdd(false)} onSaved={loadData} />
      )}
      {showImport && (
        <ImportExcelModal onClose={() => setShowImport(false)} onImported={loadData} />
      )}
    </AppShell>
  );
}
