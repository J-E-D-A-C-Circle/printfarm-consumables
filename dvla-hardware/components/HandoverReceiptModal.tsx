"use client";

import { useEffect, useState } from "react";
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
import { Printer, CheckCircle2 } from "lucide-react";

export interface HandoverReceiptData {
  ref_number: string;
  type: string;
  date: string;
  issued_by: string;
  destination_station: string;
  from_user?: string;
  received_by: string;
  assigned_to: string;
  device_condition?: string;
  accessories?: string;
  notes: string;
  items: Array<{
    id: number;
    item_name: string;
    specification?: string | null;
    serial_number: string | null;
    machine_name?: string | null;
    category: string;
    from_station?: string;
    from_user?: string | null;
    to_user?: string | null;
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

function formatDdMmYyyy(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;
  }
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

export function HandoverReceiptModal({
  receipt,
  onClose,
}: {
  receipt: HandoverReceiptData | null;
  onClose: () => void;
}) {
  const [stationInput, setStationInput] = useState("");
  const [deployedBy, setDeployedBy] = useState("");
  const [receivedBy, setReceivedBy] = useState("");
  const [remarksText, setRemarksText] = useState("Items Issued in good condition");

  useEffect(() => {
    if (!receipt) return;
    setStationInput(receipt.destination_station || "HEADQUARTERS");
    setDeployedBy(receipt.issued_by || "");
    setReceivedBy(receipt.received_by || receipt.assigned_to || "");
    const parts: string[] = [];
    if (receipt.device_condition) {
      parts.push(`Items Issued in ${receipt.device_condition.toLowerCase()} condition`);
    } else {
      parts.push("Items Issued in good condition");
    }
    if (receipt.accessories) parts.push(`Accessories: ${receipt.accessories}`);
    if (receipt.notes) parts.push(receipt.notes);
    setRemarksText(parts.join(" — "));
  }, [receipt]);

  if (!receipt) return null;

  const formattedDate = formatDdMmYyyy(receipt.date);
  const stationUpper = (stationInput || receipt.destination_station || "HEADQUARTERS")
    .replace(/\s*DVLA$/i, "")
    .trim()
    .toUpperCase();

  const buildItemDescription = (item: HandoverReceiptData["items"][number]) => {
    const parts = [item.item_name];
    if (item.specification) parts.push(item.specification);
    if (item.serial_number) parts.push(`S/N: ${item.serial_number}`);
    if (item.machine_name) parts.push(`Machine: ${item.machine_name}`);
    return parts.join(" — ");
  };

  const handlePrint = () => {
    const win = window.open("", "_blank", "width=850,height=1050");
    if (!win) {
      window.print();
      return;
    }

    const rowsHtml = receipt.items
      .map(
        (item, idx) => `
        <tr class="data-row">
          <td class="col-sn">${idx + 1}</td>
          <td class="col-item">${escapeHtml((item.category || item.item_name || "").toUpperCase())}</td>
          <td class="col-desc">${escapeHtml(buildItemDescription(item).toUpperCase())}</td>
          <td class="col-qty">${Number(item.quantity || 1)}</td>
          <td class="col-rem">${idx === 0 ? escapeHtml(remarksText) : ""}</td>
        </tr>`
      )
      .join("");

    win.document.write(`<!DOCTYPE html>
      <html>
        <head>
          <title>HARDWARE DEPLOYMENT FORM - ${escapeHtml(stationUpper)}</title>
          <style>
            @page { size: A4 portrait; margin: 18mm 16mm; }
            * { box-sizing: border-box; }
            body {
              font-family: "Times New Roman", Georgia, serif;
              color: #000000;
              margin: 0;
              padding: 18px 24px;
              background: #ffffff;
            }
            .page {
              max-width: 760px;
              margin: 0 auto;
            }
            .title {
              text-align: center;
              font-size: 22px;
              font-weight: 700;
              letter-spacing: 0.4px;
              text-transform: uppercase;
              margin: 8px 0 18px 0;
            }
            .meta-row {
              display: flex;
              justify-content: space-between;
              align-items: baseline;
              font-size: 13.5px;
              font-weight: 700;
              text-transform: uppercase;
              margin: 0 20px 18px 20px;
            }
            .table-wrap {
              border: 1px solid #000000;
              min-height: 590px;
              display: flex;
              flex-direction: column;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              table-layout: fixed;
              flex: 1;
              height: 590px;
            }
            thead th {
              border-bottom: 1px solid #000000;
              border-right: 1px solid #000000;
              padding: 7px 8px;
              font-size: 13px;
              font-weight: 700;
              text-align: center;
              text-transform: uppercase;
              height: 36px;
            }
            thead th:last-child { border-right: none; }
            tbody td {
              border-right: 1px solid #000000;
              padding: 12px 10px;
              font-size: 13px;
              vertical-align: top;
            }
            tbody td:last-child { border-right: none; }
            .data-row td {
              padding-top: 28px;
              padding-bottom: 10px;
            }
            .filler-row td {
              height: 100%;
            }
            .col-sn { width: 7%; text-align: center; }
            .col-item { width: 25%; text-align: center; }
            .col-desc { width: 31%; text-align: center; }
            .col-qty { width: 17%; text-align: center; }
            .col-rem { width: 20%; text-align: center; }
            .sigs {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 48px;
              margin: 56px 24px 0 24px;
              font-size: 14px;
            }
            .sig-col {
              display: flex;
              flex-direction: column;
              gap: 32px;
            }
            .sig-line {
              display: flex;
              align-items: baseline;
              gap: 6px;
            }
            .sig-label {
              white-space: nowrap;
            }
            .dots {
              flex: 1;
              border-bottom: 1.5px dotted #000000;
              padding: 0 4px 2px 4px;
              min-height: 18px;
              font-size: 13px;
            }
            @media print {
              body { padding: 0; }
            }
          </style>
        </head>
        <body>
          <div class="page">
            <div class="title">HARDWARE DEPLOYMENT FORM</div>
            <div class="meta-row">
              <div>STATION &ndash; ${escapeHtml(stationUpper)} DVLA</div>
              <div>DATE: ${escapeHtml(formattedDate)}</div>
            </div>

            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th class="col-sn">S/N</th>
                    <th class="col-item">ITEM</th>
                    <th class="col-desc">DESCRIPTION</th>
                    <th class="col-qty">QTY</th>
                    <th class="col-rem">REMARKS</th>
                  </tr>
                </thead>
                <tbody>
                  ${rowsHtml}
                  <tr class="filler-row">
                    <td class="col-sn"></td>
                    <td class="col-item"></td>
                    <td class="col-desc"></td>
                    <td class="col-qty"></td>
                    <td class="col-rem"></td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="sigs">
              <div class="sig-col">
                <div class="sig-line">
                  <span class="sig-label">Deployed By:</span>
                  <span class="dots">${escapeHtml(deployedBy)}</span>
                </div>
                <div class="sig-line">
                  <span class="sig-label">Signature:</span>
                  <span class="dots"></span>
                </div>
              </div>
              <div class="sig-col">
                <div class="sig-line">
                  <span class="sig-label">Received By:</span>
                  <span class="dots">${escapeHtml(receivedBy)}</span>
                </div>
                <div class="sig-line">
                  <span class="sig-label">Signature:</span>
                  <span class="dots"></span>
                </div>
              </div>
            </div>
          </div>
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>`);
    win.document.close();
  };

  return (
    <Dialog open={Boolean(receipt)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl bg-white max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-slate-900 flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            Hardware Deployment Form Ready
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Reference <span className="font-mono font-semibold text-dvla-green">{receipt.ref_number}</span> — review details below and print for both parties to sign.
          </DialogDescription>
        </DialogHeader>

        {/* Editable Quick Fields before Print */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
          <div>
            <label className="text-[10px] font-semibold uppercase text-slate-500 block mb-1">
              Station
            </label>
            <Input
              value={stationInput}
              onChange={(e) => setStationInput(e.target.value)}
              placeholder="e.g. Asuogyaman"
              className="h-8 text-xs bg-white"
            />
          </div>
          <div>
            <label className="text-[10px] font-semibold uppercase text-slate-500 block mb-1">
              Deployed By
            </label>
            <Input
              value={deployedBy}
              onChange={(e) => setDeployedBy(e.target.value)}
              placeholder="IT Officer name"
              className="h-8 text-xs bg-white"
            />
          </div>
          <div>
            <label className="text-[10px] font-semibold uppercase text-slate-500 block mb-1">
              Received By
            </label>
            <Input
              value={receivedBy}
              onChange={(e) => setReceivedBy(e.target.value)}
              placeholder="Receiving officer"
              className="h-8 text-xs bg-white"
            />
          </div>
          <div>
            <label className="text-[10px] font-semibold uppercase text-slate-500 block mb-1">
              Remarks
            </label>
            <Input
              value={remarksText}
              onChange={(e) => setRemarksText(e.target.value)}
              placeholder="Items Issued in good condition"
              className="h-8 text-xs bg-white"
            />
          </div>
        </div>

        {/* Live Official Form Preview */}
        <div
          className="border border-slate-300 rounded-md p-6 bg-white text-black shadow-xs"
          style={{ fontFamily: '"Times New Roman", Georgia, serif' }}
        >
          <div className="text-center text-lg font-bold tracking-wide uppercase mb-3">
            HARDWARE DEPLOYMENT FORM
          </div>
          <div className="flex flex-wrap justify-between gap-2 text-xs font-bold uppercase mb-3 px-2">
            <span>STATION &ndash; {stationUpper} DVLA</span>
            <span>DATE: {formattedDate}</span>
          </div>

          <div className="border border-black">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-black text-center font-bold uppercase">
                  <th className="border-r border-black py-1.5 px-2 w-10">S/N</th>
                  <th className="border-r border-black py-1.5 px-2 w-1/4">ITEM</th>
                  <th className="border-r border-black py-1.5 px-2">DESCRIPTION</th>
                  <th className="border-r border-black py-1.5 px-2 w-14">QTY</th>
                  <th className="py-1.5 px-2 w-1/4">REMARKS</th>
                </tr>
              </thead>
              <tbody>
                {receipt.items.map((item, idx) => (
                  <tr key={`${item.id}-${idx}`} className="text-center align-top">
                    <td className="border-r border-black py-4 px-2">{idx + 1}</td>
                    <td className="border-r border-black py-4 px-2 uppercase">
                      {item.category || item.item_name}
                    </td>
                    <td className="border-r border-black py-4 px-2 uppercase">
                      {buildItemDescription(item)}
                    </td>
                    <td className="border-r border-black py-4 px-2">{item.quantity || 1}</td>
                    <td className="py-4 px-2">{idx === 0 ? remarksText : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-2 gap-8 mt-8 px-2 text-xs">
            <div className="space-y-4">
              <div className="flex items-baseline gap-1">
                <span className="shrink-0">Deployed By:</span>
                <span className="flex-1 border-b border-dotted border-black px-1">{deployedBy}</span>
              </div>
              <div className="flex items-baseline gap-1">
                <span className="shrink-0">Signature:</span>
                <span className="flex-1 border-b border-dotted border-black">&nbsp;</span>
              </div>
            </div>
            <div className="space-y-4">
              <div className="flex items-baseline gap-1">
                <span className="shrink-0">Received By:</span>
                <span className="flex-1 border-b border-dotted border-black px-1">{receivedBy}</span>
              </div>
              <div className="flex items-baseline gap-1">
                <span className="shrink-0">Signature:</span>
                <span className="flex-1 border-b border-dotted border-black">&nbsp;</span>
              </div>
            </div>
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
            Print Deployment Form
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
