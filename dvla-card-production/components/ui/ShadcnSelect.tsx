"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronsUpDown, Search, Plus } from "lucide-react";

export function ShadcnSelect({
  value,
  onChange,
  options,
  placeholder = "Select an option...",
  searchPlaceholder = "Search...",
  searchable = true,
  allowCustom = false,
  disabled = false,
}: {
  value: string;
  onChange: (next: string) => void;
  options: string[];
  placeholder?: string;
  searchPlaceholder?: string;
  searchable?: boolean;
  allowCustom?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  useEffect(() => {
    if (open && searchable) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    }
    if (!open) setQuery("");
  }, [open, searchable]);

  const normalizedOptions = useMemo(() => {
    const unique = Array.from(new Set(options.filter(Boolean)));
    if (value && !unique.includes(value)) {
      unique.unshift(value);
    }
    return unique;
  }, [options, value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return normalizedOptions;
    return normalizedOptions.filter((opt) => opt.toLowerCase().includes(q));
  }, [normalizedOptions, query]);

  const exactMatch = useMemo(() => {
    const q = query.trim().toLowerCase();
    return normalizedOptions.some((opt) => opt.toLowerCase() === q);
  }, [normalizedOptions, query]);

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`flex h-10 w-full items-center justify-between rounded-md border bg-white px-3 py-2 text-sm shadow-xs transition-colors outline-none ${
          open
            ? "border-[#004D2C] ring-2 ring-[#004D2C]/20"
            : "border-slate-200 hover:bg-slate-50/70"
        } ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
      >
        <span className={`truncate ${value ? "text-slate-900 font-medium" : "text-slate-400"}`}>
          {value || placeholder}
        </span>
        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 text-slate-400" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1.5 rounded-md border border-slate-200 bg-white text-slate-950 shadow-lg overflow-hidden">
          {searchable && (
            <div className="flex items-center border-b border-slate-100 px-2.5">
              <Search className="mr-2 h-3.5 w-3.5 shrink-0 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="flex h-9 w-full bg-transparent text-xs outline-none placeholder:text-slate-400"
              />
            </div>
          )}

          <div className="max-h-56 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-400">
                No matching option found.
              </div>
            ) : (
              filtered.map((opt) => {
                const selected = opt === value;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      onChange(opt);
                      setOpen(false);
                    }}
                    className={`relative flex w-full cursor-pointer select-none items-center justify-between rounded-sm px-2.5 py-1.5 text-left text-xs transition-colors ${
                      selected
                        ? "bg-emerald-50 text-[#004D2C] font-semibold"
                        : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    <span className="truncate">{opt}</span>
                    {selected && <Check className="ml-2 h-3.5 w-3.5 shrink-0 text-[#004D2C]" />}
                  </button>
                );
              })
            )}

            {allowCustom && query.trim() && !exactMatch && (
              <button
                type="button"
                onClick={() => {
                  onChange(query.trim());
                  setOpen(false);
                }}
                className="mt-1 flex w-full items-center gap-1.5 rounded-sm border-t border-slate-100 px-2.5 py-2 text-left text-xs font-semibold text-[#004D2C] hover:bg-emerald-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Use &ldquo;{query.trim()}&rdquo;
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
