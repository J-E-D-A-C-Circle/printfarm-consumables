"use client";

import { useEffect, useState } from "react";
import { HardwareRecord } from "@/components/HardwareModal";
import { HandoverReceiptData, HandoverReceiptModal } from "@/components/HandoverReceiptModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { gooeyToast } from "@/components/ui/gooey-toast";
import {
  X,
  MapPin,
  Monitor,
  Barcode,
  Calendar,
  User,
  UserCheck,
  Truck,
  ArrowRightLeft,
  RotateCcw,
  AlertTriangle,
  Printer,
  FileText,
  Clock,
  Loader2,
  CheckCircle2,
} from "lucide-react";

interface MovementRow {
  id: number;
  action: string;
  from_station: string | null;
  to_station: string | null;
  from_status: string | null;
  to_status: string | null;
  quantity: number;
  received_by: string | null;
  assigned_to: string | null;
  from_user?: string | null;
  to_user?: string | null;
  to_user_staff_id?: string | null;
  to_user_department?: string | null;
  to_user_contact?: string | null;
  from_machine_name?: string | null;
  to_machine_name?: string | null;
  device_condition?: string | null;
  accessories?: string | null;
  notes: string | null;
  performed_by: string | null;
  created_at: string;
}

interface AssetDetailDrawerProps {
  record: HardwareRecord | null;
  onClose: () => void;
  canManage?: boolean;
  onTransfer?: (record: HardwareRecord, mode: "transfer" | "user_transfer" | "return_to_store") => void;
  onUpdated?: () => void;
}

function escapeHtml(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function printAssetTag(record: HardwareRecord) {
  const codeText = record.serial_number || record.machine_name || `DVLA-HW-${record.id}`;
  // Generate deterministic scannable-style barcode bars SVG
  const bars: string[] = [];
  let x = 10;
  for (let i = 0; i < codeText.length; i++) {
    const code = codeText.charCodeAt(i);
    for (let b = 0; b < 4; b++) {
      const w = ((code >> b) & 1) ? 3 : 1.5;
      bars.push(`<rect x="${x}" y="4" width="${w}" height="42" fill="#0f172a" />`);
      x += w + (((code >> (b + 2)) & 1) ? 2.5 : 1.5);
    }
  }
  const svgWidth = Math.max(220, x + 10);

  const win = window.open("", "_blank", "width=460,height=340");
  if (!win) return;
  win.document.write(`<!DOCTYPE html>
    <html>
      <head>
        <title>Asset Tag - ${escapeHtml(codeText)}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; display: flex; justify-content: center; padding: 24px; margin: 0; }
          .tag { width: 340px; border: 2px solid #005a32; border-radius: 10px; padding: 14px; }
          .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px; margin-bottom: 10px; }
          .brand { font-size: 11px; font-weight: 800; color: #005a32; letter-spacing: 0.05em; }
          .id { font-size: 10px; font-family: monospace; color: #64748b; }
          .item { font-size: 14px; font-weight: 700; color: #0f172a; }
          .meta { font-size: 11px; color: #475569; margin-top: 2px; }
          .barcode { text-align: center; margin-top: 12px; padding-top: 8px; border-top: 1px dashed #cbd5e1; }
          .code { font-family: monospace; font-size: 12px; font-weight: 700; letter-spacing: 0.12em; margin-top: 4px; }
        </style>
      </head>
      <body>
        <div class="tag">
          <div class="top">
            <span class="brand">DVLA GHANA • IT ASSET</span>
            <span class="id">ID #${Number(record.id)}</span>
          </div>
          <div class="item">${escapeHtml(record.item_name)}</div>
          <div class="meta">${escapeHtml(record.category)} • ${escapeHtml(record.station_name)}</div>
          ${record.machine_name ? `<div class="meta">Machine: <strong>${escapeHtml(record.machine_name)}</strong></div>` : ""}
          <div class="barcode">
            <svg width="100%" height="50" viewBox="0 0 ${svgWidth} 50">${bars.join("")}</svg>
            <div class="code">${escapeHtml(codeText)}</div>
          </div>
        </div>
        <script>window.onload = function() { window.print(); };</script>
      </body>
    </html>`);
  win.document.close();
}

export function AssetDetailDrawer({
  record,
  onClose,
  canManage = false,
  onTransfer,
  onUpdated,
}: AssetDetailDrawerProps) {
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [deploymentForm, setDeploymentForm] = useState<HandoverReceiptData | null>(null);

  useEffect(() => {
    if (!record) return;
    setLoading(true);
    fetch(`/api/hardware/${record.id}/history`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setMovements(d?.movements || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [record]);

  if (!record) return null;

  const quickStatus = async (status: string) => {
    setUpdatingStatus(true);
    try {
      const res = await fetch("/api/hardware/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "status", status, ids: [record.id] }),
      });
      if (!res.ok) throw new Error("Could not update status");
      gooeyToast.success("Status Updated", { description: `${record.item_name} marked ${status}.` });
      onUpdated?.();
      onClose();
    } catch {
      gooeyToast.error("Update Failed");
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50/70">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-slate-400">#{record.id}</span>
              <Badge variant="outline" className="text-[10px] bg-white text-slate-700 border-slate-200">
                {record.status}
              </Badge>
              {record.purchase_id && (
                <span className="text-[11px] font-mono text-dvla-green">{record.purchase_id}</span>
              )}
            </div>
            <h2 className="text-base font-semibold text-slate-900 mt-1 truncate">{record.item_name}</h2>
            {record.specification && (
              <p className="text-xs text-slate-500 mt-0.5">{record.specification}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Quick Actions */}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => printAssetTag(record)}
              className="h-8 text-xs border-slate-200 gap-1.5"
            >
              <Printer className="h-3.5 w-3.5 text-dvla-green" /> Print Asset Tag
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setDeploymentForm({
                  ref_number: `DVLA-DEP-${record.id}`,
                  type: "Hardware Deployment Form",
                  date: new Date().toISOString(),
                  issued_by: "",
                  destination_station: record.station_name,
                  received_by: record.received_by || record.assigned_to || "",
                  assigned_to: record.assigned_to || "",
                  notes: record.comments || "",
                  items: [
                    {
                      id: record.id,
                      item_name: record.item_name,
                      specification: record.specification,
                      serial_number: record.serial_number,
                      machine_name: record.machine_name,
                      category: record.category,
                      quantity: record.quantity_distributed || record.quantity_purchased || 1,
                    },
                  ],
                })
              }
              className="h-8 text-xs border-slate-200 gap-1.5"
            >
              <FileText className="h-3.5 w-3.5 text-dvla-green" /> Deployment Form
            </Button>

            {canManage && onTransfer && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    onClose();
                    onTransfer(record, "user_transfer");
                  }}
                  className="h-8 text-xs border-emerald-200 bg-emerald-50/60 text-dvla-green hover:bg-emerald-100 gap-1.5"
                >
                  <UserCheck className="h-3.5 w-3.5 text-dvla-green" /> Transfer User
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    onClose();
                    onTransfer(record, "transfer");
                  }}
                  className="h-8 text-xs border-slate-200 gap-1.5"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5 text-dvla-green" /> Transfer Station
                </Button>
                {record.station_name !== "Central Store" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      onClose();
                      onTransfer(record, "return_to_store");
                    }}
                    className="h-8 text-xs border-slate-200 gap-1.5"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-blue-600" /> Return to Store
                  </Button>
                )}
              </>
            )}

            {canManage && record.status !== "Faulty" && (
              <Button
                size="sm"
                variant="outline"
                disabled={updatingStatus}
                onClick={() => quickStatus("Faulty")}
                className="h-8 text-xs border-red-200 text-red-600 hover:bg-red-50 gap-1.5"
              >
                <AlertTriangle className="h-3.5 w-3.5" /> Report Faulty
              </Button>
            )}
            {canManage && record.status === "Faulty" && (
              <Button
                size="sm"
                variant="outline"
                disabled={updatingStatus}
                onClick={() => quickStatus("Active")}
                className="h-8 text-xs border-emerald-200 text-emerald-700 hover:bg-emerald-50 gap-1.5"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Mark Repaired / Active
              </Button>
            )}
          </div>

          {/* Core Specs Grid */}
          <div className="grid grid-cols-2 gap-3 bg-slate-50/80 border border-slate-200/80 rounded-xl p-4 text-xs">
            <div>
              <span className="text-[10px] text-slate-400 flex items-center gap-1 uppercase">
                <MapPin className="h-3 w-3 text-dvla-gold" /> Current Station
              </span>
              <div className="font-semibold text-slate-800 mt-0.5">{record.station_name}</div>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 flex items-center gap-1 uppercase">
                <Monitor className="h-3 w-3 text-dvla-green" /> Category
              </span>
              <div className="font-medium text-slate-800 mt-0.5">{record.category}</div>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 flex items-center gap-1 uppercase">
                <Barcode className="h-3 w-3" /> Serial Number
              </span>
              <div className="font-mono font-medium text-slate-800 mt-0.5">
                {record.serial_number || "Unassigned"}
              </div>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 uppercase block">Machine Name</span>
              <div className="font-mono text-slate-700 mt-0.5">{record.machine_name || "—"}</div>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 flex items-center gap-1 uppercase">
                <Truck className="h-3 w-3" /> Supplier
              </span>
              <div className="text-slate-700 mt-0.5">{record.supplier_name || "—"}</div>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 flex items-center gap-1 uppercase">
                <Calendar className="h-3 w-3" /> Purchase Date
              </span>
              <div className="text-slate-700 mt-0.5">{record.purchase_date || "—"}</div>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 flex items-center gap-1 uppercase">
                <User className="h-3 w-3" /> Received By
              </span>
              <div className="text-slate-700 mt-0.5">{record.received_by || "—"}</div>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 uppercase block">Assigned To</span>
              <div className="text-slate-700 mt-0.5">{record.assigned_to || "—"}</div>
            </div>
            <div className="col-span-2">
              <span className="text-[10px] text-slate-400 uppercase block">Department</span>
              <div className="text-slate-800 font-medium mt-0.5">{record.department || "—"}</div>
            </div>
            <div className="col-span-2 pt-2 border-t border-slate-200/70 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">Quantities (Pur / Dist / Rem)</span>
              <span className="font-mono font-semibold text-slate-800">
                {record.quantity_purchased} / {record.quantity_distributed} / {record.quantity_remaining} {record.unit}
              </span>
            </div>
            {record.comments && (
              <div className="col-span-2 pt-2 border-t border-slate-200/70">
                <span className="text-[10px] text-slate-400 uppercase block">Notes / Comments</span>
                <p className="text-xs text-slate-700 mt-0.5">{record.comments}</p>
              </div>
            )}
          </div>

          {/* Movement / Chain-of-Custody Timeline */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mb-3">
              <Clock className="h-3.5 w-3.5 text-dvla-green" />
              Chain-of-Custody & Movement History
            </h3>

            {loading ? (
              <div className="py-6 text-center text-xs text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin mx-auto text-dvla-green mb-1" />
                Loading history...
              </div>
            ) : movements.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                No movement events logged yet for this asset. Transfers, distributions, and status changes will appear here automatically.
              </div>
            ) : (
              <div className="relative pl-4 border-l-2 border-slate-200 space-y-4">
                {movements.map((m) => (
                  <div key={m.id} className="relative text-xs">
                    <span
                      className={`absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white ${
                        m.action === "USER_TRANSFER" ? "bg-amber-500" : "bg-dvla-green"
                      }`}
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800">{m.action.replace(/_/g, " ")}</span>
                      <span className="text-[10px] text-slate-400 font-mono">{m.created_at}</span>
                    </div>

                    {/* User-to-User Trace Mapping */}
                    {(m.from_user || m.to_user) && (
                      <div className="mt-1 rounded-lg bg-emerald-50/70 border border-emerald-200/80 px-2.5 py-1.5 text-[11px] text-slate-800">
                        <div className="font-medium">
                          <span className="text-slate-500">{m.from_user || "Unassigned"}</span>
                          <span className="mx-1.5 text-dvla-green font-bold">→</span>
                          <strong className="text-dvla-green">{m.to_user || m.assigned_to || "—"}</strong>
                        </div>
                        {(m.to_user_staff_id || m.to_user_department || m.to_user_contact) && (
                          <div className="flex flex-wrap gap-1.5 mt-1 text-[10px]">
                            {m.to_user_staff_id && (
                              <span className="px-1.5 py-0.5 rounded bg-white border border-emerald-200 font-mono text-slate-700">
                                ID: {m.to_user_staff_id}
                              </span>
                            )}
                            {m.to_user_department && (
                              <span className="px-1.5 py-0.5 rounded bg-white border border-emerald-200 text-slate-700">
                                Dept: {m.to_user_department}
                              </span>
                            )}
                            {m.to_user_contact && (
                              <span className="px-1.5 py-0.5 rounded bg-white border border-emerald-200 text-slate-700">
                                {m.to_user_contact}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Condition & Accessories */}
                    {(m.device_condition || m.accessories) && (
                      <div className="flex flex-wrap gap-1.5 mt-1 text-[10px]">
                        {m.device_condition && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 font-semibold">
                            Condition: {m.device_condition}
                          </span>
                        )}
                        {m.accessories && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-50 border border-slate-200 text-slate-700">
                            Accessories: {m.accessories}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Machine Name Change Trace */}
                    {m.from_machine_name && m.to_machine_name && m.from_machine_name !== m.to_machine_name && (
                      <div className="text-[10px] font-mono text-indigo-700 mt-1">
                        Machine: {m.from_machine_name} → <strong>{m.to_machine_name}</strong>
                      </div>
                    )}

                    <div className="text-[11px] text-slate-600 mt-0.5">
                      {m.from_station ? `${m.from_station} → ` : ""}
                      <strong>{m.to_station || "—"}</strong>
                      {m.to_status && (
                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                          {m.to_status}
                        </span>
                      )}
                    </div>
                    {(m.received_by || m.assigned_to || m.performed_by) && (
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {m.performed_by ? `Logged by ${m.performed_by}` : ""}
                        {m.received_by ? ` • Received: ${m.received_by}` : ""}
                        {m.assigned_to && !m.to_user ? ` • Assigned: ${m.assigned_to}` : ""}
                      </div>
                    )}
                    {m.notes && <div className="text-[11px] text-amber-700 mt-0.5">“{m.notes}”</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      <HandoverReceiptModal receipt={deploymentForm} onClose={() => setDeploymentForm(null)} />
    </div>
  );
}
