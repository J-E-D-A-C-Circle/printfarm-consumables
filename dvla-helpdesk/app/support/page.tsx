"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import {
  Printer,
  Wifi,
  Fingerprint,
  Monitor,
  KeyRound,
  AppWindow,
  Camera,
  CheckCircle2,
  Search,
  Send,
  Star,
  Loader2,
  Copy,
  Clock,
  ArrowRight,
  Paperclip,
} from "lucide-react";
import { DVLA_ISSUE_PRESETS, type IssuePreset } from "@/lib/constants";

interface StationOption {
  id: number;
  name: string;
}

interface TrackedTicket {
  id: number;
  ticket_number: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  station_name: string;
  department: string | null;
  asset_tag: string | null;
  attachment_url: string | null;
  requester_name: string;
  assigned_to_name: string | null;
  sla_due_at: string;
  resolution_notes: string | null;
  rating: number | null;
  rating_feedback: string | null;
  created_at: string;
  comments: Array<{
    id: number;
    author_name: string;
    author_role: string;
    body: string;
    created_at: string;
  }>;
}

const PRESET_ICONS: Record<string, typeof Printer> = {
  "card-printer": Printer,
  network: Wifi,
  biometric: Fingerprint,
  hardware: Monitor,
  access: KeyRound,
  software: AppWindow,
};

const STEPS = ["Open", "Assigned", "In Progress", "Resolved"];

function getStepIndex(t: TrackedTicket): number {
  if (t.status === "Resolved" || t.status === "Closed") return 3;
  if (t.status === "In Progress" || t.status === "Pending User") return 2;
  if (t.assigned_to_name) return 1;
  return 0;
}

function SupportDeskInner() {
  const searchParams = useSearchParams();
  const initialStation = searchParams.get("station") || "";
  const initialTab = searchParams.get("tab") === "track" ? "track" : "submit";
  const initialQuery = searchParams.get("q") || "";

  const [tab, setTab] = useState<"submit" | "track">(initialTab);
  const [stations, setStations] = useState<StationOption[]>([]);
  const [announcement, setAnnouncement] = useState<string | null>(null);

  // Submit form state
  const [selectedPreset, setSelectedPreset] = useState<string>("card-printer");
  const [requesterName, setRequesterName] = useState("");
  const [staffId, setStaffId] = useState("");
  const [contact, setContact] = useState("");
  const [stationName, setStationName] = useState(initialStation || "Headquarters (Cantonments / 37)");
  const [department, setDepartment] = useState("");
  const [assetTag, setAssetTag] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Card Printer");
  const [priority, setPriority] = useState("High");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [createdTicket, setCreatedTicket] = useState<{
    ticket_number: string;
    sla_due_at: string;
    priority: string;
  } | null>(null);

  // Track state
  const [trackQuery, setTrackQuery] = useState(initialQuery);
  const [tracking, setTracking] = useState(false);
  const [trackError, setTrackError] = useState("");
  const [trackedList, setTrackedList] = useState<TrackedTicket[] | null>(null);
  const [replyByTicket, setReplyByTicket] = useState<Record<string, string>>({});
  const [replying, setReplying] = useState<string | null>(null);
  const [ratingHover, setRatingHover] = useState<Record<string, number>>({});
  const [ratingFeedback, setRatingFeedback] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch("/api/public/stations")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.stations?.length) {
          setStations(d.stations);
          if (!initialStation) setStationName(d.stations[0].name);
        }
        if (d?.announcement) {
          setAnnouncement(d.announcement);
        }
      })
      .catch(() => {});
  }, [initialStation]);

  const applyPreset = (p: IssuePreset) => {
    setSelectedPreset(p.id);
    setCategory(p.category);
    setPriority(p.priority);
    if (!title || DVLA_ISSUE_PRESETS.some((x) => x.suggestedTitle === title)) {
      setTitle(p.suggestedTitle);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError("");
    try {
      const fd = new FormData();
      fd.append("requester_name", requesterName);
      fd.append("staff_id", staffId);
      fd.append("requester_contact", contact);
      fd.append("station_name", stationName);
      fd.append("department", department);
      fd.append("asset_tag", assetTag);
      fd.append("title", title);
      fd.append("category", category);
      fd.append("priority", priority);
      fd.append("description", description);
      if (file) fd.append("attachment", file);

      const res = await fetch("/api/public/tickets", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not submit ticket");

      setCreatedTicket({
        ticket_number: data.ticket.ticket_number,
        sla_due_at: data.ticket.sla_due_at,
        priority: data.ticket.priority,
      });
      setTitle("");
      setDescription("");
      setAssetTag("");
      setFile(null);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setSubmitting(false);
    }
  };

  const runTrack = async (qOverride?: string) => {
    const q = (qOverride ?? trackQuery).trim();
    if (!q) return;
    setTracking(true);
    setTrackError("");
    try {
      const res = await fetch(`/api/public/tickets/track?q=${encodeURIComponent(q)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lookup failed");
      setTrackedList(data.tickets || []);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : "Could not look up ticket");
    } finally {
      setTracking(false);
    }
  };

  useEffect(() => {
    if (initialTab === "track" && initialQuery) {
      runTrack(initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleReply = async (t: TrackedTicket) => {
    const msg = (replyByTicket[t.ticket_number] || "").trim();
    if (!msg) return;
    setReplying(t.ticket_number);
    try {
      const res = await fetch("/api/public/tickets/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticket_number: t.ticket_number,
          author_name: t.requester_name,
          body: msg,
        }),
      });
      if (res.ok) {
        setReplyByTicket((prev) => ({ ...prev, [t.ticket_number]: "" }));
        await runTrack(trackQuery || t.ticket_number);
      }
    } finally {
      setReplying(null);
    }
  };

  const handleRate = async (ticketNumber: string, stars: number) => {
    await fetch("/api/public/tickets/rate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticket_number: ticketNumber,
        rating: stars,
        feedback: ratingFeedback[ticketNumber] || "",
      }),
    });
    await runTrack(trackQuery || ticketNumber);
  };

  const copyTicketNumber = (num: string) => {
    navigator.clipboard?.writeText(num);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[#f4f6f5] text-slate-900 flex flex-col">
      {/* Header */}
      <header className="bg-gradient-to-r from-[#002716] via-[#004D2C] to-[#006B3F] text-white border-b-4 border-[#EAB308]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-1 rounded-xl bg-white shadow-sm ring-2 ring-[#EAB308]/40">
              <Image src="/oop.png" alt="DVLA" width={40} height={40} className="h-8 sm:h-9 w-auto object-contain" />
            </div>
            <div>
              <div className="font-extrabold text-sm sm:text-base tracking-tight">DVLA IT Support Desk</div>
              <div className="text-[10px] sm:text-[11px] text-emerald-100/80">
                Employee Self-Service &bull; No Password Required
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 flex-1">
        {announcement && (
          <div className="mb-5 px-4 py-3 rounded-2xl bg-amber-50 border border-amber-300 text-xs sm:text-sm text-amber-950 font-medium shadow-xs">
            {announcement}
          </div>
        )}
        {/* Mode Switcher */}
        <div className="flex items-center justify-center mb-6">
          <div className="inline-flex bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
            <button
              onClick={() => {
                setTab("submit");
                setCreatedTicket(null);
              }}
              className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                tab === "submit"
                  ? "bg-[#004D2C] text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Report an IT Issue
            </button>
            <button
              onClick={() => setTab("track")}
              className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                tab === "track"
                  ? "bg-[#004D2C] text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Track My Ticket
            </button>
          </div>
        </div>

        {/* TAB 1: SUBMIT TICKET */}
        {tab === "submit" && (
          createdTicket ? (
            <div className="bg-white rounded-3xl border border-emerald-200 shadow-lg p-7 sm:p-10 text-center max-w-xl mx-auto">
              <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-[#004D2C] flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                Ticket Logged Successfully!
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1.5">
                Our IT team has received your request. Keep your tracking number below:
              </p>

              <div className="mt-5 p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-center gap-3">
                <span className="font-mono text-2xl font-extrabold text-[#004D2C] tracking-wider">
                  {createdTicket.ticket_number}
                </span>
                <button
                  onClick={() => copyTicketNumber(createdTicket.ticket_number)}
                  className="p-2 rounded-lg bg-white border border-emerald-200 text-[#004D2C] hover:bg-emerald-100 cursor-pointer"
                  title="Copy ticket number"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>
              {copied && <div className="text-xs text-emerald-700 font-semibold mt-1.5">Copied!</div>}

              <div className="mt-3 text-xs text-slate-500 inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                Target Resolution ({createdTicket.priority}): <strong>{createdTicket.sla_due_at.slice(0, 16)}</strong>
              </div>

              <div className="mt-7 flex flex-col sm:flex-row gap-3 justify-center">
                <button
                  onClick={() => {
                    setTrackQuery(createdTicket.ticket_number);
                    setTab("track");
                    runTrack(createdTicket.ticket_number);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#004D2C] hover:bg-[#006B3F] text-white text-sm font-bold cursor-pointer"
                >
                  Track This Ticket <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setCreatedTicket(null)}
                  className="px-5 py-3 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold cursor-pointer"
                >
                  Log Another Issue
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Step 1: Quick Issue Presets */}
              <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs">
                <h2 className="text-sm font-bold text-slate-900 mb-1">1. What do you need help with?</h2>
                <p className="text-xs text-slate-500 mb-4">Tap an issue type below to auto-set priority</p>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {DVLA_ISSUE_PRESETS.map((p) => {
                    const Icon = PRESET_ICONS[p.id] || Monitor;
                    const active = selectedPreset === p.id;
                    return (
                      <button
                        type="button"
                        key={p.id}
                        onClick={() => applyPreset(p)}
                        className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                          active
                            ? "bg-emerald-50/80 border-[#004D2C] ring-2 ring-[#004D2C]/20"
                            : "bg-slate-50/70 border-slate-200 hover:border-slate-300 hover:bg-white"
                        }`}
                      >
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2.5 ${
                            active ? "bg-[#004D2C] text-[#EAB308]" : "bg-white border border-slate-200 text-slate-700"
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="text-xs font-bold text-slate-900">{p.label}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">{p.shortDesc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Employee & Issue Details */}
              <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
                <h2 className="text-sm font-bold text-slate-900">2. Your Details &amp; Issue Description</h2>

                {submitError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                    {submitError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                    <input
                      required
                      value={requesterName}
                      onChange={(e) => setRequesterName(e.target.value)}
                      placeholder="e.g., Kofi Mensah"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#004D2C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Phone / Extension *</label>
                    <input
                      required
                      value={contact}
                      onChange={(e) => setContact(e.target.value)}
                      placeholder="e.g., 024-555-0123"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#004D2C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Staff ID (Optional)</label>
                    <input
                      value={staffId}
                      onChange={(e) => setStaffId(e.target.value)}
                      placeholder="e.g., DVLA-1042"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#004D2C]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">DVLA Station *</label>
                    <select
                      value={stationName}
                      onChange={(e) => setStationName(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#004D2C]"
                    >
                      {stations.map((s) => (
                        <option key={s.id} value={s.name}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Unit / Desk</label>
                    <input
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="e.g., Card Printing Desk 2"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#004D2C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Device Asset Tag (Optional)</label>
                    <input
                      value={assetTag}
                      onChange={(e) => setAssetTag(e.target.value)}
                      placeholder="e.g., DVLA-PRT-014"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#004D2C]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Short Issue Summary *</label>
                    <input
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Brief title of the problem"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#004D2C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Urgency</label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#004D2C]"
                    >
                      <option value="Critical">Critical (Station Down · 4h)</option>
                      <option value="High">High (Blocking Work · 8h)</option>
                      <option value="Medium">Medium (Standard · 24h)</option>
                      <option value="Low">Low (General Request · 72h)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Describe What Happened *</label>
                  <textarea
                    required
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Share any error message, printer code, or steps that led to the issue..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#004D2C]"
                  />
                </div>

                {/* Photo Upload */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Attach Photo / Screenshot (Optional — max 5MB)
                  </label>
                  <label className="flex items-center justify-center gap-2.5 p-4 rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#004D2C] bg-slate-50 hover:bg-emerald-50/30 cursor-pointer transition-colors">
                    <Camera className="w-5 h-5 text-[#004D2C]" />
                    <span className="text-xs font-semibold text-slate-700">
                      {file ? `${file.name} (${Math.round(file.size / 1024)} KB)` : "Tap to take a photo or upload screenshot"}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => setFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-2xl bg-[#004D2C] hover:bg-[#006B3F] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md shadow-emerald-900/15 disabled:opacity-50 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Submit Support Ticket
                </button>
              </div>
            </form>
          )
        )}

        {/* TAB 2: TRACK TICKET */}
        {tab === "track" && (
          <div className="space-y-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runTrack();
              }}
              className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs"
            >
              <label className="block text-sm font-bold text-slate-900 mb-1">
                Look Up Your Ticket Status
              </label>
              <p className="text-xs text-slate-500 mb-3">
                Enter your Ticket Number (e.g., <span className="font-mono">TKT-2026-0001</span>), Phone Number, or Staff ID.
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={trackQuery}
                    onChange={(e) => setTrackQuery(e.target.value)}
                    placeholder="TKT-2026-0001 or phone / Staff ID"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#004D2C]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={tracking}
                  className="px-6 py-3 rounded-xl bg-[#004D2C] hover:bg-[#006B3F] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {tracking && <Loader2 className="w-4 h-4 animate-spin" />}
                  Track
                </button>
              </div>
              {trackError && <p className="text-xs text-red-600 mt-2">{trackError}</p>}
            </form>

            {trackedList && trackedList.length === 0 && (
              <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                No tickets found matching &quot;{trackQuery}&quot;. Double-check the ticket number or phone used when submitting.
              </div>
            )}

            {(trackedList || []).map((t) => {
              const stepIdx = getStepIndex(t);
              const isResolved = t.status === "Resolved" || t.status === "Closed";

              return (
                <div key={t.id} className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="font-mono text-xs font-bold text-[#004D2C]">{t.ticket_number}</span>
                      <h3 className="text-lg font-extrabold text-slate-900">{t.title}</h3>
                      <p className="text-xs text-slate-500">
                        {t.station_name} {t.department ? `· ${t.department}` : ""} &bull; {t.category}
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-[#004D2C] border border-emerald-200">
                      {t.status}
                    </span>
                  </div>

                  {/* Visual Progress Stepper */}
                  <div className="grid grid-cols-4 gap-2">
                    {STEPS.map((label, idx) => (
                      <div key={label} className="text-center">
                        <div
                          className={`h-2 rounded-full mb-1.5 ${
                            idx <= stepIdx ? "bg-[#004D2C]" : "bg-slate-200"
                          }`}
                        />
                        <span
                          className={`text-[10px] sm:text-xs font-semibold ${
                            idx <= stepIdx ? "text-[#004D2C]" : "text-slate-400"
                          }`}
                        >
                          {label}
                        </span>
                      </div>
                    ))}
                  </div>

                  {t.assigned_to_name && (
                    <div className="text-xs text-slate-600 bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-200">
                      Assigned Technician: <strong className="text-slate-900">{t.assigned_to_name}</strong>
                    </div>
                  )}

                  {t.attachment_url && (
                    <div>
                      <a
                        href={t.attachment_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#004D2C] hover:underline"
                      >
                        <Paperclip className="w-3.5 h-3.5" /> View Attached Photo
                      </a>
                    </div>
                  )}

                  {t.resolution_notes && (
                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                      <div className="font-bold mb-0.5">IT Resolution Note</div>
                      <div>{t.resolution_notes}</div>
                    </div>
                  )}

                  {/* Public Comments */}
                  <div className="space-y-2.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Updates ({t.comments.length})
                    </div>
                    {t.comments.map((c) => (
                      <div key={c.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                        <div className="flex justify-between mb-1">
                          <span className="font-bold text-slate-900">{c.author_name}</span>
                          <span className="text-[10px] text-slate-400">{c.created_at?.slice(0, 16)}</span>
                        </div>
                        <p className="text-slate-700">{c.body}</p>
                      </div>
                    ))}

                    {!isResolved && (
                      <div className="flex gap-2 pt-1">
                        <input
                          value={replyByTicket[t.ticket_number] || ""}
                          onChange={(e) =>
                            setReplyByTicket((prev) => ({
                              ...prev,
                              [t.ticket_number]: e.target.value,
                            }))
                          }
                          placeholder="Reply to IT support..."
                          className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#004D2C]"
                        />
                        <button
                          onClick={() => handleReply(t)}
                          disabled={replying === t.ticket_number}
                          className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" /> Send
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 1-5 Star Feedback Rating when Resolved */}
                  {isResolved && (
                    <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200">
                      {t.rating ? (
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-amber-900">Thank you for rating our support!</span>
                          <span className="inline-flex items-center gap-0.5 text-amber-500">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`w-4 h-4 ${s <= (t.rating || 0) ? "fill-amber-400" : "text-slate-300"}`}
                              />
                            ))}
                          </span>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          <div className="text-xs font-bold text-amber-900">
                            How satisfied were you with the IT support?
                          </div>
                          <input
                            value={ratingFeedback[t.ticket_number] || ""}
                            onChange={(e) =>
                              setRatingFeedback((prev) => ({
                                ...prev,
                                [t.ticket_number]: e.target.value,
                              }))
                            }
                            placeholder="Optional short comment..."
                            className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-white text-xs"
                          />
                          <div className="flex items-center gap-1.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <button
                                key={s}
                                type="button"
                                onMouseEnter={() =>
                                  setRatingHover((prev) => ({ ...prev, [t.ticket_number]: s }))
                                }
                                onMouseLeave={() =>
                                  setRatingHover((prev) => ({ ...prev, [t.ticket_number]: 0 }))
                                }
                                onClick={() => handleRate(t.ticket_number, s)}
                                className="p-1 cursor-pointer"
                                title={`Rate ${s} star${s > 1 ? "s" : ""}`}
                              >
                                <Star
                                  className={`w-6 h-6 transition-transform hover:scale-110 ${
                                    s <= (ratingHover[t.ticket_number] || 0)
                                      ? "fill-amber-400 text-amber-500"
                                      : "text-amber-300"
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

export default function EmployeeSupportPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f4f6f5]" />}>
      <SupportDeskInner />
    </Suspense>
  );
}
