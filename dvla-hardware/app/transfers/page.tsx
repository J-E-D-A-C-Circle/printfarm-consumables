"use client";

import { useCallback, useEffect, useState } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ArrowRightLeft,
  Search,
  Download,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCcw,
} from "lucide-react";

interface TransferRow {
  id: number;
  hardware_id: number;
  item_name: string | null;
  category: string | null;
  serial_number: string | null;
  current_machine_name: string | null;
  action: string;
  from_station: string | null;
  to_station: string | null;
  from_status: string | null;
  to_status: string | null;
  quantity: number;
  from_user: string | null;
  to_user: string | null;
  to_user_staff_id: string | null;
  to_user_department: string | null;
  to_user_contact: string | null;
  from_machine_name: string | null;
  to_machine_name: string | null;
  device_condition: string | null;
  accessories: string | null;
  notes: string | null;
  performed_by: string | null;
  created_at: string;
}

export default function TransfersRegisterPage() {
  const [rows, setRows] = useState<TransferRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const limit = 25;

  const loadTransfers = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (actionFilter !== "all") params.set("action", actionFilter);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    params.set("page", String(page));
    params.set("limit", String(limit));

    try {
      const res = await fetch(`/api/transfers?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setRows(d.data || []);
        setTotal(d.pagination?.total || 0);
        setTotalPages(d.pagination?.totalPages || 1);
      }
    } finally {
      setLoading(false);
    }
  }, [search, actionFilter, dateFrom, dateTo, page]);

  useEffect(() => {
    setPage(1);
  }, [search, actionFilter, dateFrom, dateTo]);

  useEffect(() => {
    loadTransfers();
  }, [loadTransfers]);

  const exportCsv = () => {
    const headers = [
      "Date",
      "Action",
      "Item Name",
      "Category",
      "Serial Number",
      "From User",
      "To User",
      "Staff ID",
      "Department",
      "Contact",
      "From Station",
      "To Station",
      "From Machine",
      "To Machine",
      "Condition",
      "Accessories",
      "Performed By",
      "Notes",
    ];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csvLines = [
      headers.join(","),
      ...rows.map((r) =>
        [
          r.created_at,
          r.action,
          r.item_name,
          r.category,
          r.serial_number,
          r.from_user,
          r.to_user,
          r.to_user_staff_id,
          r.to_user_department,
          r.to_user_contact,
          r.from_station,
          r.to_station,
          r.from_machine_name,
          r.to_machine_name,
          r.device_condition,
          r.accessories,
          r.performed_by,
          r.notes,
        ]
          .map(esc)
          .join(",")
      ),
    ];
    const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `DVLA_Hardware_Transfer_Trace_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <ArrowRightLeft className="h-5 w-5 text-dvla-green" />
              Global Transfer &amp; Trace Register
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Complete audit trace of all user-to-user handovers, station transfers, and returns to store.
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={exportCsv}
            disabled={rows.length === 0}
            className="h-9 text-xs border-slate-200 gap-1.5"
          >
            <Download className="h-3.5 w-3.5 text-dvla-green" />
            Export CSV
          </Button>
        </div>

        {/* Filter Bar */}
        <Card className="border-slate-200/80 bg-white shadow-none py-0">
          <CardContent className="p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="relative lg:col-span-2">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search user, Staff ID, item, serial, machine, station..."
                  className="pl-9 h-9 text-xs bg-white"
                />
              </div>
              <select
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-700"
              >
                <option value="all">All Movement Types</option>
                <option value="USER_TRANSFER">User-to-User Transfer</option>
                <option value="TRANSFER">Station Transfer</option>
                <option value="RETURN_TO_STORE">Return to Store</option>
              </select>
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-9 text-xs bg-white"
              />
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-9 text-xs bg-white"
              />
            </div>
            {(search || actionFilter !== "all" || dateFrom || dateTo) && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setActionFilter("all");
                    setDateFrom("");
                    setDateTo("");
                  }}
                  className="inline-flex items-center gap-1 text-xs text-rose-600 hover:underline cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" /> Reset Filters
                </button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Register Table */}
        <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Asset &amp; Machine</th>
                  <th className="px-4 py-3">User Trace (From → To)</th>
                  <th className="px-4 py-3">Station Path</th>
                  <th className="px-4 py-3">Condition &amp; Accessories</th>
                  <th className="px-4 py-3">Logged By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <Loader2 className="h-5 w-5 animate-spin mx-auto text-dvla-green mb-1" />
                      Loading transfer register...
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      No hardware transfer records match your filters.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70 align-top">
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {r.created_at}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Badge
                          variant="outline"
                          className={`text-[10px] font-semibold ${
                            r.action === "USER_TRANSFER"
                              ? "bg-emerald-50 text-dvla-green border-emerald-200"
                              : r.action === "RETURN_TO_STORE"
                              ? "bg-blue-50 text-blue-700 border-blue-200"
                              : "bg-amber-50 text-amber-800 border-amber-200"
                          }`}
                        >
                          {r.action.replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{r.item_name || `Asset #${r.hardware_id}`}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {r.serial_number ? `S/N: ${r.serial_number}` : r.category || "—"}
                        </div>
                        {r.from_machine_name && r.to_machine_name && r.from_machine_name !== r.to_machine_name ? (
                          <div className="text-[10px] font-mono text-indigo-700 mt-0.5">
                            {r.from_machine_name} → <strong>{r.to_machine_name}</strong>
                          </div>
                        ) : r.to_machine_name || r.current_machine_name ? (
                          <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                            {r.to_machine_name || r.current_machine_name}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-700">
                          <span className="text-slate-500">{r.from_user || "Unassigned"}</span>
                          <span className="mx-1.5 font-bold text-dvla-green">→</span>
                          <strong className="text-slate-900">{r.to_user || "—"}</strong>
                        </div>
                        {(r.to_user_staff_id || r.to_user_department || r.to_user_contact) && (
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            {[r.to_user_staff_id, r.to_user_department, r.to_user_contact]
                              .filter(Boolean)
                              .join(" • ")}
                          </div>
                        )}
                        {r.notes && <div className="text-[11px] text-amber-700 mt-0.5">“{r.notes}”</div>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                        {r.from_station || "—"} → <strong>{r.to_station || "—"}</strong>
                      </td>
                      <td className="px-4 py-3">
                        {r.device_condition && (
                          <span className="inline-block px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-semibold">
                            {r.device_condition}
                          </span>
                        )}
                        {r.accessories && (
                          <div className="text-[10px] text-slate-500 mt-0.5 max-w-[180px]">
                            {r.accessories}
                          </div>
                        )}
                        {!r.device_condition && !r.accessories && <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {r.performed_by || "System"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between text-xs text-slate-600">
            <span>
              Total: <strong>{total.toLocaleString()}</strong> movement record(s)
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-7 px-2 text-xs gap-1"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </Button>
              <span className="font-medium">
                Page {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-7 px-2 text-xs gap-1"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
