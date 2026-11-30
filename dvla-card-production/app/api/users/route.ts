import { NextRequest, NextResponse } from "next/server";
import { execute, query } from "@/lib/db";
import { getSessionFromRequest, hasMinRole } from "@/lib/auth";
import { hashPassword } from "@/lib/passwords";
import { logAudit } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasMinRole(session, "Production Supervisor")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const users = await query(
    `SELECT id, name, email, role, station_name, is_active, created_at FROM users ORDER BY id DESC`
  );
  return NextResponse.json({ users });
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasMinRole(session, "Administrator")) {
    return NextResponse.json({ error: "Admin required" }, { status: 403 });
  }

  const body = await req.json();
  const name = String(body.name || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const role = String(body.role || "Production Officer");
  const stationName = String(body.station_name || "Headquarters").trim();

  if (!name || !email || password.length < 6) {
    return NextResponse.json(
      { error: "Name, email, and password (min 6 chars) are required." },
      { status: 400 }
    );
  }

  const hash = await hashPassword(password);
  try {
    const res = await execute(
      `INSERT INTO users (name, email, password_hash, role, station_name, is_active) VALUES (?, ?, ?, ?, ?, 1)`,
      [name, email, hash, role, stationName]
    );
    await logAudit(session, "CREATE_USER", "user", res.insertId, `Created ${email} (${role})`);
    return NextResponse.json({ id: res.insertId, ok: true }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Email already exists" }, { status: 409 });
  }
}

export async function PATCH(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasMinRole(session, "Administrator")) {
    return NextResponse.json({ error: "Admin required" }, { status: 403 });
  }

  const body = await req.json();
  const id = Number(body.id);
  if (!id) return NextResponse.json({ error: "User ID required" }, { status: 400 });

  // Full user edit when name/email/role provided, otherwise simple active toggle
  if (body.name !== undefined || body.email !== undefined || body.role !== undefined) {
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const role = String(body.role || "Production Officer");
    const stationName = String(body.station_name || "Headquarters").trim();
    const isActive = body.is_active === false || body.is_active === 0 ? 0 : 1;
    const newPassword = String(body.password || "");

    if (!name || !email) {
      return NextResponse.json({ error: "Name and email are required." }, { status: 400 });
    }
    if (newPassword && newPassword.length < 6) {
      return NextResponse.json({ error: "New password must be at least 6 characters." }, { status: 400 });
    }

    try {
      if (newPassword) {
        const hash = await hashPassword(newPassword);
        await execute(
          `UPDATE users SET name = ?, email = ?, role = ?, station_name = ?, is_active = ?, password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
          [name, email, role, stationName, isActive, hash, id]
        );
      } else {
        await execute(
          `UPDATE users SET name = ?, email = ?, role = ?, station_name = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
          [name, email, role, stationName, isActive, id]
        );
      }
      await logAudit(session, "EDIT_USER", "user", id, `Updated ${email} (${role}, active=${isActive})`);
      return NextResponse.json({ ok: true });
    } catch {
      return NextResponse.json({ error: "Email already in use by another account" }, { status: 409 });
    }
  }

  const isActive = body.is_active ? 1 : 0;
  await execute(`UPDATE users SET is_active = ? WHERE id = ?`, [isActive, id]);
  await logAudit(session, "TOGGLE_USER", "user", id, `Set active=${isActive}`);
  return NextResponse.json({ ok: true });
}
