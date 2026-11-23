import { NextRequest, NextResponse } from "next/server";
import { queryOne, execute } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const ticketNumber = String(body.ticket_number || "").trim();
  const message = String(body.body || "").trim();
  const authorName = String(body.author_name || "").trim();

  if (!ticketNumber || !message) {
    return NextResponse.json({ error: "Ticket number and reply message are required." }, { status: 400 });
  }

  const ticket = await queryOne<{ id: number; requester_name: string }>(
    `SELECT id, requester_name FROM tickets WHERE LOWER(ticket_number) = LOWER(?) LIMIT 1`,
    [ticketNumber]
  );
  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found." }, { status: 404 });
  }

  await execute(
    `INSERT INTO ticket_comments (ticket_id, author_name, author_role, body, is_internal)
     VALUES (?, ?, 'Employee', ?, 0)`,
    [ticket.id, authorName || ticket.requester_name, message]
  );

  await execute(`UPDATE tickets SET updated_at = NOW() WHERE id = ?`, [ticket.id]);

  return NextResponse.json({ ok: true }, { status: 201 });
}
