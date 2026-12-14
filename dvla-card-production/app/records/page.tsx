"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Search,
  Plus,
  Upload,
  Download,
  Layers,
  List,
  Edit3,
  Trash2,
  Truck,
  Building2,
  Calendar,
  RotateCcw,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RecordModal, type ProductionRecordInput } from "@/components/production/RecordModal";
import { ImportExcelModal } from "@/components/production/ImportExcelModal";
import { PaginationBar } from "@/components/ui/PaginationBar";
import { SERVICE_TYPES } from "@/lib/constants";
import { useCurrentUser } from "@/lib/useCurrentUser";

interface RecordItem {
  id: number;
  station_name: string;
  service_type: string;
  date_range: string;
  cards_exported: number;
  prepared_records: number;
  confirmed_prints: number;
  non_conforming_cards: number;
  production_officer: string;
  comment: string | null;
  extra_comments: string | null;
  pickup_name: string | null;
  pickup_number: string | null;
  pickup_date: string | null;
  date_brought: string | null;
  recorded_by: string | null;
  source_sheet: string;
}

function RecordsContent() {
  const { canRecordPickup, canCreateOrImport, canDeleteRecord, isDispatchOnly } = useCurrentUser();
  const searchParams = useSearchParams();
  const initialStation = searchParams.get("station") || "ALL";
  const initialView = searchParams.get("view") === "flat" ? "flat" : "station";
  const initialPickup = searchParams.get("pickup_status") || "ALL";

  const [viewMode, setViewMode] = useState<"station" | "flat">(initialView);
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [totals, setTotals] = useState({
    total_batches: 0,
    total_exported: 0,
    total_prepared: 0,
    total_confirmed: 0,
    total_non_conforming: 0,
  });
  const [stations, setStations] = useState<string[]>([]);
  const [officers, setOfficers] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // Pagination
  const [flatPage, setFlatPage] = useState(1);
  const [flatPageSize, setFlatPageSize] = useState(25);
  const [flatTotalPages, setFlatTotalPages] = useState(1);

  const [stationPage, setStationPage] = useState(1);
  const [stationPageSize, setStationPageSize] = useState(5);

  // Filters
  const [search, setSearch] = useState("");
  const [station, setStation] = useState(initialStation);
  const [serviceType, setServiceType] = useState("ALL");
  const [officer, setOfficer] = useState("ALL");
  const [pickupStatus, setPickupStatus] = useState(initialPickup);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Modals
  const [editRecord, setEditRecord] = useState<Partial<ProductionRecordInput> | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [showImport, setShowImport] = useState(false);

  // Reset pagination when filters change
  useEffect(() => {
    setFlatPage(1);
    setStationPage(1);
  }, [search, station, serviceType, officer, pickupStatus, dateFrom, dateTo, viewMode]);

  const applyDatePreset = (preset: "ALL" | "YTD" | 7 | 30 | 90) => {
    const now = new Date();
    if (preset === "ALL") {
      setDateFrom("");
      setDateTo("");
      return;
    }
    if (preset === "YTD") {
      setDateFrom(`${now.getFullYear()}-01-01`);
      setDateTo(now.toISOString().slice(0, 10));
      return;
    }
    const start = new Date(now.getTime() - preset * 86400 * 1000);
    setDateFrom(start.toISOString().slice(0, 10));
    setDateTo(now.toISOString().slice(0, 10));
  };

  const resetFilters = () => {
    setSearch("");
    setStation("ALL");
    setServiceType("ALL");
    setOfficer("ALL");
    setPickupStatus("ALL");
    setDateFrom("");
    setDateTo("");
  };

  const loadRecords = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (station !== "ALL") params.set("station", station);
    if (serviceType !== "ALL") params.set("service_type", serviceType);
    if (officer !== "ALL") params.set("officer", officer);
    if (pickupStatus !== "ALL") params.set("pickup_status", pickupStatus);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);

    if (viewMode === "flat") {
      params.set("page", String(flatPage));
      params.set("pageSize", String(flatPageSize));
    } else {
      params.set("page", "1");
      params.set("pageSize", "2000");
    }

    try {
      const res = await fetch(`/api/records?${params.toString()}`);
      if (res.ok) {
        const d = await res.json();
        setRecords(d.records || []);
        if (d.totals) setTotals(d.totals);
        if (d.pagination) setFlatTotalPages(d.pagination.totalPages || 1);
        setStations(d.filters?.stations || []);
        setOfficers(d.filters?.officers || []);
      }
    } finally {
      setLoading(false);
    }
  }, [search, station, serviceType, officer, pickupStatus, dateFrom, dateTo, viewMode, flatPage, flatPageSize]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  // Group records by station (arranged like the Station sheets)
  const groupedByStation = useMemo(() => {
    const map = new Map<string, RecordItem[]>();
    for (const r of records) {
      const list = map.get(r.station_name) || [];
      list.push(r);
      map.set(r.station_name, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [records]);

  const stationTotalPages = Math.max(1, Math.ceil(groupedByStation.length / stationPageSize));
  const pagedStationGroups = useMemo(() => {
    const start = (stationPage - 1) * stationPageSize;
    return groupedByStation.slice(start, start + stationPageSize);
  }, [groupedByStation, stationPage, stationPageSize]);

  // Page subtotals for flat table
  const flatPageSums = useMemo(
    () =>
      records.reduce(
        (acc, r) => ({
          exp: acc.exp + Number(r.cards_exported || 0),
          prep: acc.prep + Number(r.prepared_records || 0),
          conf: acc.conf + Number(r.confirmed_prints || 0),
          nc: acc.nc + Number(r.non_conforming_cards || 0),
        }),
        { exp: 0, prep: 0, conf: 0, nc: 0 }
      ),
    [records]
  );

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this production record? This action is logged in the audit trail.")) return;
    const res = await fetch(`/api/records/${id}`, { method: "DELETE" });
    if (res.ok) loadRecords();
    else alert("Only Supervisors or Administrators can delete records.");
  };

  const openEdit = (r: RecordItem) => {
    setEditRecord({
      id: r.id,
      station_name: r.station_name,
      service_type: r.service_type,
      date_range: r.date_range || "",
      cards_exported: r.cards_exported,
      prepared_records: r.prepared_records,
      confirmed_prints: r.confirmed_prints,
      non_conforming_cards: r.non_conforming_cards,
      production_officer: r.production_officer || "",
      comment: r.comment || "",
      extra_comments: r.extra_comments || "",
      pickup_name: r.pickup_name || "",
      pickup_number: r.pickup_number || "",
      pickup_date: r.pickup_date || "",
      date_brought: r.date_brought || "",
      recorded_by: r.recorded_by || "",
    });
    setShowModal(true);
  };

  const exportQuery = new URLSearchParams();
  if (station !== "ALL") exportQuery.set("station", station);
  if (serviceType !== "ALL") exportQuery.set("service_type", serviceType);
  if (officer !== "ALL") exportQuery.set("officer", officer);
  if (dateFrom) exportQuery.set("dateFrom", dateFrom);
  if (dateTo) exportQuery.set("dateTo", dateTo);

  const renderTableRows = (list: RecordItem[], startIndex = 0) =>
    list.map((r, idx) => {
      const picked = Boolean(r.pickup_name || r.pickup_date);
      return (
        <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
          <td className="px-3 py-2.5 text-slate-400 font-mono text-[11px]">{startIndex + idx + 1}</td>
          <td className="px-3 py-2.5 font-medium text-slate-700 whitespace-nowrap">
            {r.date_brought || "—"}
          </td>
          <td className="px-3 py-2.5 font-bold text-slate-900 whitespace-nowrap">
            {r.station_name}
          </td>
          <td className="px-3 py-2.5 whitespace-nowrap">
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-[#004D2C]">
              {r.service_type}
            </span>
          </td>
          <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{r.date_range || "—"}</td>
          <td className="px-3 py-2.5 text-right font-medium text-slate-700">
            {Number(r.cards_exported).toLocaleString()}
          </td>
          <td className="px-3 py-2.5 text-right font-medium text-slate-700">
            {Number(r.prepared_records).toLocaleString()}
          </td>
          <td className="px-3 py-2.5 text-right font-bold text-emerald-700">
            {Number(r.confirmed_prints).toLocaleString()}
          </td>
          <td className="px-3 py-2.5 text-right font-semibold text-rose-600">
            {Number(r.non_conforming_cards).toLocaleString()}
          </td>
          <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">{r.production_officer}</td>
          <td className="px-3 py-2.5 text-slate-600 max-w-[180px] truncate" title={`${r.comment || ""} ${r.extra_comments || ""}`}>
            {r.comment || r.extra_comments || "—"}
          </td>
          <td className="px-3 py-2.5 whitespace-nowrap">
            {picked ? (
              <div className="text-[11px]">
                <div className="font-semibold text-sky-800">{r.pickup_name || "Picked Up"}</div>
                <div className="text-slate-500">
                  {r.pickup_number ? `${r.pickup_number} · ` : ""}
                  {r.pickup_date || ""}
                </div>
              </div>
            ) : canRecordPickup ? (
              <button
                type="button"
                onClick={() => openEdit(r)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 hover:bg-amber-100"
              >
                <Truck className="w-3 h-3" /> Record Pickup
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700">
                Pending Pickup
              </span>
            )}
          </td>
          <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{r.recorded_by || "—"}</td>
          {canRecordPickup && (
            <td className="px-3 py-2.5 whitespace-nowrap text-right">
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openEdit(r)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-[#004D2C] hover:bg-emerald-50"
                  title={isDispatchOnly ? "Update pickup details" : "Edit batch"}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                {canDeleteRecord && (
                  <button
                    type="button"
                    onClick={() => handleDelete(r.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    title="Delete batch"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </td>
          )}
        </tr>
      );
    });

  const tableHeader = (
    <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 text-[11px] uppercase tracking-wider">
      <tr>
        <th className="px-3 py-2.5">#</th>
        <th className="px-3 py-2.5">Date Brought</th>
        <th className="px-3 py-2.5">Station</th>
        <th className="px-3 py-2.5">Service</th>
        <th className="px-3 py-2.5">Date Range</th>
        <th className="px-3 py-2.5 text-right">Exported</th>
        <th className="px-3 py-2.5 text-right">Prepared</th>
        <th className="px-3 py-2.5 text-right">Confirmed</th>
        <th className="px-3 py-2.5 text-right">Non-Conf.</th>
        <th className="px-3 py-2.5">Officer</th>
        <th className="px-3 py-2.5">Comments</th>
        <th className="px-3 py-2.5">Pick Up</th>
        <th className="px-3 py-2.5">Recorded By</th>
        {canRecordPickup && <th className="px-3 py-2.5 text-right">Actions</th>}
      </tr>
    </thead>
  );

  return (
    <AppShell
      title="Production Records"
      subtitle="Unified DATES & STATIONS sheets arranged by DVLA station with totals and pagination"
      actions={
        <>
          {canCreateOrImport && (
            <button
              type="button"
              onClick={() => setShowImport(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Import Excel</span>
            </button>
          )}
          <a
            href={`/api/reports/export?${exportQuery.toString()}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#004D2C] bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-xl"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export Arranged</span>
          </a>
          {canCreateOrImport && (
            <button
              type="button"
              onClick={() => {
                setEditRecord(null);
                setShowModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#004D2C] hover:bg-[#006B3F] rounded-xl"
            >
              <Plus className="w-4 h-4" />
              Log Batch
            </button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {/* Filter & View Bar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search station, officer, comment, pickup name..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:border-[#004D2C] outline-none"
              />
            </div>

            <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode("station")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${viewMode === "station"
                    ? "bg-[#004D2C] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                  }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Arranged by Station
              </button>
              <button
                type="button"
                onClick={() => setViewMode("flat")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${viewMode === "flat"
                    ? "bg-[#004D2C] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                  }`}
              >
                <List className="w-3.5 h-3.5" />
                All Records
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <select
              value={station}
              onChange={(e) => setStation(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white outline-none focus:border-[#004D2C]"
            >
              <option value="ALL">All Stations ({stations.length})</option>
              {stations.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white outline-none focus:border-[#004D2C]"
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
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white outline-none focus:border-[#004D2C]"
            >
              <option value="ALL">All Officers</option>
              {officers.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>

            <select
              value={pickupStatus}
              onChange={(e) => setPickupStatus(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white outline-none focus:border-[#004D2C]"
            >
              <option value="ALL">All Pickup Statuses</option>
              <option value="PICKED_UP">Picked Up</option>
              <option value="PENDING">Pending Pickup</option>
            </select>
          </div>

          {/* Date Range Filter Row */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <Calendar className="w-3.5 h-3.5 text-[#004D2C]" />
                Date Brought:
              </span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label="Date from"
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-xl bg-white outline-none focus:border-[#004D2C]"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label="Date to"
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-xl bg-white outline-none focus:border-[#004D2C]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { label: "All", val: "ALL" as const },
                { label: "7d", val: 7 as const },
                { label: "30d", val: 30 as const },
                { label: "90d", val: 90 as const },
                { label: "YTD", val: "YTD" as const },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyDatePreset(p.val)}
                  className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-[#004D2C] text-slate-700 transition-colors"
                >
                  {p.label}
                </button>
              ))}
              {(search || station !== "ALL" || serviceType !== "ALL" || officer !== "ALL" || pickupStatus !== "ALL" || dateFrom || dateTo) && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Summary Strip */}
          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100 text-xs">
            <span className="text-slate-500">
              Filtered Total: <strong className="text-slate-900">{Number(totals.total_batches).toLocaleString()}</strong> batches
            </span>
            <span className="text-slate-500">
              Exported: <strong className="text-slate-900">{Number(totals.total_exported).toLocaleString()}</strong>
            </span>
            <span className="text-slate-500">
              Prepared: <strong className="text-slate-900">{Number(totals.total_prepared).toLocaleString()}</strong>
            </span>
            <span className="text-emerald-700">
              Confirmed: <strong>{Number(totals.total_confirmed).toLocaleString()}</strong>
            </span>
            <span className="text-rose-600">
              Non-Conforming: <strong>{Number(totals.total_non_conforming).toLocaleString()}</strong>
            </span>
          </div>
        </div>

        {/* Records Content */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            Loading production records...
          </div>
        ) : records.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            No production records match the selected filters.
          </div>
        ) : viewMode === "station" ? (
          <div className="space-y-5">
            {pagedStationGroups.map(([stName, list]) => {
              const sumExp = list.reduce((s, r) => s + Number(r.cards_exported || 0), 0);
              const sumPrep = list.reduce((s, r) => s + Number(r.prepared_records || 0), 0);
              const sumConf = list.reduce((s, r) => s + Number(r.confirmed_prints || 0), 0);
              const sumNc = list.reduce((s, r) => s + Number(r.non_conforming_cards || 0), 0);
              const pickedCount = list.filter((r) => r.pickup_name || r.pickup_date).length;
              return (
                <div
                  key={stName}
                  className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
                >
                  <div className="px-4 py-3 bg-[#004D2C] text-white flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-amber-300" />
                      <h3 className="text-sm font-bold tracking-wide uppercase">{stName}</h3>
                      <span className="px-2 py-0.5 rounded-full bg-white/15 text-[11px] font-medium">
                        {list.length} {list.length === 1 ? "batch" : "batches"}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-emerald-100">
                      <span>Confirmed: <strong className="text-amber-300">{sumConf.toLocaleString()}</strong></span>
                      <span>Picked Up: <strong className="text-white">{pickedCount}/{list.length}</strong></span>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      {tableHeader}
                      <tbody className="divide-y divide-slate-100">{renderTableRows(list)}</tbody>
                      <tfoot className="bg-emerald-50/70 border-t-2 border-[#004D2C]/20 font-bold text-slate-900">
                        <tr>
                          <td colSpan={5} className="px-3 py-3 text-xs uppercase tracking-wider text-[#004D2C]">
                            {stName} TOTAL ({list.length} {list.length === 1 ? "batch" : "batches"})
                          </td>
                          <td className="px-3 py-3 text-right">{sumExp.toLocaleString()}</td>
                          <td className="px-3 py-3 text-right">{sumPrep.toLocaleString()}</td>
                          <td className="px-3 py-3 text-right text-emerald-800">{sumConf.toLocaleString()}</td>
                          <td className="px-3 py-3 text-right text-rose-700">{sumNc.toLocaleString()}</td>
                          <td colSpan={canRecordPickup ? 5 : 4} className="px-3 py-3 text-right text-[11px] text-slate-600 font-semibold">
                            Yield: {sumPrep > 0 ? ((sumConf / sumPrep) * 100).toFixed(1) : "100.0"}% · Picked Up: {pickedCount}/{list.length}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              );
            })}

            <div className="rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <PaginationBar
                page={stationPage}
                totalPages={stationTotalPages}
                totalItems={groupedByStation.length}
                pageSize={stationPageSize}
                onPageChange={setStationPage}
                onPageSizeChange={setStationPageSize}
                pageSizeOptions={[3, 5, 10, 20]}
                itemLabel="station sheets"
              />
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                {tableHeader}
                <tbody className="divide-y divide-slate-100">
                  {renderTableRows(records, (flatPage - 1) * flatPageSize)}
                </tbody>
                <tfoot className="border-t-2 border-slate-300 font-bold text-xs">
                  <tr className="bg-slate-50 text-slate-700">
                    <td colSpan={5} className="px-3 py-2.5 uppercase tracking-wider">
                      Page Subtotal ({records.length} rows)
                    </td>
                    <td className="px-3 py-2.5 text-right">{flatPageSums.exp.toLocaleString()}</td>
                    <td className="px-3 py-2.5 text-right">{flatPageSums.prep.toLocaleString()}</td>
                    <td className="px-3 py-2.5 text-right text-emerald-700">{flatPageSums.conf.toLocaleString()}</td>
                    <td className="px-3 py-2.5 text-right text-rose-600">{flatPageSums.nc.toLocaleString()}</td>
                    <td colSpan={canRecordPickup ? 5 : 4} />
                  </tr>
                  <tr className="bg-emerald-50/80 text-[#004D2C]">
                    <td colSpan={5} className="px-3 py-3 uppercase tracking-wider">
                      Grand Total ({Number(totals.total_batches).toLocaleString()} filtered batches)
                    </td>
                    <td className="px-3 py-3 text-right">{Number(totals.total_exported).toLocaleString()}</td>
                    <td className="px-3 py-3 text-right">{Number(totals.total_prepared).toLocaleString()}</td>
                    <td className="px-3 py-3 text-right text-emerald-800">{Number(totals.total_confirmed).toLocaleString()}</td>
                    <td className="px-3 py-3 text-right text-rose-700">{Number(totals.total_non_conforming).toLocaleString()}</td>
                    <td colSpan={canRecordPickup ? 5 : 4} />
                  </tr>
                </tfoot>
              </table>
            </div>
            <PaginationBar
              page={flatPage}
              totalPages={flatTotalPages}
              totalItems={Number(totals.total_batches)}
              pageSize={flatPageSize}
              onPageChange={setFlatPage}
              onPageSizeChange={setFlatPageSize}
              pageSizeOptions={[15, 25, 50, 100]}
              itemLabel="records"
            />
          </div>
        )}
      </div>

      {showModal && (
        <RecordModal
          initial={editRecord}
          onClose={() => {
            setShowModal(false);
            setEditRecord(null);
          }}
          onSaved={loadRecords}
        />
      )}
      {showImport && (
        <ImportExcelModal onClose={() => setShowImport(false)} onImported={loadRecords} />
      )}
    </AppShell>
  );
}

export default function RecordsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
          Loading Production Records...
        </div>
      }
    >
      <RecordsContent />
    </Suspense>
  );
}
