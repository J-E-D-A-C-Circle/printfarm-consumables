"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Building2, Search, ArrowRight, CheckCircle2, AlertTriangle, Truck } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PaginationBar } from "@/components/ui/PaginationBar";

interface StationRow {
  station_name: string;
  batches: number;
  cards_exported: number;
  prepared_records: number;
  confirmed_prints: number;
  non_conforming_cards: number;
  picked_up_batches: number;
  pending_pickup_batches: number;
  latest_date: string | null;
}

export default function StationsPage() {
  const [stations, setStations] = useState<StationRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(18);

  useEffect(() => {
    fetch("/api/stations")
      .then((r) => (r.ok ? r.json() : { stations: [] }))
      .then((d) => setStations(d.stations || []))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(
    () =>
      stations.filter((s) =>
        s.station_name.toLowerCase().includes(search.trim().toLowerCase())
      ),
    [stations, search]
  );

  useEffect(() => {
    setPage(1);
  }, [search]);

  const paged = useMemo(
    () => filtered.slice((page - 1) * pageSize, page * pageSize),
    [filtered, page, pageSize]
  );

  return (
    <AppShell
      title="Station Production Sheets"
      subtitle={`Browse all ${stations.length} merged DVLA stations arranged with individual production & dispatch summaries`}
    >
      <div className="space-y-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter DVLA station name (e.g. Narhman-Accra, Kumasi, Tema, Takoradi...)"
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:border-[#004D2C] outline-none"
            />
          </div>
          <div className="text-xs text-slate-500 font-medium">
            Showing <strong className="text-slate-900">{filtered.length}</strong> stations
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-40 bg-white rounded-2xl border border-slate-200" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {paged.map((s) => {
                const prep = Number(s.prepared_records || 0);
                const conf = Number(s.confirmed_prints || 0);
                const yieldPct = prep > 0 ? Math.min(100, Math.round((conf / prep) * 100)) : 100;
                return (
                  <Link
                    key={s.station_name}
                    href={`/records?station=${encodeURIComponent(s.station_name)}&view=station`}
                    className="bg-white rounded-2xl border border-slate-200 hover:border-[#004D2C] hover:shadow-md transition-all p-5 flex flex-col justify-between group"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#004D2C] flex items-center justify-center shrink-0">
                            <Building2 className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#004D2C] truncate">
                              {s.station_name}
                            </h3>
                            <div className="text-[11px] text-slate-500">
                              {s.batches} batches · Latest: {s.latest_date || "—"}
                            </div>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 shrink-0">
                          {yieldPct}%
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-slate-100 text-center">
                        <div>
                          <div className="text-[10px] uppercase text-slate-400 font-semibold">Confirmed</div>
                          <div className="text-sm font-bold text-emerald-700 flex items-center justify-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            {conf.toLocaleString()}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase text-slate-400 font-semibold">Non-Conf.</div>
                          <div className="text-sm font-bold text-rose-600 flex items-center justify-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            {Number(s.non_conforming_cards).toLocaleString()}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase text-slate-400 font-semibold">Pending</div>
                          <div className="text-sm font-bold text-amber-700 flex items-center justify-center gap-1">
                            <Truck className="w-3 h-3" />
                            {Number(s.pending_pickup_batches).toLocaleString()}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-[#004D2C]">
                      <span>Open Station Sheet</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </Link>
                );
              })}
            </div>

            <div className="rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <PaginationBar
                page={page}
                totalPages={Math.max(1, Math.ceil(filtered.length / pageSize))}
                totalItems={filtered.length}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                pageSizeOptions={[12, 18, 30, 60]}
                itemLabel="stations"
              />
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
