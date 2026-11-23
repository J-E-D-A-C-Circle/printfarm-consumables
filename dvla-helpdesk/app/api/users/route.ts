import { NextRequest, NextResponse } from "next/server";
import { query, queryOne, execute } from "@/lib/db";
import { getSession, hasMinRole } from "@/lib/auth";
import { hashPassword } from "@/lib/passwords";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session || !hasMinRole(session, "Administrator")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const users = await query(
    `SELECT id, first_name, last_name, email, role, station_name, status, last_login_at, created_at
     FROM users ORDER BY id DESC`
  );
  return NextResponse.json({ users });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session || !hasMinRole(session, "Administrator")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const firstName = String(body.first_name || "").trim();
  const lastName = String(body.last_name || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const role = String(body.role || "Station Officer");
  const stationName = body.station_name ? String(body.station_name).trim() : null;

  if (!firstName || !lastName || !email || password.length < 6) {
    return NextResponse.json(
      { error: "First name, last name, email, and a 6+ char password are required." },
      { status: 400 }
    );
  }

  const dup = await queryOne(`SELECT id FROM users WHERE LOWER(email) = LOWER(?)`, [email]);
  if (dup) {
    return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
  }

  const hash = await hashPassword(password);
  const res = await execute(
    `INSERT INTO users (first_name, last_name, email, password_hash, role, station_name, status)
     VALUES (?, ?, ?, ?, ?, ?, 'Active')`,
    [firstName, lastName, email, hash, role, stationName]
  );

  await logAudit({
    userId: session.id,
    userName: session.name,
    action: "USER_CREATED",
    targetTable: "users",
    targetId: res.insertId,
    details: { email, role },
  });

  return NextResponse.json({ id: res.insertId }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session || !hasMinRole(session, "Administrator")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const id = Number(body.id);
  if (!id) return NextResponse.json({ error: "User id required" }, { status: 400 });

  const updates: string[] = [];
  const params: unknown[] = [];

  if (body.role) {
    updates.push(`role = ?`);
    params.push(body.role);
  }
  if (body.status) {
    updates.push(`status = ?`);
    params.push(body.status);
  }
  if (body.station_name !== undefined) {
    updates.push(`station_name = ?`);
    params.push(body.station_name || null);
  }

  if (updates.length) {
    params.push(id);
    await execute(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`, params);
  }

  return NextResponse.json({ ok: true });
}
