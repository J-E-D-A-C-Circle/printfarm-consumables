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
import { Loader2, Tag, Sparkles, Wand2 } from "lucide-react";

interface DetectedSuggestion {
  prefix: string;
  suffix: string;
  pad_length: number;
  count: number;
  sample: string;
  station_name: string;
}

interface AddNamingKpiModalProps {
  children: React.ReactNode;
  onSuccess?: () => void;
}

function parseExampleMachineName(example: string): {
  prefix: string;
  suffix: string;
  padLength: number;
  suggestedLabel: string;
} | null {
  const cleaned = example.trim();
  if (!cleaned) return null;
  const m = cleaned.match(/^(.*?)(\d+)([^0-9]*)$/);
  if (!m) return null;
  const [, rawPrefix, numStr, rawSuffix] = m;
  if (!rawPrefix.trim()) return null;

  // Preserve digit width when 2+ digits (e.g. 01 -> 2, 001 -> 3, 10 -> 2)
  const padLength = numStr.length >= 2 ? Math.min(4, numStr.length) : 0;
  const labelCore = rawPrefix.replace(/[-_/\s]+$/, "").trim();
  return {
    prefix: rawPrefix,
    suffix: rawSuffix,
    padLength,
    suggestedLabel: `${labelCore} Series`,
  };
}

export function AddNamingKpiModal({ children, onSuccess }: AddNamingKpiModalProps) {
  const [open, setOpen] = useState(false);
  const [exampleInput, setExampleInput] = useState("");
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
  const [suggestions, setSuggestions] = useState<DetectedSuggestion[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    Promise.all([
      fetch("/api/stations", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/departments", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/categories", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/naming-kpis?suggest=1", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([st, dept, cat, kpiData]) => {
        if (!active) return;
        const stList = st?.data || st?.stations || [];
        const deptList = dept?.data || dept?.departments || [];
        const catList = cat?.data || cat?.categories || [];
        setStations(stList.map((s: { name: string }) => s.name));
        setDepartments(deptList.map((d: { name: string }) => d.name));
        setCategories(catList.map((c: { name: string }) => c.name));
        if (Array.isArray(kpiData?.suggestions)) {
          setSuggestions(kpiData.suggestions);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open]);

  const handleExampleChange = (val: string) => {
    setExampleInput(val);
    const parsed = parseExampleMachineName(val);
    if (parsed) {
      setPrefix(parsed.prefix);
      setSuffix(parsed.suffix);
      setPadLength(String(parsed.padLength));
      if (!label.trim() || label.endsWith(" Series")) {
        setLabel(parsed.suggestedLabel);
      }
    }
  };

  const applySuggestion = (s: DetectedSuggestion) => {
    setExampleInput(s.sample);
    setPrefix(s.prefix);
    setSuffix(s.suffix);
    setPadLength(String(s.pad_length));
    const core = s.prefix.replace(/[-_/\s]+$/, "").trim();
    setLabel(s.station_name ? `${s.station_name} (${core})` : `${core} Series`);
  };

  const pad = Math.min(8, Math.max(0, Number(padLength) || 0));
  const sampleNum1 = pad > 0 ? "1".padStart(pad, "0") : "1";
  const sampleNum2 = pad > 0 ? "2".padStart(pad, "0") : "2";
  const previewText = prefix.trim()
    ? `${prefix.trim()}${sampleNum1}${suffix.trim()}, ${prefix.trim()}${sampleNum2}${suffix.trim()}...`
    : "e.g. WKS-ENB-01, WKS-ENB-02... or WKS-AA1, WKS-AA2...";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || !prefix.trim()) {
      gooeyToast.error("Required Fields", {
        description: "Please enter a KPI Label and a Machine Name Prefix (or paste an example).",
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
      setExampleInput("");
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
      <DialogContent className="sm:max-w-xl w-[95vw] max-h-[90vh] overflow-y-auto bg-white">
        <DialogHeader>
          <DialogTitle className="text-slate-900 flex items-center gap-2">
            <Tag className="h-4 w-4 text-dvla-green" />
            Add Custom Machine Naming KPI
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Paste any example machine name (like <span className="font-mono font-medium">WKS-ENB-02</span> or <span className="font-mono font-medium">WKS-AA1</span>) or click a detected series below — Prefix, Suffix, and zero-padding are configured automatically.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5 pt-1">
          {/* Quick Fill from Any Example Machine Name */}
          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3 space-y-2">
            <label className="text-xs font-semibold text-dvla-green flex items-center gap-1.5">
              <Wand2 className="h-3.5 w-3.5" />
              Quick Fill from Example Machine Name
            </label>
            <Input
              value={exampleInput}
              onChange={(e) => handleExampleChange(e.target.value)}
              placeholder="Type any example e.g. WKS-ENB-02, WKS-AA1, LAPTOP-HQ-005_DVLA"
              className="h-9 text-xs font-mono bg-white border-emerald-200"
            />
            {suggestions.length > 0 && (
              <div className="space-y-1 pt-0.5">
                <div className="text-[10px] font-medium text-slate-500">
                  Detected series in your inventory (click to auto-fill):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {suggestions.slice(0, 8).map((s, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => applySuggestion(s)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono bg-white border border-slate-200 hover:border-dvla-green hover:text-dvla-green text-slate-700 transition-colors cursor-pointer"
                      title={`Example: ${s.sample} (${s.count} device${s.count === 1 ? "" : "s"} at ${s.station_name})`}
                    >
                      <span>{s.sample}</span>
                      <span className="text-[9px] font-sans text-slate-400">({s.count})</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-700">
              KPI Label <span className="text-red-500">*</span>
            </label>
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Enchi Ultra (WKS-ENB), Abuakwa Ultra, IT Printers"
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
                placeholder="e.g. WKS-ENB-"
                className="h-9 text-xs font-mono"
                required
              />
              <span className="text-[10px] text-slate-400 block">
                Supports <span className="font-mono">*</span> wildcard &amp; optional <span className="font-mono">-</span>/<span className="font-mono">_</span>
              </span>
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
              <label className="text-xs font-medium text-slate-700">Digit Format</label>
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
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 flex items-center gap-2 text-xs">
            <Sparkles className="h-3.5 w-3.5 text-dvla-green shrink-0" />
            <span className="text-slate-500 shrink-0">Generates:</span>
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
