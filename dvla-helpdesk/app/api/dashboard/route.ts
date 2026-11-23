import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

interface TicketRow {
  id: number;
  ticket_number: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  station_name: string;
  department: string | null;
  asset_tag: string | null;
  attachment_url: string | null;
  requester_name: string;
  staff_id: string | null;
  assigned_to_name: string | null;
  sla_due_at: string;
  resolved_at: string | null;
  rating: number | null;
  created_at: string;
}

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const tickets = await query<TicketRow>(
    `SELECT * FROM tickets ORDER BY created_at DESC, id DESC`
  );

  const now = Date.now();
  const openCount = tickets.filter((t) => t.status === "Open").length;
  const inProgressCount = tickets.filter(
    (t) => t.status === "In Progress" || t.status === "Pending User"
  ).length;
  const resolvedCount = tickets.filter(
    (t) => t.status === "Resolved" || t.status === "Closed"
  ).length;

  const slaBreachedCount = tickets.filter((t) => {
    if (t.status === "Resolved" || t.status === "Closed") return false;
    const due = new Date(t.sla_due_at.replace(" ", "T") + "Z").getTime();
    return !Number.isNaN(due) && due < now;
  }).length;

  const criticalOpenCount = tickets.filter(
    (t) => t.priority === "Critical" && t.status !== "Resolved" && t.status !== "Closed"
  ).length;

  const rated = tickets.filter((t) => typeof t.rating === "number" && t.rating > 0);
  const avgRating = rated.length
    ? Number((rated.reduce((sum, t) => sum + Number(t.rating || 0), 0) / rated.length).toFixed(1))
    : null;

  const byCategoryMap = new Map<string, number>();
  const byStationMap = new Map<string, number>();
  const byPriorityMap = new Map<string, number>();
  const techMap = new Map<string, { resolved: number; active: number; ratingSum: number; ratingCount: number }>();

  for (const t of tickets) {
    byCategoryMap.set(t.category, (byCategoryMap.get(t.category) || 0) + 1);
    byStationMap.set(t.station_name, (byStationMap.get(t.station_name) || 0) + 1);
    byPriorityMap.set(t.priority, (byPriorityMap.get(t.priority) || 0) + 1);

    if (t.assigned_to_name) {
      const entry = techMap.get(t.assigned_to_name) || {
        resolved: 0,
        active: 0,
        ratingSum: 0,
        ratingCount: 0,
      };
      if (t.status === "Resolved" || t.status === "Closed") entry.resolved += 1;
      else entry.active += 1;
      if (t.rating) {
        entry.ratingSum += Number(t.rating);
        entry.ratingCount += 1;
      }
      techMap.set(t.assigned_to_name, entry);
    }
  }

  return NextResponse.json({
    kpis: {
      total: tickets.length,
      open: openCount,
      inProgress: inProgressCount,
      resolved: resolvedCount,
      slaBreached: slaBreachedCount,
      criticalOpen: criticalOpenCount,
      avgRating,
      ratedCount: rated.length,
    },
    byCategory: Array.from(byCategoryMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    byStation: Array.from(byStationMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    byPriority: ["Critical", "High", "Medium", "Low"].map((name) => ({
      name,
      count: byPriorityMap.get(name) || 0,
    })),
    technicianStats: Array.from(techMap.entries())
      .map(([name, s]) => ({
        name,
        resolved: s.resolved,
        active: s.active,
        avgRating: s.ratingCount ? Number((s.ratingSum / s.ratingCount).toFixed(1)) : null,
      }))
      .sort((a, b) => b.resolved - a.resolved),
    recentTickets: tickets.slice(0, 10),
  });
}
