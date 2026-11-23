import { NextRequest, NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Invalid hardware ID" }, { status: 400 });
    }

    const item = await queryOne(
      `SELECT h.*, s.station_type, s.region
       FROM hardware_items h
       LEFT JOIN stations s ON s.id = h.station_id
       WHERE h.id = ?`,
      [id]
    );
    if (!item) {
      return NextResponse.json({ error: "Hardware item not found" }, { status: 404 });
    }

    const movements = await query(
      `SELECT * FROM hardware_movements
       WHERE hardware_id = ?
       ORDER BY id DESC
       LIMIT 50`,
      [id]
    );

    const audits = await query(
      `SELECT id, user_name, action, old_values, new_values, created_at
       FROM audit_log
       WHERE table_name = 'hardware_items' AND record_id = ?
       ORDER BY id DESC
       LIMIT 30`,
      [id]
    );

    return NextResponse.json({ item, movements, audits });
  } catch (err) {
    console.error("GET /api/hardware/[id]/history error:", err);
    return NextResponse.json({ error: "Failed to load asset history" }, { status: 500 });
  }
}
