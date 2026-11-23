import { NextRequest, NextResponse } from "next/server";
import { query, queryOne, execute } from "@/lib/db";
import { getSessionFromRequest, canManageUsers } from "@/lib/auth";
import { hashPassword } from "@/lib/passwords";
import { logAudit, getClientIp } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const users = await query(`
      SELECT id, employee_id, first_name, last_name, email, phone, role, status, last_login_at, created_at
      FROM users
      ORDER BY id ASC
    `);
    return NextResponse.json({ data: users });
  } catch (err) {
    console.error("GET /api/users error:", err);
    return NextResponse.json({ error: "Failed to load users" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canManageUsers(session.role)) {
      return NextResponse.json({ error: "Administrator role required." }, { status: 403 });
    }

    const body = await req.json();
    const first_name = String(body.first_name || "").trim();
    const last_name = String(body.last_name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const phone = String(body.phone || "").trim();
    const role = String(body.role || "Station Officer").trim();
    const password = String(body.password || "Admin@1234");

    if (!first_name || !last_name || !email) {
      return NextResponse.json({ error: "First name, last name, and email are required." }, { status: 400 });
    }

    const existing = await queryOne(`SELECT id FROM users WHERE LOWER(email) = LOWER(?)`, [email]);
    if (existing) {
      return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
    }

    const password_hash = await hashPassword(password);
    const res = await execute(
      `INSERT INTO users (first_name, last_name, email, phone, password_hash, role, status, must_change_password)
       VALUES (?, ?, ?, ?, ?, ?, 'Active', 0)`,
      [first_name, last_name, email, phone || null, password_hash, role]
    );

    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "CREATE_USER",
      tableName: "users",
      recordId: res.insertId,
      newValues: { first_name, last_name, email, role },
      ipAddress: getClientIp(req.headers),
    });

    return NextResponse.json({ success: true, id: res.insertId }, { status: 201 });
  } catch (err) {
    console.error("POST /api/users error:", err);
    return NextResponse.json({ error: "Failed to create user" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canManageUsers(session.role)) {
      return NextResponse.json({ error: "Administrator role required." }, { status: 403 });
    }

    const body = await req.json();
    const id = Number(body.id);
    if (!id) {
      return NextResponse.json({ error: "User ID required." }, { status: 400 });
    }

    if (body.password) {
      const hash = await hashPassword(String(body.password));
      await execute(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`, [hash, id]);
    }

    if (body.role || body.status || body.first_name) {
      const existing = await queryOne<Record<string, unknown>>(`SELECT * FROM users WHERE id = ?`, [id]);
      if (!existing) {
        return NextResponse.json({ error: "User not found." }, { status: 404 });
      }
      await execute(
        `UPDATE users SET
          first_name = ?,
          last_name = ?,
          phone = ?,
          role = ?,
          status = ?,
          updated_at = datetime('now')
         WHERE id = ?`,
        [
          body.first_name ?? existing.first_name,
          body.last_name ?? existing.last_name,
          body.phone !== undefined ? body.phone : existing.phone,
          body.role ?? existing.role,
          body.status ?? existing.status,
          id,
        ]
      );
    }

    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "UPDATE_USER",
      tableName: "users",
      recordId: id,
      newValues: { role: body.role, status: body.status },
      ipAddress: getClientIp(req.headers),
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("PATCH /api/users error:", err);
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canManageUsers(session.role)) {
      return NextResponse.json({ error: "Administrator role required." }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get("id"));
    if (!id) {
      return NextResponse.json({ error: "User ID required." }, { status: 400 });
    }
    if (id === session.id) {
      return NextResponse.json({ error: "You cannot delete your own active account." }, { status: 400 });
    }

    await execute(`DELETE FROM users WHERE id = ?`, [id]);
    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "DELETE_USER",
      tableName: "users",
      recordId: id,
      ipAddress: getClientIp(req.headers),
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/users error:", err);
    return NextResponse.json({ error: "Failed to delete user" }, { status: 500 });
  }
}
