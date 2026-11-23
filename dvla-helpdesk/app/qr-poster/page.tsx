"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import QRCode from "qrcode";
import { Printer } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";

interface StationOption {
  id: number;
  name: string;
}

export default function QrPosterPage() {
  const [stations, setStations] = useState<StationOption[]>([]);
  const [selectedStation, setSelectedStation] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [supportUrl, setSupportUrl] = useState("");

  useEffect(() => {
    fetch("/api/stations")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setStations(d?.stations || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const base = `${window.location.protocol}//${window.location.hostname}:4004`;
    const full = selectedStation ? `${base}/?station=${encodeURIComponent(selectedStation)}` : base;
    setSupportUrl(full);
    QRCode.toDataURL(full, {
      width: 320,
      margin: 2,
      color: { dark: "#00361E", light: "#FFFFFF" },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => {});
  }, [selectedStation]);

  return (
    <AppShell
      title="Station QR Code Poster"
      subtitle="Print and place on DVLA printers and desks so staff can log IT tickets from their phone"
    >
      <div className="print:hidden bg-white rounded-2xl border border-slate-200 p-4 mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <label className="text-xs font-bold text-slate-700">Pre-fill Station (Optional):</label>
          <select
            value={selectedStation}
            onChange={(e) => setSelectedStation(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
          >
            <option value="">All DVLA Stations (General Poster)</option>
            {stations.map((s) => (
              <option key={s.id} value={s.name}>{s.name}</option>
            ))}
          </select>
        </div>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#004D2C] hover:bg-[#006B3F] text-white text-xs font-bold cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          Print A4 Poster
        </button>
      </div>

      {/* Printable Poster Card */}
      <div className="max-w-xl mx-auto bg-white rounded-3xl border-2 border-[#004D2C] shadow-lg overflow-hidden text-center">
        <div className="bg-[#004D2C] text-white px-8 py-6 border-b-4 border-[#EAB308]">
          <div className="inline-block p-2 rounded-2xl bg-white mb-3">
            <Image src="/oop.png" alt="DVLA" width={64} height={64} className="h-14 w-auto object-contain" />
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight">Need IT Support?</h2>
          <p className="text-xs text-emerald-100 mt-1">
            Driver &amp; Vehicle Licensing Authority &bull; IT Helpdesk
          </p>
        </div>

        <div className="p-8 space-y-5">
          {selectedStation && (
            <div className="inline-block px-4 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-bold text-[#004D2C]">
              {selectedStation}
            </div>
          )}

          <p className="text-sm text-slate-600 max-w-sm mx-auto">
            Printer jam, network down, or PC not booting? Scan this QR code with your phone to log an IT ticket instantly — <strong>no password required</strong>.
          </p>

          {qrDataUrl && (
            <div className="inline-block p-4 rounded-2xl bg-white border-2 border-slate-200 shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrDataUrl} alt="DVLA IT Support QR Code" className="w-56 h-56 mx-auto" />
            </div>
          )}

          <div className="text-xs font-mono text-slate-500 break-all bg-slate-50 px-4 py-2.5 rounded-xl border border-slate-200">
            {supportUrl}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 text-[11px] font-semibold text-slate-600">
            <div className="p-2.5 rounded-xl bg-slate-50">1. Scan Code</div>
            <div className="p-2.5 rounded-xl bg-slate-50">2. Tap Issue</div>
            <div className="p-2.5 rounded-xl bg-slate-50">3. Track Live</div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
