"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PaginationBar } from "@/components/ui/PaginationBar";

interface AuditRow {
  id: number;
  user_name: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: string | null;
  created_at: string;
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  useEffect(() => {
    fetch("/api/audit-logs")
      .then((r) => (r.ok ? r.json() : { logs: [] }))
      .then((d) => setLogs(d.logs || []));
  }, []);

  const paged = useMemo(
    () => logs.slice((page - 1) * pageSize, page * pageSize),
    [logs, page, pageSize]
  );

  return (
    <AppShell title="Audit Trail" subtitle="Security and production activity history (newest first)">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-sm text-slate-900 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#004D2C]" />
          Recent Activity ({logs.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paged.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{l.created_at}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                    {l.user_name || "System"}
                  </td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                      {l.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {l.entity_type} {l.entity_id ? `#${l.entity_id}` : ""}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{l.details || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={page}
          totalPages={Math.max(1, Math.ceil(logs.length / pageSize))}
          totalItems={logs.length}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          pageSizeOptions={[15, 25, 50]}
          itemLabel="audit events"
        />
      </div>
    </AppShell>
  );
}
