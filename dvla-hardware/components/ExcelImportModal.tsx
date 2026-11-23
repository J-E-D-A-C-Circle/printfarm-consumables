"use client";

import { useState, useRef } from "react";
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
import { gooeyToast } from "@/components/ui/gooey-toast";
import { Upload, FileSpreadsheet, AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import * as XLSX from "xlsx-js-style";

interface ParsedImportRow {
  item_name: string;
  category: string;
  specification: string;
  serial_number: string;
  machine_name: string;
  supplier_name: string;
  purchase_date: string;
  purchase_id: string;
  quantity: number;
  isDuplicate?: boolean;
  duplicateNote?: string;
}

interface ExcelImportModalProps {
  children: React.ReactNode;
  onSuccess?: () => void;
}

function pickField(row: Record<string, unknown>, candidates: string[]): string {
  const keys = Object.keys(row);
  for (const cand of candidates) {
    const match = keys.find((k) => k.toLowerCase().replace(/[^a-z0-9]/g, "").includes(cand));
    if (match && row[match] !== undefined && row[match] !== null) {
      return String(row[match]).trim();
    }
  }
  return "";
}

export function ExcelImportModal({ children, onSuccess }: ExcelImportModalProps) {
  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<ParsedImportRow[]>([]);
  const [checking, setChecking] = useState(false);
  const [importing, setImporting] = useState(false);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setFileName(file.name);
    setChecking(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });

      const parsed: ParsedImportRow[] = raw
        .map((r) => ({
          item_name: pickField(r, ["itemname", "item", "product", "hardware", "model", "name"]),
          category: pickField(r, ["category", "type"]) || "Desktop / AIO",
          specification: pickField(r, ["spec", "description"]),
          serial_number: pickField(r, ["serial", "sn"]),
          machine_name: pickField(r, ["machine", "hostname", "assetname"]),
          supplier_name: pickField(r, ["supplier", "vendor", "source"]) || "STORES(PROCUREMENT)",
          purchase_date:
            pickField(r, ["purchasedate", "date", "receiveddate"]) ||
            new Date().toISOString().slice(0, 10),
          purchase_id: pickField(r, ["purchaseid", "batch", "po"]),
          quantity: Math.max(1, Number(pickField(r, ["qty", "quantity"]) || 1)),
        }))
        .filter((r) => r.item_name);

      // Check intra-file and DB duplicates
      const seen = new Set<string>();
      const serials = parsed.map((p) => p.serial_number).filter(Boolean);
      const dbDupsMap = new Map<string, string>();

      if (serials.length > 0) {
        const res = await fetch("/api/hardware/check-serials", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ serials }),
        });
        if (res.ok) {
          const d = await res.json();
          for (const dup of d.duplicates || []) {
            dbDupsMap.set(
              String(dup.serial_number).toLowerCase(),
              `Exists at ${dup.station_name}`
            );
          }
        }
      }

      const checked = parsed.map((p) => {
        if (!p.serial_number) return p;
        const lower = p.serial_number.toLowerCase();
        if (dbDupsMap.has(lower)) {
          return { ...p, isDuplicate: true, duplicateNote: dbDupsMap.get(lower) };
        }
        if (seen.has(lower)) {
          return { ...p, isDuplicate: true, duplicateNote: "Duplicate in file" };
        }
        seen.add(lower);
        return p;
      });

      setRows(checked);
      if (checked.length === 0) {
        gooeyToast.error("No Valid Rows Found", {
          description: "Make sure your sheet has an Item Name / Item column.",
        });
      }
    } catch {
      gooeyToast.error("Could Not Read File", { description: "Please upload a valid .xlsx or .csv file." });
    } finally {
      setChecking(false);
    }
  };

  const duplicateCount = rows.filter((r) => r.isDuplicate).length;
  const rowsToImport = skipDuplicates ? rows.filter((r) => !r.isDuplicate) : rows;

  const handleImport = async () => {
    if (rowsToImport.length === 0) return;
    setImporting(true);
    try {
      // Group by item_name + category + specification + supplier_name for clean bulk stock-in
      const groups = new Map<string, ParsedImportRow[]>();
      for (const r of rowsToImport) {
        const key = `${r.category}||${r.item_name}||${r.specification}||${r.supplier_name}||${r.purchase_date}`;
        const list = groups.get(key) || [];
        list.push(r);
        groups.set(key, list);
      }

      let totalInserted = 0;
      for (const groupRows of groups.values()) {
        const head = groupRows[0];
        const res = await fetch("/api/stocks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            category: head.category,
            item_name: head.item_name,
            specification: head.specification,
            supplier_name: head.supplier_name,
            purchase_date: head.purchase_date,
            allow_duplicates: !skipDuplicates,
            items: groupRows.map((g) => ({
              serial_number: g.serial_number,
              machine_name: g.machine_name,
              purchase_id: g.purchase_id,
              quantity: g.quantity,
            })),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Import failed.");
        totalInserted += Number(data.inserted || 0);
      }

      gooeyToast.success("Excel Import Complete", {
        description: `Imported ${totalInserted} hardware record(s) into Central Store.`,
      });
      setRows([]);
      setFileName("");
      setOpen(false);
      onSuccess?.();
    } catch (err) {
      gooeyToast.error("Import Failed", {
        description: err instanceof Error ? err.message : "Could not import rows.",
      });
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto bg-white">
        <DialogHeader>
          <DialogTitle className="text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-dvla-green" />
            Import Hardware from Excel / CSV
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Upload an `.xlsx` or `.csv` procurement sheet. Columns like <strong>Item Name</strong>, <strong>Category</strong>, <strong>Specification</strong>, <strong>Serial Number</strong>, <strong>Machine Name</strong>, and <strong>Supplier</strong> are auto-detected.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-1">
          <div
            onClick={() => fileRef.current?.click()}
            className="border-2 border-dashed border-slate-200 hover:border-dvla-green rounded-xl p-6 text-center cursor-pointer transition-colors bg-slate-50/50"
          >
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
                e.target.value = "";
              }}
            />
            {checking ? (
              <div className="text-xs text-slate-500">
                <Loader2 className="h-6 w-6 animate-spin mx-auto text-dvla-green mb-2" />
                Parsing spreadsheet and checking serial numbers...
              </div>
            ) : (
              <>
                <Upload className="h-7 w-7 mx-auto text-dvla-green mb-2" />
                <div className="text-xs font-medium text-slate-800">
                  {fileName ? `Loaded: ${fileName}` : "Click to select an Excel (.xlsx) or CSV file"}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Up to 500 devices per upload • Automatic duplicate serial validation
                </div>
              </>
            )}
          </div>

          {rows.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5" /> {rows.length - duplicateCount} ready
                  </span>
                  {duplicateCount > 0 && (
                    <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                      <AlertTriangle className="h-3.5 w-3.5" /> {duplicateCount} duplicate serial(s)
                    </span>
                  )}
                </div>

                {duplicateCount > 0 && (
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={skipDuplicates}
                      onChange={(e) => setSkipDuplicates(e.target.checked)}
                      className="accent-dvla-green"
                    />
                    Skip duplicate serial numbers automatically
                  </label>
                )}
              </div>

              <div className="max-h-60 overflow-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                    <tr>
                      <th className="py-2 px-2.5">Item</th>
                      <th className="py-2 px-2.5">Category</th>
                      <th className="py-2 px-2.5">Serial Number</th>
                      <th className="py-2 px-2.5">Supplier</th>
                      <th className="py-2 px-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.slice(0, 100).map((r, idx) => (
                      <tr key={idx} className={r.isDuplicate ? "bg-amber-50/70" : "bg-white"}>
                        <td className="py-1.5 px-2.5 font-medium text-slate-800">{r.item_name}</td>
                        <td className="py-1.5 px-2.5 text-slate-600">{r.category}</td>
                        <td className="py-1.5 px-2.5 font-mono text-slate-700">{r.serial_number || "—"}</td>
                        <td className="py-1.5 px-2.5 text-slate-500">{r.supplier_name}</td>
                        <td className="py-1.5 px-2.5">
                          {r.isDuplicate ? (
                            <span className="text-amber-700 font-medium">{r.duplicateNote}</span>
                          ) : (
                            <span className="text-emerald-700">Valid</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="pt-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)} className="text-xs">
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={importing || rowsToImport.length === 0}
            onClick={handleImport}
            className="bg-dvla-green hover:bg-dvla-green-light text-white text-xs gap-1.5"
          >
            {importing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Import {rowsToImport.length} Record{rowsToImport.length === 1 ? "" : "s"} to Store
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
