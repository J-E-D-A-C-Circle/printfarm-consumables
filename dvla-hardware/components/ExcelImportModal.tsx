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
import { Badge } from "@/components/ui/badge";
import { gooeyToast } from "@/components/ui/gooey-toast";
import {
  Upload,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  PlusCircle,
  RefreshCw,
  GitCompare,
  Sparkles,
  CopyX,
} from "lucide-react";
import {
  parseHardwareWorkbook,
  type ParsedHardwareRow,
  type ParseWorkbookResult,
} from "@/lib/hardware-excel-parser";

type SyncMode = "safe_sync" | "insert_new_only" | "overwrite_existing";

interface DryRunResponse {
  dryRun: true;
  mode: SyncMode;
  summary: {
    totalParsed: number;
    toInsert: number;
    toEnrich: number;
    toOverwrite: number;
    unchanged: number;
    conflicts: number;
    intraFileDuplicates: number;
    newStations: number;
  };
  newStations: string[];
  samples: {
    toInsert: {
      rowNumber: number;
      station_name: string;
      department: string | null;
      category: string;
      item_name: string;
      specification: string | null;
      serial_number: string | null;
      machine_name: string | null;
      quantity_purchased: number;
    }[];
    toEnrich: {
      rowNumber: number;
      existingId: number;
      item_name: string;
      station_name: string;
      serial_number: string | null;
      machine_name: string | null;
      fieldsToFill: string[];
    }[];
    conflicts: {
      rowNumber: number;
      matchedBy: string;
      existingId: number;
      serial_number: string | null;
      item_name: string;
      serverStation: string;
      excelStation: string;
      serverMachineName: string | null;
      excelMachineName: string | null;
      serverDepartment: string | null;
      excelDepartment: string | null;
      differences: string[];
    }[];
    intraFileDuplicates: {
      rowNumber: number;
      duplicateOfRow: number;
      reason: string;
      item_name: string;
      station_name: string;
      serial_number: string | null;
      machine_name: string | null;
    }[];
  };
}

interface ExcelImportModalProps {
  children: React.ReactNode;
  onSuccess?: () => void;
}

export function ExcelImportModal({ children, onSuccess }: ExcelImportModalProps) {
  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState("");
  const [parsedResult, setParsedResult] = useState<ParseWorkbookResult | null>(null);
  const [mode, setMode] = useState<SyncMode>("safe_sync");
  const [preview, setPreview] = useState<DryRunResponse | null>(null);
  const [activeTab, setActiveTab] = useState<"insert" | "enrich" | "conflicts" | "dups">("insert");
  const [checking, setChecking] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const runDryRun = async (rows: ParsedHardwareRow[], syncMode: SyncMode) => {
    setChecking(true);
    try {
      const res = await fetch("/api/hardware/sync-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows, mode: syncMode, dryRun: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not analyze spreadsheet.");
      setPreview(data);

      // Automatically focus the most relevant tab
      if (data.summary.toInsert > 0) setActiveTab("insert");
      else if (data.summary.conflicts > 0) setActiveTab("conflicts");
      else if (data.summary.toEnrich > 0) setActiveTab("enrich");
      else setActiveTab("dups");
    } catch (err) {
      gooeyToast.error("Preview Failed", {
        description: err instanceof Error ? err.message : "Could not analyze file against database.",
      });
    } finally {
      setChecking(false);
    }
  };

  const handleFile = async (file: File) => {
    setFileName(file.name);
    setChecking(true);
    setPreview(null);
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseHardwareWorkbook(buf);
      setParsedResult(parsed);

      if (parsed.rows.length === 0) {
        gooeyToast.error("No Valid Rows Found", {
          description: "Make sure your sheet has hardware rows with Item Name, Serial Number, or Machine Name.",
        });
        setChecking(false);
        return;
      }

      await runDryRun(parsed.rows, mode);
    } catch {
      gooeyToast.error("Could Not Read File", {
        description: "Please upload a valid .xlsx, .xls, or .csv file.",
      });
      setChecking(false);
    }
  };

  const handleModeChange = async (newMode: SyncMode) => {
    setMode(newMode);
    if (parsedResult && parsedResult.rows.length > 0) {
      await runDryRun(parsedResult.rows, newMode);
    }
  };

  const handleExecuteSync = async () => {
    if (!parsedResult || parsedResult.rows.length === 0) return;
    setImporting(true);
    try {
      const res = await fetch("/api/hardware/sync-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rows: parsedResult.rows,
          mode,
          dryRun: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sync failed.");

      const parts: string[] = [];
      if (data.inserted > 0) parts.push(`${data.inserted} new added`);
      if (data.enriched > 0) parts.push(`${data.enriched} missing fields filled`);
      if (data.overwritten > 0) parts.push(`${data.overwritten} updated (with trace)`);
      if (data.unchanged > 0) parts.push(`${data.unchanged} existing preserved`);

      gooeyToast.success("Hardware Sync Complete", {
        description: parts.length > 0 ? parts.join(" • ") : "All records are already up to date.",
      });

      setParsedResult(null);
      setPreview(null);
      setFileName("");
      setOpen(false);
      onSuccess?.();
    } catch (err) {
      gooeyToast.error("Sync Failed", {
        description: err instanceof Error ? err.message : "Could not sync hardware records.",
      });
    } finally {
      setImporting(false);
    }
  };

  const resetModal = () => {
    setParsedResult(null);
    setPreview(null);
    setFileName("");
  };

  const actionableCount = preview
    ? preview.summary.toInsert +
      (mode === "safe_sync"
        ? preview.summary.toEnrich
        : mode === "overwrite_existing"
          ? preview.summary.toOverwrite
          : 0)
    : 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) resetModal();
      }}
    >
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-4xl w-[95vw] max-h-[92vh] overflow-y-auto bg-white">
        <DialogHeader>
          <DialogTitle className="text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-dvla-green" />
            Smart Excel Sync &amp; Import
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Upload your updated <strong>DVLA Hardware Distribution</strong> workbook (multi-station blocks with merged cells) or a flat procurement spreadsheet. Existing server records are automatically deduplicated by <strong>Serial Number</strong> and <strong>Machine Name</strong> so manual server edits are protected.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-1">
          {/* File Drop Zone */}
          <div
            onClick={() => fileRef.current?.click()}
            className="border-2 border-dashed border-slate-200 hover:border-dvla-green rounded-xl p-5 text-center cursor-pointer transition-colors bg-slate-50/60"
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
              <div className="text-xs text-slate-500 py-2">
                <Loader2 className="h-6 w-6 animate-spin mx-auto text-dvla-green mb-2" />
                Expanding merged cells, detecting stations, and comparing against live server records...
              </div>
            ) : (
              <>
                <Upload className="h-7 w-7 mx-auto text-dvla-green mb-1.5" />
                <div className="text-xs font-medium text-slate-800">
                  {fileName ? `Loaded: ${fileName}` : "Click to select Excel (.xlsx) or CSV workbook"}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Supports full multi-station workbooks (Inward Purchases Log) &amp; flat sheets • Up to 5,000 rows
                </div>
              </>
            )}
          </div>

          {/* Parsed Metadata Banner */}
          {parsedResult && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="bg-white text-slate-700 border-slate-200 text-[10px]">
                  Sheet: {parsedResult.sheetName}
                </Badge>
                <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]">
                  {parsedResult.format === "station_blocks"
                    ? `Multi-Station Workbook (${parsedResult.stationsDetected.length} stations)`
                    : "Flat Table Format"}
                </Badge>
                <span className="text-slate-600 font-medium">
                  {parsedResult.rows.length} hardware rows parsed
                </span>
              </div>
              {preview && preview.newStations.length > 0 && (
                <span className="text-[11px] text-blue-700 font-medium">
                  +{preview.newStations.length} new station(s) will be auto-created
                </span>
              )}
            </div>
          )}

          {/* Sync Mode Selector */}
          {parsedResult && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => handleModeChange("safe_sync")}
                className={`text-left p-3 rounded-xl border transition-all ${
                  mode === "safe_sync"
                    ? "border-dvla-green bg-emerald-50/50 ring-1 ring-dvla-green/30"
                    : "border-slate-200 hover:border-slate-300 bg-white"
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-dvla-green" />
                    Safe Sync
                  </span>
                  <Badge className="bg-dvla-green text-white text-[9px] px-1.5 py-0">
                    Recommended
                  </Badge>
                </div>
                <p className="text-[11px] text-slate-500 leading-snug">
                  Adds new machines &amp; fills only <strong>blank fields</strong> on existing records. Preserves all server edits, renames, transfers &amp; departments.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleModeChange("insert_new_only")}
                className={`text-left p-3 rounded-xl border transition-all ${
                  mode === "insert_new_only"
                    ? "border-blue-600 bg-blue-50/50 ring-1 ring-blue-600/30"
                    : "border-slate-200 hover:border-slate-300 bg-white"
                }`}
              >
                <div className="flex items-center gap-1.5 mb-1">
                  <PlusCircle className="h-3.5 w-3.5 text-blue-600" />
                  <span className="text-xs font-semibold text-slate-900">Insert New Only</span>
                </div>
                <p className="text-[11px] text-slate-500 leading-snug">
                  Strictly adds brand-new machines not yet in the database. Existing records are left 100% untouched.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleModeChange("overwrite_existing")}
                className={`text-left p-3 rounded-xl border transition-all ${
                  mode === "overwrite_existing"
                    ? "border-amber-600 bg-amber-50/50 ring-1 ring-amber-600/30"
                    : "border-slate-200 hover:border-slate-300 bg-white"
                }`}
              >
                <div className="flex items-center gap-1.5 mb-1">
                  <RefreshCw className="h-3.5 w-3.5 text-amber-600" />
                  <span className="text-xs font-semibold text-slate-900">Overwrite with Trace</span>
                </div>
                <p className="text-[11px] text-slate-500 leading-snug">
                  Updates existing records from Excel (station, machine name, specs) and logs every change in movement history.
                </p>
              </button>
            </div>
          )}

          {/* Dry-Run Summary Cards */}
          {preview && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5">
                  <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                    <PlusCircle className="h-3 w-3" /> New to Add
                  </div>
                  <div className="text-xl font-bold text-emerald-900 mt-0.5">
                    {preview.summary.toInsert}
                  </div>
                </div>

                <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-2.5">
                  <div className="text-[11px] text-blue-700 font-medium flex items-center gap-1">
                    <Sparkles className="h-3 w-3" />{" "}
                    {mode === "overwrite_existing" ? "To Update" : "Blank Fields to Fill"}
                  </div>
                  <div className="text-xl font-bold text-blue-900 mt-0.5">
                    {mode === "overwrite_existing"
                      ? preview.summary.toOverwrite
                      : preview.summary.toEnrich}
                  </div>
                </div>

                <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5">
                  <div className="text-[11px] text-amber-700 font-medium flex items-center gap-1">
                    <GitCompare className="h-3 w-3" /> Renamed / Moved Diffs
                  </div>
                  <div className="text-xl font-bold text-amber-900 mt-0.5">
                    {preview.summary.conflicts}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-[11px] text-slate-600 font-medium flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" /> Already Synced
                  </div>
                  <div className="text-xl font-bold text-slate-800 mt-0.5">
                    {preview.summary.unchanged}
                    {preview.summary.intraFileDuplicates > 0 && (
                      <span className="text-[10px] font-normal text-slate-500 ml-1.5">
                        (+{preview.summary.intraFileDuplicates} file dup)
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Detail Preview Tabs */}
              <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("insert")}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    activeTab === "insert"
                      ? "bg-emerald-100 text-emerald-800"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  New Machines ({preview.summary.toInsert})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("enrich")}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    activeTab === "enrich"
                      ? "bg-blue-100 text-blue-800"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  Blank Fields ({preview.summary.toEnrich})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("conflicts")}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    activeTab === "conflicts"
                      ? "bg-amber-100 text-amber-800"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  Server vs Excel Conflicts ({preview.summary.conflicts})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("dups")}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    activeTab === "dups"
                      ? "bg-slate-200 text-slate-800"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  File Duplicates ({preview.summary.intraFileDuplicates})
                </button>
              </div>

              {/* Tab Content */}
              <div className="border border-slate-200 rounded-lg overflow-hidden max-h-60 overflow-y-auto">
                {activeTab === "insert" && (
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-500 sticky top-0 border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-2.5 text-left font-medium">Station</th>
                        <th className="py-2 px-2.5 text-left font-medium">Item / Spec</th>
                        <th className="py-2 px-2.5 text-left font-medium">Serial</th>
                        <th className="py-2 px-2.5 text-left font-medium">Machine Name</th>
                        <th className="py-2 px-2.5 text-left font-medium">Dept</th>
                        <th className="py-2 px-2.5 text-right font-medium">Qty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {preview.samples.toInsert.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-400">
                            No brand-new machines found — all rows already exist on the server.
                          </td>
                        </tr>
                      ) : (
                        preview.samples.toInsert.map((r, i) => (
                          <tr key={i} className="hover:bg-slate-50/70">
                            <td className="py-1.5 px-2.5 font-medium text-slate-800">{r.station_name}</td>
                            <td className="py-1.5 px-2.5 text-slate-700">
                              {r.item_name}
                              {r.specification && (
                                <span className="text-slate-400 ml-1">({r.specification})</span>
                              )}
                            </td>
                            <td className="py-1.5 px-2.5 font-mono text-[11px] text-slate-600">
                              {r.serial_number || "—"}
                            </td>
                            <td className="py-1.5 px-2.5 font-mono text-[11px] text-slate-600">
                              {r.machine_name || "—"}
                            </td>
                            <td className="py-1.5 px-2.5 text-slate-500">{r.department || "—"}</td>
                            <td className="py-1.5 px-2.5 text-right font-medium">{r.quantity_purchased}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}

                {activeTab === "enrich" && (
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-500 sticky top-0 border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-2.5 text-left font-medium">Station</th>
                        <th className="py-2 px-2.5 text-left font-medium">Existing Item</th>
                        <th className="py-2 px-2.5 text-left font-medium">Serial / Machine</th>
                        <th className="py-2 px-2.5 text-left font-medium">Blank Fields to Fill</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {preview.samples.toEnrich.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-slate-400">
                            No blank fields to enrich on existing server records.
                          </td>
                        </tr>
                      ) : (
                        preview.samples.toEnrich.map((e, i) => (
                          <tr key={i} className="hover:bg-slate-50/70">
                            <td className="py-1.5 px-2.5 font-medium text-slate-800">{e.station_name}</td>
                            <td className="py-1.5 px-2.5 text-slate-700">{e.item_name}</td>
                            <td className="py-1.5 px-2.5 font-mono text-[11px] text-slate-600">
                              {e.serial_number || e.machine_name || `#${e.existingId}`}
                            </td>
                            <td className="py-1.5 px-2.5">
                              <div className="flex flex-wrap gap-1">
                                {e.fieldsToFill.map((f) => (
                                  <Badge
                                    key={f}
                                    variant="outline"
                                    className="text-[10px] bg-blue-50 text-blue-700 border-blue-200"
                                  >
                                    {f}
                                  </Badge>
                                ))}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}

                {activeTab === "conflicts" && (
                  <div className="divide-y divide-slate-100">
                    {preview.samples.conflicts.length === 0 ? (
                      <div className="py-6 text-center text-xs text-slate-400">
                        No station or machine-name conflicts between Excel and Server.
                      </div>
                    ) : (
                      <>
                        <div className="px-3 py-2 bg-amber-50/80 text-[11px] text-amber-800 flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          {mode === "overwrite_existing"
                            ? "Overwrite mode is active: these existing records will be updated to match Excel and logged in movement history."
                            : "Server edits are PROTECTED: these machines already exist with a different name/station on the server, so your server values will be kept."}
                        </div>
                        {preview.samples.conflicts.map((c, i) => (
                          <div key={i} className="p-2.5 text-xs hover:bg-slate-50/60">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-slate-800">
                                {c.item_name}{" "}
                                {c.serial_number && (
                                  <span className="font-mono text-[11px] text-slate-500">
                                    (SN: {c.serial_number})
                                  </span>
                                )}
                              </span>
                              <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-700 border-amber-200">
                                Row {c.rowNumber} • Matched by {c.matchedBy.replace("_", " ")}
                              </Badge>
                            </div>
                            <ul className="mt-1 space-y-0.5 text-[11px] text-slate-600">
                              {c.differences.map((d, idx) => (
                                <li key={idx}>• {d}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                )}

                {activeTab === "dups" && (
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-500 sticky top-0 border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-2.5 text-left font-medium">Row</th>
                        <th className="py-2 px-2.5 text-left font-medium">Station</th>
                        <th className="py-2 px-2.5 text-left font-medium">Item</th>
                        <th className="py-2 px-2.5 text-left font-medium">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {preview.samples.intraFileDuplicates.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-slate-400">
                            No duplicate rows detected inside the Excel file.
                          </td>
                        </tr>
                      ) : (
                        preview.samples.intraFileDuplicates.map((d, i) => (
                          <tr key={i} className="bg-slate-50/40">
                            <td className="py-1.5 px-2.5 font-mono text-[11px] text-slate-500">
                              #{d.rowNumber} (dup of #{d.duplicateOfRow})
                            </td>
                            <td className="py-1.5 px-2.5 text-slate-700">{d.station_name}</td>
                            <td className="py-1.5 px-2.5 text-slate-700">{d.item_name}</td>
                            <td className="py-1.5 px-2.5 text-amber-700 flex items-center gap-1">
                              <CopyX className="h-3 w-3 shrink-0" /> {d.reason}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={importing}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleExecuteSync}
            disabled={importing || checking || !preview || actionableCount === 0}
            className="bg-dvla-green hover:bg-dvla-green-dark text-white"
          >
            {importing ? (
              <>
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> Syncing...
              </>
            ) : (
              <>
                Apply Sync ({actionableCount} change{actionableCount === 1 ? "" : "s"})
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
