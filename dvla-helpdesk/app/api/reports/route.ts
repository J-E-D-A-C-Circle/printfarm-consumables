import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

interface TicketRow {
  id: number;
  ticket_number: string;
  title: string;
  category: string;
  priority: string;
  status: string;
  station_name: string;
  department: string | null;
  asset_tag: string | null;
  requester_name: string;
  assigned_to_name: string | null;
  sla_due_at: string;
  resolved_at: string | null;
  rating: number | null;
  created_at: string;
}

function buildFilterWhere(searchParams: URLSearchParams) {
  const conditions: string[] = [];
  const params: unknown[] = [];

  const dateFrom = (searchParams.get("dateFrom") || "").trim();
  const dateTo = (searchParams.get("dateTo") || "").trim();
  const station = (searchParams.get("station") || "all").trim();
  const category = (searchParams.get("category") || "all").trim();
  const priority = (searchParams.get("priority") || "all").trim();
  const status = (searchParams.get("status") || "all").trim();
  const technician = (searchParams.get("technician") || "all").trim();

  if (dateFrom) {
    conditions.push(`t.created_at >= ?`);
    params.push(`${dateFrom} 00:00:00`);
  }
  if (dateTo) {
    conditions.push(`t.created_at <= ?`);
    params.push(`${dateTo} 23:59:59`);
  }
  if (station && station !== "all") {
    conditions.push(`t.station_name = ?`);
    params.push(station);
  }
  if (category && category !== "all") {
    conditions.push(`t.category = ?`);
    params.push(category);
  }
  if (priority && priority !== "all") {
    conditions.push(`t.priority = ?`);
    params.push(priority);
  }
  if (status && status !== "all") {
    conditions.push(`t.status = ?`);
    params.push(status);
  }
  if (technician && technician !== "all") {
    if (technician === "unassigned") {
      conditions.push(`(t.assigned_to_name IS NULL OR t.assigned_to_name = '')`);
    } else {
      conditions.push(`t.assigned_to_name = ?`);
      params.push(technician);
    }
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  return { where, params };
}

function parseUtc(dt: string | null): number {
  if (!dt) return NaN;
  return new Date(dt.replace(" ", "T") + (dt.includes("Z") ? "" : "Z")).getTime();
}

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const { where, params } = buildFilterWhere(searchParams);

  const [tickets, stationsList, categoriesList, techniciansList] = await Promise.all([
    query<TicketRow>(`SELECT t.* FROM tickets t ${where} ORDER BY t.created_at DESC, t.id DESC`, params),
    query<{ name: string }>(`SELECT name FROM stations WHERE is_active = 1 ORDER BY name ASC`),
    query<{ name: string }>(`SELECT name FROM ticket_categories WHERE is_active = 1 ORDER BY name ASC`),
    query<{ first_name: string; last_name: string }>(
      `SELECT first_name, last_name FROM users WHERE status = 'Active' AND role IN ('Administrator','IT Supervisor','IT Technician') ORDER BY first_name ASC`
    ),
  ]);

  const now = Date.now();
  const total = tickets.length;
  const open = tickets.filter((t) => t.status === "Open").length;
  const inProgress = tickets.filter((t) => t.status === "In Progress").length;
  const pendingUser = tickets.filter((t) => t.status === "Pending User").length;
  const resolved = tickets.filter((t) => t.status === "Resolved").length;
  const closed = tickets.filter((t) => t.status === "Closed").length;
  const completedTotal = resolved + closed;

  let slaBreached = 0;
  let resolutionHoursSum = 0;
  let resolutionCount = 0;
  let ratingSum = 0;
  let ratedCount = 0;

  const byCategoryMap = new Map<string, number>();
  const byPriorityMap = new Map<string, number>();
  const byDayMap = new Map<string, { date: string; logged: number; resolved: number }>();
  const stationMap = new Map<string, { name: string; total: number; open: number; resolved: number; breached: number }>();
  const techMap = new Map<
    string,
    { name: string; resolved: number; active: number; hrsSum: number; hrsCount: number; ratingSum: number; ratingCount: number }
  >();

  for (const t of tickets) {
    const isDone = t.status === "Resolved" || t.status === "Closed";
    const createdMs = parseUtc(t.created_at);
    const dueMs = parseUtc(t.sla_due_at);
    const resolvedMs = parseUtc(t.resolved_at);

    const breached = isDone
      ? !Number.isNaN(resolvedMs) && !Number.isNaN(dueMs) && resolvedMs > dueMs
      : !Number.isNaN(dueMs) && dueMs < now;

    if (breached) slaBreached += 1;

    if (!Number.isNaN(createdMs) && !Number.isNaN(resolvedMs) && resolvedMs >= createdMs) {
      resolutionHoursSum += (resolvedMs - createdMs) / (1000 * 60 * 60);
      resolutionCount += 1;
    }

    if (typeof t.rating === "number" && t.rating > 0) {
      ratingSum += t.rating;
      ratedCount += 1;
    }

    byCategoryMap.set(t.category, (byCategoryMap.get(t.category) || 0) + 1);
    byPriorityMap.set(t.priority, (byPriorityMap.get(t.priority) || 0) + 1);

    const dayKey = (t.created_at || "").slice(0, 10) || "Unknown";
    const dayEntry = byDayMap.get(dayKey) || { date: dayKey, logged: 0, resolved: 0 };
    dayEntry.logged += 1;
    if (isDone) dayEntry.resolved += 1;
    byDayMap.set(dayKey, dayEntry);

    const st = stationMap.get(t.station_name) || {
      name: t.station_name,
      total: 0,
      open: 0,
      resolved: 0,
      breached: 0,
    };
    st.total += 1;
    if (isDone) st.resolved += 1;
    else st.open += 1;
    if (breached) st.breached += 1;
    stationMap.set(t.station_name, st);

    const techName = t.assigned_to_name || "Unassigned";
    const tech = techMap.get(techName) || {
      name: techName,
      resolved: 0,
      active: 0,
      hrsSum: 0,
      hrsCount: 0,
      ratingSum: 0,
      ratingCount: 0,
    };
    if (isDone) tech.resolved += 1;
    else tech.active += 1;
    if (!Number.isNaN(createdMs) && !Number.isNaN(resolvedMs) && resolvedMs >= createdMs) {
      tech.hrsSum += (resolvedMs - createdMs) / (1000 * 60 * 60);
      tech.hrsCount += 1;
    }
    if (typeof t.rating === "number" && t.rating > 0) {
      tech.ratingSum += t.rating;
      tech.ratingCount += 1;
    }
    techMap.set(techName, tech);
  }

  return NextResponse.json({
    kpis: {
      total,
      open,
      inProgress,
      pendingUser,
      resolved,
      closed,
      completedTotal,
      slaBreached,
      slaCompliancePct: total > 0 ? Math.round(((total - slaBreached) / total) * 100) : 100,
      resolutionRatePct: total > 0 ? Math.round((completedTotal / total) * 100) : 0,
      avgResolutionHours: resolutionCount > 0 ? Number((resolutionHoursSum / resolutionCount).toFixed(1)) : null,
      avgRating: ratedCount > 0 ? Number((ratingSum / ratedCount).toFixed(1)) : null,
      ratedCount,
    },
    byStatus: [
      { name: "Open", count: open, color: "bg-blue-500" },
      { name: "In Progress", count: inProgress, color: "bg-amber-500" },
      { name: "Pending User", count: pendingUser, color: "bg-purple-500" },
      { name: "Resolved", count: resolved, color: "bg-emerald-500" },
      { name: "Closed", count: closed, color: "bg-slate-400" },
    ],
    byPriority: ["Critical", "High", "Medium", "Low"].map((name) => ({
      name,
      count: byPriorityMap.get(name) || 0,
    })),
    byCategory: Array.from(byCategoryMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    dailyTrend: Array.from(byDayMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14),
    stationBreakdown: Array.from(stationMap.values())
      .map((s) => ({
        ...s,
        compliancePct: s.total > 0 ? Math.round(((s.total - s.breached) / s.total) * 100) : 100,
      }))
      .sort((a, b) => b.total - a.total),
    technicianStats: Array.from(techMap.values())
      .map((t) => ({
        name: t.name,
        resolved: t.resolved,
        active: t.active,
        avgHours: t.hrsCount > 0 ? Number((t.hrsSum / t.hrsCount).toFixed(1)) : null,
        avgRating: t.ratingCount > 0 ? Number((t.ratingSum / t.ratingCount).toFixed(1)) : null,
      }))
      .sort((a, b) => b.resolved - a.resolved),
    tickets: tickets.slice(0, 100),
    filterOptions: {
      stations: stationsList.map((s) => s.name),
      categories: categoriesList.map((c) => c.name),
      technicians: techniciansList.map((u) => `${u.first_name} ${u.last_name}`),
    },
  });
}
