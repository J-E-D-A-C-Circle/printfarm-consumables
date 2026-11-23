"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { gooeyToast } from "@/components/ui/gooey-toast";
import { StationCombobox, StationComboboxOption } from "@/components/StationCombobox";
import { HandoverReceiptData } from "@/components/HandoverReceiptModal";
import { ArrowRightLeft, RotateCcw, Loader2 } from "lucide-react";

interface TransferModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itemIds: number[];
  summaryLabel: string;
  initialMode?: "transfer" | "return_to_store";
  onSuccess?: (receipt?: HandoverReceiptData) => void;
}

export function TransferModal({
  open,
  onOpenChange,
  itemIds,
  summaryLabel,
  initialMode = "transfer",
  onSuccess,
}: TransferModalProps) {
  const [mode, setMode] = useState<"transfer" | "return_to_store">(initialMode);
  const [stations, setStations] = useState<StationComboboxOption[]>([]);
  const [stationName, setStationName] = useState("");
  const [status, setStatus] = useState("Reassigned");
  const [receivedBy, setReceivedBy] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode, open]);

  useEffect(() => {
    if (!open) return;
    fetch("/api/stations", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        const list = (d.data || [])
          .filter((s: { name: string }) => s.name !== "Central Store")
          .map((s: { name: string; station_type?: string; total_units?: number }) => ({
            name: s.name,
            subtitle: s.station_type,
            count: s.total_units,
          }));
        setStations(list);
      })
      .catch(() => {});
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "transfer" && !stationName.trim()) {
      gooeyToast.error("Destination Required", { description: "Select the target station." });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/hardware/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: itemIds,
          mode,
          station_name: mode === "return_to_store" ? "Central Store" : stationName.trim(),
          status: mode === "return_to_store" ? "In Store" : status,
          received_by: receivedBy.trim() || null,
          assigned_to: assignedTo.trim() || null,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Transfer failed.");

      gooeyToast.success(
        mode === "return_to_store" ? "Returned to Central Store" : "Hardware Transferred",
        {
          description: `${data.affected ?? itemIds.length} asset(s) moved to ${data.station_name}.`,
        }
      );

      setStationName("");
      setReceivedBy("");
      setAssignedTo("");
      setNotes("");
      onOpenChange(false);
      onSuccess?.(data.receipt);
    } catch (err) {
      gooeyToast.error("Transfer Failed", {
        description: err instanceof Error ? err.message : "Could not complete transfer.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg bg-white p-0 gap-0">
        <DialogHeader className="px-6 pt-5 pb-4 border-b border-slate-100">
          <DialogTitle className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <span
              className={`h-7 w-7 rounded-lg flex items-center justify-center ${
                mode === "return_to_store"
                  ? "bg-blue-50 text-blue-600"
                  : "bg-dvla-green/10 text-dvla-green"
              }`}
            >
              {mode === "return_to_store" ? (
                <RotateCcw className="h-3.5 w-3.5" />
              ) : (
                <ArrowRightLeft className="h-3.5 w-3.5" />
              )}
            </span>
            {mode === "return_to_store" ? "Return to Central Store" : "Transfer Hardware"}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Move <strong>{summaryLabel}</strong> with full chain-of-custody tracking.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="px-6 py-4 space-y-4">
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setMode("transfer")}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                mode === "transfer" ? "bg-white text-dvla-green shadow-xs" : "text-slate-600"
              }`}
            >
              Transfer to Station
            </button>
            <button
              type="button"
              onClick={() => setMode("return_to_store")}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                mode === "return_to_store" ? "bg-white text-blue-700 shadow-xs" : "text-slate-600"
              }`}
            >
              Return to Store
            </button>
          </div>

          {mode === "transfer" && (
            <div className="rounded-xl bg-slate-50/70 border border-slate-200/70 p-4 space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-dvla-green">
                1. Destination & Status
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-medium text-slate-700">Destination Station *</Label>
                  <StationCombobox
                    value={stationName}
                    onChange={setStationName}
                    options={stations}
                    placeholder="Search destination station..."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">New Status</Label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                  >
                    <option value="Reassigned">Reassigned</option>
                    <option value="Active">Active</option>
                    <option value="Reserved">Reserved</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          <div className="rounded-xl bg-slate-50/70 border border-slate-200/70 p-4 space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-dvla-green">
              {mode === "transfer" ? "2. Custody & Reason" : "Return Details"}
            </div>

            <div className={`grid grid-cols-1 ${mode === "transfer" ? "sm:grid-cols-2" : ""} gap-3`}>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">
                  {mode === "return_to_store" ? "Received at Store By" : "Received By"}
                </Label>
                <Input
                  value={receivedBy}
                  onChange={(e) => setReceivedBy(e.target.value)}
                  placeholder="Officer name"
                  className="h-9 text-xs bg-white"
                />
              </div>
              {mode === "transfer" && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Assigned To</Label>
                  <Input
                    value={assignedTo}
                    onChange={(e) => setAssignedTo(e.target.value)}
                    placeholder="Dept / Staff"
                    className="h-9 text-xs bg-white"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-slate-700">Transfer / Return Reason</Label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Relocated for licensing peak, returned for repair"
                className="h-9 text-xs bg-white"
              />
            </div>
          </div>

          <DialogFooter className="pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="text-xs">
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={saving}
              className="bg-dvla-green hover:bg-dvla-green-light text-white text-xs gap-1.5"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {mode === "return_to_store" ? "Confirm Return" : "Confirm Transfer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
