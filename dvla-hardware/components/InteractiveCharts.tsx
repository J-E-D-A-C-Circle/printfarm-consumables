"use client";

import { useState } from "react";

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
  sublabel?: string;
}

export function InteractiveDonutChart({
  title,
  subtitle,
  data,
  onSelect,
}: {
  title: string;
  subtitle?: string;
  data: DonutSlice[];
  onSelect?: (label: string) => void;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const total = data.reduce((sum, d) => sum + Number(d.value || 0), 0);

  const radius = 74;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  const activeSlice = data.find((d) => d.label === hovered);

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 p-5 flex flex-col justify-between">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {subtitle && <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>}
      </div>

      {total === 0 ? (
        <div className="py-10 text-center text-xs text-slate-400">No data available</div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-6">
          <div className="relative h-56 w-56 shrink-0">
            <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90">
              <circle
                cx="100"
                cy="100"
                r={radius}
                fill="none"
                stroke="#f1f5f9"
                strokeWidth="24"
              />
              {data.map((slice) => {
                const val = Number(slice.value || 0);
                if (val <= 0) return null;
                const fraction = val / total;
                const dash = fraction * circumference;
                const offset = -cumulative * circumference;
                cumulative += fraction;
                const isHovered = hovered === slice.label;

                return (
                  <circle
                    key={slice.label}
                    cx="100"
                    cy="100"
                    r={radius}
                    fill="none"
                    stroke={slice.color}
                    strokeWidth={isHovered ? 28 : 24}
                    strokeDasharray={`${dash} ${circumference - dash}`}
                    strokeDashoffset={offset}
                    className={`transition-all duration-200 ${onSelect ? "cursor-pointer" : ""}`}
                    style={{ opacity: hovered && !isHovered ? 0.45 : 1 }}
                    onMouseEnter={() => setHovered(slice.label)}
                    onMouseLeave={() => setHovered(null)}
                    onClick={() => onSelect?.(slice.label)}
                  />
                );
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
              <span className="text-2xl font-bold text-slate-900 leading-tight">
                {activeSlice ? activeSlice.value.toLocaleString() : total.toLocaleString()}
              </span>
              <span className="text-xs text-slate-500 truncate max-w-[120px] mt-0.5">
                {activeSlice ? activeSlice.label : "Total Units"}
              </span>
            </div>
          </div>

          <div className="flex-1 w-full space-y-1.5">
            {data.map((slice) => {
              const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
              const isHovered = hovered === slice.label;
              return (
                <button
                  key={slice.label}
                  type="button"
                  onMouseEnter={() => setHovered(slice.label)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => onSelect?.(slice.label)}
                  className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs transition-colors ${
                    isHovered ? "bg-slate-50" : ""
                  } ${onSelect ? "cursor-pointer" : "cursor-default"}`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: slice.color }}
                    />
                    <span className="text-slate-700 font-medium truncate">{slice.label}</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span className="font-semibold text-slate-900">{slice.value.toLocaleString()}</span>
                    <span className="text-[10px] text-slate-400 w-8 text-right">{pct}%</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export interface HorizontalBarItem {
  label: string;
  value: number;
  secondaryValue?: number;
  badge?: string;
}

export function InteractiveBarChart({
  title,
  subtitle,
  data,
  barColor = "#005a32",
  valueSuffix = "",
  onSelect,
}: {
  title: string;
  subtitle?: string;
  data: HorizontalBarItem[];
  barColor?: string;
  valueSuffix?: string;
  onSelect?: (label: string) => void;
}) {
  const maxVal = Math.max(1, ...data.map((d) => Number(d.value || 0)));

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 p-5">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {subtitle && <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>}
      </div>

      {data.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-400">No data available</div>
      ) : (
        <div className="space-y-2.5">
          {data.map((item) => {
            const pct = Math.max(2, Math.round((Number(item.value || 0) / maxVal) * 100));
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => onSelect?.(item.label)}
                className={`w-full text-left group rounded-lg p-1.5 -mx-1.5 transition-colors ${
                  onSelect ? "hover:bg-slate-50 cursor-pointer" : "cursor-default"
                }`}
              >
                <div className="flex items-center justify-between text-xs mb-1 gap-2">
                  <span className="font-medium text-slate-700 group-hover:text-dvla-green truncate">
                    {item.label}
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    {item.badge && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                        {item.badge}
                      </span>
                    )}
                    <span className="font-semibold text-slate-900 font-mono">
                      {Number(item.value || 0).toLocaleString()}
                      {valueSuffix}
                    </span>
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${pct}%`, backgroundColor: barColor }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export interface MonthlyPoint {
  month: string;
  units: number;
  records: number;
}

export function MonthlyTrendChart({
  title,
  subtitle,
  data,
}: {
  title: string;
  subtitle?: string;
  data: MonthlyPoint[];
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxUnits = Math.max(1, ...data.map((d) => Number(d.units || 0)));

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 p-5">
      <div className="flex items-start justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          {subtitle && <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {hoveredIdx !== null && data[hoveredIdx] && (
          <div className="text-right text-xs bg-slate-50 border border-slate-200/80 rounded-lg px-2.5 py-1">
            <div className="font-semibold text-slate-900">{data[hoveredIdx].month}</div>
            <div className="text-[11px] text-dvla-green font-medium">
              {data[hoveredIdx].units.toLocaleString()} units ({data[hoveredIdx].records} rows)
            </div>
          </div>
        )}
      </div>

      {data.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-400">No dated purchase records yet</div>
      ) : (
        <div className="flex items-end gap-2 h-44 pt-4">
          {data.map((pt, idx) => {
            const heightPct = Math.max(6, Math.round((Number(pt.units || 0) / maxUnits) * 100));
            const isHovered = hoveredIdx === idx;
            return (
              <div
                key={pt.month}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="flex-1 flex flex-col items-center justify-end h-full gap-1.5 group cursor-pointer"
              >
                <span className="text-[10px] font-mono text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity">
                  {pt.units}
                </span>
                <div className="w-full flex-1 flex items-end justify-center">
                  <div
                    className={`w-full max-w-[34px] rounded-t-md transition-all duration-300 ${
                      isHovered ? "bg-dvla-gold" : "bg-dvla-green/85 group-hover:bg-dvla-green"
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
                <span className="text-[10px] text-slate-500 font-mono truncate max-w-full">
                  {pt.month.slice(2)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
