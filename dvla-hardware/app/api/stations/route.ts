import { NextRequest, NextResponse } from "next/server";
import { query, queryOne, execute, runTransaction } from "@/lib/db";
import { getSessionFromRequest, canManageHardware, canDeleteHardware } from "@/lib/auth";
import { logAudit, getClientIp } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const stations = await query<{
      id: number;
      name: string;
      code: string;
      station_type: string;
      region: string;
      is_active: number;
      item_count: number;
      total_units: number;
      distributed_units: number;
      remaining_units: number;
      faulty_count: number;
    }>(`
      SELECT
        s.id,
        s.name,
        s.code,
        s.station_type,
        s.region,
        s.is_active,
        COUNT(h.id) AS item_count,
        COALESCE(SUM(h.quantity_purchased), 0) AS total_units,
        COALESCE(SUM(h.quantity_distributed), 0) AS distributed_units,
        COALESCE(SUM(h.quantity_remaining), 0) AS remaining_units,
        SUM(CASE WHEN h.status = 'Faulty' THEN 1 ELSE 0 END) AS faulty_count
      FROM stations s
      LEFT JOIN hardware_items h ON h.station_id = s.id
      WHERE s.is_active = 1
      GROUP BY s.id
      ORDER BY s.name ASC
    `);

    return NextResponse.json({ data: stations });
  } catch (err) {
    console.error("GET /api/stations error:", err);
    return NextResponse.json({ error: "Failed to load stations" }, { status: 500 });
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
    const station_type = body.station_type || "District Station";
    const code = String(body.code || "").trim();
    const region = String(body.region || "").trim();

    if (!name) {
      return NextResponse.json({ error: "Station name is required." }, { status: 400 });
    }

    const existing = await queryOne<{ id: number }>(
      `SELECT id FROM stations WHERE LOWER(name) = LOWER(?) LIMIT 1`,
      [name]
    );
    if (existing) {
      return NextResponse.json({ error: "A station with this name already exists." }, { status: 409 });
    }

    const res = await execute(
      `INSERT INTO stations (name, code, station_type, region, is_active) VALUES (?, ?, ?, ?, 1)`,
      [name, code, station_type, region]
    );

    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "CREATE_STATION",
      tableName: "stations",
      recordId: res.insertId,
      newValues: { name, code, station_type, region },
      ipAddress: getClientIp(req.headers),
    });

    return NextResponse.json({ id: res.insertId, name, station_type, code, region }, { status: 201 });
  } catch (err) {
    console.error("POST /api/stations error:", err);
    return NextResponse.json({ error: "Failed to create station" }, { status: 500 });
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
    const station_type = String(body.station_type || "District Station").trim();
    const code = String(body.code || "").trim();
    const region = String(body.region || "").trim();

    if (!id || !name) {
      return NextResponse.json({ error: "Station ID and name are required." }, { status: 400 });
    }

    const existing = await queryOne<{ id: number; name: string; station_type: string; code: string; region: string }>(
      `SELECT id, name, station_type, code, region FROM stations WHERE id = ?`,
      [id]
    );
    if (!existing) {
      return NextResponse.json({ error: "Station not found." }, { status: 404 });
    }

    const duplicate = await queryOne<{ id: number }>(
      `SELECT id FROM stations WHERE LOWER(name) = LOWER(?) AND id != ? LIMIT 1`,
      [name, id]
    );
    if (duplicate) {
      return NextResponse.json({ error: "Another station already uses this name." }, { status: 409 });
    }

    await runTransaction(async () => {
      await execute(
        `UPDATE stations SET name = ?, code = ?, station_type = ?, region = ?, updated_at = datetime('now') WHERE id = ?`,
        [name, code, station_type, region, id]
      );
      if (existing.name !== name) {
        await execute(
          `UPDATE hardware_items SET station_name = ?, updated_at = datetime('now') WHERE station_id = ?`,
          [name, id]
        );
      }
    });

    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "UPDATE_STATION",
      tableName: "stations",
      recordId: id,
      oldValues: existing,
      newValues: { name, code, station_type, region },
      ipAddress: getClientIp(req.headers),
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("PATCH /api/stations error:", err);
    return NextResponse.json({ error: "Failed to update station" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canDeleteHardware(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get("id"));
    if (!id) {
      return NextResponse.json({ error: "Station ID required" }, { status: 400 });
    }

    const linked = await queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM hardware_items WHERE station_id = ?`,
      [id]
    );
    if (linked && linked.cnt > 0) {
      return NextResponse.json(
        { error: `Cannot delete station with ${linked.cnt} assigned hardware item(s). Reassign or delete them first.` },
        { status: 400 }
      );
    }

    await execute(`DELETE FROM stations WHERE id = ?`, [id]);
    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "DELETE_STATION",
      tableName: "stations",
      recordId: id,
      ipAddress: getClientIp(req.headers),
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/stations error:", err);
    return NextResponse.json({ error: "Failed to delete station" }, { status: 500 });
  }
}
