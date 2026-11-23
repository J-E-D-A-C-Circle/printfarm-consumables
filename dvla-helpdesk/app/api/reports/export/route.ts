import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { query } from "@/lib/db";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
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
    conditions.push(`created_at >= ?`);
    params.push(`${dateFrom} 00:00:00`);
  }
  if (dateTo) {
    conditions.push(`created_at <= ?`);
    params.push(`${dateTo} 23:59:59`);
  }
  if (station !== "all") {
    conditions.push(`station_name = ?`);
    params.push(station);
  }
  if (category !== "all") {
    conditions.push(`category = ?`);
    params.push(category);
  }
  if (priority !== "all") {
    conditions.push(`priority = ?`);
    params.push(priority);
  }
  if (status !== "all") {
    conditions.push(`status = ?`);
    params.push(status);
  }
  if (technician !== "all") {
    if (technician === "unassigned") {
      conditions.push(`(assigned_to_name IS NULL OR assigned_to_name = '')`);
    } else {
      conditions.push(`assigned_to_name = ?`);
      params.push(technician);
    }
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const rows = await query<Record<string, unknown>>(
    `SELECT
       ticket_number AS "Ticket #",
       title AS "Subject",
       category AS "Category",
       priority AS "Priority",
       status AS "Status",
       station_name AS "Station",
       COALESCE(department, '') AS "Unit / Desk",
       COALESCE(asset_tag, '') AS "Asset Tag",
       requester_name AS "Requester",
       COALESCE(staff_id, '') AS "Staff ID",
       COALESCE(assigned_to_name, 'Unassigned') AS "Assigned Technician",
       sla_due_at AS "SLA Due",
       COALESCE(resolved_at, '') AS "Resolved At",
       COALESCE(rating, '') AS "Rating (1-5)",
       created_at AS "Created At"
     FROM tickets
     ${where}
     ORDER BY created_at DESC, id DESC`,
    params
  );

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(
    rows.length ? rows : [{ Message: "No tickets matched the selected filters." }]
  );
  XLSX.utils.book_append_sheet(wb, ws, "Helpdesk Tickets");
  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="DVLA_IT_Helpdesk_Report_${new Date()
        .toISOString()
        .slice(0, 10)}.xlsx"`,
    },
  });
}
