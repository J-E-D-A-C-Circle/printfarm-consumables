import { NextRequest, NextResponse } from "next/server";
import { query, queryOne, execute } from "@/lib/db";
import { getSession, isITStaff } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const showInternal = isITStaff(session.role);
  const comments = await query(
    `SELECT * FROM ticket_comments
     WHERE ticket_id = ? ${showInternal ? "" : "AND is_internal = 0"}
     ORDER BY created_at ASC, id ASC`,
    [Number(id)]
  );
  return NextResponse.json({ comments });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.role === "Viewer") {
    return NextResponse.json({ error: "Viewers cannot post comments." }, { status: 403 });
  }

  const { id } = await context.params;
  const ticket = await queryOne<{ id: number; ticket_number: string }>(
    `SELECT id, ticket_number FROM tickets WHERE id = ?`,
    [Number(id)]
  );
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const body = await req.json();
  const text = String(body.body || "").trim();
  if (!text) return NextResponse.json({ error: "Comment cannot be empty." }, { status: 400 });

  const isInternal = isITStaff(session.role) && Boolean(body.is_internal) ? 1 : 0;

  const res = await execute(
    `INSERT INTO ticket_comments (ticket_id, author_id, author_name, author_role, body, is_internal)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [ticket.id, session.id, session.name, session.role, text, isInternal]
  );

  await execute(`UPDATE tickets SET updated_at = NOW() WHERE id = ?`, [ticket.id]);

  const comment = await queryOne(`SELECT * FROM ticket_comments WHERE id = ?`, [res.insertId]);

  await logAudit({
    userId: session.id,
    userName: session.name,
    action: isInternal ? "INTERNAL_NOTE_ADDED" : "COMMENT_ADDED",
    targetTable: "tickets",
    targetId: ticket.ticket_number,
  });

  return NextResponse.json({ comment }, { status: 201 });
}
