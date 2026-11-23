"use client";

import { useState, useEffect } from "react";
import { AppShell } from "@/components/layout/AppShell";

interface AuditRow {
  id: number;
  user_name: string | null;
  action: string;
  target_table: string | null;
  target_id: string | null;
  details: string | null;
  created_at: string;
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);

  useEffect(() => {
    fetch("/api/audit-logs", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setLogs(d?.logs || []))
      .catch(() => {});
  }, []);

  return (
    <AppShell title="Audit Logs" subtitle="Security and ticket activity trail (newest first)">
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{l.created_at?.slice(0, 19)}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">{l.user_name || "System"}</td>
                  <td className="px-4 py-3 font-mono text-[11px] font-bold text-[#004D2C]">{l.action}</td>
                  <td className="px-4 py-3 text-slate-600">{l.target_id || "—"}</td>
                  <td className="px-4 py-3 text-slate-500 max-w-md truncate">{l.details || "—"}</td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    No audit entries recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
