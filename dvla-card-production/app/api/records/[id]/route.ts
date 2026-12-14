import { NextRequest, NextResponse } from "next/server";
import { execute, query } from "@/lib/db";
import { getSessionFromRequest, hasMinRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { normalizeOfficerName, normalizeServiceType, normalizeStationName, parseCardCount } from "@/lib/constants";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const rows = await query(`SELECT * FROM production_records WHERE id = ?`, [Number(id)]);
  if (!rows[0]) return NextResponse.json({ error: "Record not found" }, { status: 404 });
  return NextResponse.json({ record: rows[0] });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasMinRole(session, "Dispatch Officer")) {
    return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
  }

  const { id } = await context.params;
  const recordId = Number(id);
  const existing = await query<Record<string, unknown>>(
    `SELECT * FROM production_records WHERE id = ?`,
    [recordId]
  );
  if (!existing[0]) return NextResponse.json({ error: "Record not found" }, { status: 404 });

  const body = await req.json();
  const cur = existing[0];
  const isDispatchOnly = session.role === "Dispatch Officer";

  // Dispatch Officers can ONLY update dispatch/pickup details & comments — never production counts or batch metadata
  const stationName =
    !isDispatchOnly && body.station_name ? normalizeStationName(body.station_name) : String(cur.station_name);
  const serviceType =
    !isDispatchOnly && body.service_type ? normalizeServiceType(body.service_type) : String(cur.service_type);
  const dateRange =
    !isDispatchOnly && body.date_range !== undefined ? String(body.date_range).trim() : String(cur.date_range || "");
  const cardsExported =
    !isDispatchOnly && body.cards_exported !== undefined ? parseCardCount(body.cards_exported) : Number(cur.cards_exported || 0);
  const preparedRecords =
    !isDispatchOnly && body.prepared_records !== undefined ? parseCardCount(body.prepared_records) : Number(cur.prepared_records || 0);
  const confirmedPrints =
    !isDispatchOnly && body.confirmed_prints !== undefined ? parseCardCount(body.confirmed_prints) : Number(cur.confirmed_prints || 0);
  const nonConforming =
    !isDispatchOnly && body.non_conforming_cards !== undefined ? parseCardCount(body.non_conforming_cards) : Number(cur.non_conforming_cards || 0);
  const officer =
    !isDispatchOnly && body.production_officer !== undefined ? normalizeOfficerName(body.production_officer) : String(cur.production_officer || "");
  const comment = body.comment !== undefined ? String(body.comment).trim() : String(cur.comment || "");
  const extraComments = body.extra_comments !== undefined ? String(body.extra_comments).trim() : String(cur.extra_comments || "");
  const pickupName = body.pickup_name !== undefined ? String(body.pickup_name).trim() : String(cur.pickup_name || "");
  const pickupNumber = body.pickup_number !== undefined ? String(body.pickup_number).trim() : String(cur.pickup_number || "");
  const pickupDate = body.pickup_date !== undefined ? (String(body.pickup_date).trim() || null) : (cur.pickup_date as string | null);
  const dateBrought =
    !isDispatchOnly && body.date_brought !== undefined ? (String(body.date_brought).trim() || null) : (cur.date_brought as string | null);
  const recordedBy =
    !isDispatchOnly && body.recorded_by !== undefined ? String(body.recorded_by).trim() : String(cur.recorded_by || "");

  await execute(
    `UPDATE production_records
     SET station_name = ?, service_type = ?, date_range = ?,
         cards_exported = ?, prepared_records = ?, confirmed_prints = ?, non_conforming_cards = ?,
         production_officer = ?, comment = ?, extra_comments = ?,
         pickup_name = ?, pickup_number = ?, pickup_date = ?,
         date_brought = ?, recorded_by = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [
      stationName,
      serviceType,
      dateRange,
      cardsExported,
      preparedRecords,
      confirmedPrints,
      nonConforming,
      officer,
      comment,
      extraComments,
      pickupName,
      pickupNumber,
      pickupDate,
      dateBrought,
      recordedBy,
      recordId,
    ]
  );

  await logAudit(
    session,
    "UPDATE_RECORD",
    "production_record",
    recordId,
    `Updated ${stationName} (${serviceType})${pickupName ? ` — Picked up by ${pickupName}` : ""}`
  );

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasMinRole(session, "Production Supervisor")) {
    return NextResponse.json({ error: "Supervisor or Admin required" }, { status: 403 });
  }

  const { id } = await context.params;
  const recordId = Number(id);
  await execute(`DELETE FROM production_records WHERE id = ?`, [recordId]);
  await logAudit(session, "DELETE_RECORD", "production_record", recordId, "Deleted production record");
  return NextResponse.json({ ok: true });
}
