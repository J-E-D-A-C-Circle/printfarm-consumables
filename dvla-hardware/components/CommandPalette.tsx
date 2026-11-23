"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Monitor,
  Building2,
  Boxes,
  FileText,
  ShieldCheck,
  SlidersHorizontal,
  LayoutDashboard,
  Loader2,
  ArrowRight,
  X,
} from "lucide-react";
import { useDebouncedValue } from "@/lib/useUserRole";

interface SearchAsset {
  id: number;
  item_name: string;
  serial_number: string | null;
  machine_name: string | null;
  station_name: string;
  status: string;
}

interface SearchStation {
  id: number;
  name: string;
  station_type: string;
  total_units: number;
}

const QUICK_NAV = [
  { label: "Dashboard Overview", href: "/", icon: LayoutDashboard },
  { label: "Hardware Inventory Register", href: "/inventory", icon: Monitor },
  { label: "Unused Hardware Stocks", href: "/stocks", icon: Boxes },
  { label: "DVLA Stations Directory", href: "/stations", icon: Building2 },
  { label: "Reports & Visual Analytics", href: "/reports", icon: FileText },
  { label: "Audit Trail Logs", href: "/audit-logs", icon: ShieldCheck },
  { label: "CMS & System Settings", href: "/cms", icon: SlidersHorizontal },
];

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 200);
  const [loading, setLoading] = useState(false);
  const [assets, setAssets] = useState<SearchAsset[]>([]);
  const [stations, setStations] = useState<SearchStation[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery("");
      setAssets([]);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    fetch("/api/stations", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setStations(d?.data || []))
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const q = debouncedQuery.trim();
    if (!q) {
      setAssets([]);
      return;
    }
    setLoading(true);
    fetch(`/api/hardware?search=${encodeURIComponent(q)}&limit=8`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setAssets(d?.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open, debouncedQuery]);

  const matchingStations = query.trim()
    ? stations
        .filter((s) => s.name.toLowerCase().includes(query.trim().toLowerCase()))
        .slice(0, 5)
    : [];

  const matchingNav = query.trim()
    ? QUICK_NAV.filter((n) => n.label.toLowerCase().includes(query.trim().toLowerCase()))
    : QUICK_NAV;

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden sm:flex items-center gap-2 h-8 px-3 rounded-lg border border-slate-200 bg-slate-50/80 hover:bg-slate-100 text-xs text-slate-500 transition-colors"
      >
        <Search className="h-3.5 w-3.5 text-slate-400" />
        <span>Quick search serials, stations...</span>
        <kbd className="ml-2 px-1.5 py-0.5 text-[10px] font-mono bg-white border border-slate-200 rounded text-slate-500">
          Ctrl K
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-start justify-center pt-[12vh] px-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-100">
              <Search className="h-4 w-4 text-dvla-green shrink-0" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search serial number, machine name, item, or station..."
                className="flex-1 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
              />
              {loading && <Loader2 className="h-4 w-4 animate-spin text-dvla-green" />}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-0.5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
              {/* Matching Hardware Assets */}
              {assets.length > 0 && (
                <div>
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Hardware Assets
                  </div>
                  <div className="space-y-0.5">
                    {assets.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() =>
                          go(
                            `/inventory?search=${encodeURIComponent(
                              a.serial_number || a.machine_name || a.item_name
                            )}`
                          )
                        }
                        className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-2 text-left transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-800 truncate">
                            {a.item_name}
                            {a.serial_number && (
                              <span className="ml-2 font-mono text-[11px] text-dvla-green">
                                S/N: {a.serial_number}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {a.station_name} • {a.status}
                            {a.machine_name ? ` • ${a.machine_name}` : ""}
                          </div>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Matching Stations */}
              {matchingStations.length > 0 && (
                <div>
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    DVLA Stations
                  </div>
                  <div className="space-y-0.5">
                    {matchingStations.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => go(`/inventory?station=${encodeURIComponent(s.name)}`)}
                        className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-2 text-left transition-colors"
                      >
                        <span className="flex items-center gap-2 text-xs text-slate-800 font-medium">
                          <Building2 className="h-3.5 w-3.5 text-dvla-gold" />
                          {s.name}
                          <span className="text-[10px] text-slate-400 font-normal">
                            {s.station_type}
                          </span>
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono">
                          {s.total_units} units
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Navigation */}
              {matchingNav.length > 0 && (
                <div>
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Pages & Quick Navigation
                  </div>
                  <div className="space-y-0.5">
                    {matchingNav.map((item) => (
                      <button
                        key={item.href}
                        type="button"
                        onClick={() => go(item.href)}
                        className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-50 flex items-center justify-between text-xs text-slate-700 hover:text-dvla-green transition-colors"
                      >
                        <span className="flex items-center gap-2.5">
                          <item.icon className="h-3.5 w-3.5 text-slate-400" />
                          {item.label}
                        </span>
                        <ArrowRight className="h-3 w-3 text-slate-300" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {query.trim() && !loading && assets.length === 0 && matchingStations.length === 0 && matchingNav.length === 0 && (
                <div className="py-8 text-center text-xs text-slate-400">
                  No hardware assets or stations matched &ldquo;{query}&rdquo;
                </div>
              )}
            </div>

            <div className="px-4 py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
              <span>Press Esc to close</span>
              <span>DVLA Hardware Global Search</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
