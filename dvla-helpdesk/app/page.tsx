"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  Ticket,
  AlertTriangle,
  Clock,
  CheckCircle2,
  ArrowRight,
  RefreshCw,
  Star,
  Bell,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { NewTicketModal } from "@/components/tickets/NewTicketModal";
import { TicketDetailDrawer, type TicketRecord } from "@/components/tickets/TicketDetailDrawer";

interface DashboardData {
  kpis: {
    total: number;
    open: number;
    inProgress: number;
    resolved: number;
    slaBreached: number;
    criticalOpen: number;
    avgRating: number | null;
    ratedCount: number;
  };
  byCategory: Array<{ name: string; count: number }>;
  byStation: Array<{ name: string; count: number }>;
  recentTickets: TicketRecord[];
}

const PRIORITY_STYLE: Record<string, string> = {
  Critical: "bg-red-50 text-red-700 border-red-200",
  High: "bg-orange-50 text-orange-700 border-orange-200",
  Medium: "bg-amber-50 text-amber-700 border-amber-200",
  Low: "bg-slate-100 text-slate-600 border-slate-200",
};

const STATUS_STYLE: Record<string, string> = {
  Open: "bg-blue-50 text-blue-700 border-blue-200",
  "In Progress": "bg-amber-50 text-amber-700 border-amber-200",
  "Pending User": "bg-purple-50 text-purple-700 border-purple-200",
  Resolved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Closed: "bg-slate-100 text-slate-600 border-slate-200",
};

export default function HelpdeskDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [newBadge, setNewBadge] = useState(0);
  const lastTotalRef = useRef<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.ok) {
        const next: DashboardData = await res.json();
        if (lastTotalRef.current !== null && next.kpis.total > lastTotalRef.current) {
          setNewBadge((b) => b + (next.kpis.total - (lastTotalRef.current || 0)));
        }
        lastTotalRef.current = next.kpis.total;
        setData(next);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const iv = setInterval(load, 15000);
    return () => clearInterval(iv);
  }, [load]);

  return (
    <AppShell
      title="IT Helpdesk Workbench"
      subtitle="Live support queue · auto-syncing every 15s"
      onNewTicket={() => setShowNew(true)}
    >
      {/* Escalation / New Ticket Alert Banner */}
      {((data?.kpis.criticalOpen || 0) > 0 || (data?.kpis.slaBreached || 0) > 0 || newBadge > 0) && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>
              {data?.kpis.criticalOpen ? `${data.kpis.criticalOpen} Critical open · ` : ""}
              {data?.kpis.slaBreached ? `${data.kpis.slaBreached} SLA Breached · ` : ""}
              {newBadge > 0 ? `${newBadge} new ticket(s) just arrived` : "Immediate IT attention recommended"}
            </span>
          </div>
          <Link
            href="/tickets"
            onClick={() => setNewBadge(0)}
            className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold"
          >
            Open Kanban Board →
          </Link>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Open</span>
            <Ticket className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1.5">{data?.kpis.open ?? "—"}</div>
          <div className="text-[11px] text-slate-400">Waiting in queue</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>In Progress</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1.5">{data?.kpis.inProgress ?? "—"}</div>
          <div className="text-[11px] text-slate-400">Being resolved</div>
        </div>

        <div className="bg-white rounded-2xl border border-red-200/80 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-red-600">
            <span>SLA Breached</span>
            <AlertTriangle className="w-4 h-4 text-red-600" />
          </div>
          <div className="text-2xl font-extrabold text-red-600 mt-1.5">{data?.kpis.slaBreached ?? "—"}</div>
          <div className="text-[11px] text-red-400">Overdue incidents</div>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200/80 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#004D2C]">
            <span>Resolved</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold text-[#004D2C] mt-1.5">{data?.kpis.resolved ?? "—"}</div>
          <div className="text-[11px] text-slate-400">Out of {data?.kpis.total ?? 0} total</div>
        </div>

        <div className="col-span-2 lg:col-span-1 bg-white rounded-2xl border border-amber-200/80 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-700">
            <span>Satisfaction</span>
            <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1.5">
            {data?.kpis.avgRating ? `${data.kpis.avgRating}/5` : "—"}
          </div>
          <div className="text-[11px] text-slate-400">
            {data?.kpis.ratedCount || 0} employee rating(s)
          </div>
        </div>
      </div>

      {/* Recent Tickets & Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">Most Recent Tickets</h2>
              {newBadge > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-[#004D2C] text-[10px] font-bold">
                  <Bell className="w-3 h-3" /> +{newBadge} new
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setNewBadge(0);
                  load();
                }}
                className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-800 cursor-pointer"
                title="Refresh"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              </button>
              <Link
                href="/tickets"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#004D2C] hover:underline"
              >
                Kanban Board <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="px-4 py-3">Ticket</th>
                  <th className="px-4 py-3">Station</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Technician</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.recentTickets || []).map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => setSelectedTicketId(t.id)}
                    className="hover:bg-emerald-50/40 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="font-mono text-[11px] font-bold text-[#004D2C]">
                        {t.ticket_number}
                      </div>
                      <div className="font-semibold text-slate-900 max-w-xs truncate">{t.title}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{t.station_name}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          PRIORITY_STYLE[t.priority] || PRIORITY_STYLE.Medium
                        }`}
                      >
                        {t.priority}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          STATUS_STYLE[t.status] || STATUS_STYLE.Open
                        }`}
                      >
                        {t.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {t.assigned_to_name || <span className="text-slate-400 italic">Unassigned</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900 mb-3">Issues by Category</h2>
            <div className="space-y-2.5">
              {(data?.byCategory || []).map((c) => {
                const pct = data?.kpis.total ? Math.round((c.count / data.kpis.total) * 100) : 0;
                return (
                  <div key={c.name}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-slate-700">{c.name}</span>
                      <span className="font-bold text-slate-900">{c.count}</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-[#004D2C] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <h2 className="text-sm font-bold text-slate-900 mb-3">Top Stations</h2>
            <div className="space-y-2">
              {(data?.byStation || []).slice(0, 5).map((s) => (
                <div key={s.name} className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 truncate pr-2">{s.name}</span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 font-bold text-slate-800">
                    {s.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <NewTicketModal open={showNew} onClose={() => setShowNew(false)} onCreated={load} />
      <TicketDetailDrawer
        ticketId={selectedTicketId}
        onClose={() => setSelectedTicketId(null)}
        onUpdated={load}
      />
    </AppShell>
  );
}
