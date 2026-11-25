"use client";

import React, { useState } from "react";
import { Upload, X, FileSpreadsheet, CheckCircle2, Loader2, ShieldAlert } from "lucide-react";

export function ImportExcelModal({
  onClose,
  onImported,
}: {
  onClose: () => void;
  onImported: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{
    imported: number;
    skippedDuplicates: number;
    sampleSkipped?: { station_name: string; service_type: string; date_range: string; confirmed_prints: number }[];
    rawCount: number;
    sheetSummary: { sheet: string; count: number }[];
  } | null>(null);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setLoading(true);
    setError("");

    const fd = new FormData();
    fd.append("file", file);
    fd.append("skipDuplicates", String(skipDuplicates));

    try {
      const res = await fetch("/api/records/import", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Import failed");
        setLoading(false);
        return;
      }
      setResult(data);
      setLoading(false);
      onImported();
    } catch {
      setError("Network error during upload");
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 bg-[#004D2C] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="text-base font-bold">Import Production Excel</h2>
              <p className="text-xs text-emerald-200">
                Auto-arranges DATES &amp; STATIONS sheets with Duplicate Batch Guard
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {result ? (
            <div className="space-y-4 text-center py-2">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {result.imported.toLocaleString()} New Records Imported
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Parsed {result.rawCount.toLocaleString()} raw rows across {result.sheetSummary.length} sheet(s).
                </p>
              </div>

              {result.skippedDuplicates > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-left text-xs text-amber-900 space-y-1.5">
                  <div className="font-bold flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                    Duplicate Guard skipped {result.skippedDuplicates.toLocaleString()} existing batch(es)
                  </div>
                  {result.sampleSkipped && result.sampleSkipped.length > 0 && (
                    <ul className="list-disc pl-5 text-[11px] text-amber-800 space-y-0.5">
                      {result.sampleSkipped.map((s, i) => (
                        <li key={i}>
                          {s.station_name} ({s.service_type}) {s.date_range ? `· ${s.date_range}` : ""} · {s.confirmed_prints} prints
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="bg-slate-50 rounded-xl p-3 text-left text-xs space-y-1 border border-slate-200">
                {result.sheetSummary.map((s) => (
                  <div key={s.sheet} className="flex justify-between">
                    <span className="font-medium text-slate-700">{s.sheet}</span>
                    <span className="font-semibold text-emerald-700">{s.count} rows</span>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 bg-[#004D2C] hover:bg-[#006B3F] text-white rounded-xl text-sm font-semibold"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleUpload} className="space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                  {error}
                </div>
              )}

              <label className="block border-2 border-dashed border-slate-300 hover:border-[#004D2C] rounded-2xl p-6 text-center cursor-pointer transition-colors bg-slate-50/70">
                <Upload className="w-8 h-8 text-[#004D2C] mx-auto mb-2" />
                <div className="text-sm font-semibold text-slate-800">
                  {file ? file.name : "Click to select .xlsx, .xls, or .csv file"}
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  Automatically arranges Production Records (DATES) into the unified Station sheet structure
                </div>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                  className="mt-0.5 accent-[#004D2C]"
                />
                <div className="text-xs">
                  <div className="font-bold text-[#004D2C]">
                    Duplicate Batch Guard (Recommended)
                  </div>
                  <div className="text-slate-600">
                    Automatically skip batches whose Station, Service Type, Date Range, and Confirmed Prints already exist in the database.
                  </div>
                </div>
              </label>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!file || loading}
                  className="px-5 py-2 text-sm font-semibold bg-[#004D2C] hover:bg-[#006B3F] text-white rounded-xl flex items-center gap-2 disabled:opacity-50"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  Import &amp; Arrange
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
