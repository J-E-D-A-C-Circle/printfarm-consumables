"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Search,
  AlertTriangle,
  LayoutGrid,
  List,
  Hand,
  Paperclip,
  RefreshCw,
  GripVertical,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { NewTicketModal } from "@/components/tickets/NewTicketModal";
import { TicketDetailDrawer, type TicketRecord } from "@/components/tickets/TicketDetailDrawer";
import { TICKET_CATEGORIES, TICKET_PRIORITIES, TICKET_STATUSES } from "@/lib/constants";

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

const KANBAN_COLS = ["Open", "In Progress", "Pending User", "Resolved"] as const;
type KanbanCol = (typeof KANBAN_COLS)[number];

const COL_HEADER_ACCENT: Record<KanbanCol, string> = {
  Open: "bg-blue-500",
  "In Progress": "bg-amber-500",
  "Pending User": "bg-purple-500",
  Resolved: "bg-emerald-600",
};

function getSlaStatus(t: TicketRecord): { label: string; color: string; pct: number } {
  if (t.status === "Resolved" || t.status === "Closed") {
    return { label: "Completed", color: "bg-emerald-500", pct: 100 };
  }
  const created = new Date(t.created_at.replace(" ", "T") + "Z").getTime();
  const due = new Date(t.sla_due_at.replace(" ", "T") + "Z").getTime();
  const now = Date.now();
  if (Number.isNaN(due)) return { label: "—", color: "bg-slate-300", pct: 0 };

  const remainingMs = due - now;
  if (remainingMs <= 0) {
    return { label: "SLA Breached", color: "bg-red-600", pct: 100 };
  }
  const totalMs = Math.max(1, due - created);
  const elapsedPct = Math.min(100, Math.max(5, Math.round(((now - created) / totalMs) * 100)));
  const hrsLeft = Math.ceil(remainingMs / (1000 * 60 * 60));
  const label = hrsLeft <= 1 ? "< 1h left" : `${hrsLeft}h left`;
  const color = elapsedPct >= 75 ? "bg-amber-500" : "bg-emerald-500";
  return { label, color, pct: elapsedPct };
}

export default function TicketsPage() {
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [view, setView] = useState<"board" | "table">("board");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [priority, setPriority] = useState("all");
  const [category, setCategory] = useState("all");
  const [assigned, setAssigned] = useState("all");
  const [showNew, setShowNew] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [currentUser, setCurrentUser] = useState<{ id: number; name: string; role: string } | null>(null);
  const [claimingId, setClaimingId] = useState<number | null>(null);

  // Drag-and-drop state
  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [dragOverCol, setDragOverCol] = useState<KanbanCol | null>(null);
  const [justDroppedId, setJustDroppedId] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setCurrentUser(d?.user || null))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    const params = new URLSearchParams({
      search,
      status: view === "board" ? "all" : status,
      priority,
      category,
      assigned,
      limit: "80",
    });
    const res = await fetch(`/api/tickets?${params.toString()}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setTickets(data.tickets || []);
      setTotal(data.total || 0);
    }
  }, [search, status, priority, category, assigned, view]);

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    const iv = setInterval(load, 15000);
    return () => clearInterval(iv);
  }, [load]);

  const canModify =
    currentUser &&
    ["Administrator", "IT Supervisor", "IT Technician"].includes(currentUser.role);

  const handleClaim = async (e: React.MouseEvent, t: TicketRecord) => {
    e.stopPropagation();
    if (!currentUser) return;
    setClaimingId(t.id);
    try {
      await fetch(`/api/tickets/${t.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assigned_to_id: currentUser.id,
          assigned_to_name: currentUser.name,
          status: t.status === "Open" ? "In Progress" : t.status,
        }),
      });
      await load();
    } finally {
      setClaimingId(null);
    }
  };

  const handleDragStart = (e: React.DragEvent, t: TicketRecord) => {
    if (!canModify) return;
    setDraggedId(t.id);
    e.dataTransfer.setData("text/plain", String(t.id));
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent, col: KanbanCol) => {
    if (!canModify || draggedId === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverCol !== col) setDragOverCol(col);
  };

  const handleDrop = async (e: React.DragEvent, targetCol: KanbanCol) => {
    e.preventDefault();
    setDragOverCol(null);
    if (!canModify) return;

    const rawId = Number(e.dataTransfer.getData("text/plain") || draggedId);
    setDraggedId(null);
    if (!rawId) return;

    const ticket = tickets.find((t) => t.id === rawId);
    if (!ticket) return;

    const currentCol: KanbanCol =
      ticket.status === "Closed" ? "Resolved" : (ticket.status as KanbanCol);
    if (currentCol === targetCol) return;

    // Optimistic UI update + drop animation
    const previousTickets = tickets;
    setTickets((prev) =>
      prev.map((item) =>
        item.id === rawId
          ? {
              ...item,
              status: targetCol,
              assigned_to_name:
                targetCol === "In Progress" && !item.assigned_to_name && currentUser
                  ? currentUser.name
                  : item.assigned_to_name,
            }
          : item
      )
    );
    setJustDroppedId(rawId);
    setTimeout(() => setJustDroppedId((id) => (id === rawId ? null : id)), 450);

    try {
      const payload: Record<string, unknown> = { status: targetCol };
      if (targetCol === "In Progress" && !ticket.assigned_to_name && currentUser) {
        payload.assigned_to_id = currentUser.id;
        payload.assigned_to_name = currentUser.name;
      }
      const res = await fetch(`/api/tickets/${rawId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Failed to move ticket");
    } catch {
      setTickets(previousTickets);
    }
  };

  return (
    <AppShell
      title="IT Ticket Workbench"
      subtitle={`${total} tickets · drag cards across columns to update status`}
      onNewTicket={() => setShowNew(true)}
    >
      {/* Filters & View Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 mb-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ticket #, subject, station, asset tag..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#004D2C]"
            />
          </div>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
          >
            <option value="all">All Priorities</option>
            {TICKET_PRIORITIES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
          >
            <option value="all">All Categories</option>
            {TICKET_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          {view === "table" ? (
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="all">All Statuses</option>
              {TICKET_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          ) : (
            <button
              onClick={load}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Sync Now
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-2">
            {[
              { id: "all", label: "All Tickets" },
              { id: "me", label: "Assigned to Me" },
              { id: "unassigned", label: "Unassigned Queue" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setAssigned(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  assigned === tab.id
                    ? "bg-[#004D2C] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="inline-flex bg-slate-100 p-1 rounded-xl">
            <button
              onClick={() => setView("board")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                view === "board" ? "bg-white text-[#004D2C] shadow-xs" : "text-slate-600"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Kanban
            </button>
            <button
              onClick={() => setView("table")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                view === "table" ? "bg-white text-[#004D2C] shadow-xs" : "text-slate-600"
              }`}
            >
              <List className="w-3.5 h-3.5" /> Table
            </button>
          </div>
        </div>
      </div>

      {/* KANBAN BOARD WITH DRAG & DROP ANIMATION */}
      {view === "board" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {KANBAN_COLS.map((col) => {
            const colTickets = tickets.filter((t) =>
              col === "Resolved" ? t.status === "Resolved" || t.status === "Closed" : t.status === col
            );
            const isOver = dragOverCol === col;

            return (
              <div
                key={col}
                onDragOver={(e) => handleDragOver(e, col)}
                onDragLeave={() => setDragOverCol((prev) => (prev === col ? null : prev))}
                onDrop={(e) => handleDrop(e, col)}
                className={`rounded-2xl p-3 border transition-all duration-200 flex flex-col gap-3 min-h-[320px] ${
                  isOver
                    ? "bg-emerald-50/90 border-[#004D2C] ring-2 ring-[#004D2C]/25 scale-[1.01] shadow-lg"
                    : "bg-slate-100/80 border-slate-200/80"
                }`}
              >
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${COL_HEADER_ACCENT[col]}`} />
                    <span className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                      {col}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-bold text-slate-700">
                    {colTickets.length}
                  </span>
                </div>

                {isOver && (
                  <div className="py-2.5 px-3 rounded-xl border-2 border-dashed border-[#004D2C]/50 bg-white/70 text-center text-[11px] font-bold text-[#004D2C] animate-pulse">
                    Drop here to move to {col}
                  </div>
                )}

                <div className="space-y-3 flex-1">
                  {colTickets.map((t) => {
                    const sla = getSlaStatus(t);
                    const isDragging = draggedId === t.id;
                    const isDropped = justDroppedId === t.id;

                    return (
                      <div
                        key={t.id}
                        draggable={Boolean(canModify)}
                        onDragStart={(e) => handleDragStart(e, t)}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setDragOverCol(null);
                        }}
                        onClick={() => setSelectedId(t.id)}
                        className={`group bg-white rounded-xl border p-3.5 transition-all duration-200 space-y-2.5 ${
                          canModify ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
                        } ${
                          isDragging
                            ? "opacity-45 scale-[0.98] rotate-1 border-[#004D2C] ring-2 ring-[#004D2C]/30 shadow-xl"
                            : "border-slate-200 shadow-xs hover:shadow-md hover:-translate-y-0.5 hover:border-emerald-400"
                        } ${isDropped ? "animate-card-drop" : ""}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            {canModify && (
                              <GripVertical className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-500 transition-colors" />
                            )}
                            <span className="font-mono text-[11px] font-bold text-[#004D2C]">
                              {t.ticket_number}
                            </span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              PRIORITY_STYLE[t.priority] || PRIORITY_STYLE.Medium
                            }`}
                          >
                            {t.priority}
                          </span>
                        </div>

                        <div className="font-bold text-xs text-slate-900 leading-snug line-clamp-2">
                          {t.title}
                        </div>

                        <div className="text-[11px] text-slate-500 flex items-center justify-between gap-2">
                          <span className="truncate">{t.station_name}</span>
                          {t.attachment_url && <Paperclip className="w-3 h-3 text-[#004D2C] shrink-0" />}
                        </div>

                        <div>
                          <div className="flex justify-between text-[10px] font-semibold mb-1">
                            <span className={sla.label === "SLA Breached" ? "text-red-600" : "text-slate-500"}>
                              {sla.label}
                            </span>
                            <span className="text-slate-400">{t.category}</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div className={`h-full transition-all duration-500 ${sla.color}`} style={{ width: `${sla.pct}%` }} />
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 text-[11px]">
                          <span className="text-slate-600 truncate">
                            {t.assigned_to_name || <span className="italic text-slate-400">Unassigned</span>}
                          </span>

                          {canModify && !t.assigned_to_name && col !== "Resolved" && (
                            <button
                              onClick={(e) => handleClaim(e, t)}
                              disabled={claimingId === t.id}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 hover:bg-[#004D2C] text-[#004D2C] hover:text-white text-[10px] font-bold transition-colors cursor-pointer shrink-0"
                            >
                              <Hand className="w-3 h-3" /> Claim
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {colTickets.length === 0 && !isOver && (
                    <div className="py-8 text-center text-[11px] text-slate-400 italic">
                      Drop tickets here
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* TABLE VIEW */
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="px-4 py-3">Ticket #</th>
                  <th className="px-4 py-3">Subject &amp; Category</th>
                  <th className="px-4 py-3">Station</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">SLA</th>
                  <th className="px-4 py-3">Assigned To</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tickets.map((t) => {
                  const sla = getSlaStatus(t);
                  return (
                    <tr
                      key={t.id}
                      onClick={() => setSelectedId(t.id)}
                      className="hover:bg-emerald-50/40 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3 font-mono font-bold text-[#004D2C] whitespace-nowrap">
                        {t.ticket_number}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 max-w-xs truncate flex items-center gap-1.5">
                          <span>{t.title}</span>
                          {t.attachment_url && <Paperclip className="w-3 h-3 text-[#004D2C] shrink-0" />}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {t.category} {t.asset_tag ? `· ${t.asset_tag}` : ""}
                        </div>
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
                      <td className="px-4 py-3 whitespace-nowrap">
                        {sla.label === "SLA Breached" ? (
                          <span className="inline-flex items-center gap-1 text-red-600 font-bold">
                            <AlertTriangle className="w-3.5 h-3.5" /> Overdue
                          </span>
                        ) : (
                          <span className="text-slate-600">{sla.label}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {t.assigned_to_name || (
                          canModify ? (
                            <button
                              onClick={(e) => handleClaim(e, t)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 hover:bg-[#004D2C] text-[#004D2C] hover:text-white text-[10px] font-bold cursor-pointer"
                            >
                              <Hand className="w-3 h-3" /> Claim
                            </button>
                          ) : (
                            <span className="text-slate-400 italic">Unassigned</span>
                          )
                        )}
                      </td>
                    </tr>
                  );
                })}
                {tickets.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                      No tickets match your filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <NewTicketModal open={showNew} onClose={() => setShowNew(false)} onCreated={load} />
      <TicketDetailDrawer
        ticketId={selectedId}
        onClose={() => setSelectedId(null)}
        onUpdated={load}
      />
    </AppShell>
  );
}
