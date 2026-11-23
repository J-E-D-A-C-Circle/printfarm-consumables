"use client";

import { useState, useEffect, useCallback } from "react";
import {
  X,
  Send,
  Lock,
  Clock,
  MapPin,
  Tag,
  User,
  Loader2,
  Star,
  Paperclip,
  Zap,
  Phone,
} from "lucide-react";
import { CANNED_REPLIES, TICKET_PRIORITIES, TICKET_STATUSES } from "@/lib/constants";

export interface TicketRecord {
  id: number;
  ticket_number: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  station_name: string;
  department?: string | null;
  asset_tag: string | null;
  attachment_url?: string | null;
  requester_name: string;
  staff_id?: string | null;
  requester_contact: string | null;
  assigned_to_id: number | null;
  assigned_to_name: string | null;
  sla_due_at: string;
  resolved_at: string | null;
  resolution_notes: string | null;
  rating?: number | null;
  rating_feedback?: string | null;
  created_at: string;
}

interface CommentRecord {
  id: number;
  author_name: string;
  author_role: string;
  body: string;
  is_internal: number;
  created_at: string;
}

interface TechOption {
  id: number;
  first_name: string;
  last_name: string;
}

export function TicketDetailDrawer({
  ticketId,
  onClose,
  onUpdated,
}: {
  ticketId: number | null;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [ticket, setTicket] = useState<TicketRecord | null>(null);
  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [techs, setTechs] = useState<TechOption[]>([]);
  const [quickReplies, setQuickReplies] = useState<Array<{ label: string; text: string }>>(CANNED_REPLIES);
  const [userRole, setUserRole] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const [status, setStatus] = useState("Open");
  const [priority, setPriority] = useState("Medium");
  const [assignedName, setAssignedName] = useState("");
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const [commentText, setCommentText] = useState("");
  const [isInternal, setIsInternal] = useState(false);
  const [posting, setPosting] = useState(false);

  const loadData = useCallback(async () => {
    if (!ticketId) return;
    setLoading(true);
    try {
      const [tRes, sRes, meRes] = await Promise.all([
        fetch(`/api/tickets/${ticketId}`, { cache: "no-store" }),
        fetch("/api/stations"),
        fetch("/api/auth/me"),
      ]);
      if (tRes.ok) {
        const td = await tRes.json();
        setTicket(td.ticket);
        setComments(td.comments || []);
        setStatus(td.ticket.status);
        setPriority(td.ticket.priority);
        setAssignedName(td.ticket.assigned_to_name || "");
        setResolutionNotes(td.ticket.resolution_notes || "");
      }
      if (sRes.ok) {
        const sd = await sRes.json();
        setTechs(sd.technicians || []);
        if (sd.cannedReplies?.length) {
          setQuickReplies(
            sd.cannedReplies.map((r: { label: string; body: string }) => ({
              label: r.label,
              text: r.body,
            }))
          );
        }
      }
      if (meRes.ok) {
        const md = await meRes.json();
        setUserRole(md.user?.role || "");
      }
    } finally {
      setLoading(false);
    }
  }, [ticketId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!ticketId) return null;

  const isIT =
    userRole === "Administrator" ||
    userRole === "IT Supervisor" ||
    userRole === "IT Technician";

  const handleSave = async () => {
    if (!ticket) return;
    setSaving(true);
    try {
      const matched = techs.find((t) => `${t.first_name} ${t.last_name}` === assignedName);
      await fetch(`/api/tickets/${ticket.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          priority,
          assigned_to_id: matched ? matched.id : null,
          assigned_to_name: assignedName || null,
          resolution_notes: resolutionNotes || null,
        }),
      });
      await loadData();
      onUpdated();
    } finally {
      setSaving(false);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket || !commentText.trim()) return;
    setPosting(true);
    try {
      const res = await fetch(`/api/tickets/${ticket.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: commentText, is_internal: isInternal }),
      });
      if (res.ok) {
        setCommentText("");
        setIsInternal(false);
        await loadData();
      }
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
      <div className="flex-1" onClick={onClose} />
      <div className="w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col overflow-hidden">
        <div className="px-6 py-4 bg-[#004D2C] text-white flex items-center justify-between shrink-0">
          <div>
            <span className="text-[11px] font-mono text-[#EAB308] font-semibold">
              {ticket?.ticket_number || "Loading..."}
            </span>
            <h2 className="text-base font-bold leading-snug">{ticket?.title || ""}</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading || !ticket ? (
          <div className="flex-1 flex items-center justify-center text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {/* Meta Badges */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-400 flex items-center gap-1"><MapPin className="w-3 h-3" /> Station</span>
                <div className="font-semibold text-slate-900 mt-0.5 truncate">{ticket.station_name}</div>
                {ticket.department && <div className="text-[10px] text-slate-500 truncate">{ticket.department}</div>}
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-400 flex items-center gap-1"><User className="w-3 h-3" /> Requester</span>
                <div className="font-semibold text-slate-900 mt-0.5 truncate">{ticket.requester_name}</div>
                {ticket.requester_contact && (
                  <div className="text-[10px] text-slate-500 flex items-center gap-1 truncate">
                    <Phone className="w-2.5 h-2.5" /> {ticket.requester_contact}
                  </div>
                )}
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-400 flex items-center gap-1"><Tag className="w-3 h-3" /> Asset / Staff</span>
                <div className="font-semibold text-slate-900 mt-0.5 truncate">{ticket.asset_tag || "—"}</div>
                {ticket.staff_id && <div className="text-[10px] text-slate-500">ID: {ticket.staff_id}</div>}
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-400 flex items-center gap-1"><Clock className="w-3 h-3" /> SLA Due</span>
                <div className="font-semibold text-slate-900 mt-0.5">{ticket.sla_due_at?.slice(0, 16)}</div>
              </div>
            </div>

            {/* Description & Attachment */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">Description</h3>
              <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-200 whitespace-pre-wrap">
                {ticket.description}
              </p>

              {ticket.attachment_url && (
                <div className="mt-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5 mb-2">
                    <Paperclip className="w-3.5 h-3.5" /> Attached Error Photo
                  </div>
                  <a href={ticket.attachment_url} target="_blank" rel="noopener noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={ticket.attachment_url}
                      alt="Ticket Attachment"
                      className="max-h-56 rounded-lg border border-slate-200 object-contain"
                    />
                  </a>
                </div>
              )}
            </div>

            {/* Employee Satisfaction Rating if present */}
            {ticket.rating && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-amber-900">Employee Feedback Rating</div>
                  {ticket.rating_feedback && (
                    <div className="text-xs text-amber-800 mt-0.5">&ldquo;{ticket.rating_feedback}&rdquo;</div>
                  )}
                </div>
                <div className="flex items-center gap-0.5 text-amber-500 shrink-0">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`w-4 h-4 ${s <= (ticket.rating || 0) ? "fill-amber-400" : "text-slate-300"}`}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* IT Staff Controls */}
            {isIT && (
              <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200/80 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#004D2C]">
                  IT Dispatch &amp; Resolution Controls
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Status</label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                    >
                      {TICKET_STATUSES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Priority</label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                    >
                      {TICKET_PRIORITIES.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Assigned Technician</label>
                    <select
                      value={assignedName}
                      onChange={(e) => setAssignedName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                    >
                      <option value="">Unassigned</option>
                      {techs.map((t) => {
                        const name = `${t.first_name} ${t.last_name}`;
                        return <option key={t.id} value={name}>{name}</option>;
                      })}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Resolution Summary</label>
                  <textarea
                    rows={2}
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                    placeholder="Document root cause and fix applied..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    onClick={handleSave}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#004D2C] hover:bg-[#006B3F] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save Changes
                  </button>
                </div>
              </div>
            )}

            {/* Activity & Comments Thread + Canned Replies */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                Updates &amp; Comments ({comments.length})
              </h3>
              <div className="space-y-3 mb-4">
                {comments.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No comments yet.</p>
                ) : (
                  comments.map((c) => (
                    <div
                      key={c.id}
                      className={`p-3.5 rounded-xl border text-xs ${
                        c.is_internal
                          ? "bg-amber-50/70 border-amber-200"
                          : "bg-slate-50 border-slate-200"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-bold text-slate-900">
                          {c.author_name}{" "}
                          <span className="font-normal text-slate-500">({c.author_role})</span>
                        </span>
                        <div className="flex items-center gap-2">
                          {c.is_internal === 1 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                              <Lock className="w-2.5 h-2.5" /> Internal Note
                            </span>
                          )}
                          <span className="text-[10px] text-slate-400">{c.created_at?.slice(0, 16)}</span>
                        </div>
                      </div>
                      <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">{c.body}</p>
                    </div>
                  ))
                )}
              </div>

              {userRole !== "Viewer" && (
                <form onSubmit={handlePostComment} className="space-y-2.5">
                  {isIT && (
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 mb-1.5">
                        <Zap className="w-3 h-3 text-amber-500" /> Quick Replies
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {quickReplies.map((r) => (
                          <button
                            key={r.label}
                            type="button"
                            onClick={() => setCommentText(r.text)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-[#004D2C] border border-slate-200 text-[11px] font-medium text-slate-700 transition-colors cursor-pointer"
                          >
                            {r.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <textarea
                    rows={2}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Write a reply or update..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#004D2C]"
                  />
                  <div className="flex items-center justify-between">
                    {isIT ? (
                      <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isInternal}
                          onChange={(e) => setIsInternal(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        <Lock className="w-3 h-3 text-amber-600" />
                        Internal IT-only note
                      </label>
                    ) : (
                      <span />
                    )}
                    <button
                      type="submit"
                      disabled={posting || !commentText.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      {posting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      Post Update
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
