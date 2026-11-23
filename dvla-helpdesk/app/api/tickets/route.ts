import { NextRequest, NextResponse } from "next/server";
import { query, queryOne, execute } from "@/lib/db";
import { getSession, isITStaff } from "@/lib/auth";
import { computeSlaDueAt, type TicketPriority } from "@/lib/constants";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const search = (searchParams.get("search") || "").trim();
  const status = searchParams.get("status") || "all";
  const priority = searchParams.get("priority") || "all";
  const category = searchParams.get("category") || "all";
  const station = searchParams.get("station") || "all";
  const assigned = searchParams.get("assigned") || "all";
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 25)));
  const offset = (page - 1) * limit;

  const conditions: string[] = [];
  const params: unknown[] = [];

  // Station officers only see their station's tickets or tickets they created
  if (!isITStaff(session.role) && session.role !== "Viewer") {
    conditions.push(`(t.requester_id = ? OR LOWER(t.station_name) = LOWER(?))`);
    params.push(session.id, session.stationName || "");
  }

  if (search) {
    conditions.push(
      `(t.ticket_number LIKE ? OR t.title LIKE ? OR t.description LIKE ? OR t.requester_name LIKE ? OR t.station_name LIKE ? OR COALESCE(t.asset_tag, '') LIKE ?)`
    );
    const like = `%${search}%`;
    params.push(like, like, like, like, like, like);
  }
  if (status !== "all") {
    conditions.push(`t.status = ?`);
    params.push(status);
  }
  if (priority !== "all") {
    conditions.push(`t.priority = ?`);
    params.push(priority);
  }
  if (category !== "all") {
    conditions.push(`t.category = ?`);
    params.push(category);
  }
  if (station !== "all") {
    conditions.push(`t.station_name = ?`);
    params.push(station);
  }
  if (assigned === "me") {
    conditions.push(`(t.assigned_to_id = ? OR LOWER(COALESCE(t.assigned_to_name, '')) = LOWER(?))`);
    params.push(session.id, session.name);
  } else if (assigned === "unassigned") {
    conditions.push(`(t.assigned_to_name IS NULL OR t.assigned_to_name = '')`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const rows = await query(
    `SELECT t.*
     FROM tickets t
     ${where}
     ORDER BY t.created_at DESC, t.id DESC
     LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
    params
  );

  const countRow = await queryOne<{ total: number }>(
    `SELECT COUNT(*) AS total FROM tickets t ${where}`,
    params
  );

  return NextResponse.json({
    tickets: rows,
    total: Number(countRow?.total || 0),
    page,
    limit,
  });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.role === "Viewer") {
    return NextResponse.json({ error: "Viewers cannot create tickets." }, { status: 403 });
  }

  const body = await req.json();
  const title = String(body.title || "").trim();
  const description = String(body.description || "").trim();
  const category = String(body.category || "Other").trim();
  const priority = (["Critical", "High", "Medium", "Low"].includes(body.priority)
    ? body.priority
    : "Medium") as TicketPriority;
  const stationName = String(body.station_name || session.stationName || "Headquarters (Cantonments / 37)").trim();
  const assetTag = body.asset_tag ? String(body.asset_tag).trim() : null;
  const requesterName = String(body.requester_name || session.name).trim();
  const requesterContact = body.requester_contact ? String(body.requester_contact).trim() : null;
  const assignedToId = body.assigned_to_id ? Number(body.assigned_to_id) : null;
  const assignedToName = body.assigned_to_name ? String(body.assigned_to_name).trim() : null;

  if (!title || !description) {
    return NextResponse.json({ error: "Title and description are required." }, { status: 400 });
  }

  const year = new Date().getFullYear();
  const lastRow = await queryOne<{ max_id: number }>(`SELECT COALESCE(MAX(id), 0) AS max_id FROM tickets`);
  const nextSeq = Number(lastRow?.max_id || 0) + 1;
  const ticketNumber = `TKT-${year}-${String(nextSeq).padStart(4, "0")}`;
  const slaDueAt = computeSlaDueAt(priority);

  const res = await execute(
    `INSERT INTO tickets (
      ticket_number, title, description, category, priority, status,
      station_name, asset_tag, requester_id, requester_name, requester_contact,
      assigned_to_id, assigned_to_name, sla_due_at
    ) VALUES (?, ?, ?, ?, ?, 'Open', ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      ticketNumber,
      title,
      description,
      category,
      priority,
      stationName,
      assetTag,
      session.id,
      requesterName,
      requesterContact,
      assignedToId,
      assignedToName,
      slaDueAt,
    ]
  );

  const created = await queryOne(`SELECT * FROM tickets WHERE id = ?`, [res.insertId]);

  await logAudit({
    userId: session.id,
    userName: session.name,
    action: "TICKET_CREATED",
    targetTable: "tickets",
    targetId: ticketNumber,
    details: { title, priority, category, stationName },
  });

  return NextResponse.json({ ticket: created }, { status: 201 });
}
