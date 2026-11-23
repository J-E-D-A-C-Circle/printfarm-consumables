"use client";

import { useState, useEffect, useMemo } from "react";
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
import { Loader2, Plus, Trash2, ListPlus, TableProperties, Info, AlertTriangle } from "lucide-react";
import { useDebouncedValue } from "@/lib/useUserRole";

interface BulkRow {
  serial_number: string;
  machine_name: string;
}

interface BulkStockModalProps {
  children: React.ReactNode;
  onSuccess?: () => void;
}

export function BulkStockModal({ children, onSuccess }: BulkStockModalProps) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<"paste" | "rows">("paste");

  const [categories, setCategories] = useState<string[]>([
    "Desktop / AIO",
    "Laptop",
    "Printer",
    "Scanner",
    "Biometric & Capture",
    "Camera & Tripod",
    "UPS & Power",
    "Networking",
    "Cables & Accessories",
  ]);
  const [suppliers, setSuppliers] = useState<string[]>([]);

  // Shared batch fields
  const [category, setCategory] = useState("Desktop / AIO");
  const [itemName, setItemName] = useState("");
  const [specification, setSpecification] = useState("");
  const [supplierName, setSupplierName] = useState("STORES(PROCUREMENT)");
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [purchaseIdPrefix, setPurchaseIdPrefix] = useState("");
  const [receivedBy, setReceivedBy] = useState("");
  const [unit, setUnit] = useState("pcs");
  const [comments, setComments] = useState("");

  // Mode 1: Paste / Barcode scan list (one per line: SERIAL or SERIAL, MACHINE_NAME)
  const [serialPaste, setSerialPaste] = useState("");

  // Mode 2: Dynamic individual rows
  const [quickRowCount, setQuickRowCount] = useState("5");
  const [rows, setRows] = useState<BulkRow[]>([
    { serial_number: "", machine_name: "" },
    { serial_number: "", machine_name: "" },
    { serial_number: "", machine_name: "" },
  ]);

  useEffect(() => {
    if (!open) return;
    Promise.all([
      fetch("/api/categories", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/cms", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/auth/me", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([catData, cmsData, meData]) => {
        if (catData?.data?.length) {
          setCategories(catData.data.map((c: { name: string }) => c.name));
        }
        if (cmsData?.suppliers?.length) {
          setSuppliers(cmsData.suppliers.map((s: { name: string }) => s.name));
        }
        if (meData?.user?.name && !receivedBy) {
          setReceivedBy(meData.user.name);
        }
      })
      .catch(() => {});
  }, [open, receivedBy]);

  const parsedPasteItems = useMemo(() => {
    return serialPaste
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split(/[,\t;]/).map((p) => p.trim());
        return {
          serial_number: parts[0] || "",
          machine_name: parts[1] || "",
        };
      });
  }, [serialPaste]);

  const validRowItems = useMemo(() => {
    return rows.filter((r) => r.serial_number.trim() || r.machine_name.trim());
  }, [rows]);

  const deviceCount = mode === "paste" ? parsedPasteItems.length : Math.max(validRowItems.length, rows.length);

  // Live duplicate serial detection (in-batch + against DB)
  const activeSerials = useMemo(() => {
    const src = mode === "paste" ? parsedPasteItems : rows;
    return src.map((r) => r.serial_number.trim()).filter(Boolean);
  }, [mode, parsedPasteItems, rows]);

  const inBatchDuplicates = useMemo(() => {
    const seen = new Set<string>();
    const dups = new Set<string>();
    for (const s of activeSerials) {
      const k = s.toLowerCase();
      if (seen.has(k)) dups.add(s);
      seen.add(k);
    }
    return Array.from(dups);
  }, [activeSerials]);

  const debouncedSerialsKey = useDebouncedValue(activeSerials.join("|"), 350);
  const [dbDuplicates, setDbDuplicates] = useState<
    Array<{ serial_number: string; station_name: string; item_name: string }>
  >([]);

  useEffect(() => {
    if (!open || !debouncedSerialsKey) {
      setDbDuplicates([]);
      return;
    }
    const serials = debouncedSerialsKey.split("|").filter(Boolean);
    if (serials.length === 0) {
      setDbDuplicates([]);
      return;
    }
    let active = true;
    fetch("/api/hardware/check-serials", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ serials }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active) setDbDuplicates(d?.duplicates || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, debouncedSerialsKey]);

  const removeDuplicateLines = () => {
    const dbSet = new Set(dbDuplicates.map((d) => d.serial_number.toLowerCase()));
    const seen = new Set<string>();
    if (mode === "paste") {
      const cleaned = parsedPasteItems.filter((item) => {
        if (!item.serial_number) return true;
        const lower = item.serial_number.toLowerCase();
        if (dbSet.has(lower) || seen.has(lower)) return false;
        seen.add(lower);
        return true;
      });
      setSerialPaste(
        cleaned.map((c) => (c.machine_name ? `${c.serial_number}, ${c.machine_name}` : c.serial_number)).join("\n")
      );
    } else {
      setRows((prev) =>
        prev.filter((r) => {
          const sn = r.serial_number.trim();
          if (!sn) return true;
          const lower = sn.toLowerCase();
          if (dbSet.has(lower) || seen.has(lower)) return false;
          seen.add(lower);
          return true;
        })
      );
    }
  };

  const handleGenerateRows = () => {
    const count = Math.min(200, Math.max(1, Number(quickRowCount) || 1));
    setRows((prev) => {
      const next = [...prev];
      while (next.length < count) {
        next.push({ serial_number: "", machine_name: "" });
      }
      return next.slice(0, count);
    });
  };

  const handleUpdateRow = (idx: number, field: keyof BulkRow, value: string) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) {
      gooeyToast.error("Item Name Required", { description: "Please enter the hardware item name." });
      return;
    }

    const itemsToSend =
      mode === "paste"
        ? parsedPasteItems
        : validRowItems.length > 0
        ? validRowItems
        : rows;

    if (itemsToSend.length === 0) {
      gooeyToast.error("No Devices Entered", {
        description: "Paste at least one serial number or add rows in the table.",
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/stocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          item_name: itemName.trim(),
          specification: specification.trim(),
          supplier_name: supplierName.trim(),
          purchase_date: purchaseDate,
          purchase_id_prefix: purchaseIdPrefix.trim(),
          received_by: receivedBy.trim(),
          unit,
          comments: comments.trim(),
          items: itemsToSend,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save bulk stock.");

      gooeyToast.success("Bulk Stock Saved & Separated", {
        description: `Created ${data.inserted} individual stock record(s) for ${itemName.trim()} in Central Store.`,
      });

      setItemName("");
      setSpecification("");
      setSerialPaste("");
      setPurchaseIdPrefix("");
      setComments("");
      setRows([
        { serial_number: "", machine_name: "" },
        { serial_number: "", machine_name: "" },
        { serial_number: "", machine_name: "" },
      ]);
      setOpen(false);
      onSuccess?.();
    } catch (err) {
      gooeyToast.error("Bulk Stock-In Failed", {
        description: err instanceof Error ? err.message : "Could not save stock.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-3xl max-h-[92vh] overflow-y-auto bg-white p-0 gap-0">
        <DialogHeader className="px-6 pt-5 pb-4 border-b border-slate-100">
          <DialogTitle className="text-base font-semibold text-slate-900">
            Bulk Add Unused Stock (Auto-Separated)
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Enter shared batch details once and list each device&apos;s serial number. Every device is automatically separated into its own individual stock record.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="px-6 py-4 space-y-4">
          {/* Section 1: Shared Hardware Details */}
          <div className="bg-slate-50/70 border border-slate-200/70 rounded-xl p-4 space-y-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-dvla-green">
              1. Hardware & Batch Details
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Category *</Label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Item Name *</Label>
                <Input
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g. HP AIO, Dermalog, Signotec"
                  className="h-9 text-xs bg-white"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Specification / Model</Label>
                <Input
                  value={specification}
                  onChange={(e) => setSpecification(e.target.value)}
                  placeholder="e.g. i7 27 Inches (Black)"
                  className="h-9 text-xs bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Supplier / Source</Label>
                <Input
                  list="cms-suppliers-list"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="e.g. STORES(PROCUREMENT)"
                  className="h-9 text-xs bg-white"
                />
                <datalist id="cms-suppliers-list">
                  {suppliers.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Date Received</Label>
                <Input
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="h-9 text-xs bg-white"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Received By</Label>
                <Input
                  value={receivedBy}
                  onChange={(e) => setReceivedBy(e.target.value)}
                  placeholder="Store officer name"
                  className="h-9 text-xs bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Item ID Prefix</Label>
                <Input
                  value={purchaseIdPrefix}
                  onChange={(e) => setPurchaseIdPrefix(e.target.value)}
                  placeholder="e.g. ITM-200"
                  className="h-9 text-xs bg-white font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Unit</Label>
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                >
                  <option value="pcs">pcs</option>
                  <option value="roll">roll</option>
                  <option value="set">set</option>
                </select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs font-medium text-slate-700">Batch Remarks / Comments</Label>
                <Input
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  placeholder="Procurement note, warranty info, etc."
                  className="h-9 text-xs bg-white"
                />
              </div>
            </div>
          </div>

          {/* Individual Devices Input Section */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-dvla-green">
                2. Individual Devices & Serial Numbers
              </div>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setMode("paste")}
                  className={`px-3 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors ${
                    mode === "paste"
                      ? "bg-dvla-green text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <ListPlus className="h-3.5 w-3.5" /> Paste / Scan Serials
                </button>
                <button
                  type="button"
                  onClick={() => setMode("rows")}
                  className={`px-3 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors ${
                    mode === "rows"
                      ? "bg-dvla-green text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <TableProperties className="h-3.5 w-3.5" /> Row-by-Row Table
                </button>
              </div>
            </div>

            {mode === "paste" ? (
              <div className="space-y-2">
                <textarea
                  rows={7}
                  value={serialPaste}
                  onChange={(e) => setSerialPaste(e.target.value)}
                  placeholder={`Paste or barcode-scan one serial number per line:\n8CC5491M8V\n8CC5491M3G\n1HF54902J0, WKS-WS601_DVLA\n1HF54902HY, WKS-WS602_DVLA`}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-mono text-slate-800 placeholder:text-[11px] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-dvla-green/20"
                />
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Tip: Optionally add a comma + Machine Name after any serial number.</span>
                  <span className="font-semibold text-dvla-green">
                    {parsedPasteItems.length} separate device(s) detected
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200/80">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-600">Number of devices:</span>
                    <Input
                      type="number"
                      min={1}
                      max={200}
                      value={quickRowCount}
                      onChange={(e) => setQuickRowCount(e.target.value)}
                      className="h-7 w-20 text-xs bg-white"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleGenerateRows}
                      className="h-7 text-xs border-slate-200"
                    >
                      Set Rows
                    </Button>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setRows((prev) => [...prev, { serial_number: "", machine_name: "" }])}
                    className="h-7 text-xs border-slate-200 gap-1"
                  >
                    <Plus className="h-3 w-3 text-dvla-green" /> Add Row
                  </Button>
                </div>

                <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {rows.map((r, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center px-3 py-2 bg-white">
                      <span className="col-span-1 text-[11px] font-mono text-slate-400">#{idx + 1}</span>
                      <Input
                        value={r.serial_number}
                        onChange={(e) => handleUpdateRow(idx, "serial_number", e.target.value)}
                        placeholder="Serial Number"
                        className="col-span-5 h-8 text-xs font-mono"
                      />
                      <Input
                        value={r.machine_name}
                        onChange={(e) => handleUpdateRow(idx, "machine_name", e.target.value)}
                        placeholder="Machine Name (optional)"
                        className="col-span-5 h-8 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                        disabled={rows.length <= 1}
                        className="col-span-1 flex justify-center text-slate-400 hover:text-red-500 disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(inBatchDuplicates.length > 0 || dbDuplicates.length > 0) && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-800">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <div>
                    <div className="font-semibold">Duplicate Serial Number(s) Detected</div>
                    {inBatchDuplicates.length > 0 && (
                      <div>Repeated in list: {inBatchDuplicates.slice(0, 4).join(", ")}</div>
                    )}
                    {dbDuplicates.length > 0 && (
                      <div>
                        Already in system:{" "}
                        {dbDuplicates
                          .slice(0, 3)
                          .map((d) => `${d.serial_number} (${d.station_name})`)
                          .join(", ")}
                        {dbDuplicates.length > 3 ? ` +${dbDuplicates.length - 3} more` : ""}
                      </div>
                    )}
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={removeDuplicateLines}
                  className="h-7 text-[11px] border-amber-300 bg-white text-amber-900 hover:bg-amber-100 shrink-0"
                >
                  Remove Duplicates
                </Button>
              </div>
            )}

            <div className="flex items-start gap-2 rounded-lg bg-emerald-50/70 border border-emerald-200/80 px-3 py-2 text-[11px] text-emerald-800">
              <Info className="h-3.5 w-3.5 mt-0.5 shrink-0 text-emerald-600" />
              <span>
                Saving will create <strong>{deviceCount} separate individual record(s)</strong> in{" "}
                <strong>Central Store (In Store)</strong>, ready to be distributed to any DVLA station individually or in batches.
              </span>
            </div>
          </div>

          <DialogFooter className="pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)} className="text-xs">
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={saving || deviceCount === 0}
              className="bg-dvla-green hover:bg-dvla-green-light text-white text-xs gap-1.5"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save {deviceCount} Separated Device{deviceCount === 1 ? "" : "s"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
