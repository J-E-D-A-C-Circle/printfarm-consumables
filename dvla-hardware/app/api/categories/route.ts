import { NextRequest, NextResponse } from "next/server";
import { query, queryOne, execute } from "@/lib/db";
import { getSessionFromRequest, canManageHardware, canDeleteHardware } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await query<{
      id: number;
      name: string;
      record_count: number;
      total_units: number;
      distributed_units: number;
      remaining_units: number;
    }>(`
      SELECT
        c.id,
        c.name,
        COUNT(h.id) AS record_count,
        COALESCE(SUM(h.quantity_purchased), 0) AS total_units,
        COALESCE(SUM(h.quantity_distributed), 0) AS distributed_units,
        COALESCE(SUM(h.quantity_remaining), 0) AS remaining_units
      FROM hardware_categories c
      LEFT JOIN hardware_items h ON h.category = c.name
      WHERE c.is_active = 1
      GROUP BY c.id
      ORDER BY total_units DESC, c.name ASC
    `);
    return NextResponse.json({ data: rows });
  } catch (err) {
    console.error("GET /api/categories error:", err);
    return NextResponse.json({ error: "Failed to load categories" }, { status: 500 });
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
    if (!name) {
      return NextResponse.json({ error: "Category name is required." }, { status: 400 });
    }
    await execute(`INSERT OR IGNORE INTO hardware_categories (name, is_active) VALUES (?, 1)`, [name]);
    return NextResponse.json({ success: true, name }, { status: 201 });
  } catch (err) {
    console.error("POST /api/categories error:", err);
    return NextResponse.json({ error: "Failed to add category" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canDeleteHardware(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const body = await req.json();
    const id = Number(body.id);
    const name = String(body.name || "").trim();
    if (!id) {
      return NextResponse.json({ error: "Category ID is required." }, { status: 400 });
    }
    if (name) {
      const linked = await queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM hardware_items WHERE category = ?`,
        [name]
      );
      if (linked && linked.cnt > 0) {
        return NextResponse.json(
          { error: `Cannot delete "${name}" because ${linked.cnt} hardware record(s) use it.` },
          { status: 400 }
        );
      }
    }
    await execute(`DELETE FROM hardware_categories WHERE id = ?`, [id]);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/categories error:", err);
    return NextResponse.json({ error: "Failed to delete category" }, { status: 500 });
  }
}
