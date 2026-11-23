import { NextRequest, NextResponse } from "next/server";
import { query, queryOne, execute } from "@/lib/db";
import { getSession, isITStaff, hasMinRole } from "@/lib/auth";
import { computeSlaDueAt, type TicketPriority } from "@/lib/constants";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const ticket = await queryOne(`SELECT * FROM tickets WHERE id = ?`, [Number(id)]);
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const showInternal = isITStaff(session.role);
  const comments = await query(
    `SELECT * FROM ticket_comments
     WHERE ticket_id = ? ${showInternal ? "" : "AND is_internal = 0"}
     ORDER BY created_at ASC, id ASC`,
    [Number(id)]
  );

  return NextResponse.json({ ticket, comments });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isITStaff(session.role)) {
    return NextResponse.json({ error: "Only IT staff can update ticket status or assignment." }, { status: 403 });
  }

  const { id } = await context.params;
  const existing = await queryOne<Record<string, unknown>>(`SELECT * FROM tickets WHERE id = ?`, [Number(id)]);
  if (!existing) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const body = await req.json();
  const updates: string[] = [];
  const params: unknown[] = [];

  if (body.status) {
    updates.push(`status = ?`);
    params.push(body.status);
    if (body.status === "Resolved" && !existing.resolved_at) {
      updates.push(`resolved_at = NOW()`);
    }
    if (body.status === "Closed" && !existing.closed_at) {
      updates.push(`closed_at = NOW()`);
    }
  }
  if (body.priority && ["Critical", "High", "Medium", "Low"].includes(body.priority)) {
    updates.push(`priority = ?`);
    params.push(body.priority);
    if (body.priority !== existing.priority) {
      updates.push(`sla_due_at = ?`);
      params.push(computeSlaDueAt(body.priority as TicketPriority));
    }
  }
  if (body.assigned_to_name !== undefined) {
    updates.push(`assigned_to_name = ?`);
    params.push(body.assigned_to_name || null);
  }
  if (body.assigned_to_id !== undefined) {
    updates.push(`assigned_to_id = ?`);
    params.push(body.assigned_to_id ? Number(body.assigned_to_id) : null);
  }
  if (body.resolution_notes !== undefined) {
    updates.push(`resolution_notes = ?`);
    params.push(body.resolution_notes || null);
  }
  if (body.category) {
    updates.push(`category = ?`);
    params.push(body.category);
  }

  if (updates.length === 0) {
    return NextResponse.json({ ticket: existing });
  }

  updates.push(`updated_at = NOW()`);
  params.push(Number(id));

  await execute(`UPDATE tickets SET ${updates.join(", ")} WHERE id = ?`, params);
  const updated = await queryOne(`SELECT * FROM tickets WHERE id = ?`, [Number(id)]);

  await logAudit({
    userId: session.id,
    userName: session.name,
    action: "TICKET_UPDATED",
    targetTable: "tickets",
    targetId: String(existing.ticket_number),
    details: body,
  });

  return NextResponse.json({ ticket: updated });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasMinRole(session, "IT Supervisor")) {
    return NextResponse.json({ error: "Supervisor or Administrator role required." }, { status: 403 });
  }

  const { id } = await context.params;
  const existing = await queryOne<Record<string, unknown>>(`SELECT * FROM tickets WHERE id = ?`, [Number(id)]);
  if (!existing) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  await execute(`DELETE FROM tickets WHERE id = ?`, [Number(id)]);
  await logAudit({
    userId: session.id,
    userName: session.name,
    action: "TICKET_DELETED",
    targetTable: "tickets",
    targetId: String(existing.ticket_number),
  });

  return NextResponse.json({ ok: true });
}
