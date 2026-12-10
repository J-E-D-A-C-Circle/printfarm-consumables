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
import { gooeyToast } from "@/components/ui/gooey-toast";
import { Loader2, Tag, Sparkles } from "lucide-react";

interface AddNamingKpiModalProps {
  children: React.ReactNode;
  onSuccess?: () => void;
}

export function AddNamingKpiModal({ children, onSuccess }: AddNamingKpiModalProps) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [prefix, setPrefix] = useState("");
  const [suffix, setSuffix] = useState("");
  const [padLength, setPadLength] = useState("0");
  const [stationName, setStationName] = useState("all");
  const [department, setDepartment] = useState("all");
  const [category, setCategory] = useState("all");
  const [stations, setStations] = useState<string[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    Promise.all([
      fetch("/api/stations").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/departments").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/categories").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([st, dept, cat]) => {
        if (!active) return;
        if (st?.stations) setStations(st.stations.map((s: { name: string }) => s.name));
        if (dept?.departments) setDepartments(dept.departments.map((d: { name: string }) => d.name));
        if (cat?.categories) setCategories(cat.categories.map((c: { name: string }) => c.name));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open]);

  const pad = Math.min(8, Math.max(0, Number(padLength) || 0));
  const sampleNum1 = pad > 0 ? "1".padStart(pad, "0") : "1";
  const sampleNum2 = pad > 0 ? "2".padStart(pad, "0") : "2";
  const previewText = prefix.trim()
    ? `${prefix.trim()}${sampleNum1}${suffix.trim()}, ${prefix.trim()}${sampleNum2}${suffix.trim()}...`
    : "e.g. WKS-AA1, WKS-AA2... or WKS-HQ001_DVLA";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || !prefix.trim()) {
      gooeyToast.error("Required Fields", {
        description: "Please enter a KPI Label and a Machine Name Prefix.",
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/naming-kpis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: label.trim(),
          prefix: prefix.trim(),
          suffix: suffix.trim(),
          pad_length: pad,
          station_name: stationName,
          department,
          category,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save naming KPI.");

      gooeyToast.success("Naming KPI Created", {
        description: `Now tracking "${label.trim()}" (${prefix.trim()}#${suffix.trim()}).`,
      });
      setLabel("");
      setPrefix("");
      setSuffix("");
      setPadLength("0");
      setStationName("all");
      setDepartment("all");
      setCategory("all");
      setOpen(false);
      onSuccess?.();
    } catch (err) {
      gooeyToast.error("Could Not Save KPI", {
        description: err instanceof Error ? err.message : "Failed to save custom naming KPI.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-lg w-[95vw] bg-white">
        <DialogHeader>
          <DialogTitle className="text-slate-900 flex items-center gap-2">
            <Tag className="h-4 w-4 text-dvla-green" />
            Add Custom Machine Naming KPI
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Track a special machine naming sequence (e.g. Ultra stations like <span className="font-mono">WKS-AA1</span>, or department/special series) right under <strong>Last Machine Name by Device Type</strong>.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5 pt-1">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-700">
              KPI Label <span className="text-red-500">*</span>
            </label>
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Abuakwa Ultra Desktops, IT Servers, Kasoa Workstations"
              className="h-9 text-xs"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                Prefix <span className="text-red-500">*</span>
              </label>
              <Input
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
                placeholder="e.g. WKS-AA"
                className="h-9 text-xs font-mono"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">Suffix (Optional)</label>
              <Input
                value={suffix}
                onChange={(e) => setSuffix(e.target.value)}
                placeholder="e.g. _DVLA"
                className="h-9 text-xs font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">Min Digits</label>
              <select
                value={padLength}
                onChange={(e) => setPadLength(e.target.value)}
                className="w-full h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
              >
                <option value="0">Auto (1, 2, 10)</option>
                <option value="2">2 digits (01, 02)</option>
                <option value="3">3 digits (001, 002)</option>
                <option value="4">4 digits (0001, 0002)</option>
              </select>
            </div>
          </div>

          {/* Live Pattern Preview */}
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 flex items-center gap-2 text-xs">
            <Sparkles className="h-3.5 w-3.5 text-dvla-green shrink-0" />
            <span className="text-slate-600">Pattern Preview:</span>
            <span className="font-mono font-semibold text-dvla-green truncate">{previewText}</span>
          </div>

          {/* Optional Scopes */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 border-t border-slate-100">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-500">Station (Optional)</label>
              <select
                value={stationName}
                onChange={(e) => setStationName(e.target.value)}
                className="w-full h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700"
              >
                <option value="all">Any Station</option>
                {stations.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-500">Department (Optional)</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700"
              >
                <option value="all">Any Department</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-500">Category (Optional)</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700"
              >
                <option value="all">Any Category</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="bg-dvla-green hover:bg-dvla-green-dark text-white"
            >
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> Saving...
                </>
              ) : (
                "Create Naming KPI"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
