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
import { Loader2, Send, Plus } from "lucide-react";

interface DistributeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itemIds: number[];
  summaryLabel: string;
  maxQuantity?: number;
  unit?: string;
  onSuccess?: (receipt?: HandoverReceiptData) => void;
}

export function DistributeModal({
  open,
  onOpenChange,
  itemIds,
  summaryLabel,
  maxQuantity = 1,
  unit = "pcs",
  onSuccess,
}: DistributeModalProps) {
  const [stations, setStations] = useState<StationComboboxOption[]>([]);
  const [stationName, setStationName] = useState("");
  const [addingNewStation, setAddingNewStation] = useState(false);
  const [quantity, setQuantity] = useState("1");
  const [receivedBy, setReceivedBy] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [machineName, setMachineName] = useState("");
  const [comments, setComments] = useState("");
  const [saving, setSaving] = useState(false);

  const canPartial = itemIds.length === 1 && maxQuantity > 1;

  useEffect(() => {
    if (!open) return;
    setQuantity(String(maxQuantity || 1));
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
  }, [open, maxQuantity]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stationName.trim()) {
      gooeyToast.error("Target Station Required", { description: "Select or enter the destination station." });
      return;
    }

    const qtyNum = canPartial ? Math.min(maxQuantity, Math.max(1, Number(quantity || 1))) : undefined;

    setSaving(true);
    try {
      const res = await fetch("/api/stocks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: itemIds,
          station_name: stationName.trim(),
          received_by: receivedBy.trim() || null,
          assigned_to: assignedTo.trim() || null,
          machine_name: itemIds.length === 1 ? machineName.trim() || null : null,
          comments: comments.trim() || null,
          quantity: qtyNum,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Distribution failed.");

      gooeyToast.success("Hardware Distributed", {
        description: `Moved ${qtyNum ? `${qtyNum} ${unit}` : `${data.affected ?? itemIds.length} device(s)`} to ${stationName.trim()} as Active.`,
      });
      setStationName("");
      setReceivedBy("");
      setAssignedTo("");
      setMachineName("");
      setComments("");
      setAddingNewStation(false);
      onOpenChange(false);
      onSuccess?.(data.receipt);
    } catch (err) {
      gooeyToast.error("Distribution Failed", {
        description: err instanceof Error ? err.message : "Could not distribute hardware.",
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
            <span className="h-7 w-7 rounded-lg bg-dvla-green/10 text-dvla-green flex items-center justify-center">
              <Send className="h-3.5 w-3.5" />
            </span>
            Distribute to Station
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Assign <strong>{summaryLabel}</strong> from Unused Stock to a DVLA station.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="px-6 py-4 space-y-4">
          {/* Section 1: Destination */}
          <div className="rounded-xl bg-slate-50/70 border border-slate-200/70 p-4 space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-dvla-green">
              1. Destination Station
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-medium text-slate-700">Target Station *</Label>
                <button
                  type="button"
                  onClick={() => {
                    setAddingNewStation(!addingNewStation);
                    setStationName("");
                  }}
                  className="text-[11px] text-dvla-green hover:underline flex items-center gap-0.5 font-medium"
                >
                  <Plus className="h-3 w-3" />
                  {addingNewStation ? "Choose Existing" : "New Station"}
                </button>
              </div>
              {addingNewStation ? (
                <Input
                  value={stationName}
                  onChange={(e) => setStationName(e.target.value)}
                  placeholder="e.g. Sunyani - Ultra"
                  className="h-9 text-xs bg-white"
                  required
                />
              ) : (
                <StationCombobox
                  value={stationName}
                  onChange={setStationName}
                  options={stations}
                  placeholder="Search destination station..."
                />
              )}
            </div>

            {canPartial && (
              <div className="space-y-1.5 bg-blue-50/80 border border-blue-200/80 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-medium text-blue-900">
                    Quantity to Distribute ({unit})
                  </Label>
                  <span className="text-[11px] text-blue-700 font-medium">
                    Available: {maxQuantity} {unit}
                  </span>
                </div>
                <Input
                  type="number"
                  min={1}
                  max={maxQuantity}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="h-8 text-xs bg-white"
                />
                <p className="text-[10px] text-blue-700">
                  Distributing fewer than {maxQuantity} keeps the remaining balance in Central Store.
                </p>
              </div>
            )}
          </div>

          {/* Section 2: Custody & Handover */}
          <div className="rounded-xl bg-slate-50/70 border border-slate-200/70 p-4 space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-dvla-green">
              2. Custody & Handover Details
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Received By</Label>
                <Input
                  value={receivedBy}
                  onChange={(e) => setReceivedBy(e.target.value)}
                  placeholder="Station officer / recipient"
                  className="h-9 text-xs bg-white"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Assigned To (Dept/Staff)</Label>
                <Input
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  placeholder="e.g. Front Desk, Audit"
                  className="h-9 text-xs bg-white"
                />
              </div>
            </div>

            <div className={`grid grid-cols-1 ${itemIds.length === 1 ? "sm:grid-cols-2" : ""} gap-3`}>
              {itemIds.length === 1 && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Machine / Asset Name</Label>
                  <Input
                    value={machineName}
                    onChange={(e) => setMachineName(e.target.value)}
                    placeholder="e.g. WKS-WS590_DVLA"
                    className="h-9 text-xs bg-white font-mono"
                  />
                </div>
              )}
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">Distribution Note</Label>
                <Input
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  placeholder="Delivery or replacement remark"
                  className="h-9 text-xs bg-white"
                />
              </div>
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
              Distribute Now
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
