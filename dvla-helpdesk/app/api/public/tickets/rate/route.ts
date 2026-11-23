import { NextRequest, NextResponse } from "next/server";
import { queryOne, execute } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const ticketNumber = String(body.ticket_number || "").trim();
  const rating = Number(body.rating);
  const feedback = body.feedback ? String(body.feedback).trim() : null;

  if (!ticketNumber || Number.isNaN(rating) || rating < 1 || rating > 5) {
    return NextResponse.json({ error: "Valid ticket number and rating (1–5) are required." }, { status: 400 });
  }

  const ticket = await queryOne<{ id: number }>(
    `SELECT id FROM tickets WHERE LOWER(ticket_number) = LOWER(?) LIMIT 1`,
    [ticketNumber]
  );
  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found." }, { status: 404 });
  }

  await execute(
    `UPDATE tickets SET rating = ?, rating_feedback = ?, updated_at = NOW() WHERE id = ?`,
    [rating, feedback, ticket.id]
  );

  return NextResponse.json({ ok: true });
}
