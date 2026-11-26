"use client";

import React, { useEffect, useState } from "react";
import { X, Save, Loader2, AlertTriangle } from "lucide-react";
import { CANONICAL_STATIONS, SERVICE_TYPES } from "@/lib/constants";
import { ShadcnSelect } from "@/components/ui/ShadcnSelect";

export interface ProductionRecordInput {
  id?: number;
  station_name: string;
  service_type: string;
  date_range: string;
  cards_exported: number;
  prepared_records: number;
  confirmed_prints: number;
  non_conforming_cards: number;
  production_officer: string;
  comment: string;
  extra_comments: string;
  pickup_name: string;
  pickup_number: string;
  pickup_date: string;
  date_brought: string;
  recorded_by: string;
}

export function RecordModal({
  initial,
  onClose,
  onSaved,
}: {
  initial?: Partial<ProductionRecordInput> | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = Boolean(initial?.id);
  const today = new Date().toISOString().slice(0, 10);

  const [form, setForm] = useState<ProductionRecordInput>({
    id: initial?.id,
    station_name: initial?.station_name || "Narhman-Accra",
    service_type: initial?.service_type || "Regular",
    date_range: initial?.date_range || "",
    cards_exported: initial?.cards_exported ?? 0,
    prepared_records: initial?.prepared_records ?? 0,
    confirmed_prints: initial?.confirmed_prints ?? 0,
    non_conforming_cards: initial?.non_conforming_cards ?? 0,
    production_officer: initial?.production_officer || "",
    comment: initial?.comment || "",
    extra_comments: initial?.extra_comments || "",
    pickup_name: initial?.pickup_name || "",
    pickup_number: initial?.pickup_number || "",
    pickup_date: initial?.pickup_date || "",
    date_brought: initial?.date_brought || today,
    recorded_by: initial?.recorded_by || "",
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [stationOptions, setStationOptions] = useState<string[]>([...CANONICAL_STATIONS]);
  const [serviceOptions, setServiceOptions] = useState<string[]>([...SERVICE_TYPES]);
  const [officerOptions, setOfficerOptions] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/cms")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        if (Array.isArray(d.stations) && d.stations.length > 0) {
          setStationOptions(d.stations.map((s: { station_name: string }) => s.station_name));
        }
        if (Array.isArray(d.serviceTypes) && d.serviceTypes.length > 0) {
          setServiceOptions(d.serviceTypes.map((st: { name: string }) => st.name));
        }
        if (Array.isArray(d.officers) && d.officers.length > 0) {
          setOfficerOptions(d.officers.map((o: { name: string }) => o.name));
        }
      })
      .catch(() => {});
  }, []);
  const [duplicateMatch, setDuplicateMatch] = useState<{
    id: number;
    station_name: string;
    service_type: string;
    date_range: string;
    confirmed_prints: number;
    date_brought: string | null;
    production_officer: string;
  } | null>(null);

  const saveRecord = async (forceDuplicate = false) => {
    setSaving(true);
    setError("");
    if (!forceDuplicate) setDuplicateMatch(null);

    try {
      const url = isEdit ? `/api/records/${form.id}` : "/api/records";
      const method = isEdit ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, force_duplicate: forceDuplicate }),
      });
      const data = await res.json();
      if (res.status === 409 && data.code === "DUPLICATE_BATCH") {
        setDuplicateMatch(data.duplicate || null);
        setSaving(false);
        return;
      }
      if (!res.ok) {
        setError(data.error || "Failed to save record");
        setSaving(false);
        return;
      }
      onSaved();
      onClose();
    } catch {
      setError("Network error while saving record");
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveRecord(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 bg-[#004D2C] text-white flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold">
              {isEdit ? `Edit Production Batch #${form.id}` : "Log New Card Production Batch"}
            </h2>
            <p className="text-xs text-emerald-200">
              Record station production counts, quality check, and dispatch pickup details
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
              {error}
            </div>
          )}

          {duplicateMatch && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs space-y-2">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Potential Duplicate Batch Detected (#{duplicateMatch.id})</div>
                  <p className="text-amber-800 mt-0.5">
                    An existing record already matches <strong>{duplicateMatch.station_name}</strong> ({duplicateMatch.service_type})
                    {duplicateMatch.date_range ? ` for range "${duplicateMatch.date_range}"` : ""} —{" "}
                    <strong>{Number(duplicateMatch.confirmed_prints).toLocaleString()} confirmed prints</strong>
                    {duplicateMatch.date_brought ? ` brought on ${duplicateMatch.date_brought}` : ""}.
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDuplicateMatch(null)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100"
                >
                  Review Form
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => saveRecord(true)}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold"
                >
                  Save Anyway (Allow Duplicate)
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Station *
              </label>
              <ShadcnSelect
                value={form.station_name}
                onChange={(val) => setForm({ ...form, station_name: val })}
                options={stationOptions}
                placeholder="Select station..."
                searchPlaceholder="Search station..."
                searchable
                allowCustom
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Service Type *
              </label>
              <ShadcnSelect
                value={form.service_type}
                onChange={(val) => setForm({ ...form, service_type: val })}
                options={serviceOptions}
                placeholder="Select service type..."
                searchable={false}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Date Cards Were Brought
              </label>
              <input
                type="date"
                value={form.date_brought}
                onChange={(e) => setForm({ ...form, date_brought: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#004D2C]/20 focus:border-[#004D2C] outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Batch Date Range
              </label>
              <input
                type="text"
                value={form.date_range}
                onChange={(e) => setForm({ ...form, date_range: e.target.value })}
                placeholder="e.g. 01/03/2026 - 15/03/2026"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#004D2C]/20 focus:border-[#004D2C] outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Cards Exported
              </label>
              <input
                type="number"
                min={0}
                value={form.cards_exported}
                onChange={(e) => setForm({ ...form, cards_exported: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 text-sm font-semibold border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Prepared Records
              </label>
              <input
                type="number"
                min={0}
                value={form.prepared_records}
                onChange={(e) => setForm({ ...form, prepared_records: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 text-sm font-semibold border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-emerald-700 mb-1">
                Confirmed Prints
              </label>
              <input
                type="number"
                min={0}
                value={form.confirmed_prints}
                onChange={(e) => setForm({ ...form, confirmed_prints: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 text-sm font-semibold border border-emerald-300 rounded-lg bg-white text-emerald-800"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-rose-700 mb-1">
                Non-Conforming
              </label>
              <input
                type="number"
                min={0}
                value={form.non_conforming_cards}
                onChange={(e) => setForm({ ...form, non_conforming_cards: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 text-sm font-semibold border border-rose-300 rounded-lg bg-white text-rose-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Production Officer
              </label>
              <ShadcnSelect
                value={form.production_officer}
                onChange={(val) => setForm({ ...form, production_officer: val })}
                options={officerOptions}
                placeholder="Select production officer..."
                searchPlaceholder="Search officer..."
                searchable
                allowCustom
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Recorded By
              </label>
              <input
                type="text"
                value={form.recorded_by}
                onChange={(e) => setForm({ ...form, recorded_by: e.target.value })}
                placeholder="Staff recording entry"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#004D2C]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Comment (Bad files / Notes)
              </label>
              <input
                type="text"
                value={form.comment}
                onChange={(e) => setForm({ ...form, comment: e.target.value })}
                placeholder="e.g. No bad files / 3 recaptures"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#004D2C]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Extra Comments
              </label>
              <input
                type="text"
                value={form.extra_comments}
                onChange={(e) => setForm({ ...form, extra_comments: e.target.value })}
                placeholder="Additional QA notes"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#004D2C]"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              Dispatch / Pick Up Details
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pick Up Name
                </label>
                <input
                  type="text"
                  value={form.pickup_name}
                  onChange={(e) => setForm({ ...form, pickup_name: e.target.value })}
                  placeholder="Recipient name"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#004D2C]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pick Up Phone / ID
                </label>
                <input
                  type="text"
                  value={form.pickup_number}
                  onChange={(e) => setForm({ ...form, pickup_number: e.target.value })}
                  placeholder="024xxxxxxx"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#004D2C]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pick Up Date
                </label>
                <input
                  type="date"
                  value={form.pickup_date}
                  onChange={(e) => setForm({ ...form, pickup_date: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#004D2C]"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold bg-[#004D2C] hover:bg-[#006B3F] text-white rounded-xl flex items-center gap-2 disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {isEdit ? "Save Changes" : "Log Production Batch"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
