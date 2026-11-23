"use client";

import { DashboardLayout } from "@/components/DashboardLayout";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Loader2,
  ShieldCheck,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  X,
} from "lucide-react";
import { Fragment, useEffect, useState, useCallback } from "react";
import { useDebouncedValue } from "@/lib/useUserRole";

interface AuditEntry {
  id: number;
  user_name: string | null;
  action: string;
  table_name: string | null;
  record_id: number | null;
  old_values: string | null;
  new_values: string | null;
  ip_address: string | null;
  created_at: string;
}

function safeParseJson(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function actionBadgeClass(action: string) {
  if (action.includes("DELETE")) return "bg-red-50 text-red-700 border-red-200";
  if (action.includes("CREATE") || action.includes("STOCK_IN")) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (action.includes("DISTRIBUTE") || action.includes("TRANSFER") || action.includes("RETURN"))
    return "bg-blue-50 text-blue-700 border-blue-200";
  if (action.includes("UPDATE") || action.includes("STATUS")) return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-slate-50 text-slate-700 border-slate-200";
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [actions, setActions] = useState<string[]>([]);
  const [users, setUsers] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 250);
  const [selectedAction, setSelectedAction] = useState("all");
  const [selectedUser, setSelectedUser] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const limit = 40;

  const [expandedId, setExpandedId] = useState<number | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
      if (selectedAction !== "all") params.set("action", selectedAction);
      if (selectedUser !== "all") params.set("user", selectedUser);
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);
      params.set("page", String(page));
      params.set("limit", String(limit));

      const res = await fetch(`/api/audit-logs?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setLogs(d.data || []);
        setTotal(d.total || 0);
        if (d.actions) setActions(d.actions);
        if (d.users) setUsers(d.users);
      }
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, selectedAction, selectedUser, dateFrom, dateTo, page]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, selectedAction, selectedUser, dateFrom, dateTo]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const hasFilters =
    search !== "" || selectedAction !== "all" || selectedUser !== "all" || dateFrom !== "" || dateTo !== "";

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <p className="text-sm text-slate-500">
          Searchable, filterable trail of all hardware changes. Click any entry to inspect before-and-after field changes.
        </p>

        {/* Filter Bar */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="relative lg:col-span-2">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search user, action, serial, station, details..."
                className="pl-9 h-9 text-xs"
              />
            </div>

            <select
              value={selectedAction}
              onChange={(e) => setSelectedAction(e.target.value)}
              className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-700"
            >
              <option value="all">All Actions</option>
              {actions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>

            <select
              value={selectedUser}
              onChange={(e) => setSelectedUser(e.target.value)}
              className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-700"
            >
              <option value="all">All Users</option>
              {users.map((u) => (
                <option key={u} value={u}>
                  {u}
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
                  setSearch("");
                  setSelectedAction("all");
                  setSelectedUser("all");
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

        <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
          <div className={`overflow-x-auto transition-opacity ${loading && logs.length > 0 ? "opacity-60" : ""}`}>
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/70">
                  <TableHead className="w-8 py-3 px-3" />
                  <TableHead className="text-xs font-medium text-slate-600 py-3 px-4">Timestamp</TableHead>
                  <TableHead className="text-xs font-medium text-slate-600 py-3 px-4">User</TableHead>
                  <TableHead className="text-xs font-medium text-slate-600 py-3 px-4">Action</TableHead>
                  <TableHead className="text-xs font-medium text-slate-600 py-3 px-4">Target</TableHead>
                  <TableHead className="text-xs font-medium text-slate-600 py-3 px-4">Summary</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && logs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-10 text-slate-400">
                      <Loader2 className="h-5 w-5 animate-spin mx-auto text-dvla-green mb-1" />
                      Loading audit trail...
                    </TableCell>
                  </TableRow>
                ) : logs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-10 text-slate-400 text-xs">
                      No audit events match your current filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  logs.map((log) => {
                    const isExpanded = expandedId === log.id;
                    const oldObj = safeParseJson(log.old_values);
                    const newObj = safeParseJson(log.new_values);
                    const allKeys = Array.from(
                      new Set([...Object.keys(oldObj || {}), ...Object.keys(newObj || {})])
                    ).filter((k) => k !== "updated_at" && k !== "updated_by");

                    return (
                      <Fragment key={log.id}>
                        <TableRow
                          onClick={() => setExpandedId(isExpanded ? null : log.id)}
                          className="hover:bg-slate-50/70 border-b border-slate-100 cursor-pointer"
                        >
                          <TableCell className="py-3 px-3 text-slate-400">
                            {isExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </TableCell>
                          <TableCell className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap font-mono">
                            {log.created_at}
                          </TableCell>
                          <TableCell className="py-3 px-4 text-xs font-medium text-slate-800 whitespace-nowrap">
                            {log.user_name || "System"}
                          </TableCell>
                          <TableCell className="py-3 px-4 text-xs whitespace-nowrap">
                            <Badge variant="outline" className={`text-[10px] ${actionBadgeClass(log.action)}`}>
                              {log.action}
                            </Badge>
                          </TableCell>
                          <TableCell className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                            {log.table_name ? `${log.table_name}${log.record_id ? ` #${log.record_id}` : ""}` : "—"}
                          </TableCell>
                          <TableCell className="py-3 px-4 text-xs text-slate-500 max-w-md truncate">
                            {log.new_values || log.old_values || "—"}
                          </TableCell>
                        </TableRow>

                        {isExpanded && (
                          <TableRow className="bg-slate-50/70 border-b border-slate-200">
                            <TableCell colSpan={6} className="p-4">
                              <div className="text-[11px] font-semibold text-slate-700 mb-2 flex items-center justify-between">
                                <span>Field-Level Change Details</span>
                                {log.ip_address && (
                                  <span className="font-mono text-slate-400">IP: {log.ip_address}</span>
                                )}
                              </div>
                              {allKeys.length === 0 ? (
                                <div className="text-xs text-slate-500 font-mono">
                                  {log.new_values || log.old_values || "No structured payload recorded."}
                                </div>
                              ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {allKeys.map((key) => {
                                    const before = oldObj ? oldObj[key] : undefined;
                                    const after = newObj ? newObj[key] : undefined;
                                    const changed =
                                      oldObj && newObj && JSON.stringify(before) !== JSON.stringify(after);
                                    if (oldObj && newObj && !changed) return null;
                                    return (
                                      <div
                                        key={key}
                                        className="bg-white border border-slate-200/80 rounded-lg px-3 py-2 text-xs"
                                      >
                                        <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                                          {key.replace(/_/g, " ")}
                                        </div>
                                        <div className="mt-1 font-mono text-[11px] break-all">
                                          {oldObj && before !== undefined && (
                                            <span className="text-red-600 line-through mr-2">
                                              {typeof before === "object" ? JSON.stringify(before) : String(before ?? "—")}
                                            </span>
                                          )}
                                          {newObj && after !== undefined && (
                                            <span className="text-emerald-700 font-medium">
                                              {typeof after === "object" ? JSON.stringify(after) : String(after ?? "—")}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          <div className="px-4 py-3 bg-white border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span>{total.toLocaleString()} total audit event(s)</span>
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1 || loading}
                className="h-8 px-2.5 text-xs border-slate-200 gap-1"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </Button>
              <span className="px-2">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || loading}
                className="h-8 px-2.5 text-xs border-slate-200 gap-1"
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
