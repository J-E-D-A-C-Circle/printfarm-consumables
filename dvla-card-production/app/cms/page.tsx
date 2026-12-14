"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  GitMerge,
  Tags,
  Users,
  Settings,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  Pencil,
  X,
  Check,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PaginationBar } from "@/components/ui/PaginationBar";
import { useCurrentUser } from "@/lib/useCurrentUser";

interface CmsStation {
  station_name: string;
  batches: number;
  confirmed_prints: number;
}

interface CmsServiceType {
  id: number;
  name: string;
  description: string | null;
}

interface CmsOfficer {
  id: number;
  name: string;
  station_name: string | null;
  is_active: number;
}

export default function CmsPage() {
  const { loaded, canManageCms } = useCurrentUser();
  const [tab, setTab] = useState<"stations" | "services" | "officers" | "settings">("stations");
  const [stations, setStations] = useState<CmsStation[]>([]);
  const [serviceTypes, setServiceTypes] = useState<CmsServiceType[]>([]);
  const [officers, setOfficers] = useState<CmsOfficer[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");

  // Station forms & inline edit
  const [newStation, setNewStation] = useState("");
  const [mergeFrom, setMergeFrom] = useState("");
  const [mergeTo, setMergeTo] = useState("");
  const [editingStation, setEditingStation] = useState<string | null>(null);
  const [editStationName, setEditStationName] = useState("");
  const [stPage, setStPage] = useState(1);
  const [stPageSize, setStPageSize] = useState(15);

  // Service Type form & inline edit
  const [newService, setNewService] = useState("");
  const [newServiceDesc, setNewServiceDesc] = useState("");
  const [editingServiceId, setEditingServiceId] = useState<number | null>(null);
  const [editServiceName, setEditServiceName] = useState("");
  const [editServiceDesc, setEditServiceDesc] = useState("");

  // Officer form & inline edit
  const [newOfficer, setNewOfficer] = useState("");
  const [newOfficerStation, setNewOfficerStation] = useState("Headquarters");
  const [mergeOfficerFrom, setMergeOfficerFrom] = useState("");
  const [mergeOfficerTo, setMergeOfficerTo] = useState("");
  const [editingOfficerId, setEditingOfficerId] = useState<number | null>(null);
  const [editOfficerName, setEditOfficerName] = useState("");
  const [editOfficerStation, setEditOfficerStation] = useState("");
  const [editOfficerActive, setEditOfficerActive] = useState(true);

  const showToast = (msg: string) => {
    setError("");
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? "" : prev)), 3500);
  };

  const loadCms = useCallback(async () => {
    const res = await fetch("/api/cms");
    if (res.ok) {
      const d = await res.json();
      setStations(d.stations || []);
      setServiceTypes(d.serviceTypes || []);
      setOfficers(d.officers || []);
      setSettings(d.settings || {});
    }
  }, []);

  useEffect(() => {
    loadCms();
  }, [loadCms]);

  const callCms = async (payload: Record<string, unknown>, successMsg: string) => {
    setError("");
    const res = await fetch("/api/cms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || "Operation failed");
      return false;
    }
    showToast(successMsg);
    await loadCms();
    return true;
  };

  const pagedStations = useMemo(
    () => stations.slice((stPage - 1) * stPageSize, stPage * stPageSize),
    [stations, stPage, stPageSize]
  );

  const stationTotals = useMemo(
    () =>
      stations.reduce(
        (acc, s) => ({
          batches: acc.batches + Number(s.batches || 0),
          confirmed: acc.confirmed + Number(s.confirmed_prints || 0),
        }),
        { batches: 0, confirmed: 0 }
      ),
    [stations]
  );

  if (loaded && !canManageCms) {
    return (
      <AppShell
        title="Production CMS & Station Management"
        subtitle="Edit stations, service types, production officers, and system settings"
      >
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center max-w-md mx-auto mt-8">
          <h2 className="text-sm font-bold text-slate-900">Access Restricted</h2>
          <p className="text-xs text-slate-500 mt-1.5">
            Only Production Supervisors and Administrators can manage CMS stations, service types, and settings.
          </p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Production CMS & Station Management"
      subtitle="Edit stations, service types, production officers, and system settings"
    >
      <div className="space-y-5">
        {toast && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            {toast}
          </div>
        )}
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
            {error}
          </div>
        )}

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border border-slate-200 shadow-xs">
          {[
            { id: "stations" as const, label: `Stations (${stations.length})`, icon: Building2 },
            { id: "services" as const, label: `Service Types (${serviceTypes.length})`, icon: Tags },
            { id: "officers" as const, label: `Production Officers (${officers.length})`, icon: Users },
            { id: "settings" as const, label: "System Settings", icon: Settings },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? "bg-[#004D2C] text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: STATIONS & MERGE */}
        {tab === "stations" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="space-y-5">
              {/* Merge Stations Card */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!mergeFrom || !mergeTo || mergeFrom === mergeTo) {
                    setError("Select two different stations to merge.");
                    return;
                  }
                  const ok = await callCms(
                    { action: "rename_station", from_name: mergeFrom, to_name: mergeTo },
                    `Merged "${mergeFrom}" into "${mergeTo}"`
                  );
                  if (ok) {
                    setMergeFrom("");
                    setMergeTo("");
                  }
                }}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3"
              >
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <GitMerge className="w-4 h-4 text-[#004D2C]" />
                  Merge Duplicate Stations
                </h2>
                <p className="text-xs text-slate-500">
                  Moves all production records from a duplicate station name into the canonical target station.
                </p>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Source Station (will be merged)
                  </label>
                  <select
                    required
                    value={mergeFrom}
                    onChange={(e) => setMergeFrom(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="">Select source station...</option>
                    {stations.map((s) => (
                      <option key={s.station_name} value={s.station_name}>
                        {s.station_name} ({s.batches} batches)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Target Canonical Station
                  </label>
                  <select
                    required
                    value={mergeTo}
                    onChange={(e) => setMergeTo(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="">Select target station...</option>
                    {stations.map((s) => (
                      <option key={s.station_name} value={s.station_name}>
                        {s.station_name} ({s.batches} batches)
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#004D2C] hover:bg-[#006B3F] text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5"
                >
                  <GitMerge className="w-3.5 h-3.5" />
                  Merge Stations
                </button>
              </form>

              {/* Add Station Card */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await callCms(
                    { action: "add_station", name: newStation },
                    `Added station "${newStation}"`
                  );
                  if (ok) setNewStation("");
                }}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3"
              >
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#004D2C]" />
                  Add New DVLA Station
                </h2>
                <input
                  required
                  value={newStation}
                  onChange={(e) => setNewStation(e.target.value)}
                  placeholder="Station Name (e.g. Sogakope)"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                />
                <button
                  type="submit"
                  className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl"
                >
                  Add Station
                </button>
              </form>
            </div>

            {/* Station Directory Table with Inline Edit, Totals & Pagination */}
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
              <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-sm text-slate-900">
                All Configured Stations ({stations.length})
              </div>
              <div className="overflow-x-auto flex-1">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5">Station Name</th>
                      <th className="px-4 py-2.5 text-right">Batches</th>
                      <th className="px-4 py-2.5 text-right">Confirmed Prints</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedStations.map((s) => {
                      const isEditing = editingStation === s.station_name;
                      return (
                        <tr key={s.station_name} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-bold text-slate-900">
                            {isEditing ? (
                              <input
                                value={editStationName}
                                onChange={(e) => setEditStationName(e.target.value)}
                                className="w-full px-2.5 py-1 text-xs border border-[#004D2C] rounded-lg bg-white font-semibold"
                                autoFocus
                              />
                            ) : (
                              s.station_name
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right">{Number(s.batches).toLocaleString()}</td>
                          <td className="px-4 py-2.5 text-right font-semibold text-emerald-700">
                            {Number(s.confirmed_prints).toLocaleString()}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            {isEditing ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const ok = await callCms(
                                      {
                                        action: "rename_station",
                                        from_name: s.station_name,
                                        to_name: editStationName,
                                      },
                                      `Renamed "${s.station_name}" to "${editStationName}"`
                                    );
                                    if (ok) setEditingStation(null);
                                  }}
                                  className="p-1.5 rounded-lg bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                                  title="Save station name"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingStation(null)}
                                  className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
                                  title="Cancel"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingStation(s.station_name);
                                    setEditStationName(s.station_name);
                                  }}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-[#004D2C] hover:bg-emerald-50"
                                  title="Edit station name"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                {Number(s.batches) === 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      callCms(
                                        { action: "delete_station", name: s.station_name },
                                        `Deleted empty station "${s.station_name}"`
                                      )
                                    }
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                    title="Delete empty station"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-emerald-50/80 border-t-2 border-[#004D2C]/20 font-bold text-[#004D2C]">
                    <tr>
                      <td className="px-4 py-3 uppercase">Total ({stations.length} Stations)</td>
                      <td className="px-4 py-3 text-right">{stationTotals.batches.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right text-emerald-800">
                        {stationTotals.confirmed.toLocaleString()}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
              <PaginationBar
                page={stPage}
                totalPages={Math.max(1, Math.ceil(stations.length / stPageSize))}
                totalItems={stations.length}
                pageSize={stPageSize}
                onPageChange={setStPage}
                onPageSizeChange={setStPageSize}
                pageSizeOptions={[10, 15, 25, 50]}
                itemLabel="stations"
              />
            </div>
          </div>
        )}

        {/* TAB 2: SERVICE TYPES */}
        {tab === "services" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await callCms(
                  { action: "add_service_type", name: newService, description: newServiceDesc },
                  `Added service type "${newService}"`
                );
                if (ok) {
                  setNewService("");
                  setNewServiceDesc("");
                }
              }}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 h-fit"
            >
              <h2 className="text-sm font-bold text-slate-900">Add Service Type</h2>
              <input
                required
                value={newService}
                onChange={(e) => setNewService(e.target.value)}
                placeholder="e.g. Express, Diplomatic"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
              />
              <input
                value={newServiceDesc}
                onChange={(e) => setNewServiceDesc(e.target.value)}
                placeholder="Short description"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
              />
              <button
                type="submit"
                className="w-full py-2.5 bg-[#004D2C] hover:bg-[#006B3F] text-white text-xs font-semibold rounded-xl"
              >
                Add Service Type
              </button>
            </form>

            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Service Type</th>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {serviceTypes.map((st) => {
                    const isEditing = editingServiceId === st.id;
                    return (
                      <tr key={st.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-bold text-slate-900">
                          {isEditing ? (
                            <input
                              value={editServiceName}
                              onChange={(e) => setEditServiceName(e.target.value)}
                              className="w-full px-2.5 py-1 text-xs border border-[#004D2C] rounded-lg bg-white"
                            />
                          ) : (
                            st.name
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {isEditing ? (
                            <input
                              value={editServiceDesc}
                              onChange={(e) => setEditServiceDesc(e.target.value)}
                              className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white"
                            />
                          ) : (
                            st.description || "—"
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  const ok = await callCms(
                                    {
                                      action: "edit_service_type",
                                      id: st.id,
                                      name: editServiceName,
                                      description: editServiceDesc,
                                    },
                                    `Updated service type "${editServiceName}"`
                                  );
                                  if (ok) setEditingServiceId(null);
                                }}
                                className="p-1.5 rounded-lg bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                                title="Save"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingServiceId(null)}
                                className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
                                title="Cancel"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingServiceId(st.id);
                                  setEditServiceName(st.name);
                                  setEditServiceDesc(st.description || "");
                                }}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-[#004D2C] hover:bg-emerald-50"
                                title="Edit service type"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  callCms({ action: "delete_service_type", id: st.id }, "Removed service type")
                                }
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                title="Delete service type"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: PRODUCTION OFFICERS */}
        {tab === "officers" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="space-y-5">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!mergeOfficerFrom || !mergeOfficerTo || mergeOfficerFrom === mergeOfficerTo) {
                    setError("Select two different officers to merge.");
                    return;
                  }
                  const ok = await callCms(
                    { action: "merge_officer", from_name: mergeOfficerFrom, to_name: mergeOfficerTo },
                    `Merged "${mergeOfficerFrom}" into "${mergeOfficerTo}"`
                  );
                  if (ok) {
                    setMergeOfficerFrom("");
                    setMergeOfficerTo("");
                  }
                }}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3"
              >
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <GitMerge className="w-4 h-4 text-[#004D2C]" />
                  Merge Duplicate Officers
                </h2>
                <p className="text-xs text-slate-500">
                  Combines all production records under a duplicate officer name into the canonical officer.
                </p>
                <select
                  required
                  value={mergeOfficerFrom}
                  onChange={(e) => setMergeOfficerFrom(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                >
                  <option value="">Select source officer...</option>
                  {officers.map((o) => (
                    <option key={o.id} value={o.name}>
                      {o.name}
                    </option>
                  ))}
                </select>
                <select
                  required
                  value={mergeOfficerTo}
                  onChange={(e) => setMergeOfficerTo(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                >
                  <option value="">Select target canonical officer...</option>
                  {officers.map((o) => (
                    <option key={o.id} value={o.name}>
                      {o.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#004D2C] hover:bg-[#006B3F] text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5"
                >
                  <GitMerge className="w-3.5 h-3.5" />
                  Merge Officers
                </button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await callCms(
                    { action: "add_officer", name: newOfficer, station_name: newOfficerStation },
                    `Added officer "${newOfficer}"`
                  );
                  if (ok) setNewOfficer("");
                }}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 h-fit"
              >
                <h2 className="text-sm font-bold text-slate-900">Add Production Officer</h2>
                <input
                  required
                  value={newOfficer}
                  onChange={(e) => setNewOfficer(e.target.value)}
                  placeholder="Officer Full Name"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                />
                <input
                  value={newOfficerStation}
                  onChange={(e) => setNewOfficerStation(e.target.value)}
                  placeholder="Primary Station"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl"
                >
                  Add Officer
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Officer Name</th>
                    <th className="px-4 py-3">Station</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {officers.map((o) => {
                    const isEditing = editingOfficerId === o.id;
                    return (
                      <tr key={o.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-bold text-slate-900">
                          {isEditing ? (
                            <input
                              value={editOfficerName}
                              onChange={(e) => setEditOfficerName(e.target.value)}
                              className="w-full px-2.5 py-1 text-xs border border-[#004D2C] rounded-lg bg-white"
                            />
                          ) : (
                            o.name
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {isEditing ? (
                            <input
                              value={editOfficerStation}
                              onChange={(e) => setEditOfficerStation(e.target.value)}
                              className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white"
                            />
                          ) : (
                            o.station_name || "Headquarters"
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {isEditing ? (
                            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                              <input
                                type="checkbox"
                                checked={editOfficerActive}
                                onChange={(e) => setEditOfficerActive(e.target.checked)}
                              />
                              Active
                            </label>
                          ) : (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                o.is_active
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-slate-200 text-slate-600"
                              }`}
                            >
                              {o.is_active ? "Active" : "Inactive"}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  const ok = await callCms(
                                    {
                                      action: "edit_officer",
                                      id: o.id,
                                      name: editOfficerName,
                                      station_name: editOfficerStation,
                                      is_active: editOfficerActive,
                                    },
                                    `Updated officer "${editOfficerName}"`
                                  );
                                  if (ok) setEditingOfficerId(null);
                                }}
                                className="p-1.5 rounded-lg bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                                title="Save"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingOfficerId(null)}
                                className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
                                title="Cancel"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingOfficerId(o.id);
                                  setEditOfficerName(o.name);
                                  setEditOfficerStation(o.station_name || "Headquarters");
                                  setEditOfficerActive(Boolean(o.is_active));
                                }}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-[#004D2C] hover:bg-emerald-50"
                                title="Edit officer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  callCms({ action: "delete_officer", id: o.id }, "Removed officer")
                                }
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                title="Delete officer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: SYSTEM SETTINGS */}
        {tab === "settings" && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await callCms({ action: "save_settings", settings }, "CMS settings saved");
            }}
            className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs max-w-2xl space-y-4"
          >
            <h2 className="text-sm font-bold text-slate-900">Production System Settings</h2>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Report Header Title
              </label>
              <input
                value={settings.report_title || ""}
                onChange={(e) => setSettings({ ...settings, report_title: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Table Page Size
              </label>
              <select
                value={settings.default_page_size || "25"}
                onChange={(e) => setSettings({ ...settings, default_page_size: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
              >
                <option value="15">15 rows</option>
                <option value="25">25 rows</option>
                <option value="50">50 rows</option>
                <option value="100">100 rows</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="ann-enabled"
                type="checkbox"
                checked={settings.announcement_enabled === "true"}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    announcement_enabled: e.target.checked ? "true" : "false",
                  })
                }
              />
              <label htmlFor="ann-enabled" className="text-xs font-semibold text-slate-700">
                Enable Production Floor Announcement Banner
              </label>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Announcement Message
              </label>
              <textarea
                rows={3}
                value={settings.announcement_text || ""}
                onChange={(e) => setSettings({ ...settings, announcement_text: e.target.value })}
                placeholder="e.g. Ribbon stock replenishment scheduled for Friday 2:00 PM."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#004D2C] hover:bg-[#006B3F] text-white text-xs font-semibold rounded-xl"
            >
              <Save className="w-4 h-4" />
              Save Settings
            </button>
          </form>
        )}
      </div>
    </AppShell>
  );
}
