"use client";

import { DashboardLayout } from "@/components/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AddStationModal } from "@/components/AddStationModal";
import { HardwareModal } from "@/components/HardwareModal";
import { gooeyToast } from "@/components/ui/gooey-toast";
import { useUserRole } from "@/lib/useUserRole";
import {
  Building2,
  MapPin,
  Plus,
  Search,
  Loader2,
  ArrowRight,
  AlertTriangle,
  Edit3,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useCallback, useMemo } from "react";

interface StationRow {
  id: number;
  name: string;
  code: string;
  station_type: string;
  region: string;
  item_count: number;
  total_units: number;
  distributed_units: number;
  remaining_units: number;
  faulty_count: number;
}

export default function StationsPage() {
  const { canManage, canDelete } = useUserRole();
  const [stations, setStations] = useState<StationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [deleteTarget, setDeleteTarget] = useState<StationRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadStations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/stations", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setStations(d.data || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStations();
  }, [loadStations]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/stations?id=${deleteTarget.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not delete station.");
      gooeyToast.success("Station Deleted", { description: `${deleteTarget.name} removed.` });
      setDeleteTarget(null);
      await loadStations();
    } catch (err) {
      gooeyToast.error("Delete Failed", {
        description: err instanceof Error ? err.message : "Could not delete station.",
      });
    } finally {
      setDeleting(false);
    }
  };

  const filtered = useMemo(() => {
    return stations.filter((s) => {
      const matchSearch =
        !search.trim() ||
        s.name.toLowerCase().includes(search.toLowerCase()) ||
        (s.region || "").toLowerCase().includes(search.toLowerCase()) ||
        (s.code || "").toLowerCase().includes(search.toLowerCase());
      const matchType = typeFilter === "all" || s.station_type === typeFilter;
      return matchSearch && matchType;
    });
  }, [stations, search, typeFilter]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
          <p className="text-sm text-slate-500">
            Manage all {stations.length} DVLA stations and add hardware directly to any location.
          </p>
          {canManage && (
            <AddStationModal onSuccess={loadStations}>
              <Button size="sm" className="h-9 gap-2 bg-dvla-green hover:bg-dvla-green-light text-white text-xs font-medium">
                <Plus className="h-4 w-4 text-dvla-gold" />
                Add New Station
              </Button>
            </AddStationModal>
          )}
        </div>

        {/* Filter Bar */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search station name, code, or region..."
              className="pl-9 h-9"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-700"
          >
            <option value="all">All Station Types</option>
            <option value="Head Office">Head Office</option>
            <option value="Regional Office">Regional Office</option>
            <option value="District Station">District Station</option>
            <option value="Ultra Station">Ultra Station</option>
          </select>
        </div>

        {loading ? (
          <div className="text-center py-16 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin mx-auto text-dvla-green mb-2" />
            Loading stations...
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((st) => (
              <div
                key={st.id}
                className="bg-white rounded-xl border border-slate-200/80 p-5 hover:border-dvla-green/60 transition-colors flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="h-8 w-8 rounded-lg bg-dvla-green/10 text-dvla-green flex items-center justify-center shrink-0">
                        <Building2 className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-sm font-semibold text-slate-900 truncate">{st.name}</h3>
                          {st.code && (
                            <span className="text-[10px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded shrink-0">
                              {st.code}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 flex items-center gap-1 truncate">
                          <MapPin className="h-3 w-3 text-dvla-gold shrink-0" />
                          {st.station_type}{st.region ? ` • ${st.region}` : ""}
                        </p>
                      </div>
                    </div>
                    {st.faulty_count > 0 && (
                      <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200 text-[10px] gap-1 shrink-0">
                        <AlertTriangle className="h-2.5 w-2.5" /> {st.faulty_count} faulty
                      </Badge>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-slate-100 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block">Total Units</span>
                      <span className="font-semibold text-slate-800">{st.total_units}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Distributed</span>
                      <span className="font-medium text-emerald-700">{st.distributed_units}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 block">Remaining</span>
                      <span className="font-medium text-blue-700">{st.remaining_units}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-1.5">
                    {canManage && (
                      <>
                        <HardwareModal defaultStation={st.name} onSuccess={loadStations}>
                          <Button variant="outline" size="sm" className="h-7 text-xs border-slate-200 gap-1">
                            <Plus className="h-3 w-3 text-dvla-green" /> Add
                          </Button>
                        </HardwareModal>
                        <AddStationModal station={st} onSuccess={loadStations}>
                          <Button variant="outline" size="sm" className="h-7 w-7 p-0 border-slate-200" title="Edit Station">
                            <Edit3 className="h-3.5 w-3.5 text-slate-600" />
                          </Button>
                        </AddStationModal>
                      </>
                    )}
                    {canDelete && st.name !== "Central Store" && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={st.item_count > 0}
                        onClick={() => setDeleteTarget(st)}
                        className="h-7 w-7 p-0 border-slate-200 hover:bg-red-50 hover:border-red-200 disabled:opacity-40"
                        title={st.item_count > 0 ? "Reassign hardware before deleting" : "Delete Station"}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-500" />
                      </Button>
                    )}
                  </div>
                  <Link
                    href={`/inventory?station=${encodeURIComponent(st.name)}`}
                    className="text-xs font-medium text-dvla-green hover:underline flex items-center gap-1"
                  >
                    View Items <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-slate-900">Delete Station</DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Permanently remove <strong>{deleteTarget?.name}</strong> from the DVLA stations directory?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDeleteTarget(null)} className="text-xs">
              Cancel
            </Button>
            <Button variant="destructive" size="sm" disabled={deleting} onClick={confirmDelete} className="text-xs gap-1.5">
              {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
