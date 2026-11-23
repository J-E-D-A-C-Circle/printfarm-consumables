"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { gooeyToast } from "@/components/ui/gooey-toast";
import { Building2, Loader2 } from "lucide-react";

const GHANA_REGIONS = [
  "Greater Accra",
  "Ashanti",
  "Western",
  "Western North",
  "Central",
  "Eastern",
  "Volta",
  "Oti",
  "Northern",
  "Savannah",
  "North East",
  "Upper East",
  "Upper West",
  "Bono",
  "Bono East",
  "Ahafo",
];

export interface EditableStation {
  id: number;
  name: string;
  station_type: string;
  code?: string;
  region?: string;
}

interface AddStationModalProps {
  children: React.ReactNode;
  station?: EditableStation | null;
  onSuccess?: () => void;
}

export function AddStationModal({ children, station, onSuccess }: AddStationModalProps) {
  const isEdit = Boolean(station);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [stationType, setStationType] = useState("District Station");
  const [code, setCode] = useState("");
  const [region, setRegion] = useState("");

  useEffect(() => {
    if (!open) return;
    if (station) {
      setName(station.name || "");
      setStationType(station.station_type || "District Station");
      setCode(station.code || "");
      setRegion(station.region || "");
    } else {
      setName("");
      setStationType("District Station");
      setCode("");
      setRegion("");
    }
  }, [open, station]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/stations", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? { id: station?.id } : {}),
          name: name.trim(),
          station_type: stationType,
          code: code.trim(),
          region: region.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save station.");
      gooeyToast.success(isEdit ? "Station Updated" : "Station Created", {
        description: `${name.trim()} saved successfully.`,
      });
      setOpen(false);
      onSuccess?.();
    } catch (err) {
      gooeyToast.error(isEdit ? "Could Not Update Station" : "Could Not Add Station", {
        description: err instanceof Error ? err.message : "Failed to save station.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-md bg-white p-0 gap-0">
        <DialogHeader className="px-6 pt-5 pb-4 border-b border-slate-100">
          <DialogTitle className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <span className="h-7 w-7 rounded-lg bg-dvla-green/10 text-dvla-green flex items-center justify-center">
              <Building2 className="h-3.5 w-3.5" />
            </span>
            {isEdit ? "Edit DVLA Station" : "Add New DVLA Station"}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            {isEdit
              ? "Update station name, type, code, or region."
              : "Create a new station or office to allocate hardware assets under."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="px-6 py-4 space-y-4">
          <div className="rounded-xl bg-slate-50/70 border border-slate-200/70 p-4 space-y-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-dvla-green">
              Station Details
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-slate-700">Station Name *</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Sunyani - Ultra, Cape Coast Office"
                className="h-9 bg-white"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Station Type</Label>
                <select
                  value={stationType}
                  onChange={(e) => setStationType(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                >
                  <option value="District Station">District Station</option>
                  <option value="Ultra Station">Ultra Station</option>
                  <option value="Regional Office">Regional Office</option>
                  <option value="Head Office">Head Office</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Station Code</Label>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="e.g. SYN"
                  className="h-9 bg-white font-mono uppercase"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-slate-700">Region</Label>
              <Input
                list="ghana-regions-list"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder="Select or type region..."
                className="h-9 bg-white"
              />
              <datalist id="ghana-regions-list">
                {GHANA_REGIONS.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </div>
          </div>

          <DialogFooter className="pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)} className="text-xs">
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={saving}
              className="bg-dvla-green hover:bg-dvla-green-light text-white text-xs gap-1.5"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isEdit ? "Save Station" : "Create Station"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
