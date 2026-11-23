import { NextRequest, NextResponse } from "next/server";
import { queryOne, execute, runTransaction } from "@/lib/db";
import { getSessionFromRequest, canManageHardware } from "@/lib/auth";
import { logAudit, getClientIp } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canManageHardware(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const ids: number[] = Array.isArray(body.ids)
      ? body.ids.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)
      : body.id
      ? [Number(body.id)]
      : [];

    const mode: "transfer" | "return_to_store" =
      body.mode === "return_to_store" ? "return_to_store" : "transfer";
    const targetStationName =
      mode === "return_to_store"
        ? "Central Store"
        : String(body.station_name || "").trim();
    const receivedBy = body.received_by ? String(body.received_by).trim() : null;
    const assignedTo = body.assigned_to ? String(body.assigned_to).trim() : null;
    const notes = body.notes ? String(body.notes).trim() : null;
    const nextStatus =
      mode === "return_to_store"
        ? "In Store"
        : String(body.status || "Reassigned").trim();

    if (ids.length === 0) {
      return NextResponse.json({ error: "No hardware items selected." }, { status: 400 });
    }
    if (!targetStationName) {
      return NextResponse.json({ error: "Destination station is required." }, { status: 400 });
    }

    const validStatuses = ["Active", "In Store", "Reserved", "Faulty", "Replaced", "Reassigned"];
    if (!validStatuses.includes(nextStatus)) {
      return NextResponse.json({ error: "Invalid status." }, { status: 400 });
    }

    const result = await runTransaction(async () => {
      let station = await queryOne<{ id: number; name: string }>(
        `SELECT id, name FROM stations WHERE LOWER(name) = LOWER(?) LIMIT 1`,
        [targetStationName]
      );
      if (!station) {
        const stationType = /ultra/i.test(targetStationName)
          ? "Ultra Station"
          : targetStationName === "Central Store"
          ? "Head Office"
          : "District Station";
        const created = await execute(
          `INSERT INTO stations (name, station_type, is_active) VALUES (?, ?, 1)`,
          [targetStationName, stationType]
        );
        station = { id: created.insertId, name: targetStationName };
      }

      const movedItems: Array<{
        id: number;
        item_name: string;
        serial_number: string | null;
        category: string;
        from_station: string;
        quantity: number;
      }> = [];

      for (const id of ids) {
        const existing = await queryOne<{
          id: number;
          item_name: string;
          serial_number: string | null;
          category: string;
          station_name: string;
          status: string;
          quantity_purchased: number;
          comments: string | null;
        }>(
          `SELECT id, item_name, serial_number, category, station_name, status, quantity_purchased, comments
           FROM hardware_items WHERE id = ?`,
          [id]
        );
        if (!existing) continue;

        const mergedComments = notes
          ? existing.comments
            ? `${existing.comments} | ${notes}`
            : notes
          : existing.comments;

        if (mode === "return_to_store") {
          await execute(
            `UPDATE hardware_items SET
              station_id = ?,
              station_name = ?,
              quantity_distributed = 0,
              quantity_remaining = quantity_purchased,
              status = 'In Store',
              received_by = COALESCE(?, received_by),
              assigned_to = NULL,
              comments = ?,
              updated_by = ?,
              updated_at = datetime('now')
            WHERE id = ?`,
            [station.id, station.name, receivedBy || session.name, mergedComments, session.id, id]
          );
        } else {
          await execute(
            `UPDATE hardware_items SET
              station_id = ?,
              station_name = ?,
              quantity_distributed = quantity_purchased,
              quantity_remaining = 0,
              status = ?,
              received_by = COALESCE(?, received_by),
              assigned_to = COALESCE(?, assigned_to),
              comments = ?,
              updated_by = ?,
              updated_at = datetime('now')
            WHERE id = ?`,
            [station.id, station.name, nextStatus, receivedBy, assignedTo, mergedComments, session.id, id]
          );
        }

        await execute(
          `INSERT INTO hardware_movements (
            hardware_id, action, from_station, to_station, from_status, to_status,
            quantity, received_by, assigned_to, notes, performed_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            mode === "return_to_store" ? "RETURN_TO_STORE" : "TRANSFER",
            existing.station_name,
            station.name,
            existing.status,
            nextStatus,
            existing.quantity_purchased,
            receivedBy,
            assignedTo,
            notes,
            session.name,
          ]
        );

        movedItems.push({
          id: existing.id,
          item_name: existing.item_name,
          serial_number: existing.serial_number,
          category: existing.category,
          from_station: existing.station_name,
          quantity: existing.quantity_purchased,
        });
      }

      return { station, movedItems };
    });

    await logAudit({
      userId: session.id,
      userName: session.name,
      action: mode === "return_to_store" ? "RETURN_TO_STORE" : "TRANSFER_HARDWARE",
      tableName: "hardware_items",
      newValues: {
        ids,
        target_station: result.station.name,
        status: nextStatus,
        received_by: receivedBy,
        assigned_to: assignedTo,
        notes,
      },
      ipAddress: getClientIp(req.headers),
    });

    const refNumber = `DVLA-${mode === "return_to_store" ? "RET" : "TRF"}-${Date.now().toString().slice(-6)}`;

    return NextResponse.json({
      success: true,
      affected: result.movedItems.length,
      station_name: result.station.name,
      receipt: {
        ref_number: refNumber,
        type: mode === "return_to_store" ? "Return to Store" : "Station Transfer",
        date: new Date().toISOString(),
        issued_by: session.name,
        destination_station: result.station.name,
        received_by: receivedBy || "",
        assigned_to: assignedTo || "",
        notes: notes || "",
        items: result.movedItems,
      },
    });
  } catch (err) {
    console.error("POST /api/hardware/transfer error:", err);
    return NextResponse.json({ error: "Transfer failed." }, { status: 500 });
  }
}
