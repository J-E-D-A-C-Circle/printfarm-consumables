"use client";

import { DashboardLayout } from "@/components/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Download, FileText, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx-js-style";
import { gooeyToast } from "@/components/ui/gooey-toast";
import {
  InteractiveDonutChart,
  InteractiveBarChart,
  MonthlyTrendChart,
} from "@/components/InteractiveCharts";

interface StationReportRow {
  id: number;
  name: string;
  station_type: string;
  item_count: number;
  total_units: number;
  distributed_units: number;
  remaining_units: number;
  faulty_count: number;
}

interface CategoryReportRow {
  id: number;
  name: string;
  record_count: number;
  total_units: number;
  distributed_units: number;
  remaining_units: number;
}

interface AnalyticsData {
  by_status: Array<{ status: string; count: number; units: number }>;
  by_station_type: Array<{ station_type: string; station_count: number; total_units: number; faulty_count: number }>;
  faulty_stations: Array<{ name: string; faulty_count: number; total_units: number }>;
  monthly_trend: Array<{ month: string; records: number; units: number }>;
}

const STATUS_COLORS: Record<string, string> = {
  Active: "#059669",
  "In Store": "#2563eb",
  Reserved: "#7c3aed",
  Faulty: "#dc2626",
  Replaced: "#d97706",
  Reassigned: "#0891b2",
};

const TYPE_COLORS: Record<string, string> = {
  "Head Office": "#005a32",
  "Regional Office": "#0284c7",
  "District Station": "#d97706",
  "Ultra Station": "#7c3aed",
};

export default function ReportsPage() {
  const router = useRouter();
  const [stations, setStations] = useState<StationReportRow[]>([]);
  const [categories, setCategories] = useState<CategoryReportRow[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/stations", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/categories", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/reports/analytics", { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([stData, catData, anData]) => {
        setStations(stData.data || []);
        setCategories(catData.data || []);
        setAnalytics(anData);
      })
      .finally(() => setLoading(false));
  }, []);

  const exportSummaryWorkbook = () => {
    const wb = XLSX.utils.book_new();
    const stSheet = XLSX.utils.json_to_sheet(
      stations.map((s) => ({
        Station: s.name,
        "Station Type": s.station_type,
        "Asset Records": s.item_count,
        "Total Units": s.total_units,
        "Distributed Units": s.distributed_units,
        "Remaining Units": s.remaining_units,
        "Faulty Items": s.faulty_count,
      }))
    );
    const catSheet = XLSX.utils.json_to_sheet(
      categories.map((c) => ({
        Category: c.name,
        "Asset Records": c.record_count,
        "Total Units": c.total_units,
        "Distributed Units": c.distributed_units,
        "Remaining Units": c.remaining_units,
      }))
    );
    XLSX.utils.book_append_sheet(wb, stSheet, "By Station");
    XLSX.utils.book_append_sheet(wb, catSheet, "By Category");
    XLSX.writeFile(wb, `DVLA_Hardware_Summary_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
    gooeyToast.success("Report Exported", { description: "Station & Category summary workbook downloaded." });
  };

  return (
    <DashboardLayout>
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
          <p className="text-sm text-slate-500">
            Interactive breakdown of hardware distribution, faulty hotspots, and procurement trends. Click any chart or row to drill down.
          </p>
          <Button
            size="sm"
            onClick={exportSummaryWorkbook}
            disabled={loading}
            className="h-9 gap-2 bg-dvla-green hover:bg-dvla-green-light text-white text-xs"
          >
            <Download className="h-4 w-4 text-dvla-gold" />
            Download Excel Report
          </Button>
        </div>

        {loading ? (
          <div className="text-center py-16 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin mx-auto text-dvla-green mb-2" />
            Generating interactive analytics...
          </div>
        ) : (
          <>
            {/* Interactive Visual Charts Grid */}
            {analytics && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <InteractiveDonutChart
                  title="Asset Condition & Status Mix"
                  subtitle="Click any segment to filter inventory by status"
                  data={analytics.by_status.map((s) => ({
                    label: s.status,
                    value: Number(s.units || 0),
                    color: STATUS_COLORS[s.status] || "#64748b",
                  }))}
                  onSelect={(st) => router.push(`/inventory?status=${encodeURIComponent(st)}`)}
                />

                <InteractiveDonutChart
                  title="Allocation by Station Type"
                  subtitle="Head Office, Regional, District, and Ultra stations"
                  data={analytics.by_station_type.map((t) => ({
                    label: t.station_type,
                    value: Number(t.total_units || 0),
                    color: TYPE_COLORS[t.station_type] || "#64748b",
                  }))}
                />

                <MonthlyTrendChart
                  title="Monthly Hardware Procurement / Intake"
                  subtitle="Hover any bar for monthly units & record counts"
                  data={analytics.monthly_trend}
                />

                <InteractiveBarChart
                  title="Faulty Hardware Hotspots by Station"
                  subtitle="Stations with the highest faulty asset counts"
                  barColor="#dc2626"
                  valueSuffix=" faulty"
                  data={analytics.faulty_stations.map((f) => ({
                    label: f.name,
                    value: Number(f.faulty_count || 0),
                    badge: `${f.total_units} total`,
                  }))}
                  onSelect={(stName) =>
                    router.push(`/inventory?station=${encodeURIComponent(stName)}&status=Faulty`)
                  }
                />
              </div>
            )}

            {/* By Category */}
            <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
              <div className="p-5 border-b border-slate-100">
                <h2 className="text-base font-medium text-slate-900">Summary by Hardware Category</h2>
              </div>
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/70">
                    <TableHead className="text-xs font-medium text-slate-600 px-4 py-3">Category</TableHead>
                    <TableHead className="text-xs font-medium text-slate-600 px-4 py-3 text-center">Records</TableHead>
                    <TableHead className="text-xs font-medium text-slate-600 px-4 py-3 text-center">Total Units</TableHead>
                    <TableHead className="text-xs font-medium text-slate-600 px-4 py-3 text-center">Distributed</TableHead>
                    <TableHead className="text-xs font-medium text-slate-600 px-4 py-3 text-center">Remaining</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {categories.map((c) => (
                    <TableRow
                      key={c.id}
                      onClick={() => router.push(`/inventory?category=${encodeURIComponent(c.name)}`)}
                      className="border-b border-slate-100 text-xs hover:bg-slate-50 cursor-pointer"
                    >
                      <TableCell className="px-4 py-3 font-medium text-dvla-green">{c.name}</TableCell>
                      <TableCell className="px-4 py-3 text-center text-slate-600">{c.record_count}</TableCell>
                      <TableCell className="px-4 py-3 text-center font-semibold text-slate-900">{c.total_units}</TableCell>
                      <TableCell className="px-4 py-3 text-center text-emerald-700 font-medium">{c.distributed_units}</TableCell>
                      <TableCell className="px-4 py-3 text-center text-blue-700 font-medium">{c.remaining_units}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* By Station */}
            <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
              <div className="p-5 border-b border-slate-100">
                <h2 className="text-base font-medium text-slate-900">Summary by Station ({stations.length} Stations)</h2>
              </div>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/70">
                      <TableHead className="text-xs font-medium text-slate-600 px-4 py-3">Station</TableHead>
                      <TableHead className="text-xs font-medium text-slate-600 px-4 py-3">Type</TableHead>
                      <TableHead className="text-xs font-medium text-slate-600 px-4 py-3 text-center">Records</TableHead>
                      <TableHead className="text-xs font-medium text-slate-600 px-4 py-3 text-center">Total Units</TableHead>
                      <TableHead className="text-xs font-medium text-slate-600 px-4 py-3 text-center">Distributed</TableHead>
                      <TableHead className="text-xs font-medium text-slate-600 px-4 py-3 text-center">Remaining</TableHead>
                      <TableHead className="text-xs font-medium text-slate-600 px-4 py-3 text-center">Faulty</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stations.map((s) => (
                      <TableRow
                        key={s.id}
                        onClick={() => router.push(`/inventory?station=${encodeURIComponent(s.name)}`)}
                        className="border-b border-slate-100 text-xs hover:bg-slate-50 cursor-pointer"
                      >
                        <TableCell className="px-4 py-3 font-medium text-dvla-green">{s.name}</TableCell>
                        <TableCell className="px-4 py-3 text-slate-500">{s.station_type}</TableCell>
                        <TableCell className="px-4 py-3 text-center text-slate-600">{s.item_count}</TableCell>
                        <TableCell className="px-4 py-3 text-center font-semibold text-slate-900">{s.total_units}</TableCell>
                        <TableCell className="px-4 py-3 text-center text-emerald-700 font-medium">{s.distributed_units}</TableCell>
                        <TableCell className="px-4 py-3 text-center text-blue-700 font-medium">{s.remaining_units}</TableCell>
                        <TableCell className="px-4 py-3 text-center text-red-600 font-medium">{s.faulty_count}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
