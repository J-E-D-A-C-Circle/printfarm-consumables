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
  Boxes,
  PackagePlus,
  Search,
  RefreshCw,
  Loader2,
  Send,
  Edit3,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Barcode,
  Layers,
  X,
  Download,
  AlertTriangle,
  ArrowUpDown,
  FileSpreadsheet,
  FileText,
  Eye,
} from "lucide-react";
import { BulkStockModal } from "@/components/BulkStockModal";
import { DistributeModal } from "@/components/DistributeModal";
import { HardwareModal, HardwareRecord } from "@/components/HardwareModal";
import { ExcelImportModal } from "@/components/ExcelImportModal";
import { HandoverReceiptData, HandoverReceiptModal } from "@/components/HandoverReceiptModal";
import { AssetDetailDrawer } from "@/components/AssetDetailDrawer";
import { useDebouncedValue, useUserRole } from "@/lib/useUserRole";
import { useState, useEffect, useCallback } from "react";
import * as XLSX from "xlsx-js-style";

interface StockBalance {
  category: string;
  record_count: number;
  available_units: number;
  serialized_units: number;
}

interface StockSummary {
  total_records: number;
  total_available_units: number;
  serialized_count: number;
  categories_in_stock: number;
}

export default function UnusedStocksPage() {
  const { canManage, canDelete } = useUserRole();

  const [records, setRecords] = useState<HardwareRecord[]>([]);
  const [balances, setBalances] = useState<StockBalance[]>([]);
  const [suppliers, setSuppliers] = useState<string[]>([]);
  const [lowStockThreshold, setLowStockThreshold] = useState(5);
  const [summary, setSummary] = useState<StockSummary>({
    total_records: 0,
    total_available_units: 0,
    serialized_count: 0,
    categories_in_stock: 0,
  });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearch = useDebouncedValue(searchTerm, 250);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedSupplier, setSelectedSupplier] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState("id");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [distributeOpen, setDistributeOpen] = useState(false);
  const [distributeIds, setDistributeIds] = useState<number[]>([]);
  const [distributeLabel, setDistributeLabel] = useState("");
  const [distributeMaxQty, setDistributeMaxQty] = useState(1);
  const [distributeUnit, setDistributeUnit] = useState("pcs");

  const [receipt, setReceipt] = useState<HandoverReceiptData | null>(null);
  const [drawerRecord, setDrawerRecord] = useState<HardwareRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HardwareRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const buildQueryString = useCallback(
    (includePagination = true) => {
      const params = new URLSearchParams();
      if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
      if (selectedCategory !== "all") params.set("category", selectedCategory);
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
    [debouncedSearch, selectedCategory, selectedSupplier, dateFrom, dateTo, sortBy, sortDir, currentPage, pageSize]
  );

  const loadStocks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/stocks?${buildQueryString(true)}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setRecords(d.data || []);
        setBalances(d.balances || []);
        setSuppliers(d.suppliers || []);
        if (typeof d.low_stock_threshold === "number") setLowStockThreshold(d.low_stock_threshold);
        if (d.summary) setSummary(d.summary);
      }
    } catch (err) {
      console.error("Failed to load unused stocks:", err);
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, selectedCategory, selectedSupplier, dateFrom, dateTo]);

  useEffect(() => {
    loadStocks();
  }, [loadStocks]);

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

  const openDistributeSingle = (rec: HardwareRecord) => {
    const avail = rec.quantity_remaining > 0 ? rec.quantity_remaining : rec.quantity_purchased;
    setDistributeIds([rec.id]);
    setDistributeLabel(
      `${rec.item_name}${rec.serial_number ? ` (S/N: ${rec.serial_number})` : ""}`
    );
    setDistributeMaxQty(avail);
    setDistributeUnit(rec.unit || "pcs");
    setDistributeOpen(true);
  };

  const openDistributeSelected = () => {
    if (selectedIds.length === 0) return;
    setDistributeIds(selectedIds);
    setDistributeLabel(`${selectedIds.length} selected stock device(s)`);
    setDistributeMaxQty(1);
    setDistributeUnit("pcs");
    setDistributeOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/hardware?id=${deleteTarget.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete stock item.");
      gooeyToast.success("Stock Item Removed", { description: `${deleteTarget.item_name} deleted.` });
      setDeleteTarget(null);
      await loadStocks();
    } catch (err) {
      gooeyToast.error("Delete Failed", {
        description: err instanceof Error ? err.message : "Could not delete item.",
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleBatchDelete = async () => {
    if (selectedIds.length === 0) return;
    try {
      const res = await fetch("/api/hardware/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", ids: selectedIds }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Batch delete failed.");
      gooeyToast.success("Selected Stock Deleted", {
        description: `Deleted ${data.affected ?? selectedIds.length} item(s).`,
      });
      setSelectedIds([]);
      await loadStocks();
    } catch (err) {
      gooeyToast.error("Batch Delete Failed", {
        description: err instanceof Error ? err.message : "Failed to delete selected items.",
      });
    }
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const res = await fetch(`/api/stocks?${buildQueryString(false)}`, { cache: "no-store" });
      const d = await res.json();
      const allRows: HardwareRecord[] = d.data || [];

      const sheetData = allRows.map((r) => ({
        "Item ID": r.purchase_id || "",
        Category: r.category,
        "Item Name": r.item_name,
        Specification: r.specification || "",
        "Serial Number": r.serial_number || "",
        "Machine Name": r.machine_name || "",
        "Available Qty": r.quantity_remaining > 0 ? r.quantity_remaining : r.quantity_purchased,
        Unit: r.unit,
        Supplier: r.supplier_name || "",
        "Date Received": r.purchase_date || "",
        "Received By": r.received_by || "",
        Location: r.station_name,
        Status: r.status,
        Comments: r.comments || "",
      }));
      const ws = XLSX.utils.json_to_sheet(sheetData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Unused Stocks");
      XLSX.writeFile(wb, `DVLA_Unused_Hardware_Stocks_${new Date().toISOString().slice(0, 10)}.xlsx`);
      gooeyToast.success("Excel Exported", { description: `Exported all ${allRows.length} matching unused stock rows.` });
    } catch {
      gooeyToast.error("Export Failed", { description: "Could not export unused stocks." });
    } finally {
      setExporting(false);
    }
  };

  const hasFilters =
    searchTerm !== "" || selectedCategory !== "all" || selectedSupplier !== "all" || dateFrom !== "" || dateTo !== "";

  const allSelected = records.length > 0 && records.every((r) => selectedIds.includes(r.id));
  const totalPages = Math.max(1, Math.ceil((summary.total_records || 0) / pageSize));
  const startRow = summary.total_records === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endRow = Math.min(currentPage * pageSize, summary.total_records || 0);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Page Subtitle & Actions */}
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
          <p className="text-sm text-slate-500">
            Undistributed hardware in Central Store. Low-stock alerts trigger at ≤ {lowStockThreshold} units.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={loadStocks} className="h-9 text-xs border-slate-200 gap-1.5">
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
              Export All
            </Button>
            {canManage && (
              <>
                <ExcelImportModal onSuccess={loadStocks}>
                  <Button variant="outline" size="sm" className="h-9 text-xs border-slate-200 gap-1.5">
                    <FileSpreadsheet className="h-3.5 w-3.5 text-dvla-green" />
                    Import Excel
                  </Button>
                </ExcelImportModal>
                <BulkStockModal onSuccess={loadStocks}>
                  <Button size="sm" className="h-9 gap-1.5 bg-dvla-green hover:bg-dvla-green-light text-white text-xs font-medium">
                    <PackagePlus className="h-4 w-4 text-dvla-gold" />
                    Bulk Add Unused Stock
                  </Button>
                </BulkStockModal>
              </>
            )}
          </div>
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="border-slate-200/80 bg-white shadow-none py-0">
            <CardContent className="p-4">
              <div className="flex items-center justify-between text-slate-500 text-xs mb-1.5">
                <span>Available Units in Store</span>
                <Boxes className="h-4 w-4 text-dvla-green" />
              </div>
              <div className="text-2xl font-semibold text-slate-900">
                {summary.total_available_units.toLocaleString()}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">Ready for station distribution</p>
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 bg-white shadow-none py-0">
            <CardContent className="p-4">
              <div className="flex items-center justify-between text-slate-500 text-xs mb-1.5">
                <span>Individual Stock Records</span>
                <Layers className="h-4 w-4 text-blue-600" />
              </div>
              <div className="text-2xl font-semibold text-blue-700">
                {summary.total_records.toLocaleString()}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">Separated device rows</p>
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 bg-white shadow-none py-0">
            <CardContent className="p-4">
              <div className="flex items-center justify-between text-slate-500 text-xs mb-1.5">
                <span>Serialized Devices</span>
                <Barcode className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-semibold text-emerald-700">
                {summary.serialized_count.toLocaleString()}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">With unique serial numbers</p>
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 bg-white shadow-none py-0">
            <CardContent className="p-4">
              <div className="flex items-center justify-between text-slate-500 text-xs mb-1.5">
                <span>Categories in Stock</span>
                <PackagePlus className="h-4 w-4 text-amber-500" />
              </div>
              <div className="text-2xl font-semibold text-slate-900">
                {summary.categories_in_stock}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">Hardware categories available</p>
            </CardContent>
          </Card>
        </div>

        {/* Category Stock Balance Cards with Low-Stock Indicators */}
        {balances.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {balances.map((b) => {
              const active = selectedCategory === b.category;
              const isLow = Number(b.available_units || 0) <= lowStockThreshold;
              return (
                <button
                  key={b.category}
                  type="button"
                  onClick={() => setSelectedCategory(active ? "all" : b.category)}
                  className={`text-left p-3.5 rounded-xl border transition-all ${
                    active
                      ? "bg-dvla-green text-white border-dvla-green shadow-xs"
                      : isLow
                      ? "bg-amber-50/70 border-amber-300 hover:border-amber-400 text-slate-800"
                      : "bg-white border-slate-200/80 hover:border-dvla-green text-slate-800"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-medium truncate">{b.category}</span>
                    {isLow && !active && (
                      <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-900 shrink-0">
                        <AlertTriangle className="h-2.5 w-2.5" /> Low
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline justify-between mt-2">
                    <span
                      className={`text-lg font-semibold ${
                        active ? "text-dvla-gold" : isLow ? "text-amber-800" : "text-dvla-green"
                      }`}
                    >
                      {b.available_units}
                    </span>
                    <span className={`text-[10px] ${active ? "text-white/80" : "text-slate-400"}`}>
                      {b.record_count} row{b.record_count === 1 ? "" : "s"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Filter Toolbar */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="relative lg:col-span-2">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search serial number, item name, item ID, supplier..."
                className="pl-9 h-9 text-xs"
              />
            </div>

            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-700"
            >
              <option value="all">All Categories</option>
              {balances.map((b) => (
                <option key={b.category} value={b.category}>
                  {b.category} ({b.available_units})
                </option>
              ))}
            </select>

            <select
              value={selectedSupplier}
              onChange={(e) => setSelectedSupplier(e.target.value)}
              className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-700"
            >
              <option value="all">All Suppliers</option>
              {suppliers.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-9 text-xs"
                title="From Date"
              />
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-9 text-xs"
                title="To Date"
              />
            </div>
          </div>

          {hasFilters && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  setSelectedCategory("all");
                  setSelectedSupplier("all");
                  setDateFrom("");
                  setDateTo("");
                }}
                className="text-xs text-red-600 hover:underline flex items-center gap-1"
              >
                <X className="h-3.5 w-3.5" /> Clear Filters
              </button>
            </div>
          )}
        </div>

        {/* Multi-Select Bulk Action Bar */}
        {canManage && selectedIds.length > 0 && (
          <div className="bg-dvla-green text-white rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-medium">{selectedIds.length} unused device(s) selected</span>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                onClick={() => {
                  const selectedRows = records.filter((r) => selectedIds.includes(r.id));
                  if (selectedRows.length === 0) return;
                  setReceipt({
                    ref_number: `DVLA-DEP-${Date.now().toString().slice(-6)}`,
                    type: "Hardware Deployment Form",
                    date: new Date().toISOString(),
                    issued_by: "",
                    destination_station: "",
                    received_by: "",
                    assigned_to: "",
                    notes: "",
                    items: selectedRows.map((r) => ({
                      id: r.id,
                      item_name: r.item_name,
                      specification: r.specification,
                      serial_number: r.serial_number,
                      machine_name: r.machine_name,
                      category: r.category,
                      quantity: r.quantity_remaining || r.quantity_purchased || 1,
                    })),
                  });
                }}
                className="h-7 text-xs bg-white hover:bg-slate-100 text-slate-900 font-semibold gap-1.5"
              >
                <FileText className="h-3 w-3 text-dvla-green" /> Deployment Form ({selectedIds.length})
              </Button>
              <Button
                size="sm"
                onClick={openDistributeSelected}
                className="h-7 text-xs bg-dvla-gold hover:bg-dvla-gold-hover text-slate-900 font-medium gap-1.5"
              >
                <Send className="h-3 w-3" /> Distribute Selected to Station
              </Button>
              {canDelete && (
                <Button size="sm" variant="destructive" onClick={handleBatchDelete} className="h-7 text-xs gap-1">
                  <Trash2 className="h-3 w-3" /> Delete Selected
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Unused Stock Table */}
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
                    <button type="button" onClick={() => toggleSort("quantity_remaining")} className="inline-flex items-center gap-1 hover:text-[#181920]">
                      Available <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                  <th className="py-2.5 px-2 whitespace-nowrap hidden xl:table-cell">
                    <button type="button" onClick={() => toggleSort("purchase_date")} className="inline-flex items-center gap-1 hover:text-[#181920]">
                      Supplier / Date <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                  <th className="py-2.5 px-2 whitespace-nowrap hidden lg:table-cell">Location</th>
                  <th className="py-2.5 pl-2 pr-3.5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading && records.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-12 text-slate-400">
                      <Loader2 className="h-5 w-5 animate-spin mx-auto text-dvla-green mb-1" />
                      Loading unused hardware stock...
                    </td>
                  </tr>
                ) : records.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-14 text-slate-400">
                      <Boxes className="h-8 w-8 mx-auto text-slate-300 mb-2" />
                      <div>No unused hardware stock found.</div>
                      <div className="text-[11px] mt-1">
                        Click <strong>Bulk Add Unused Stock</strong> or <strong>Import Excel</strong> above to stock in devices.
                      </div>
                    </td>
                  </tr>
                ) : (
                  records.map((r) => {
                    const avail = r.quantity_remaining > 0 ? r.quantity_remaining : r.quantity_purchased;
                    return (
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
                        <td className="py-2.5 px-2 max-w-[240px]">
                          <div className="font-semibold text-[#181920] truncate" title={r.item_name}>
                            {r.item_name}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate" title={r.specification || r.category}>
                            {r.category}{r.specification ? ` • ${r.specification}` : ""}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap max-w-[170px]">
                          <div className="font-mono text-[11px] font-medium text-slate-800 truncate" title={r.serial_number || ""}>
                            {r.serial_number || <span className="text-slate-400 font-sans font-normal">Unassigned</span>}
                          </div>
                          {r.machine_name && (
                            <div className="font-mono text-[10px] text-slate-400 truncate" title={r.machine_name}>
                              {r.machine_name}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-center whitespace-nowrap">
                          <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 text-[11px] font-semibold">
                            {avail} {r.unit}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap max-w-[145px] hidden xl:table-cell">
                          <div className="text-slate-700 truncate" title={r.supplier_name || ""}>{r.supplier_name || "—"}</div>
                          <div className="text-[10px] text-slate-400">{r.purchase_date || "—"}</div>
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap hidden lg:table-cell">
                          <Badge variant="outline" className="bg-slate-100 text-slate-700 border-transparent rounded-full text-[10px]">
                            {r.station_name}
                          </Badge>
                        </td>
                        <td className="py-2.5 pl-2 pr-3.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1">
                            {canManage && (
                              <Button
                                size="sm"
                                onClick={() => openDistributeSingle(r)}
                                className="h-7 px-2.5 text-[11px] bg-dvla-green hover:bg-dvla-green-light text-white gap-1"
                              >
                                <Send className="h-3 w-3 text-dvla-gold" /> Distribute
                              </Button>
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setDrawerRecord(r)}
                              className="h-7 w-7 p-0 rounded-full border-slate-200"
                              title="Inspect & Print Tag"
                            >
                              <Eye className="h-3.5 w-3.5 text-slate-600" />
                            </Button>
                            {canManage && (
                              <HardwareModal record={r} onSuccess={loadStocks}>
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
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="px-4 py-3 bg-white border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex items-center gap-3">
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
                  {[25, 50, 100, 200].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-slate-400">|</span>
              <span>
                Showing <span className="font-medium text-slate-800">{startRow}</span>–
                <span className="font-medium text-slate-800">{endRow}</span> of{" "}
                <span className="font-medium text-slate-800">{summary.total_records}</span>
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

      {/* Distribute Modal with Partial Qty + Handover Receipt */}
      <DistributeModal
        open={distributeOpen}
        onOpenChange={setDistributeOpen}
        itemIds={distributeIds}
        summaryLabel={distributeLabel}
        maxQuantity={distributeMaxQty}
        unit={distributeUnit}
        onSuccess={(r) => {
          if (r) setReceipt(r);
          loadStocks();
        }}
      />

      <HandoverReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />

      <AssetDetailDrawer
        record={drawerRecord}
        onClose={() => setDrawerRecord(null)}
        canManage={canManage}
        onUpdated={loadStocks}
      />

      {/* Delete Confirmation */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-slate-900">Delete Unused Stock Item</DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Remove <strong>{deleteTarget?.item_name}</strong>
              {deleteTarget?.serial_number ? ` (S/N: ${deleteTarget.serial_number})` : ""} from Unused Stocks?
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
