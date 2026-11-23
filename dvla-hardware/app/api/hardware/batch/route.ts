import { NextRequest, NextResponse } from "next/server";
import { query, execute, runTransaction } from "@/lib/db";
import { getSessionFromRequest, canManageHardware, canDeleteHardware } from "@/lib/auth";
import { logAudit, getClientIp } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canManageHardware(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const action = String(body.action || "");
    const ids: number[] = Array.isArray(body.ids)
      ? body.ids.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)
      : [];

    if (ids.length === 0) {
      return NextResponse.json({ error: "No records selected." }, { status: 400 });
    }

    const placeholders = ids.map(() => "?").join(",");

    if (action === "delete") {
      if (!canDeleteHardware(session.role)) {
        return NextResponse.json(
          { error: "Only Administrators or Supervisors can delete records." },
          { status: 403 }
        );
      }
      const res = await execute(
        `DELETE FROM hardware_items WHERE id IN (${placeholders})`,
        ids
      );
      await logAudit({
        userId: session.id,
        userName: session.name,
        action: "BATCH_DELETE_HARDWARE",
        tableName: "hardware_items",
        newValues: { ids },
        ipAddress: getClientIp(req.headers),
      });
      return NextResponse.json({ success: true, affected: res.affectedRows });
    }

    if (action === "status" && body.status) {
      const validStatuses = ["Active", "In Store", "Reserved", "Faulty", "Replaced", "Reassigned"];
      if (!validStatuses.includes(body.status)) {
        return NextResponse.json({ error: "Invalid status value." }, { status: 400 });
      }

      const affected = await runTransaction(async () => {
        const existingRows = await query<{
          id: number;
          station_name: string;
          status: string;
          quantity_purchased: number;
        }>(
          `SELECT id, station_name, status, quantity_purchased FROM hardware_items WHERE id IN (${placeholders})`,
          ids
        );

        const res = await execute(
          `UPDATE hardware_items SET status = ?, updated_by = ?, updated_at = datetime('now') WHERE id IN (${placeholders})`,
          [body.status, session.id, ...ids]
        );

        for (const row of existingRows) {
          if (row.status !== body.status) {
            await execute(
              `INSERT INTO hardware_movements (
                hardware_id, action, from_station, to_station, from_status, to_status,
                quantity, notes, performed_by
              ) VALUES (?, 'STATUS_CHANGE', ?, ?, ?, ?, ?, ?, ?)`,
              [
                row.id,
                row.station_name,
                row.station_name,
                row.status,
                body.status,
                row.quantity_purchased,
                body.notes ? String(body.notes).trim() : null,
                session.name,
              ]
            );
          }
        }

        return res.affectedRows;
      });

      await logAudit({
        userId: session.id,
        userName: session.name,
        action: "BATCH_STATUS_HARDWARE",
        tableName: "hardware_items",
        newValues: { ids, status: body.status },
        ipAddress: getClientIp(req.headers),
      });
      return NextResponse.json({ success: true, affected });
    }

    return NextResponse.json({ error: "Unsupported batch action." }, { status: 400 });
  } catch (err) {
    console.error("POST /api/hardware/batch error:", err);
    return NextResponse.json({ error: "Batch operation failed." }, { status: 500 });
  }
}
