import { NextRequest, NextResponse } from "next/server";
import { query, queryOne, execute } from "@/lib/db";
import { getSessionFromRequest, canManageHardware } from "@/lib/auth";
import { logAudit, getClientIp } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await query<{
      id: number;
      name: string;
      record_count: number;
      total_units: number;
    }>(`
      SELECT
        d.id,
        d.name,
        COUNT(h.id) AS record_count,
        COALESCE(SUM(h.quantity_purchased), 0) AS total_units
      FROM departments d
      LEFT JOIN hardware_items h ON LOWER(TRIM(COALESCE(h.department, ''))) = LOWER(TRIM(d.name))
      WHERE d.is_active = 1
      GROUP BY d.id, d.name
      ORDER BY d.name ASC
    `);
    return NextResponse.json({ data: rows });
  } catch (err) {
    console.error("GET /api/departments error:", err);
    return NextResponse.json({ error: "Failed to load departments" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canManageHardware(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const body = await req.json();
    const name = String(body.name || "").trim();
    if (!name) return NextResponse.json({ error: "Department name is required." }, { status: 400 });

    const updated = await execute(
      `UPDATE departments SET is_active = 1 WHERE LOWER(name) = LOWER(?)`,
      [name]
    );
    let recordId = 0;
    if (updated.affectedRows === 0) {
      const res = await execute(`INSERT INTO departments (name, is_active) VALUES (?, 1)`, [name]);
      recordId = res.insertId;
    }

    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "ADD_DEPARTMENT",
      tableName: "departments",
      recordId,
      newValues: { name },
      ipAddress: getClientIp(req.headers),
    });

    return NextResponse.json({ success: true, id: recordId }, { status: 201 });
  } catch (err) {
    console.error("POST /api/departments error:", err);
    return NextResponse.json({ error: "Department already exists or could not be added." }, { status: 409 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canManageHardware(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const body = await req.json();
    const id = Number(body.id);
    const name = String(body.name || "").trim();
    if (!id || !name) {
      return NextResponse.json({ error: "Department ID and name are required." }, { status: 400 });
    }

    const existing = await queryOne<{ id: number; name: string }>(
      `SELECT id, name FROM departments WHERE id = ?`,
      [id]
    );
    if (!existing) return NextResponse.json({ error: "Department not found." }, { status: 404 });

    await execute(`UPDATE departments SET name = ? WHERE id = ?`, [name, id]);
    if (existing.name !== name) {
      await execute(
        `UPDATE hardware_items SET department = ? WHERE LOWER(TRIM(COALESCE(department, ''))) = LOWER(?)`,
        [name, existing.name]
      );
    }

    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "EDIT_DEPARTMENT",
      tableName: "departments",
      recordId: id,
      oldValues: { name: existing.name },
      newValues: { name },
      ipAddress: getClientIp(req.headers),
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("PATCH /api/departments error:", err);
    return NextResponse.json({ error: "Could not rename department." }, { status: 409 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canManageHardware(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get("id"));
    if (!id) return NextResponse.json({ error: "Department ID required." }, { status: 400 });

    await execute(`UPDATE departments SET is_active = 0 WHERE id = ?`, [id]);
    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "DELETE_DEPARTMENT",
      tableName: "departments",
      recordId: id,
      ipAddress: getClientIp(req.headers),
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/departments error:", err);
    return NextResponse.json({ error: "Failed to remove department." }, { status: 500 });
  }
}
