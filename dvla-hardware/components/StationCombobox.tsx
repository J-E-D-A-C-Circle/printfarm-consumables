"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import { Building2, Check, ChevronDown, MapPin, Search, X } from "lucide-react";

export interface StationComboboxOption {
  name: string;
  subtitle?: string;
  count?: number;
}

interface StationComboboxProps {
  value: string;
  onChange: (val: string) => void;
  options: Array<string | StationComboboxOption>;
  placeholder?: string;
  includeAllOption?: boolean;
  allLabel?: string;
  className?: string;
}

const TYPE_ORDER = ["Head Office", "Regional Office", "Ultra Station", "District Station", "Other"];

function typeBadgeStyle(type?: string) {
  switch (type) {
    case "Head Office":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "Regional Office":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "Ultra Station":
      return "bg-purple-50 text-purple-700 border-purple-200";
    case "District Station":
      return "bg-amber-50 text-amber-700 border-amber-200";
    default:
      return "bg-slate-50 text-slate-600 border-slate-200";
  }
}

function shortTypeLabel(type: string) {
  if (type === "Head Office") return "HQ";
  if (type === "Regional Office") return "Regional";
  if (type === "Ultra Station") return "Ultra";
  if (type === "District Station") return "District";
  return type;
}

export function StationCombobox({
  value,
  onChange,
  options,
  placeholder = "Select a station...",
  includeAllOption = false,
  allLabel = "All Stations",
  className = "",
}: StationComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const normalized = useMemo<StationComboboxOption[]>(
    () => options.map((opt) => (typeof opt === "string" ? { name: opt } : opt)),
    [options]
  );

  const availableTypes = useMemo(() => {
    const set = new Set<string>();
    for (const o of normalized) {
      if (o.subtitle) set.add(o.subtitle);
    }
    return TYPE_ORDER.filter((t) => set.has(t));
  }, [normalized]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return normalized.filter((o) => {
      const matchType = typeFilter === "all" || o.subtitle === typeFilter;
      if (!matchType) return false;
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q) ||
        (o.subtitle || "").toLowerCase().includes(q)
      );
    });
  }, [normalized, query, typeFilter]);

  const grouped = useMemo(() => {
    if (availableTypes.length <= 1) {
      return [{ group: "", items: filtered }];
    }
    const map = new Map<string, StationComboboxOption[]>();
    for (const item of filtered) {
      const key = item.subtitle || "Other";
      const list = map.get(key) || [];
      list.push(item);
      map.set(key, list);
    }
    return TYPE_ORDER.filter((t) => map.has(t)).map((t) => ({
      group: t,
      items: map.get(t) || [],
    }));
  }, [filtered, availableTypes.length]);

  const flatSelectable = useMemo(() => {
    const list: Array<{ value: string; opt?: StationComboboxOption }> = [];
    if (includeAllOption && !query.trim() && typeFilter === "all") {
      list.push({ value: "all" });
    }
    for (const g of grouped) {
      for (const item of g.items) {
        list.push({ value: item.name, opt: item });
      }
    }
    return list;
  }, [grouped, includeAllOption, query, typeFilter]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [query, typeFilter, open]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (open) {
      setQuery("");
      setTypeFilter("all");
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(flatSelectable.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && flatSelectable[highlightIdx]) {
      e.preventDefault();
      onChange(flatSelectable[highlightIdx].value);
      setOpen(false);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const selectedOption = normalized.find((o) => o.name === value);
  const isAll = includeAllOption && (value === "all" || !value);
  const isPlaceholder = !includeAllOption && !value;

  return (
    <div ref={containerRef} className={`relative ${className}`} onKeyDown={handleKeyDown}>
      {/* Trigger Button */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setOpen((o) => !o);
          }
        }}
        className={`w-full h-9 rounded-lg border bg-white px-2.5 text-xs flex items-center justify-between gap-2 cursor-pointer transition-all ${
          open
            ? "border-dvla-green ring-2 ring-dvla-green/15 shadow-xs"
            : "border-slate-200 hover:border-slate-300"
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <span
            className={`h-5 w-5 rounded-md flex items-center justify-center shrink-0 ${
              isAll || isPlaceholder
                ? "bg-slate-100 text-slate-500"
                : "bg-dvla-green/10 text-dvla-green"
            }`}
          >
            {isAll ? (
              <Building2 className="h-3 w-3" />
            ) : (
              <MapPin className="h-3 w-3 text-dvla-green" />
            )}
          </span>
          <span
            className={`truncate ${
              isPlaceholder ? "text-slate-400" : "text-slate-800 font-medium"
            }`}
          >
            {isAll ? `${allLabel} (${normalized.length})` : value || placeholder}
          </span>
        </span>

        <span className="flex items-center gap-1 shrink-0">
          {includeAllOption && !isAll && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange("all");
              }}
              className="p-0.5 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-600"
              title="Clear station filter"
            >
              <X className="h-3 w-3" />
            </button>
          )}
          {!includeAllOption && selectedOption?.count !== undefined && (
            <span className="text-[10px] font-mono text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
              {selectedOption.count}
            </span>
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 ${
              open ? "rotate-180 text-dvla-green" : ""
            }`}
          />
        </span>
      </div>

      {/* Dropdown Popover */}
      {open && (
        <div className="absolute z-50 mt-1.5 w-full min-w-[270px] rounded-xl border border-slate-200/90 bg-white shadow-xl shadow-slate-900/10 overflow-hidden animate-in fade-in-0 zoom-in-95 duration-150">
          {/* Search Input */}
          <div className="p-2.5 border-b border-slate-100 bg-slate-50/70 space-y-2">
            <div className="relative flex items-center">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search 54+ DVLA stations..."
                className="w-full h-8 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-dvla-green focus:ring-2 focus:ring-dvla-green/15"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {/* Station Type Quick Pills */}
            {availableTypes.length > 1 && (
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setTypeFilter("all")}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors ${
                    typeFilter === "all"
                      ? "bg-dvla-green text-white"
                      : "bg-white border border-slate-200 text-slate-600 hover:border-slate-300"
                  }`}
                >
                  All
                </button>
                {availableTypes.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTypeFilter(typeFilter === t ? "all" : t)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors ${
                      typeFilter === t
                        ? "bg-dvla-green text-white"
                        : "bg-white border border-slate-200 text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    {shortTypeLabel(t)}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Options List */}
          <div className="max-h-64 overflow-y-auto py-1.5 px-1.5 space-y-1">
            {includeAllOption && !query.trim() && typeFilter === "all" && (
              <button
                type="button"
                onClick={() => {
                  onChange("all");
                  setOpen(false);
                }}
                className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between transition-colors ${
                  value === "all"
                    ? "bg-dvla-green/10 text-dvla-green font-semibold"
                    : "text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span className="flex items-center gap-2">
                  <Building2 className="h-3.5 w-3.5 text-dvla-green" />
                  <span>{allLabel}</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                    {normalized.length}
                  </span>
                  {value === "all" && <Check className="h-3.5 w-3.5 text-dvla-green" />}
                </span>
              </button>
            )}

            {filtered.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-slate-400">
                No stations match &ldquo;{query}&rdquo;
              </div>
            ) : (
              grouped.map((g) => (
                <div key={g.group || "all"} className="space-y-0.5">
                  {g.group && (
                    <div className="px-2 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center justify-between">
                      <span>{g.group}</span>
                      <span className="font-mono text-slate-300">{g.items.length}</span>
                    </div>
                  )}
                  {g.items.map((opt) => {
                    const selected = value === opt.name;
                    const flatIdx = flatSelectable.findIndex((f) => f.value === opt.name);
                    const highlighted = flatIdx === highlightIdx;
                    return (
                      <button
                        key={opt.name}
                        type="button"
                        onMouseEnter={() => flatIdx >= 0 && setHighlightIdx(flatIdx)}
                        onClick={() => {
                          onChange(opt.name);
                          setOpen(false);
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                          selected
                            ? "bg-dvla-green text-white font-medium shadow-xs"
                            : highlighted
                            ? "bg-slate-100 text-slate-900"
                            : "text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <MapPin
                            className={`h-3 w-3 shrink-0 ${
                              selected ? "text-dvla-gold" : "text-slate-400"
                            }`}
                          />
                          <span className="truncate">{opt.name}</span>
                        </span>

                        <span className="flex items-center gap-1.5 shrink-0">
                          {opt.subtitle && !g.group && (
                            <span
                              className={`text-[9px] px-1.5 py-0.5 rounded border ${
                                selected
                                  ? "bg-white/15 text-white border-white/20"
                                  : typeBadgeStyle(opt.subtitle)
                              }`}
                            >
                              {shortTypeLabel(opt.subtitle)}
                            </span>
                          )}
                          {opt.count !== undefined && (
                            <span
                              className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                                selected
                                  ? "bg-white/20 text-dvla-gold font-semibold"
                                  : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              {opt.count}
                            </span>
                          )}
                          {selected && <Check className="h-3.5 w-3.5 text-dvla-gold" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          {/* Footer Hint */}
          <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
            <span>{filtered.length} station{filtered.length === 1 ? "" : "s"} shown</span>
            <span>↑↓ Navigate • Enter Select</span>
          </div>
        </div>
      )}
    </div>
  );
}
