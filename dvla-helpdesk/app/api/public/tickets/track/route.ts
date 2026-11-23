import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();

  if (!q || q.length < 3) {
    return NextResponse.json(
      { error: "Enter a ticket number (e.g., TKT-2026-0001), phone number, or Staff ID." },
      { status: 400 }
    );
  }

  const tickets = await query<Record<string, unknown>>(
    `SELECT id, ticket_number, title, description, category, priority, status,
            station_name, department, asset_tag, attachment_url,
            requester_name, staff_id, requester_contact, assigned_to_name,
            sla_due_at, resolved_at, resolution_notes, rating, rating_feedback,
            created_at, updated_at
     FROM tickets
     WHERE LOWER(ticket_number) = LOWER(?)
        OR LOWER(COALESCE(staff_id, '')) = LOWER(?)
        OR LOWER(COALESCE(requester_contact, '')) = LOWER(?)
     ORDER BY created_at DESC, id DESC
     LIMIT 15`,
    [q, q, q]
  );

  const enriched = await Promise.all(
    tickets.map(async (t) => {
      const comments = await query(
        `SELECT id, author_name, author_role, body, created_at
         FROM ticket_comments
         WHERE ticket_id = ? AND is_internal = 0
         ORDER BY created_at ASC, id ASC`,
        [t.id]
      );
      return { ...t, comments };
    })
  );

  return NextResponse.json({ tickets: enriched });
}
