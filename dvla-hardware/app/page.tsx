"use client";

import { DashboardLayout } from "@/components/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import {
  Monitor,
  Building2,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Plus,
  Edit3,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  MapPin,
  PackageOpen,
  Eye,
  Tag,
  Copy,
  Check,
  Trash2,
  Sparkles,
} from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect, useCallback } from "react";
import { HardwareModal, HardwareRecord } from "@/components/HardwareModal";
import { AddStationModal } from "@/components/AddStationModal";
import { AddNamingKpiModal } from "@/components/AddNamingKpiModal";
import { AssetDetailDrawer } from "@/components/AssetDetailDrawer";
import { TransferModal } from "@/components/TransferModal";
import { HandoverReceiptData, HandoverReceiptModal } from "@/components/HandoverReceiptModal";
import { InteractiveDonutChart, InteractiveBarChart } from "@/components/InteractiveCharts";
import { useUserRole } from "@/lib/useUserRole";

interface CategorySummary {
  id: number;
  name: string;
  record_count: number;
  total_units: number;
  distributed_units: number;
  remaining_units: number;
}

interface DashboardSummary {
  total_records: number;
  total_purchased: number;
  total_distributed: number;
  total_remaining: number;
  active_count: number;
  faulty_count: number;
  in_store_count: number;
  station_count: number;
}

interface LastMachineNameItem {
  category: string;
  last_machine_name: string | null;
  suggested_next_name: string | null;
  station_name: string | null;
  named_count: number;
  missed_count?: number;
  missed_names?: string[];
}

interface CustomNamingKpiItem {
  id: number;
  label: string;
  prefix: string;
  suffix: string;
  pad_length: number;
  category: string | null;
  station_name: string | null;
  department: string | null;
  last_machine_name: string | null;
  suggested_next_name: string | null;
  named_count: number;
  missed_count?: number;
  missed_names?: string[];
}

interface AnalyticsPayload {
  low_stock_threshold: number;
  low_stock_categories: Array<{ category: string; available_units: number }>;
  by_status: Array<{ status: string; count: number; units: number }>;
  top_stations: Array<{ name: string; total_units: number; faulty_count: number }>;
  last_machine_names?: LastMachineNameItem[];
  custom_naming_kpis?: CustomNamingKpiItem[];
}

const STATUS_COLORS: Record<string, string> = {
  Active: "#059669",
  "In Store": "#2563eb",
  Reserved: "#7c3aed",
  Faulty: "#dc2626",
  Replaced: "#d97706",
  Reassigned: "#0891b2",
};

function statusBadge(status: string) {
  switch (status) {
    case "Active":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "In Store":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "Reserved":
      return "bg-purple-50 text-purple-700 border-purple-200";
    case "Faulty":
      return "bg-red-50 text-red-700 border-red-200";
    case "Replaced":
    case "Reassigned":
      return "bg-amber-50 text-amber-700 border-amber-200";
    default:
      return "bg-slate-50 text-slate-700 border-slate-200";
  }
}

export default function Dashboard() {
  const router = useRouter();
  const { canManage } = useUserRole();

  const [records, setRecords] = useState<HardwareRecord[]>([]);
  const [categories, setCategories] = useState<CategorySummary[]>([]);
  const [totalStations, setTotalStations] = useState(0);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [summary, setSummary] = useState<DashboardSummary>({
    total_records: 0,
    total_purchased: 0,
    total_distributed: 0,
    total_remaining: 0,
    active_count: 0,
    faulty_count: 0,
    in_store_count: 0,
    station_count: 0,
  });
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [drawerRecord, setDrawerRecord] = useState<HardwareRecord | null>(null);
  const [transferTarget, setTransferTarget] = useState<{
    record: HardwareRecord;
    mode: "transfer" | "user_transfer" | "return_to_store";
  } | null>(null);
  const [receipt, setReceipt] = useState<HandoverReceiptData | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [openMissedKpis, setOpenMissedKpis] = useState<Record<string, boolean>>({});

  const toggleMissedDropdown = (e: React.MouseEvent, key: string) => {
    e.preventDefault();
    e.stopPropagation();
    setOpenMissedKpis((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCopyName = (e: React.MouseEvent, value: string, key: string) => {
    e.preventDefault();
    e.stopPropagation();
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
  };

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [hwRes, catRes, stRes, anRes] = await Promise.all([
        fetch(`/api/hardware?page=${currentPage}&limit=${pageSize}`, { cache: "no-store" }),
        fetch("/api/categories", { cache: "no-store" }),
        fetch("/api/stations", { cache: "no-store" }),
        fetch("/api/reports/analytics", { cache: "no-store" }),
      ]);
      if (hwRes.ok) {
        const d = await hwRes.json();
        setRecords(d.data || []);
        if (d.summary) setSummary(d.summary);
      }
      if (catRes.ok) {
        const d = await catRes.json();
        setCategories(d.data || []);
      }
      if (stRes.ok) {
        const d = await stRes.json();
        setTotalStations((d.data || []).length);
      }
      if (anRes.ok) {
        setAnalytics(await anRes.json());
      }
    } catch (err) {
      console.error("Failed to load dashboard:", err);
    } finally {
      setLoading(false);
    }
  }, [currentPage, pageSize]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleDeleteCustomKpi = async (e: React.MouseEvent, id: number, label: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!confirm(`Remove custom naming KPI "${label}"?`)) return;
    try {
      const res = await fetch(`/api/naming-kpis?id=${id}`, { method: "DELETE" });
      if (res.ok) {
        loadDashboard();
      }
    } catch {
      // ignore
    }
  };

  const totalPages = Math.max(1, Math.ceil((summary.total_records || 0) / pageSize));
  const startRow = summary.total_records === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endRow = Math.min(currentPage * pageSize, summary.total_records || 0);

  const statusSlices = (analytics?.by_status || []).map((s) => ({
    label: s.status,
    value: Number(s.units || 0),
    color: STATUS_COLORS[s.status] || "#64748b",
  }));

  const topStationBars = (analytics?.top_stations || []).slice(0, 7).map((st) => ({
    label: st.name,
    value: Number(st.total_units || 0),
    badge: st.faulty_count > 0 ? `${st.faulty_count} faulty` : undefined,
  }));

  return (
    <DashboardLayout>
      <div className="space-y-8">
        {/* Subtitle & Actions */}
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
          <p className="text-sm text-slate-500">
            Overview of IT hardware assets, station allocations, and equipment status across DVLA Ghana.
          </p>
          {canManage && (
            <div className="flex flex-wrap items-center gap-2.5">
              <AddStationModal onSuccess={loadDashboard}>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 gap-2 border-slate-200 text-slate-700 font-normal"
                >
                  <Building2 className="h-4 w-4 text-dvla-green" />
                  Add Station
                </Button>
              </AddStationModal>
              <HardwareModal onSuccess={loadDashboard}>
                <Button
                  size="sm"
                  className="h-9 gap-2 bg-dvla-green hover:bg-dvla-green-light text-white font-medium"
                >
                  <Plus className="h-4 w-4 text-dvla-gold" />
                  Add Hardware
                </Button>
              </HardwareModal>
            </div>
          )}
        </div>

        {/* Low Stock Alert Strip */}
        {analytics && analytics.low_stock_categories.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-900">
              <PackageOpen className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">
                  Low Central Store Balance (≤ {analytics.low_stock_threshold} units):
                </span>{" "}
                {analytics.low_stock_categories
                  .slice(0, 5)
                  .map((c) => `${c.category} (${c.available_units})`)
                  .join(" • ")}
                {analytics.low_stock_categories.length > 5 &&
                  ` +${analytics.low_stock_categories.length - 5} more`}
              </div>
            </div>
            <Link href="/stocks" className="shrink-0">
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-[11px] border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
              >
                Restock Now <ArrowRight className="h-3 w-3 ml-1" />
              </Button>
            </Link>
          </div>
        )}

        {/* 4-Card Clickable KPI Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <Link href="/inventory" className="group">
            <Card className="border-slate-200/80 bg-white shadow-none py-0 group-hover:border-dvla-green transition-colors h-full">
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-slate-500 mb-3">
                  <span className="text-xs font-medium">Total Hardware Units</span>
                  <Monitor className="h-4 w-4 text-dvla-green" />
                </div>
                <div className="text-2xl font-semibold text-slate-900">
                  {loading && summary.total_purchased === 0 ? (
                    <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                  ) : (
                    summary.total_purchased.toLocaleString()
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-2">
                  Across {summary.total_records.toLocaleString()} inventory records
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/stations" className="group">
            <Card className="border-slate-200/80 bg-white shadow-none py-0 group-hover:border-blue-400 transition-colors h-full">
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-slate-500 mb-3">
                  <span className="text-xs font-medium">Active Stations</span>
                  <Building2 className="h-4 w-4 text-blue-600" />
                </div>
                <div className="text-2xl font-semibold text-slate-900">
                  {loading && totalStations === 0 ? (
                    <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                  ) : (
                    totalStations
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-2">
                  Head Office, Regional, District & Ultra
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/stocks" className="group">
            <Card className="border-slate-200/80 bg-white shadow-none py-0 group-hover:border-emerald-400 transition-colors h-full">
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-slate-500 mb-3">
                  <span className="text-xs font-medium">Distributed Units</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                </div>
                <div className="text-2xl font-semibold text-emerald-700">
                  {loading && summary.total_distributed === 0 ? (
                    <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                  ) : (
                    summary.total_distributed.toLocaleString()
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-2">
                  {summary.total_remaining.toLocaleString()} remaining in store →
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/inventory?status=Faulty" className="group">
            <Card className="border-slate-200/80 bg-white shadow-none py-0 group-hover:border-amber-400 transition-colors h-full">
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-slate-500 mb-3">
                  <span className="text-xs font-medium">Faulty / Attention Needed</span>
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                </div>
                <div className="text-2xl font-semibold text-amber-600">
                  {loading && summary.total_records === 0 ? (
                    <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                  ) : (
                    summary.faulty_count
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-2">
                  {summary.active_count.toLocaleString()} active deployed records
                </p>
              </CardContent>
            </Card>
          </Link>
        </div>

        {/* Last Machine Name KPI (All Device Categories) */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 text-dvla-green" />
              <h2 className="text-sm font-semibold text-slate-800">
                Last Machine Name by Device Type
              </h2>
              <span className="text-[11px] text-slate-500">
                Track naming sequence (e.g. WKS-WSxxx_DVLA, LAPTOP-xxx_DVLA)
              </span>
            </div>
            <div className="flex items-center gap-3">
              {canManage && (
                <AddNamingKpiModal onSuccess={loadDashboard}>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 px-2.5 text-[11px] border-dvla-green/40 text-dvla-green hover:bg-emerald-50 gap-1"
                  >
                    <Plus className="h-3 w-3" />
                    Add Naming KPI
                  </Button>
                </AddNamingKpiModal>
              )}
              <Link
                href="/inventory"
                className="text-xs font-medium text-dvla-green hover:underline flex items-center gap-1"
              >
                View Inventory <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {analytics?.custom_naming_kpis && analytics.custom_naming_kpis.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <Sparkles className="h-3 w-3 text-dvla-gold" />
                Special / Custom Naming Series
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {analytics.custom_naming_kpis.map((kpi) => {
                  const copyVal = kpi.suggested_next_name || kpi.last_machine_name;
                  const copyKey = `custom-${kpi.id}`;
                  const isCopied = copiedKey === copyKey;
                  const qs = new URLSearchParams();
                  qs.set("search", kpi.prefix);
                  if (kpi.station_name) qs.set("station", kpi.station_name);
                  if (kpi.department) qs.set("department", kpi.department);
                  return (
                    <Link
                      key={kpi.id}
                      href={`/inventory?${qs.toString()}`}
                      className="group"
                    >
                      <Card className="border-emerald-200/90 bg-emerald-50/20 shadow-none py-0 group-hover:border-dvla-green transition-colors h-full">
                        <CardContent className="p-4 flex flex-col justify-between h-full gap-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-xs font-semibold text-slate-800 truncate block">
                                {kpi.label}
                              </span>
                              <span className="text-[10px] font-mono text-slate-500">
                                Pattern: {kpi.prefix}#{kpi.suffix}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <Badge
                                variant="outline"
                                className="text-[10px] font-medium bg-white text-dvla-green border-emerald-200"
                              >
                                {kpi.named_count} matched
                              </Badge>
                              {canManage && (
                                <button
                                  type="button"
                                  onClick={(e) => handleDeleteCustomKpi(e, kpi.id, kpi.label)}
                                  title="Delete custom KPI"
                                  className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div>
                            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                              Last Machine Name
                            </div>
                            <div
                              className="text-base font-bold font-mono text-dvla-green truncate mt-0.5"
                              title={kpi.last_machine_name || "No matching machine yet"}
                            >
                              {kpi.last_machine_name || (
                                <span className="text-xs font-sans font-normal italic text-slate-400">
                                  No machine matched yet
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-emerald-100">
                            <div className="min-w-0">
                              <span className="text-[10px] text-slate-400 block">Next Suggested</span>
                              <span className="text-xs font-mono font-semibold text-slate-800 truncate block">
                                {kpi.suggested_next_name}
                              </span>
                            </div>

                            {copyVal && (
                              <button
                                type="button"
                                onClick={(e) => handleCopyName(e, copyVal, copyKey)}
                                title={`Copy ${copyVal}`}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-emerald-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 hover:text-dvla-green text-[11px] font-medium text-slate-700 shrink-0 transition-colors cursor-pointer"
                              >
                                {isCopied ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-600" />
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    Copy Next
                                  </>
                                )}
                              </button>
                            )}
                          </div>

                          {(kpi.missed_count || 0) > 0 && (
                            <div className="pt-1.5 border-t border-emerald-100/80">
                              <button
                                type="button"
                                onClick={(e) => toggleMissedDropdown(e, copyKey)}
                                className="w-full flex items-center justify-between text-[11px] font-medium text-amber-700 hover:text-amber-800 bg-amber-50/80 hover:bg-amber-100/70 border border-amber-200/80 rounded-md px-2 py-1 transition-colors cursor-pointer"
                              >
                                <span>
                                  {kpi.missed_count} missed number{kpi.missed_count === 1 ? "" : "s"}
                                </span>
                                {openMissedKpis[copyKey] ? (
                                  <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                                )}
                              </button>
                              {openMissedKpis[copyKey] && (
                                <div
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                  }}
                                  className="mt-1.5 max-h-28 overflow-y-auto flex flex-wrap gap-1 p-1.5 rounded-md bg-white border border-amber-200/70"
                                >
                                  {(kpi.missed_names || []).map((mn) => {
                                    const mKey = `${copyKey}-miss-${mn}`;
                                    return (
                                      <button
                                        key={mn}
                                        type="button"
                                        onClick={(e) => handleCopyName(e, mn, mKey)}
                                        title={`Click to copy ${mn}`}
                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono bg-amber-50 hover:bg-emerald-50 text-amber-900 hover:text-dvla-green border border-amber-200/80 hover:border-emerald-300 transition-colors cursor-pointer"
                                      >
                                        <span>{mn}</span>
                                        {copiedKey === mKey ? (
                                          <Check className="h-2.5 w-2.5 text-emerald-600" />
                                        ) : (
                                          <Copy className="h-2.5 w-2.5 opacity-60" />
                                        )}
                                      </button>
                                    );
                                  })}
                                  {(kpi.missed_count || 0) > (kpi.missed_names?.length || 0) && (
                                    <span className="text-[10px] text-slate-400 px-1">
                                      +{(kpi.missed_count || 0) - (kpi.missed_names?.length || 0)} more
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {analytics?.last_machine_names && analytics.last_machine_names.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {analytics.last_machine_names.map((item) => {
                const copyVal = item.suggested_next_name || item.last_machine_name;
                const isCopied = copiedKey === item.category;
                return (
                  <Link
                    key={item.category}
                    href={`/inventory?category=${encodeURIComponent(item.category)}`}
                    className="group"
                  >
                    <Card className="border-slate-200/80 bg-white shadow-none py-0 group-hover:border-dvla-green transition-colors h-full">
                      <CardContent className="p-4 flex flex-col justify-between h-full gap-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-600 truncate">
                            {item.category}
                          </span>
                          <Badge
                            variant="outline"
                            className="text-[10px] font-medium bg-slate-50 text-slate-600 border-slate-200 shrink-0"
                          >
                            {item.named_count} named
                          </Badge>
                        </div>

                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                            Last Machine Name
                          </div>
                          <div
                            className="text-base font-bold font-mono text-dvla-green truncate mt-0.5"
                            title={item.last_machine_name || "Not assigned yet"}
                          >
                            {item.last_machine_name || (
                              <span className="text-xs font-sans font-normal italic text-slate-400">
                                No machine name yet
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          {item.suggested_next_name ? (
                            <div className="min-w-0">
                              <span className="text-[10px] text-slate-400 block">Next Suggested</span>
                              <span className="text-xs font-mono font-semibold text-slate-800 truncate block">
                                {item.suggested_next_name}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-500 truncate">
                              {item.station_name || "—"}
                            </span>
                          )}

                          {copyVal && (
                            <button
                              type="button"
                              onClick={(e) => handleCopyName(e, copyVal, item.category)}
                              title={`Copy ${copyVal}`}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 hover:text-dvla-green text-[11px] font-medium text-slate-600 shrink-0 transition-colors cursor-pointer"
                            >
                              {isCopied ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-600" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  Copy Next
                                </>
                              )}
                            </button>
                          )}
                        </div>

                        {(item.missed_count || 0) > 0 && (
                          <div className="pt-1.5 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={(e) => toggleMissedDropdown(e, `cat-${item.category}`)}
                              className="w-full flex items-center justify-between text-[11px] font-medium text-amber-700 hover:text-amber-800 bg-amber-50/80 hover:bg-amber-100/70 border border-amber-200/80 rounded-md px-2 py-1 transition-colors cursor-pointer"
                            >
                              <span>
                                {item.missed_count} missed number{item.missed_count === 1 ? "" : "s"}
                              </span>
                              {openMissedKpis[`cat-${item.category}`] ? (
                                <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                              )}
                            </button>
                            {openMissedKpis[`cat-${item.category}`] && (
                              <div
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                }}
                                className="mt-1.5 max-h-28 overflow-y-auto flex flex-wrap gap-1 p-1.5 rounded-md bg-slate-50/80 border border-amber-200/70"
                              >
                                {(item.missed_names || []).map((mn) => {
                                  const mKey = `cat-${item.category}-miss-${mn}`;
                                  return (
                                    <button
                                      key={mn}
                                      type="button"
                                      onClick={(e) => handleCopyName(e, mn, mKey)}
                                      title={`Click to copy ${mn}`}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono bg-white hover:bg-emerald-50 text-amber-900 hover:text-dvla-green border border-amber-200/80 hover:border-emerald-300 transition-colors cursor-pointer"
                                    >
                                      <span>{mn}</span>
                                      {copiedKey === mKey ? (
                                        <Check className="h-2.5 w-2.5 text-emerald-600" />
                                      ) : (
                                        <Copy className="h-2.5 w-2.5 opacity-60" />
                                      )}
                                    </button>
                                  );
                                })}
                                {(item.missed_count || 0) > (item.missed_names?.length || 0) && (
                                  <span className="text-[10px] text-slate-400 px-1">
                                    +{(item.missed_count || 0) - (item.missed_names?.length || 0)} more
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </Link>
                );
              })}
            </div>
          ) : (
            <Card className="border-slate-200/80 bg-white shadow-none py-0">
              <CardContent className="p-4 text-xs text-slate-500">
                No machine names recorded yet. Add a machine name (e.g. <span className="font-mono font-semibold text-slate-700">WKS-WS001_DVLA</span> or <span className="font-mono font-semibold text-slate-700">LAPTOP-001_DVLA</span>) to any device to track its sequence here automatically.
              </CardContent>
            </Card>
          )}
        </div>

        {/* Interactive Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <InteractiveDonutChart
            title="Hardware Units by Status"
            subtitle="Click any status segment to open filtered inventory"
            data={statusSlices}
            onSelect={(st) => router.push(`/inventory?status=${encodeURIComponent(st)}`)}
          />
          <InteractiveBarChart
            title="Top Stations by Allocated Hardware"
            subtitle="Click a station bar to inspect its deployed assets"
            data={topStationBars}
            onSelect={(stationName) => router.push(`/inventory?station=${encodeURIComponent(stationName)}`)}
          />
        </div>

        {/* Hardware Categories Summary */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-slate-700">Hardware Categories Breakdown</h2>
            <Link
              href="/inventory"
              className="text-xs font-normal text-dvla-green hover:underline flex items-center gap-1"
            >
              Open Full Hardware Register <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/inventory?category=${encodeURIComponent(cat.name)}`}
                className="bg-white p-4 rounded-xl border border-slate-200/80 hover:border-dvla-green transition-colors group"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="font-medium text-slate-800 text-xs group-hover:text-dvla-green truncate">
                    {cat.name}
                  </span>
                  <span className="text-[11px] text-slate-400 shrink-0 ml-2">
                    {cat.record_count} rows
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-xs">
                  <div>
                    <span className="text-slate-400 text-[10px] block">Units</span>
                    <span className="text-slate-800 font-semibold">
                      {Number(cat.total_units || 0).toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[10px] block">Dist.</span>
                    <span className="text-emerald-700 font-medium">
                      {Number(cat.distributed_units || 0).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400 text-[10px] block">Rem.</span>
                    <span className="text-blue-700 font-medium">
                      {Number(cat.remaining_units || 0).toLocaleString()}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Recent Hardware Assets Table */}
        <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-medium text-slate-900">
                Recent Hardware Inventory Records
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Click any row to inspect movement history, transfer, or print an asset tag.
              </p>
            </div>
            <Link href="/inventory">
              <Button variant="outline" size="sm" className="text-xs h-8 font-normal border-slate-200">
                Filter & Search All
              </Button>
            </Link>
          </div>
          <div className={`overflow-x-auto transition-opacity ${loading && records.length > 0 ? "opacity-60" : ""}`}>
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/70">
                  <TableHead className="font-medium text-slate-600 py-2.5 px-3 text-xs">Item ID</TableHead>
                  <TableHead className="font-medium text-slate-600 py-2.5 px-3 text-xs">Station</TableHead>
                  <TableHead className="font-medium text-slate-600 py-2.5 px-3 text-xs">Item & Category</TableHead>
                  <TableHead className="font-medium text-slate-600 py-2.5 px-3 text-xs">Serial / Machine</TableHead>
                  <TableHead className="text-center font-medium text-slate-600 py-2.5 px-3 text-xs">Qty</TableHead>
                  <TableHead className="font-medium text-slate-600 py-2.5 px-3 text-xs">Status</TableHead>
                  <TableHead className="text-right font-medium text-slate-600 py-2.5 px-3 text-xs">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && records.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-10 text-slate-400">
                      <Loader2 className="h-5 w-5 animate-spin mx-auto text-dvla-green mb-1" />
                      Loading hardware records...
                    </TableCell>
                  </TableRow>
                ) : records.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-10 text-slate-400">
                      No hardware assets found.
                    </TableCell>
                  </TableRow>
                ) : (
                  records.map((r) => (
                    <TableRow
                      key={r.id}
                      onClick={() => setDrawerRecord(r)}
                      className="hover:bg-slate-50/70 border-b border-slate-100 cursor-pointer"
                    >
                      <TableCell className="py-2.5 px-3 text-xs font-mono text-slate-500 whitespace-nowrap">
                        {r.purchase_id || `#${r.id}`}
                      </TableCell>
                      <TableCell className="py-2.5 px-3 text-xs whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <Link
                          href={`/inventory?station=${encodeURIComponent(r.station_name)}`}
                          className="inline-flex items-center gap-1.5 font-medium text-dvla-green hover:underline"
                        >
                          <MapPin className="h-3 w-3 text-dvla-gold" />
                          {r.station_name}
                        </Link>
                      </TableCell>
                      <TableCell className="py-2.5 px-3 text-xs max-w-[240px]">
                        <div className="font-medium text-slate-800 truncate">{r.item_name}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {r.category}{r.specification ? ` • ${r.specification}` : ""}
                        </div>
                      </TableCell>
                      <TableCell className="py-2.5 px-3 text-xs font-mono whitespace-nowrap">
                        <div className="text-slate-700">{r.serial_number || "—"}</div>
                        {r.machine_name && (
                          <div className="text-[10px] text-slate-400">{r.machine_name}</div>
                        )}
                      </TableCell>
                      <TableCell className="py-2.5 px-3 text-center text-xs font-medium text-slate-700">
                        {r.quantity_purchased}
                      </TableCell>
                      <TableCell className="py-2.5 px-3 text-xs">
                        <Badge variant="outline" className={`text-[10px] font-normal ${statusBadge(r.status)}`}>
                          {r.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="py-2.5 px-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setDrawerRecord(r)}
                            className="h-7 w-7 p-0 border-slate-200"
                            title="Inspect Asset"
                          >
                            <Eye className="h-3.5 w-3.5 text-slate-600" />
                          </Button>
                          {canManage && (
                            <HardwareModal record={r} onSuccess={loadDashboard}>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 text-xs font-normal border-slate-200 gap-1"
                              >
                                <Edit3 className="h-3 w-3" /> Edit
                              </Button>
                            </HardwareModal>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination Bar */}
          <div className="px-4 py-3 bg-white border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-slate-500">Rows per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="h-8 rounded-md border border-slate-200 bg-slate-50/70 px-2.5 text-xs font-medium text-slate-700"
                >
                  {[20, 30, 50, 100].map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-slate-400">|</span>
              <span>
                Showing <span className="font-medium text-slate-800">{startRow}</span>–
                <span className="font-medium text-slate-800">{endRow}</span> of{" "}
                <span className="font-medium text-slate-800">{summary.total_records.toLocaleString()}</span> records
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1 || loading}
                className="h-8 px-2.5 text-xs font-normal border-slate-200 gap-1"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </Button>
              <span className="px-2 text-xs text-slate-600">
                Page {currentPage} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages || loading}
                className="h-8 px-2.5 text-xs font-normal border-slate-200 gap-1"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      <AssetDetailDrawer
        record={drawerRecord}
        onClose={() => setDrawerRecord(null)}
        canManage={canManage}
        onTransfer={(rec, mode) => setTransferTarget({ record: rec, mode })}
        onUpdated={loadDashboard}
      />

      {transferTarget && (
        <TransferModal
          open={Boolean(transferTarget)}
          onOpenChange={(o) => !o && setTransferTarget(null)}
          itemIds={[transferTarget.record.id]}
          summaryLabel={`${transferTarget.record.item_name}${
            transferTarget.record.serial_number ? ` (S/N: ${transferTarget.record.serial_number})` : ""
          }`}
          initialMode={transferTarget.mode}
          currentCustodian={transferTarget.record.assigned_to || transferTarget.record.received_by}
          currentStation={transferTarget.record.station_name}
          currentMachineName={transferTarget.record.machine_name}
          currentCategory={transferTarget.record.category}
          currentNotes={transferTarget.record.comments}
          assets={[
            {
              id: transferTarget.record.id,
              item_name: transferTarget.record.item_name,
              category: transferTarget.record.category,
              machine_name: transferTarget.record.machine_name,
              serial_number: transferTarget.record.serial_number,
              specification: transferTarget.record.specification,
              station_name: transferTarget.record.station_name,
              comments: transferTarget.record.comments,
            },
          ]}
          onSuccess={(r) => {
            if (r) setReceipt(r);
            loadDashboard();
          }}
        />
      )}

      <HandoverReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </DashboardLayout>
  );
}
