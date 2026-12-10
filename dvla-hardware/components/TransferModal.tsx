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
import { ArrowRightLeft, RotateCcw, UserCheck, Loader2, ArrowRight, Monitor } from "lucide-react";

export type TransferMode = "transfer" | "user_transfer" | "return_to_store";

export interface TransferAssetSummary {
  id: number;
  item_name: string;
  category?: string | null;
  machine_name?: string | null;
  serial_number?: string | null;
  specification?: string | null;
  station_name?: string | null;
  comments?: string | null;
}

interface TransferModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itemIds: number[];
  summaryLabel: string;
  initialMode?: TransferMode;
  currentCustodian?: string | null;
  currentStation?: string | null;
  currentMachineName?: string | null;
  currentCategory?: string | null;
  currentNotes?: string | null;
  assets?: TransferAssetSummary[];
  onSuccess?: (receipt?: HandoverReceiptData) => void;
}

export function TransferModal({
  open,
  onOpenChange,
  itemIds,
  summaryLabel,
  initialMode = "user_transfer",
  currentCustodian,
  currentStation,
  currentMachineName,
  currentCategory,
  currentNotes,
  assets,
  onSuccess,
}: TransferModalProps) {
  const [mode, setMode] = useState<TransferMode>(initialMode);
  const [stations, setStations] = useState<StationComboboxOption[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [stationName, setStationName] = useState("");
  const [status, setStatus] = useState("Reassigned");
  const [receivedBy, setReceivedBy] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [notes, setNotes] = useState("");
  const [deviceCondition, setDeviceCondition] = useState("Good");

  // New user credentials (for user_transfer mode)
  const [toUser, setToUser] = useState("");
  const [toUserStaffId, setToUserStaffId] = useState("");
  const [toUserDepartment, setToUserDepartment] = useState("");
  const [toUserContact, setToUserContact] = useState("");
  const [newMachineName, setNewMachineName] = useState("");

  const [saving, setSaving] = useState(false);

  const resolvedStation = currentStation || assets?.[0]?.station_name || "";
  const resolvedMachineName = currentMachineName || assets?.[0]?.machine_name || "";
  const resolvedNotes = currentNotes || assets?.[0]?.comments || "";

  useEffect(() => {
    setMode(initialMode);
    if (open) {
      setStationName(resolvedStation);
      setNewMachineName(resolvedMachineName);
      setNotes(resolvedNotes);
    }
  }, [initialMode, open, resolvedStation, resolvedMachineName, resolvedNotes]);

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

    fetch("/api/departments", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.data?.length) setDepartments(d.data.map((x: { name: string }) => x.name));
      })
      .catch(() => {});
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "transfer" && !stationName.trim()) {
      gooeyToast.error("Destination Required", { description: "Select the target station." });
      return;
    }
    if (mode === "user_transfer" && !toUser.trim()) {
      gooeyToast.error("New User Required", {
        description: "Enter the full name of the new user receiving this device.",
      });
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
          station_name:
            mode === "return_to_store"
              ? "Central Store"
              : stationName.trim() || currentStation || "",
          status: mode === "return_to_store" ? "In Store" : status,
          received_by: receivedBy.trim() || null,
          assigned_to: assignedTo.trim() || null,
          to_user: mode === "user_transfer" ? toUser.trim() : null,
          to_user_staff_id: mode === "user_transfer" ? toUserStaffId.trim() || null : null,
          to_user_department: mode === "user_transfer" ? toUserDepartment.trim() || null : null,
          to_user_contact: mode === "user_transfer" ? toUserContact.trim() || null : null,
          machine_name:
            mode === "user_transfer" && newMachineName.trim() && newMachineName.trim() !== (currentMachineName || "")
              ? newMachineName.trim()
              : null,
          device_condition: deviceCondition,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Transfer failed.");

      gooeyToast.success(
        mode === "return_to_store"
          ? "Returned to Central Store"
          : mode === "user_transfer"
          ? "Transferred to New User"
          : "Hardware Transferred",
        {
          description:
            mode === "user_transfer"
              ? `${data.affected ?? itemIds.length} asset(s) reassigned to ${toUser.trim()} with trace history logged.`
              : `${data.affected ?? itemIds.length} asset(s) moved to ${data.station_name}.`,
        }
      );

      setStationName("");
      setReceivedBy("");
      setAssignedTo("");
      setToUser("");
      setToUserStaffId("");
      setToUserDepartment("");
      setToUserContact("");
      setNewMachineName("");
      setDeviceCondition("Good");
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
      <DialogContent className="sm:max-w-xl bg-white p-0 gap-0 max-h-[92vh] overflow-y-auto">
        <DialogHeader className="px-6 pt-5 pb-4 border-b border-slate-100">
          <DialogTitle className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <span
              className={`h-7 w-7 rounded-lg flex items-center justify-center ${
                mode === "return_to_store"
                  ? "bg-blue-50 text-blue-600"
                  : mode === "user_transfer"
                  ? "bg-emerald-50 text-dvla-green"
                  : "bg-dvla-green/10 text-dvla-green"
              }`}
            >
              {mode === "return_to_store" ? (
                <RotateCcw className="h-3.5 w-3.5" />
              ) : mode === "user_transfer" ? (
                <UserCheck className="h-3.5 w-3.5" />
              ) : (
                <ArrowRightLeft className="h-3.5 w-3.5" />
              )}
            </span>
            {mode === "return_to_store"
              ? "Return to Central Store"
              : mode === "user_transfer"
              ? "Transfer Hardware to Another User"
              : "Transfer Hardware to Station"}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Reassign <strong>{summaryLabel}</strong> with full user-to-user trace mapping.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="px-6 py-4 space-y-4">
          {/* 3-Tab Mode Selector */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setMode("user_transfer")}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === "user_transfer" ? "bg-white text-dvla-green shadow-xs font-semibold" : "text-slate-600"
              }`}
            >
              Transfer to User
            </button>
            <button
              type="button"
              onClick={() => setMode("transfer")}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === "transfer" ? "bg-white text-dvla-green shadow-xs font-semibold" : "text-slate-600"
              }`}
            >
              Transfer Station
            </button>
            <button
              type="button"
              onClick={() => setMode("return_to_store")}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === "return_to_store" ? "bg-white text-blue-700 shadow-xs font-semibold" : "text-slate-600"
              }`}
            >
              Return to Store
            </button>
          </div>

          {/* USER-TO-USER TRANSFER MODE */}
          {mode === "user_transfer" && (
            <>
              {/* Hardware / Machine Being Transferred Summary */}
              {assets && assets.length > 0 && (
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Monitor className="h-3.5 w-3.5 text-dvla-green" />
                    Device{assets.length > 1 ? `s (${assets.length})` : ""} Being Transferred
                  </div>
                  <div className="max-h-28 overflow-y-auto space-y-1.5">
                    {assets.map((a) => (
                      <div
                        key={a.id}
                        className="rounded-lg bg-white border border-slate-200/80 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {a.machine_name && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 font-mono font-bold text-dvla-green text-[11px]">
                                {a.machine_name}
                              </span>
                            )}
                            <span className="font-semibold text-slate-900 truncate">{a.item_name}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                            {[
                              a.category,
                              a.specification,
                              a.serial_number ? `S/N: ${a.serial_number}` : null,
                            ]
                              .filter(Boolean)
                              .join(" • ")}
                          </div>
                        </div>
                        {a.station_name && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                            {a.station_name}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(currentCustodian || currentStation) && (
                <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-700 block">
                      Current Custodian (From)
                    </span>
                    <span className="font-semibold text-slate-900">
                      {currentCustodian || "Unassigned"}
                    </span>
                    {currentStation && (
                      <span className="text-slate-500 ml-1.5">• {currentStation}</span>
                    )}
                  </div>
                  <ArrowRight className="h-4 w-4 text-amber-600 shrink-0 hidden sm:block" />
                  <div className="text-right">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 block">
                      New Custodian (To)
                    </span>
                    <span className="font-semibold text-dvla-green">
                      {toUser.trim() || "Enter new user below"}
                    </span>
                  </div>
                </div>
              )}

              <div className="rounded-xl bg-slate-50/70 border border-slate-200/70 p-4 space-y-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-dvla-green">
                  1. New User Credentials
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">New User Full Name *</Label>
                    <Input
                      required
                      value={toUser}
                      onChange={(e) => setToUser(e.target.value)}
                      placeholder="e.g. Kwame Mensah"
                      className="h-9 text-xs bg-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">Staff / Employee ID</Label>
                    <Input
                      value={toUserStaffId}
                      onChange={(e) => setToUserStaffId(e.target.value)}
                      placeholder="e.g. DVLA-IT-0412"
                      className="h-9 text-xs bg-white font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">Department / Unit</Label>
                    <Input
                      list="dvla-hw-departments-list"
                      value={toUserDepartment}
                      onChange={(e) => setToUserDepartment(e.target.value)}
                      placeholder="Select or type department..."
                      className="h-9 text-xs bg-white"
                    />
                    <datalist id="dvla-hw-departments-list">
                      {departments.map((d) => (
                        <option key={d} value={d} />
                      ))}
                    </datalist>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">Phone / Official Email</Label>
                    <Input
                      value={toUserContact}
                      onChange={(e) => setToUserContact(e.target.value)}
                      placeholder="e.g. 024xxxxxxx or user@dvla.gov.gh"
                      className="h-9 text-xs bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50/70 border border-slate-200/70 p-4 space-y-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-dvla-green">
                  2. Station, Machine Name &amp; Reason
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">
                      Station (keep current or change)
                    </Label>
                    <StationCombobox
                      value={stationName}
                      onChange={setStationName}
                      options={stations}
                      placeholder={currentStation || "Keep current station..."}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">
                      New Machine Name (optional)
                    </Label>
                    <Input
                      value={newMachineName}
                      onChange={(e) => setNewMachineName(e.target.value)}
                      placeholder="e.g. WKS-WS045_DVLA"
                      className="h-9 text-xs bg-white font-mono"
                    />
                  </div>
                </div>

                {/* Condition & Status */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">Device Condition</Label>
                    <select
                      value={deviceCondition}
                      onChange={(e) => setDeviceCondition(e.target.value)}
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                    >
                      <option value="Good">Good (Working)</option>
                      <option value="Fair">Fair (Minor Wear)</option>
                      <option value="Needs Service">Needs Service</option>
                      <option value="Damaged">Damaged / Faulty</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">Status</Label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                    >
                      <option value="Reassigned">Reassigned</option>
                      <option value="Active">Active</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Handover Reason / Notes</Label>
                  <Input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Previous officer transferred / role change"
                    className="h-9 text-xs bg-white"
                  />
                </div>
              </div>
            </>
          )}

          {/* STATION TRANSFER MODE */}
          {mode === "transfer" && (
            <div className="rounded-xl bg-slate-50/70 border border-slate-200/70 p-4 space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-dvla-green">
                1. Destination &amp; Status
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

          {/* STATION TRANSFER & RETURN DETAILS */}
          {mode !== "user_transfer" && (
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
          )}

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
              {mode === "return_to_store"
                ? "Confirm Return"
                : mode === "user_transfer"
                ? "Confirm User Transfer"
                : "Confirm Transfer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
