"use client";

import { useState, useEffect, useCallback } from "react";
import { MapPin, Tag, MessageSquare, Megaphone, Plus, Trash2, Save, Loader2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";

interface StationRow {
  id: number;
  code: string;
  name: string;
  region: string;
  is_active: number;
}

interface CategoryRow {
  id: number;
  name: string;
  default_priority: string;
  is_active: number;
}

interface ReplyRow {
  id: number;
  label: string;
  body: string;
  is_active: number;
}

export default function HelpdeskCmsPage() {
  const [tab, setTab] = useState<"stations" | "categories" | "replies" | "banner">("stations");
  const [stations, setStations] = useState<StationRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [replies, setReplies] = useState<ReplyRow[]>([]);

  // Form states
  const [stCode, setStCode] = useState("");
  const [stName, setStName] = useState("");
  const [stRegion, setStRegion] = useState("Greater Accra");

  const [catName, setCatName] = useState("");
  const [catPrio, setCatPrio] = useState("Medium");

  const [repLabel, setRepLabel] = useState("");
  const [repBody, setRepBody] = useState("");

  const [bannerEnabled, setBannerEnabled] = useState(false);
  const [bannerText, setBannerText] = useState("");
  const [supportPhone, setSupportPhone] = useState("");

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  const load = useCallback(async () => {
    const res = await fetch("/api/cms", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setStations(d.stations || []);
      setCategories(d.categories || []);
      setReplies(d.cannedReplies || []);
      setBannerEnabled(d.settings?.announcement_enabled === "true");
      setBannerText(d.settings?.announcement_text || "");
      setSupportPhone(d.settings?.support_phone || "");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const addStation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/cms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "station", code: stCode, name: stName, region: stRegion }),
      });
      if (res.ok) {
        setStCode("");
        setStName("");
        notify("Station added");
        load();
      }
    } finally {
      setSaving(false);
    }
  };

  const addCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/cms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "category", name: catName, default_priority: catPrio }),
      });
      if (res.ok) {
        setCatName("");
        notify("Category added");
        load();
      }
    } finally {
      setSaving(false);
    }
  };

  const addReply = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/cms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "canned_reply", label: repLabel, body: repBody }),
      });
      if (res.ok) {
        setRepLabel("");
        setRepBody("");
        notify("Quick reply saved");
        load();
      }
    } finally {
      setSaving(false);
    }
  };

  const saveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/cms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "settings",
          settings: {
            announcement_enabled: bannerEnabled ? "true" : "false",
            announcement_text: bannerText,
            support_phone: supportPhone,
          },
        }),
      });
      if (res.ok) notify("Employee Support Desk settings saved");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (entity: string, id: number, current: number) => {
    await fetch("/api/cms", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity, id, is_active: current ? 0 : 1 }),
    });
    load();
  };

  const deleteItem = async (entity: string, id: number) => {
    await fetch(`/api/cms?entity=${entity}&id=${id}`, { method: "DELETE" });
    notify("Removed");
    load();
  };

  return (
    <AppShell
      title="Helpdesk CMS & Configuration"
      subtitle="Manage DVLA stations, ticket categories, IT canned replies, and Employee Desk notices"
    >
      {toast && (
        <div className="mb-4 px-4 py-2.5 rounded-xl bg-[#004D2C] text-white text-xs font-semibold w-fit shadow-md">
          {toast}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 mb-6">
        {[
          { id: "stations", label: "DVLA Stations", icon: MapPin },
          { id: "categories", label: "Issue Categories", icon: Tag },
          { id: "replies", label: "Canned Replies", icon: MessageSquare },
          { id: "banner", label: "Employee Desk Banner", icon: Megaphone },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                tab === t.id
                  ? "bg-[#004D2C] text-white shadow-sm"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: STATIONS */}
      {tab === "stations" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={addStation} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
            <h2 className="text-sm font-bold text-slate-900">Add DVLA Station</h2>
            <input
              required
              value={stCode}
              onChange={(e) => setStCode(e.target.value)}
              placeholder="Code (e.g., GAR-MAD)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              required
              value={stName}
              onChange={(e) => setStName(e.target.value)}
              placeholder="Station Name (e.g., Madina Office)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              required
              value={stRegion}
              onChange={(e) => setStRegion(e.target.value)}
              placeholder="Region"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-[#004D2C] hover:bg-[#006B3F] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Station
            </button>
          </form>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Station Name</th>
                  <th className="px-4 py-3">Region</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stations.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5 font-mono font-bold text-[#004D2C]">{s.code}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{s.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{s.region}</td>
                    <td className="px-4 py-2.5">
                      <button
                        onClick={() => toggleActive("station", s.id, s.is_active)}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                          s.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {s.is_active ? "Active" : "Disabled"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: CATEGORIES */}
      {tab === "categories" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={addCategory} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
            <h2 className="text-sm font-bold text-slate-900">Add Issue Category</h2>
            <input
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Category Name (e.g., POS / Payment)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <select
              value={catPrio}
              onChange={(e) => setCatPrio(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option>Critical</option>
              <option>High</option>
              <option>Medium</option>
              <option>Low</option>
            </select>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-[#004D2C] hover:bg-[#006B3F] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Category
            </button>
          </form>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Default Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-semibold text-slate-900">{c.name}</td>
                    <td className="px-4 py-3 text-slate-600">{c.default_priority}</td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => toggleActive("category", c.id, c.is_active)}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                          c.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {c.is_active ? "Active" : "Hidden"}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => deleteItem("category", c.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: CANNED REPLIES */}
      {tab === "replies" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={addReply} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
            <h2 className="text-sm font-bold text-slate-900">Add IT Quick Reply</h2>
            <input
              required
              value={repLabel}
              onChange={(e) => setRepLabel(e.target.value)}
              placeholder="Short Button Label (e.g., Cable Check)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <textarea
              required
              rows={3}
              value={repBody}
              onChange={(e) => setRepBody(e.target.value)}
              placeholder="Full message inserted when clicked..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-[#004D2C] hover:bg-[#006B3F] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Save Quick Reply
            </button>
          </form>

          <div className="lg:col-span-2 space-y-3">
            {replies.map((r) => (
              <div
                key={r.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 flex items-start justify-between gap-4"
              >
                <div>
                  <div className="text-xs font-bold text-[#004D2C]">{r.label}</div>
                  <p className="text-xs text-slate-600 mt-1">{r.body}</p>
                </div>
                <button
                  onClick={() => deleteItem("canned_reply", r.id)}
                  className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                  title="Delete"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: EMPLOYEE DESK BANNER */}
      {tab === "banner" && (
        <form onSubmit={saveBanner} className="max-w-2xl bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Employee Support Desk Announcement</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Publish a live notice banner on the detached Employee Support Desk (:4004) for outages or scheduled maintenance.
            </p>
          </div>

          <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={bannerEnabled}
              onChange={(e) => setBannerEnabled(e.target.checked)}
              className="rounded border-slate-300"
            />
            Display announcement banner on Employee Support Desk
          </label>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Announcement Message</label>
            <textarea
              rows={3}
              value={bannerText}
              onChange={(e) => setBannerText(e.target.value)}
              placeholder="e.g., Notice: Kumasi Regional fiber link is undergoing maintenance until 3:00 PM."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">IT Support Contact Line</label>
            <input
              value={supportPhone}
              onChange={(e) => setSupportPhone(e.target.value)}
              placeholder="IT Helpdesk Ext. 4000 / support@dvla.gov.gh"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#004D2C] hover:bg-[#006B3F] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Publish Changes
          </button>
        </form>
      )}
    </AppShell>
  );
}
