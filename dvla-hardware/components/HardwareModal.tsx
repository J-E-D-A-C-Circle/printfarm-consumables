"use client";

import { Sparkles } from "lucide-react";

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
import { StationCombobox, StationComboboxOption } from "@/components/StationCombobox";
import { useDebouncedValue } from "@/lib/useUserRole";
import { Loader2, Plus, AlertTriangle } from "lucide-react";

export interface HardwareRecord {
  id: number;
  purchase_id: string | null;
  station_id: number;
  station_name: string;
  station_type?: string;
  category: string;
  item_name: string;
  specification: string | null;
  serial_number: string | null;
  machine_name: string | null;
  quantity_purchased: number;
  quantity_distributed: number;
  quantity_remaining: number;
  unit: string;
  supplier_name: string | null;
  purchase_date: string | null;
  received_by: string | null;
  assigned_to: string | null;
  department?: string | null;
  status: string;
  comments: string | null;
}

const CATEGORIES = [
  "Desktop / AIO",
  "Laptop",
  "Printer",
  "Scanner",
  "Biometric & Capture",
  "Camera & Tripod",
  "UPS & Power",
  "Networking",
  "Cables & Accessories",
];

const STATUSES = ["Active", "In Store", "Reserved", "Faulty", "Replaced", "Reassigned"];

interface HardwareModalProps {
  children: React.ReactNode;
  record?: HardwareRecord | null;
  defaultStation?: string;
  onSuccess?: () => void;
}

export function HardwareModal({
  children,
  record,
  defaultStation,
  onSuccess,
}: HardwareModalProps) {
  const isEdit = Boolean(record);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [stations, setStations] = useState<StationComboboxOption[]>([]);
  const [categories, setCategories] = useState<string[]>(CATEGORIES);
  const [departments, setDepartments] = useState<string[]>([]);
  const [addingNewStation, setAddingNewStation] = useState(false);
  const [serialConflict, setSerialConflict] = useState<string | null>(null);
  const [nextNamesByCategory, setNextNamesByCategory] = useState<Record<string, string>>({});
  const [customNextNames, setCustomNextNames] = useState<
    Array<{ id: number; label: string; suggested_next_name: string; station_name: string | null; category: string | null }>
  >([]);
  const [autoItemId, setAutoItemId] = useState<string>("");

  useEffect(() => {
    if (!open) return;
    fetch("/api/reports/analytics", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        if (d.next_item_id) {
          setAutoItemId(String(d.next_item_id));
          if (!record) {
            setForm((prev) => ({ ...prev, purchase_id: String(d.next_item_id) }));
          }
        }
        if (d.last_machine_names) {
          const map: Record<string, string> = {};
          for (const row of d.last_machine_names as Array<{
            category: string;
            suggested_next_name: string | null;
          }>) {
            if (row.suggested_next_name) map[row.category.toLowerCase()] = row.suggested_next_name;
          }
          setNextNamesByCategory(map);
        }
        if (Array.isArray(d.custom_naming_kpis)) {
          setCustomNextNames(
            d.custom_naming_kpis
              .filter((k: { suggested_next_name?: string | null }) => Boolean(k.suggested_next_name))
              .map((k: { id: number; label: string; suggested_next_name: string; station_name: string | null; category: string | null }) => ({
                id: k.id,
                label: k.label,
                suggested_next_name: k.suggested_next_name,
                station_name: k.station_name,
                category: k.category,
              }))
          );
        }
      })
      .catch(() => {});
  }, [open, record]);

  const [form, setForm] = useState({
    purchase_id: "",
    station_name: defaultStation || "",
    category: "Desktop / AIO",
    item_name: "",
    specification: "",
    serial_number: "",
    machine_name: "",
    quantity_purchased: "1",
    quantity_distributed: "1",
    quantity_remaining: "0",
    unit: "pcs",
    supplier_name: "",
    purchase_date: new Date().toISOString().slice(0, 10),
    received_by: "",
    assigned_to: "",
    department: "",
    status: "Active",
    comments: "",
  });

  const suggestedMachineName = nextNamesByCategory[(form.category || "").toLowerCase()] || null;

  useEffect(() => {
    if (!open) return;
    Promise.all([
      fetch("/api/stations", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/categories", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/departments", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([stData, catData, deptData]) => {
        if (stData?.data) {
          setStations(
            stData.data.map((s: { name: string; station_type?: string; total_units?: number }) => ({
              name: s.name,
              subtitle: s.station_type,
              count: s.total_units,
            }))
          );
        }
        if (catData?.data?.length) setCategories(catData.data.map((c: { name: string }) => c.name));
        if (deptData?.data?.length) setDepartments(deptData.data.map((d: { name: string }) => d.name));
      })
      .catch(() => {});

    if (record) {
      setForm({
        purchase_id: record.purchase_id || "",
        station_name: record.station_name || "",
        category: record.category || "Desktop / AIO",
        item_name: record.item_name || "",
        specification: record.specification || "",
        serial_number: record.serial_number || "",
        machine_name: record.machine_name || "",
        quantity_purchased: String(record.quantity_purchased ?? 1),
        quantity_distributed: String(record.quantity_distributed ?? 1),
        quantity_remaining: String(record.quantity_remaining ?? 0),
        unit: record.unit || "pcs",
        supplier_name: record.supplier_name || "",
        purchase_date: record.purchase_date || "",
        received_by: record.received_by || "",
        assigned_to: record.assigned_to || "",
        department: record.department || "",
        status: record.status || "Active",
        comments: record.comments || "",
      });
      setAddingNewStation(false);
    } else {
      setForm({
        purchase_id: "",
        station_name: defaultStation && defaultStation !== "all" ? defaultStation : "",
        category: "Desktop / AIO",
        item_name: "",
        specification: "",
        serial_number: "",
        machine_name: "",
        quantity_purchased: "1",
        quantity_distributed: "1",
        quantity_remaining: "0",
        unit: "pcs",
        supplier_name: "",
        purchase_date: new Date().toISOString().slice(0, 10),
        received_by: "",
        assigned_to: "",
        department: "",
        status: "Active",
        comments: "",
      });
      setAddingNewStation(false);
    }
  }, [open, record, defaultStation]);

  const debouncedSerial = useDebouncedValue(form.serial_number.trim(), 350);

  useEffect(() => {
    if (!open || !debouncedSerial) {
      setSerialConflict(null);
      return;
    }
    let active = true;
    fetch("/api/hardware/check-serials", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ serials: [debouncedSerial], excludeId: record?.id }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active) return;
        const hit = d?.duplicates?.[0];
        if (hit) {
          setSerialConflict(`Already assigned to ${hit.item_name} at ${hit.station_name} (#${hit.id})`);
        } else {
          setSerialConflict(null);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, debouncedSerial, record?.id]);

  const updateField = (key: string, value: string) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "quantity_purchased" || key === "quantity_distributed") {
        const qp = Math.max(0, Number(next.quantity_purchased || 0));
        const qd = Math.max(0, Number(next.quantity_distributed || 0));
        next.quantity_remaining = String(Math.max(0, qp - qd));
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.station_name.trim()) {
      gooeyToast.error("Station Required", { description: "Please select or enter a station." });
      return;
    }
    if (!form.item_name.trim()) {
      gooeyToast.error("Item Name Required", { description: "Please enter the hardware item name." });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/hardware", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? { id: record?.id } : {}),
          ...form,
          quantity_purchased: Number(form.quantity_purchased || 1),
          quantity_distributed: Number(form.quantity_distributed || 0),
          quantity_remaining: Number(form.quantity_remaining || 0),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save hardware record.");

      gooeyToast.success(isEdit ? "Hardware Updated" : "Hardware Added", {
        description: `${form.item_name} saved under ${form.station_name}.`,
      });
      setOpen(false);
      onSuccess?.();
    } catch (err) {
      gooeyToast.error("Save Failed", {
        description: err instanceof Error ? err.message : "Could not save hardware record.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-3xl w-[95vw] max-h-[90vh] overflow-y-auto bg-white p-0 gap-0">
        <DialogHeader className="px-6 pt-5 pb-4 border-b border-slate-100">
          <DialogTitle className="text-base font-semibold text-slate-900">
            {isEdit ? "Edit Hardware Asset" : "Add Hardware Asset"}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            {isEdit
              ? "Update hardware details, assignment, quantities, or station allocation."
              : "Register new hardware under any existing or new DVLA station."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="px-6 py-4 space-y-4">
          {/* Section 1: Location & Asset Details */}
          <div className="rounded-xl bg-slate-50/70 border border-slate-200/70 p-4 space-y-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-dvla-green">
              1. Location & Asset Details
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-medium text-slate-700">Station *</Label>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingNewStation(!addingNewStation);
                      if (!addingNewStation) updateField("station_name", "");
                    }}
                    className="text-[11px] text-dvla-green hover:underline flex items-center gap-0.5 font-medium"
                  >
                    <Plus className="h-3 w-3" />
                    {addingNewStation ? "Choose Existing" : "New Station"}
                  </button>
                </div>
                {addingNewStation ? (
                  <Input
                    value={form.station_name}
                    onChange={(e) => updateField("station_name", e.target.value)}
                    placeholder="e.g. Sunyani - Ultra"
                    className="h-9 text-xs bg-white"
                    required
                  />
                ) : (
                  <StationCombobox
                    value={form.station_name}
                    onChange={(val) => updateField("station_name", val)}
                    options={stations}
                    placeholder="Search a station..."
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Hardware Category *</Label>
                <select
                  value={form.category}
                  onChange={(e) => updateField("category", e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-dvla-green/20"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Item Name *</Label>
                <Input
                  value={form.item_name}
                  onChange={(e) => updateField("item_name", e.target.value)}
                  placeholder="e.g. HP AIO, Canon Scanner, Dermalog"
                  className="h-9 text-xs bg-white"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Specification / Model</Label>
                <Input
                  value={form.specification}
                  onChange={(e) => updateField("specification", e.target.value)}
                  placeholder="e.g. i7 27 Inches, LaserJet Pro 4004dn"
                  className="h-9 text-xs bg-white"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Identification & Stock Counts */}
          <div className="rounded-xl bg-slate-50/70 border border-slate-200/70 p-4 space-y-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-dvla-green">
              2. Identification & Quantities
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-medium text-slate-700">Item ID</Label>
                  {!isEdit && (
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-dvla-green bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5">
                      Auto
                    </span>
                  )}
                </div>
                <Input
                  value={form.purchase_id}
                  onChange={(e) => {
                    if (isEdit) updateField("purchase_id", e.target.value);
                  }}
                  readOnly={!isEdit}
                  placeholder={autoItemId || "Auto-generated (e.g. P907)"}
                  className={`h-9 text-xs font-mono ${
                    !isEdit
                      ? "bg-slate-100 text-slate-700 border-slate-200 cursor-not-allowed"
                      : "bg-white"
                  }`}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Serial Number</Label>
                <Input
                  value={form.serial_number}
                  onChange={(e) => updateField("serial_number", e.target.value)}
                  placeholder="e.g. 8CC4252D5T"
                  className={`h-9 text-xs bg-white font-mono ${serialConflict ? "border-amber-400 focus-visible:ring-amber-400/30" : ""}`}
                />
                {serialConflict && (
                  <p className="text-[10px] text-amber-700 flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    {serialConflict}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Machine / Asset Name</Label>
                <Input
                  value={form.machine_name}
                  onChange={(e) => updateField("machine_name", e.target.value)}
                  placeholder="e.g. WKS-WS580_DVLA or WKS-ENB-02"
                  className="h-9 text-xs bg-white font-mono"
                />
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  {suggestedMachineName && form.machine_name !== suggestedMachineName && (
                    <button
                      type="button"
                      onClick={() => updateField("machine_name", suggestedMachineName)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-dvla-green hover:underline cursor-pointer"
                      title={`Use next sequential name: ${suggestedMachineName}`}
                    >
                      <Sparkles className="h-3 w-3 shrink-0" />
                      <span>Next: <strong className="font-mono">{suggestedMachineName}</strong></span>
                    </button>
                  )}
                  {customNextNames
                    .filter((k) => k.suggested_next_name !== form.machine_name)
                    .slice(0, 3)
                    .map((k) => (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => updateField("machine_name", k.suggested_next_name)}
                        className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-dvla-green hover:bg-emerald-100 cursor-pointer"
                        title={`${k.label}: use ${k.suggested_next_name}`}
                      >
                        <span className="font-mono">{k.suggested_next_name}</span>
                      </button>
                    ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Qty Purchased</Label>
                <Input
                  type="number"
                  min={1}
                  value={form.quantity_purchased}
                  onChange={(e) => updateField("quantity_purchased", e.target.value)}
                  className="h-9 text-xs bg-white"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Qty Distributed</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.quantity_distributed}
                  onChange={(e) => updateField("quantity_distributed", e.target.value)}
                  className="h-9 text-xs bg-white"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Qty Remaining</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.quantity_remaining}
                  onChange={(e) => updateField("quantity_remaining", e.target.value)}
                  className="h-9 text-xs bg-white"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Unit</Label>
                <select
                  value={form.unit}
                  onChange={(e) => updateField("unit", e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                >
                  <option value="pcs">pcs</option>
                  <option value="roll">roll</option>
                  <option value="set">set</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 3: Procurement, Status & Custody */}
          <div className="rounded-xl bg-slate-50/70 border border-slate-200/70 p-4 space-y-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-dvla-green">
              3. Procurement, Status & Custody
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Supplier / Source</Label>
                <Input
                  value={form.supplier_name}
                  onChange={(e) => updateField("supplier_name", e.target.value)}
                  placeholder="e.g. STORES(PROCUREMENT)"
                  className="h-9 text-xs bg-white"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Purchase / Delivery Date</Label>
                <Input
                  type="date"
                  value={form.purchase_date}
                  onChange={(e) => updateField("purchase_date", e.target.value)}
                  className="h-9 text-xs bg-white"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Status / Condition</Label>
                <select
                  value={form.status}
                  onChange={(e) => updateField("status", e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800"
                >
                  {STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Department</Label>
                <select
                  value={form.department}
                  onChange={(e) => updateField("department", e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-dvla-green/20"
                >
                  <option value="">Select department...</option>
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                  {form.department && !departments.includes(form.department) && (
                    <option value={form.department}>{form.department}</option>
                  )}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Received By</Label>
                <Input
                  value={form.received_by}
                  onChange={(e) => updateField("received_by", e.target.value)}
                  placeholder="e.g. Adenta Station, IT (Mr. Anafo)"
                  className="h-9 text-xs bg-white"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Assigned To (Person / Dept)</Label>
                <Input
                  value={form.assigned_to}
                  onChange={(e) => updateField("assigned_to", e.target.value)}
                  placeholder="e.g. PME - Deputy Director, Audit"
                  className="h-9 text-xs bg-white"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-slate-700">Comments / Remarks</Label>
              <textarea
                rows={2}
                value={form.comments}
                onChange={(e) => updateField("comments", e.target.value)}
                placeholder="Replacement notes, procurement remarks, warranty or damage details..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-[11px] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-dvla-green/20"
              />
            </div>
          </div>

          <DialogFooter className="pt-3 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOpen(false)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={saving}
              className="bg-dvla-green hover:bg-dvla-green-light text-white text-xs gap-1.5"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isEdit ? "Save Changes" : "Add Hardware"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
