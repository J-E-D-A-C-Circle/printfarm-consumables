"use client";

import { useState, useMemo } from "react";
import { ChevronLeft, ChevronRight, TrendingUp, Flame } from "lucide-react";

export interface ActivityBarPoint {
  label: string;
  fullLabel: string;
  value: number;
  sublabel: string;
}

export function SlimActivityChart({
  title = "Intake Activity",
  subtitle = "Monthly hardware units registered",
  data,
  onSelect,
}: {
  title?: string;
  subtitle?: string;
  data: ActivityBarPoint[];
  onSelect?: (point: ActivityBarPoint) => void;
}) {
  const peakIdx = useMemo(() => {
    if (data.length === 0) return -1;
    let best = 0;
    for (let i = 1; i < data.length; i++) {
      if (data[i].value > data[best].value) best = i;
    }
    return best;
  }, [data]);

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const activeIdx = hoveredIdx !== null ? hoveredIdx : peakIdx;
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  const lastTwoTrend = useMemo(() => {
    if (data.length < 2) return null;
    const prev = data[data.length - 2].value || 1;
    const curr = data[data.length - 1].value;
    return Math.round(((curr - prev) / prev) * 100);
  }, [data]);

  const displayData = data.slice(-7);
  const adjustedActiveIdx =
    hoveredIdx !== null
      ? hoveredIdx
      : displayData.reduce((best, item, i) => (item.value > displayData[best].value ? i : best), 0);

  return (
    <div className="bg-white rounded-[24px] p-5 shadow-[0_2px_18px_rgba(15,23,42,0.035)] border border-slate-100/80 flex flex-col justify-between h-full">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <h3 className="text-[15px] font-bold text-[#181920] tracking-tight">{title}</h3>
          <div className="flex items-center gap-1.5 mt-1">
            {lastTwoTrend !== null ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-[#EEF9D6] px-2 py-0.5 rounded-full">
                <TrendingUp className="h-3 w-3" />
                {lastTwoTrend >= 0 ? `+${lastTwoTrend}%` : `${lastTwoTrend}%`}
              </span>
            ) : null}
            <span className="text-[11px] text-slate-400">{subtitle}</span>
          </div>
        </div>
        <span className="text-[11px] font-medium text-slate-500 bg-[#F5F6FA] px-3 py-1 rounded-full">
          Recent
        </span>
      </div>

      {displayData.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-400">No dated intake records yet</div>
      ) : (
        <div className="relative pt-10 pb-1">
          <div className="flex items-end justify-between gap-2 h-40">
            {displayData.map((pt, idx) => {
              const heightPct = Math.max(12, Math.round((pt.value / maxVal) * 100));
              const isActive = idx === adjustedActiveIdx;
              return (
                <div
                  key={pt.fullLabel}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => onSelect?.(pt)}
                  className="flex-1 flex flex-col items-center justify-end h-full relative cursor-pointer group"
                >
                  {/* Floating dark tooltip bubble on active bar */}
                  {isActive && (
                    <div className="absolute -top-10 left-1/2 -translate-x-1/2 z-10 bg-[#181920] text-white rounded-xl px-2.5 py-1.5 shadow-lg whitespace-nowrap pointer-events-none">
                      <div className="flex items-center gap-1 text-[11px] font-semibold">
                        <Flame className="h-3 w-3 text-[#D6F365]" />
                        {pt.value.toLocaleString()} units
                      </div>
                      <div className="text-[9px] text-slate-400 text-center">{pt.sublabel}</div>
                    </div>
                  )}

                  {/* Slim vertical pill bar */}
                  <div className="w-full flex-1 flex items-end justify-center">
                    <div
                      className={`w-2.5 sm:w-3 rounded-full transition-all duration-300 ${
                        isActive
                          ? "bg-[#D6F365] shadow-[0_4px_14px_rgba(214,243,101,0.55)]"
                          : "bg-[#181920] group-hover:bg-[#353849]"
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span
                    className={`text-[10px] mt-2.5 font-medium ${
                      isActive ? "text-[#181920] font-semibold" : "text-slate-400"
                    }`}
                  >
                    {pt.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function InteractiveMiniCalendar({
  onSelectDate,
}: {
  onSelectDate?: (isoDate: string) => void;
}) {
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const cells: Array<{ day: number | null; iso?: string }> = [];
  for (let i = 0; i < firstDayOfWeek; i++) cells.push({ day: null });
  for (let d = 1; d <= daysInMonth; d++) {
    const mm = String(viewMonth + 1).padStart(2, "0");
    const dd = String(d).padStart(2, "0");
    cells.push({ day: d, iso: `${viewYear}-${mm}-${dd}` });
  }

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(
    today.getDate()
  ).padStart(2, "0")}`;

  return (
    <div className="bg-white rounded-[24px] p-5 shadow-[0_2px_18px_rgba(15,23,42,0.035)] border border-slate-100/80">
      <div className="flex items-center justify-between mb-4">
        <button
          type="button"
          onClick={prevMonth}
          className="h-7 w-7 rounded-full hover:bg-[#F5F6FA] flex items-center justify-center text-slate-500 transition-colors"
          aria-label="Previous month"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="text-xs font-bold text-[#181920]">{monthLabel}</span>
        <button
          type="button"
          onClick={nextMonth}
          className="h-7 w-7 rounded-full hover:bg-[#F5F6FA] flex items-center justify-center text-slate-500 transition-colors"
          aria-label="Next month"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center mb-2">
        {["S", "M", "T", "W", "T", "F", "S"].map((w, idx) => (
          <div key={idx} className="text-[10px] font-semibold text-slate-400 py-1">
            {w}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {cells.map((cell, idx) => {
          if (!cell.day) return <div key={idx} className="h-7" />;
          const isToday = cell.iso === todayIso;
          return (
            <button
              key={cell.iso}
              type="button"
              onClick={() => cell.iso && onSelectDate?.(cell.iso)}
              className={`h-7 w-7 mx-auto rounded-full text-[11px] flex items-center justify-center transition-all ${
                isToday
                  ? "bg-[#D6F365] text-[#181920] font-bold shadow-xs"
                  : "text-slate-600 hover:bg-[#F5F6FA] hover:text-[#181920]"
              }`}
              title={cell.iso ? `Filter purchases on ${cell.iso}` : undefined}
            >
              {cell.day}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function CircularProgressRing({
  percent,
  size = 34,
}: {
  percent: number;
  size?: number;
}) {
  const clamped = Math.min(100, Math.max(0, Math.round(percent)));
  const r = (size - 6) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;

  return (
    <div className="inline-flex items-center gap-2 shrink-0">
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#EEF0F5"
          strokeWidth="3.5"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#4ADE80"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          className="transition-all duration-500"
        />
      </svg>
      <span className="text-xs font-semibold text-[#181920] w-9 text-right">{clamped}%</span>
    </div>
  );
}
