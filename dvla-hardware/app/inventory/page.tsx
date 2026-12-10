"use client";

import { DashboardLayout } from "@/components/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { gooeyToast } from "@/components/ui/gooey-toast";
import {
  Search,
  Download,
  RefreshCw,
  Loader2,
  Plus,
  Trash2,
  Edit3,
  ChevronLeft,
  ChevronRight,
  Filter,
  X,
  Monitor,
  CheckCircle2,
  Package,
  AlertTriangle,
  MapPin,
  ArrowUpDown,
  ArrowRightLeft,
  UserCheck,
  RotateCcw,
  FileSpreadsheet,
  FileText,
  Eye,
} from "lucide-react";
import { HardwareModal, HardwareRecord } from "@/components/HardwareModal";
import { StationCombobox } from "@/components/StationCombobox";
import { AssetDetailDrawer } from "@/components/AssetDetailDrawer";
import { TransferModal } from "@/components/TransferModal";
import { HandoverReceiptData, HandoverReceiptModal } from "@/components/HandoverReceiptModal";
import { ExcelImportModal } from "@/components/ExcelImportModal";
import { useDebouncedValue, useUserRole } from "@/lib/useUserRole";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, useEffect, useCallback } from "react";
import * as XLSX from "xlsx-js-style";

interface StationOption {
  id: number;
  name: string;
  station_type: string;
  total_units: number;
}

interface SummaryMetrics {
  total_records: number;
  total_purchased: number;
  total_distributed: number;
  total_remaining: number;
  active_count: number;
  faulty_count: number;
  in_store_count: number;
  station_count: number;
}

const DEFAULT_CATEGORIES = [
  "Desktop / AIO",
  "Laptop",
  "Printer",
  "Scanner",
  "Biometric & Capture",
  "Camera & Tripod",
  "UPS & Power",
  "Networking",
  "Cables & Accessories",
];

const STATUSES = ["Active", "In Store", "Reserved", "Faulty", "Replaced", "Reassigned"];
const STATION_TYPES = ["Head Office", "Regional Office", "District Station", "Ultra Station"];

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

function InventoryContent() {
  const searchParams = useSearchParams();
  const { canManage, canDelete } = useUserRole();

  const [searchTerm, setSearchTerm] = useState(searchParams.get("search") || "");
  const debouncedSearch = useDebouncedValue(searchTerm, 250);
  const [selectedStation, setSelectedStation] = useState(searchParams.get("station") || "all");
  const [selectedStationType, setSelectedStationType] = useState("all");
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get("category") || "all");
  const [selectedDepartment, setSelectedDepartment] = useState(searchParams.get("department") || "all");
  const [selectedStatus, setSelectedStatus] = useState(searchParams.get("status") || "all");
  const [selectedSupplier, setSelectedSupplier] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  const [sortBy, setSortBy] = useState("id");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [records, setRecords] = useState<HardwareRecord[]>([]);
  const [stations, setStations] = useState<StationOption[]>([]);
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [departments, setDepartments] = useState<string[]>([]);
  const [suppliers, setSuppliers] = useState<string[]>([]);
  const [summary, setSummary] = useState<SummaryMetrics>({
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
  const [exporting, setExporting] = useState(false);

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [batchLoading, setBatchLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<HardwareRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [drawerRecord, setDrawerRecord] = useState<HardwareRecord | null>(null);
  const [transferState, setTransferState] = useState<{
    ids: number[];
    label: string;
    mode: "transfer" | "user_transfer" | "return_to_store";
    currentCustodian?: string | null;
    currentStation?: string | null;
    currentMachineName?: string | null;
  } | null>(null);
  const [receipt, setReceipt] = useState<HandoverReceiptData | null>(null);

  // Sync URL query params if user navigates via link/CommandPalette
  useEffect(() => {
    const st = searchParams.get("station");
    const cat = searchParams.get("category");
    const dept = searchParams.get("department");
    const status = searchParams.get("status");
    const q = searchParams.get("search");
    if (st !== null) setSelectedStation(st || "all");
    if (cat !== null) setSelectedCategory(cat || "all");
    if (dept !== null) setSelectedDepartment(dept || "all");
    if (status !== null) setSelectedStatus(status || "all");
    if (q !== null) setSearchTerm(q);
    setCurrentPage(1);
  }, [searchParams]);

  // Fetch static dropdown options (stations + dynamic CMS categories) once
  const loadMeta = useCallback(async () => {
    try {
      const [stRes, catRes, deptRes] = await Promise.all([
        fetch("/api/stations", { cache: "no-store" }),
        fetch("/api/categories", { cache: "no-store" }),
        fetch("/api/departments", { cache: "no-store" }),
      ]);
      if (stRes.ok) {
        const d = await stRes.json();
        setStations(d.data || []);
      }
      if (catRes.ok) {
        const d = await catRes.json();
        if (d.data?.length) {
          setCategories(d.data.map((c: { name: string }) => c.name));
        }
      }
      if (deptRes.ok) {
        const d = await deptRes.json();
        if (d.data?.length) {
          setDepartments(d.data.map((x: { name: string }) => x.name));
        }
      }
    } catch {
      // ignore meta error
    }
  }, []);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  const buildQueryString = useCallback(
    (includePagination = true) => {
      const params = new URLSearchParams();
      if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
      if (selectedStation !== "all") params.set("station", selectedStation);
      if (selectedStationType !== "all") params.set("stationType", selectedStationType);
      if (selectedCategory !== "all") params.set("category", selectedCategory);
      if (selectedDepartment !== "all") params.set("department", selectedDepartment);
      if (selectedStatus !== "all") params.set("status", selectedStatus);
      if (selectedSupplier !== "all") params.set("supplier", selectedSupplier);
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);
      params.set("sortBy", sortBy);
      params.set("sortDir", sortDir);
      if (includePagination) {
        params.set("page", String(currentPage));
        params.set("limit", String(pageSize));
      } else {
        params.set("all", "1");
      }
      return params.toString();
    },
    [
      debouncedSearch,
      selectedStation,
      selectedStationType,
      selectedCategory,
      selectedDepartment,
      selectedStatus,
      selectedSupplier,
      dateFrom,
      dateTo,
      sortBy,
      sortDir,
      currentPage,
      pageSize,
    ]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const hwRes = await fetch(`/api/hardware?${buildQueryString(true)}`, { cache: "no-store" });
      if (hwRes.ok) {
        const d = await hwRes.json();
        setRecords(d.data || []);
        if (d.summary) setSummary(d.summary);
        if (d.suppliers) setSuppliers(d.suppliers);
      }
    } catch (err) {
      console.error("Failed to load hardware inventory:", err);
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    debouncedSearch,
    selectedStation,
    selectedStationType,
    selectedCategory,
    selectedDepartment,
    selectedStatus,
    selectedSupplier,
    dateFrom,
    dateTo,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setSelectedIds([]);
  }, [records]);

  const toggleSort = (col: string) => {
    if (sortBy === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir("asc");
    }
  };

  const hasActiveFilters =
    searchTerm !== "" ||
    selectedStation !== "all" ||
    selectedStationType !== "all" ||
    selectedCategory !== "all" ||
    selectedDepartment !== "all" ||
    selectedStatus !== "all" ||
    selectedSupplier !== "all" ||
    dateFrom !== "" ||
    dateTo !== "";

  const clearAllFilters = () => {
    setSearchTerm("");
    setSelectedStation("all");
    setSelectedStationType("all");
    setSelectedCategory("all");
    setSelectedDepartment("all");
    setSelectedStatus("all");
    setSelectedSupplier("all");
    setDateFrom("");
    setDateTo("");
    setCurrentPage(1);
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const res = await fetch(`/api/hardware?${buildQueryString(false)}`, { cache: "no-store" });
      const d = await res.json();
      const allRows: HardwareRecord[] = d.data || [];

      const sheetData = allRows.map((r) => ({
        "Item ID": r.purchase_id || "",
        Station: r.station_name,
        "Station Type": r.station_type || "",
        Category: r.category,
        "Item Name": r.item_name,
        "Description / Spec": r.specification || "",
        "Serial Number": r.serial_number || "",
        "Machine Name": r.machine_name || "",
        "Qty Purchased": r.quantity_purchased,
        "Qty Distributed": r.quantity_distributed,
        "Qty Remaining": r.quantity_remaining,
        Unit: r.unit,
        "Supplier Name": r.supplier_name || "",
        "Purchase Date": r.purchase_date || "",
        "Received By": r.received_by || "",
        "Assigned To": r.assigned_to || "",
        Status: r.status,
        Comments: r.comments || "",
      }));

      const ws = XLSX.utils.json_to_sheet(sheetData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Hardware Inventory");
      const fileLabel = selectedStation !== "all" ? selectedStation.replace(/[^a-zA-Z0-9]/g, "_") : "All_Stations";
      XLSX.writeFile(wb, `DVLA_Hardware_${fileLabel}_${new Date().toISOString().slice(0, 10)}.xlsx`);
      gooeyToast.success("Excel Exported", { description: `Exported ${allRows.length} hardware records.` });
    } catch {
      gooeyToast.error("Export Failed", { description: "Could not generate Excel file." });
    } finally {
      setExporting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/hardware?id=${deleteTarget.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete record.");
      gooeyToast.success("Hardware Deleted", { description: `${deleteTarget.item_name} removed.` });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      gooeyToast.error("Delete Failed", {
        description: err instanceof Error ? err.message : "Could not delete record.",
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleBatchStatus = async (status: string) => {
    if (selectedIds.length === 0) return;
    setBatchLoading(true);
    try {
      const res = await fetch("/api/hardware/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "status", status, ids: selectedIds }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Batch update failed.");
      gooeyToast.success("Batch Updated", {
        description: `Updated ${data.affected ?? selectedIds.length} records to ${status}.`,
      });
      setSelectedIds([]);
      await loadData();
    } catch (err) {
      gooeyToast.error("Batch Update Failed", {
        description: err instanceof Error ? err.message : "Failed to update records.",
      });
    } finally {
      setBatchLoading(false);
    }
  };

  const handleBatchDelete = async () => {
    if (selectedIds.length === 0) return;
    setBatchLoading(true);
    try {
      const res = await fetch("/api/hardware/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", ids: selectedIds }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Batch delete failed.");
      gooeyToast.success("Batch Deleted", {
        description: `Deleted ${data.affected ?? selectedIds.length} hardware records.`,
      });
      setSelectedIds([]);
      await loadData();
    } catch (err) {
      gooeyToast.error("Batch Delete Failed", {
        description: err instanceof Error ? err.message : "Failed to delete records.",
      });
    } finally {
      setBatchLoading(false);
    }
  };

  const allSelected = records.length > 0 && records.every((r) => selectedIds.includes(r.id));
  const totalPages = Math.max(1, Math.ceil((summary.total_records || 0) / pageSize));
  const startRow = summary.total_records === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endRow = Math.min(currentPage * pageSize, summary.total_records || 0);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Subtitle & Actions */}
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
          <p className="text-sm text-slate-500">
            Click any row to view chain-of-custody history, transfer stations, or print an asset tag.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                loadData();
                loadMeta();
              }}
              className="h-9 text-xs border-slate-200 gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              disabled={exporting}
              className="h-9 text-xs border-slate-200 gap-1.5"
            >
              {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5 text-emerald-600" />}
              Export Excel
            </Button>
            {canManage && (
              <>
                <ExcelImportModal
                  onSuccess={() => {
                    loadData();
                    loadMeta();
                  }}
                >
                  <Button variant="outline" size="sm" className="h-9 text-xs border-slate-200 gap-1.5">
                    <FileSpreadsheet className="h-3.5 w-3.5 text-dvla-green" />
                    Import Excel
                  </Button>
                </ExcelImportModal>
                <HardwareModal
                  defaultStation={selectedStation !== "all" ? selectedStation : undefined}
                  onSuccess={() => {
                    loadData();
                    loadMeta();
                  }}
                >
                  <Button size="sm" className="h-9 gap-1.5 bg-dvla-green hover:bg-dvla-green-light text-white text-xs font-medium">
                    <Plus className="h-4 w-4 text-dvla-gold" />
                    Add Hardware
                  </Button>
                </HardwareModal>
              </>
            )}
          </div>
        </div>

        {/* Filtered Summary KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="border-slate-200/80 bg-white shadow-none py-0">
            <CardContent className="p-4">
              <div className="flex items-center justify-between text-slate-500 text-xs mb-1">
                <span>Filtered Units</span>
                <Monitor className="h-3.5 w-3.5 text-dvla-green" />
              </div>
              <div className="text-xl font-semibold text-slate-900">
                {summary.total_purchased.toLocaleString()}
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {summary.total_records.toLocaleString()} records across {summary.station_count} station(s)
              </p>
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 bg-white shadow-none py-0">
            <CardContent className="p-4">
              <div className="flex items-center justify-between text-slate-500 text-xs mb-1">
                <span>Distributed</span>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              </div>
              <div className="text-xl font-semibold text-emerald-700">
                {summary.total_distributed.toLocaleString()}
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">Deployed at stations</p>
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 bg-white shadow-none py-0">
            <CardContent className="p-4">
              <div className="flex items-center justify-between text-slate-500 text-xs mb-1">
                <span>Remaining</span>
                <Package className="h-3.5 w-3.5 text-blue-600" />
              </div>
              <div className="text-xl font-semibold text-blue-700">
                {summary.total_remaining.toLocaleString()}
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">Available balance</p>
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 bg-white shadow-none py-0">
            <CardContent className="p-4">
              <div className="flex items-center justify-between text-slate-500 text-xs mb-1">
                <span>Faulty / Damaged</span>
                <AlertTriangle className="h-3.5 w-3.5 text-red-500" />
              </div>
              <div className="text-xl font-semibold text-red-600">
                {summary.faulty_count}
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">Requires attention</p>
            </CardContent>
          </Card>
        </div>

        {/* Multi-Criteria Filter Bar */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-3">
            {/* Global Search */}
            <div className="relative lg:col-span-2">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search serial no, machine name, item, dept, recipient..."
                className="pl-9 h-9 text-xs bg-white border-slate-200"
              />
            </div>

            {/* Searchable Station Filter */}
            <StationCombobox
              value={selectedStation}
              onChange={setSelectedStation}
              includeAllOption
              options={stations.map((s) => ({
                name: s.name,
                subtitle: s.station_type,
                count: s.total_units,
              }))}
            />

            {/* Department Filter */}
            <select
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value)}
              className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-dvla-green/20"
            >
              <option value="all">All Departments ({departments.length})</option>
              <option value="__none__">No Department Assigned</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            {/* Dynamic Category Filter */}
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-dvla-green/20"
            >
              <option value="all">All Categories ({categories.length})</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-dvla-green/20"
            >
              <option value="all">All Statuses</option>
              {STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          {/* Toggle Advanced Filters + Clear */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className="text-xs text-dvla-green hover:underline flex items-center gap-1.5 font-medium"
            >
              <Filter className="h-3.5 w-3.5" />
              {showAdvancedFilters ? "Hide Advanced Filters" : "More Filters (Station Type, Supplier, Date Range)"}
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-xs text-red-600 hover:underline flex items-center gap-1"
              >
                <X className="h-3.5 w-3.5" /> Clear All Filters
              </button>
            )}
          </div>

          {showAdvancedFilters && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-500">Station Type</label>
                <select
                  value={selectedStationType}
                  onChange={(e) => setSelectedStationType(e.target.value)}
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-700"
                >
                  <option value="all">All Station Types</option>
                  {STATION_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-500">Supplier / Source</label>
                <select
                  value={selectedSupplier}
                  onChange={(e) => setSelectedSupplier(e.target.value)}
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-700"
                >
                  <option value="all">All Suppliers</option>
                  {suppliers.map((sup) => (
                    <option key={sup} value={sup}>
                      {sup}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-500">Purchase Date From</label>
                <Input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-500">Purchase Date To</label>
                <Input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>
          )}
        </div>

        {/* Batch Action Bar */}
        {canManage && selectedIds.length > 0 && (
          <div className="bg-dvla-green text-white rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-medium">{selectedIds.length} hardware record(s) selected</span>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                onClick={() => {
                  const selectedRows = records.filter((r) => selectedIds.includes(r.id));
                  if (selectedRows.length === 0) return;
                  const first = selectedRows[0];
                  setReceipt({
                    ref_number: `DVLA-DEP-${Date.now().toString().slice(-6)}`,
                    type: "Hardware Deployment Form",
                    date: new Date().toISOString(),
                    issued_by: "",
                    destination_station: first.station_name || "HEADQUARTERS",
                    received_by: first.received_by || first.assigned_to || "",
                    assigned_to: first.assigned_to || "",
                    notes: "",
                    items: selectedRows.map((r) => ({
                      id: r.id,
                      item_name: r.item_name,
                      specification: r.specification,
                      serial_number: r.serial_number,
                      machine_name: r.machine_name,
                      category: r.category,
                      quantity: r.quantity_distributed || r.quantity_purchased || 1,
                    })),
                  });
                }}
                className="h-7 text-xs bg-white hover:bg-slate-100 text-slate-900 font-semibold gap-1"
              >
                <FileText className="h-3 w-3 text-dvla-green" /> Deployment Form ({selectedIds.length})
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  setTransferState({
                    ids: selectedIds,
                    label: `${selectedIds.length} selected hardware asset(s)`,
                    mode: "user_transfer",
                  })
                }
                className="h-7 text-xs bg-white hover:bg-emerald-50 text-dvla-green font-semibold gap-1"
              >
                <UserCheck className="h-3 w-3" /> Transfer to User
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  setTransferState({
                    ids: selectedIds,
                    label: `${selectedIds.length} selected hardware asset(s)`,
                    mode: "transfer",
                  })
                }
                className="h-7 text-xs bg-dvla-gold hover:bg-dvla-gold-hover text-slate-900 font-medium gap-1"
              >
                <ArrowRightLeft className="h-3 w-3" /> Transfer Station
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  setTransferState({
                    ids: selectedIds,
                    label: `${selectedIds.length} selected hardware asset(s)`,
                    mode: "return_to_store",
                  })
                }
                className="h-7 text-xs bg-white/15 hover:bg-white/25 text-white border-0 gap-1"
              >
                <RotateCcw className="h-3 w-3" /> Return to Store
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={batchLoading}
                onClick={() => handleBatchStatus("Active")}
                className="h-7 text-xs bg-white/15 hover:bg-white/25 text-white border-0"
              >
                Mark Active
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={batchLoading}
                onClick={() => handleBatchStatus("Faulty")}
                className="h-7 text-xs bg-amber-500/80 hover:bg-amber-500 text-white border-0"
              >
                Mark Faulty
              </Button>
              {canDelete && (
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={batchLoading}
                  onClick={handleBatchDelete}
                  className="h-7 text-xs gap-1"
                >
                  <Trash2 className="h-3 w-3" /> Delete Selected
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Inventory Table */}
        <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
          <div className={`overflow-x-auto transition-opacity ${loading && records.length > 0 ? "opacity-60" : ""}`}>
            <table className="w-full text-left border-collapse table-auto">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[10px] font-medium text-slate-600 uppercase tracking-wider">
                  {canManage && (
                    <th className="py-2.5 pl-3.5 pr-1.5 w-7">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={(e) =>
                          setSelectedIds(e.target.checked ? records.map((r) => r.id) : [])
                        }
                        className="rounded border-slate-300"
                      />
                    </th>
                  )}
                  <th className="py-2.5 px-2 whitespace-nowrap">
                    <button type="button" onClick={() => toggleSort("purchase_id")} className="inline-flex items-center gap-1 hover:text-[#181920]">
                      Item ID <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                  <th className="py-2.5 px-2 whitespace-nowrap">
                    <button type="button" onClick={() => toggleSort("station_name")} className="inline-flex items-center gap-1 hover:text-[#181920]">
                      Station <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                  <th className="py-2.5 px-2">
                    <button type="button" onClick={() => toggleSort("item_name")} className="inline-flex items-center gap-1 hover:text-[#181920]">
                      Item & Category <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                  <th className="py-2.5 px-2 whitespace-nowrap">
                    <button type="button" onClick={() => toggleSort("serial_number")} className="inline-flex items-center gap-1 hover:text-[#181920]">
                      Serial / Machine <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                  <th className="py-2.5 px-2 text-center whitespace-nowrap">
                    <button type="button" onClick={() => toggleSort("quantity_purchased")} className="inline-flex items-center gap-1 hover:text-[#181920]">
                      Qty <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                  <th className="py-2.5 px-2 whitespace-nowrap hidden xl:table-cell">
                    <button type="button" onClick={() => toggleSort("purchase_date")} className="inline-flex items-center gap-1 hover:text-[#181920]">
                      Supplier / Date <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                  <th className="py-2.5 px-2 whitespace-nowrap hidden 2xl:table-cell">Received / Assigned</th>
                  <th className="py-2.5 px-2 whitespace-nowrap">
                    <button type="button" onClick={() => toggleSort("status")} className="inline-flex items-center gap-1 hover:text-[#181920]">
                      Status <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                  <th className="py-2.5 pl-2 pr-3.5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading && records.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="text-center py-12 text-slate-400">
                      <Loader2 className="h-5 w-5 animate-spin mx-auto text-dvla-green mb-1" />
                      Loading hardware records...
                    </td>
                  </tr>
                ) : records.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="text-center py-12 text-slate-400">
                      No hardware items match your current filters.
                    </td>
                  </tr>
                ) : (
                  records.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => setDrawerRecord(r)}
                      className="hover:bg-[#F8F9FC] transition-colors cursor-pointer"
                    >
                      {canManage && (
                        <td className="py-2.5 pl-3.5 pr-1.5" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(r.id)}
                            onChange={() =>
                              setSelectedIds((prev) =>
                                prev.includes(r.id) ? prev.filter((id) => id !== r.id) : [...prev, r.id]
                              )
                            }
                            className="rounded border-slate-300"
                          />
                        </td>
                      )}
                      <td className="py-2.5 px-2 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {r.purchase_id || `#${r.id}`}
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap max-w-[160px]" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => setSelectedStation(r.station_name)}
                          className="inline-flex items-center gap-1 font-semibold text-[#181920] hover:underline max-w-full"
                          title={r.station_name}
                        >
                          <MapPin className="h-3 w-3 text-dvla-gold shrink-0" />
                          <span className="truncate text-dvla-green">{r.station_name}</span>
                        </button>
                        {r.department && (
                          <button
                            type="button"
                            onClick={() => setSelectedDepartment(r.department || "all")}
                            className="block text-[10px] text-slate-500 hover:text-dvla-green hover:underline truncate max-w-full mt-0.5 pl-4"
                            title={`Filter by department: ${r.department}`}
                          >
                            {r.department}
                          </button>
                        )}
                      </td>
                      <td className="py-2.5 px-2 max-w-[230px]">
                        <div className="font-semibold text-[#181920] truncate" title={r.item_name}>
                          {r.item_name}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate" title={r.specification || r.category}>
                          {r.category}{r.specification ? ` • ${r.specification}` : ""}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap max-w-[165px]">
                        <div className="font-mono text-[11px] font-medium text-slate-700 truncate" title={r.serial_number || ""}>
                          {r.serial_number || "—"}
                        </div>
                        {r.machine_name && (
                          <div className="font-mono text-[10px] text-slate-400 truncate" title={r.machine_name}>
                            {r.machine_name}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-center whitespace-nowrap" title="Purchased / Distributed / Remaining">
                        <span className="font-semibold text-[#181920]">{r.quantity_purchased}</span>
                        <span className="text-slate-300 mx-0.5">/</span>
                        <span className="text-emerald-700 font-medium">{r.quantity_distributed}</span>
                        <span className="text-slate-300 mx-0.5">/</span>
                        <span className="text-blue-700 font-medium">{r.quantity_remaining}</span>
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap max-w-[140px] hidden xl:table-cell">
                        <div className="text-slate-700 truncate" title={r.supplier_name || ""}>{r.supplier_name || "—"}</div>
                        <div className="text-[10px] text-slate-400">{r.purchase_date || "—"}</div>
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap max-w-[140px] hidden 2xl:table-cell">
                        <div className="text-slate-700 truncate">{r.received_by || "—"}</div>
                        {r.assigned_to && (
                          <div className="text-[10px] text-slate-400 truncate">{r.assigned_to}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <Badge variant="outline" className={`text-[10px] rounded-full font-medium px-2 ${statusBadge(r.status)}`}>
                          {r.status}
                        </Badge>
                      </td>
                      <td className="py-2.5 pl-2 pr-3.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setDrawerRecord(r)}
                            className="h-7 w-7 p-0 rounded-full border-slate-200"
                            title="Inspect History & Tag"
                          >
                            <Eye className="h-3.5 w-3.5 text-slate-600" />
                          </Button>
                          {canManage && (
                            <HardwareModal record={r} onSuccess={loadData}>
                              <Button variant="outline" size="sm" className="h-7 w-7 p-0 rounded-full border-slate-200" title="Edit">
                                <Edit3 className="h-3.5 w-3.5 text-slate-600" />
                              </Button>
                            </HardwareModal>
                          )}
                          {canDelete && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setDeleteTarget(r)}
                              className="h-7 w-7 p-0 rounded-full border-slate-200 hover:bg-red-50 hover:border-red-200"
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-500" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="px-4 py-3 bg-white border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-slate-500">Rows:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="h-8 rounded-md border border-slate-200 bg-slate-50/70 px-2 text-xs font-medium text-slate-700"
                >
                  {[25, 50, 100, 200].map((size) => (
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
                <span className="font-medium text-slate-800">{summary.total_records.toLocaleString()}</span>
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1 || loading}
                className="h-8 px-2.5 text-xs border-slate-200 gap-1"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </Button>
              <span className="px-2 text-xs">
                Page {currentPage} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages || loading}
                className="h-8 px-2.5 text-xs border-slate-200 gap-1"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Asset Detail Slide-Over */}
      <AssetDetailDrawer
        record={drawerRecord}
        onClose={() => setDrawerRecord(null)}
        canManage={canManage}
        onTransfer={(rec, mode) =>
          setTransferState({
            ids: [rec.id],
            label: `${rec.item_name}${rec.serial_number ? ` (S/N: ${rec.serial_number})` : ""}`,
            mode,
            currentCustodian: rec.assigned_to || rec.received_by,
            currentStation: rec.station_name,
            currentMachineName: rec.machine_name,
          })
        }
        onUpdated={loadData}
      />

      {/* User / Station Transfer / Return to Store Modal */}
      {transferState && (
        <TransferModal
          open={Boolean(transferState)}
          onOpenChange={(o) => !o && setTransferState(null)}
          itemIds={transferState.ids}
          summaryLabel={transferState.label}
          initialMode={transferState.mode}
          currentCustodian={transferState.currentCustodian}
          currentStation={transferState.currentStation}
          currentMachineName={transferState.currentMachineName}
          assets={records
            .filter((r) => transferState.ids.includes(r.id))
            .map((r) => ({
              id: r.id,
              item_name: r.item_name,
              category: r.category,
              machine_name: r.machine_name,
              serial_number: r.serial_number,
              specification: r.specification,
              station_name: r.station_name,
              comments: r.comments,
            }))}
          onSuccess={(r) => {
            if (r) setReceipt(r);
            setSelectedIds([]);
            loadData();
          }}
        />
      )}

      {/* Printable Waybill / Handover Receipt */}
      <HandoverReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />

      {/* Delete Confirmation */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-slate-900">Delete Hardware Record</DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Permanently remove <strong>{deleteTarget?.item_name}</strong>
              {deleteTarget?.serial_number ? ` (S/N: ${deleteTarget.serial_number})` : ""} from{" "}
              <strong>{deleteTarget?.station_name}</strong>?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDeleteTarget(null)} className="text-xs">
              Cancel
            </Button>
            <Button variant="destructive" size="sm" disabled={deleting} onClick={confirmDelete} className="text-xs gap-1.5">
              {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}

export default function InventoryPage() {
  return (
    <Suspense
      fallback={
        <DashboardLayout>
          <div className="py-16 text-center text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin mx-auto text-dvla-green" />
          </div>
        </DashboardLayout>
      }
    >
      <InventoryContent />
    </Suspense>
  );
}
