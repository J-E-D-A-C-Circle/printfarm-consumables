"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Printer, CheckCircle2 } from "lucide-react";

export interface HandoverReceiptData {
  ref_number: string;
  type: string;
  date: string;
  issued_by: string;
  destination_station: string;
  received_by: string;
  assigned_to: string;
  notes: string;
  items: Array<{
    id: number;
    item_name: string;
    serial_number: string | null;
    category: string;
    from_station?: string;
    quantity: number;
  }>;
}

function escapeHtml(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function HandoverReceiptModal({
  receipt,
  onClose,
}: {
  receipt: HandoverReceiptData | null;
  onClose: () => void;
}) {
  if (!receipt) return null;

  const formattedDate = new Date(receipt.date).toLocaleString("en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

  const handlePrint = () => {
    const win = window.open("", "_blank", "width=850,height=950");
    if (!win) {
      window.print();
      return;
    }

    const rowsHtml = receipt.items
      .map(
        (item, idx) => `
        <tr>
          <td style="padding:8px;border:1px solid #cbd5e1;text-align:center;">${idx + 1}</td>
          <td style="padding:8px;border:1px solid #cbd5e1;font-weight:600;">${escapeHtml(item.item_name)}</td>
          <td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(item.category)}</td>
          <td style="padding:8px;border:1px solid #cbd5e1;font-family:monospace;">${escapeHtml(item.serial_number || "N/A")}</td>
          <td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(item.from_station || "Central Store")}</td>
          <td style="padding:8px;border:1px solid #cbd5e1;text-align:center;font-weight:600;">${Number(item.quantity || 0)}</td>
        </tr>`
      )
      .join("");

    win.document.write(`<!DOCTYPE html>
      <html>
        <head>
          <title>${escapeHtml(receipt.ref_number)} - DVLA Hardware Handover</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; padding: 32px; }
            .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #005a32; padding-bottom: 16px; margin-bottom: 20px; }
            .org { font-size: 18px; font-weight: 700; color: #005a32; }
            .sub { font-size: 12px; color: #475569; margin-top: 2px; }
            .ref { text-align: right; font-size: 12px; }
            .ref strong { font-size: 15px; font-family: monospace; color: #005a32; display: block; }
            .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; margin-bottom: 20px; font-size: 12px; }
            .meta div span { color: #64748b; display: block; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 24px; }
            th { background: #005a32; color: #fff; padding: 8px; text-align: left; border: 1px solid #005a32; font-size: 11px; text-transform: uppercase; }
            .sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 56px; font-size: 12px; }
            .sig-box { border-top: 1px solid #334155; padding-top: 8px; }
            @media print { body { padding: 12px; } }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <div class="org">DRIVER AND VEHICLE LICENSING AUTHORITY (DVLA)</div>
              <div class="sub">IT Hardware Asset Management — ${escapeHtml(receipt.type)}</div>
            </div>
            <div class="ref">
              <strong>${escapeHtml(receipt.ref_number)}</strong>
              <div>${escapeHtml(formattedDate)}</div>
            </div>
          </div>

          <div class="meta">
            <div><span>Destination Station</span><strong>${escapeHtml(receipt.destination_station)}</strong></div>
            <div><span>Issued / Authorized By</span><strong>${escapeHtml(receipt.issued_by)}</strong></div>
            <div><span>Received By (Officer)</span><strong>${escapeHtml(receipt.received_by || "__________________________")}</strong></div>
            <div><span>Assigned Department / Staff</span><strong>${escapeHtml(receipt.assigned_to || "General Station Use")}</strong></div>
            ${receipt.notes ? `<div style="grid-column:span 2;"><span>Remarks / Notes</span><strong>${escapeHtml(receipt.notes)}</strong></div>` : ""}
          </div>

          <table>
            <thead>
              <tr>
                <th style="width:40px;text-align:center;">#</th>
                <th>Item Name</th>
                <th>Category</th>
                <th>Serial Number</th>
                <th>Origin</th>
                <th style="width:60px;text-align:center;">Qty</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>

          <div class="sigs">
            <div class="sig-box">
              <strong>Issuing Officer Signature & Date</strong><br/>
              <span style="color:#64748b;">${escapeHtml(receipt.issued_by)}</span>
            </div>
            <div class="sig-box">
              <strong>Receiving Officer Signature & Date</strong><br/>
              <span style="color:#64748b;">${escapeHtml(receipt.received_by || receipt.destination_station)}</span>
            </div>
          </div>
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>`);
    win.document.close();
  };

  return (
    <Dialog open={Boolean(receipt)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl bg-white">
        <DialogHeader>
          <DialogTitle className="text-slate-900 flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            {receipt.type} Ready
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Reference <span className="font-mono font-semibold text-dvla-green">{receipt.ref_number}</span> — print or save as PDF for station handover sign-off.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2.5 bg-slate-50 border border-slate-200/80 rounded-lg p-3">
            <div>
              <span className="text-[10px] uppercase text-slate-400 block">Destination</span>
              <span className="font-semibold text-slate-800">{receipt.destination_station}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-slate-400 block">Issued By</span>
              <span className="font-medium text-slate-800">{receipt.issued_by}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-slate-400 block">Received By</span>
              <span className="font-medium text-slate-800">{receipt.received_by || "—"}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-slate-400 block">Assigned To</span>
              <span className="font-medium text-slate-800">{receipt.assigned_to || "—"}</span>
            </div>
          </div>

          <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
            {receipt.items.map((item, idx) => (
              <div key={`${item.id}-${idx}`} className="px-3 py-2 flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium text-slate-800">{item.item_name}</div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    {item.serial_number ? `S/N: ${item.serial_number}` : item.category}
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-dvla-green shrink-0">
                  × {item.quantity}
                </span>
              </div>
            ))}
          </div>
        </div>

        <DialogFooter className="pt-2">
          <Button variant="outline" size="sm" onClick={onClose} className="text-xs">
            Close
          </Button>
          <Button
            size="sm"
            onClick={handlePrint}
            className="bg-dvla-green hover:bg-dvla-green-light text-white text-xs gap-1.5"
          >
            <Printer className="h-3.5 w-3.5 text-dvla-gold" />
            Print / Save Handover Waybill
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
