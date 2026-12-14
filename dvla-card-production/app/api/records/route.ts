import { NextRequest, NextResponse } from "next/server";
import { execute, query } from "@/lib/db";
import { getSessionFromRequest, hasMinRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { normalizeOfficerName, normalizeServiceType, normalizeStationName, parseCardCount } from "@/lib/constants";

export interface ProductionRecordRow {
  id: number;
  station_name: string;
  service_type: string;
  date_range: string;
  cards_exported: number;
  prepared_records: number;
  confirmed_prints: number;
  non_conforming_cards: number;
  production_officer: string;
  comment: string | null;
  extra_comments: string | null;
  pickup_name: string | null;
  pickup_number: string | null;
  pickup_date: string | null;
  date_brought: string | null;
  recorded_by: string | null;
  source_sheet: string;
  created_at: string;
}

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const search = (searchParams.get("search") || "").trim();
  const station = (searchParams.get("station") || "").trim();
  const serviceType = (searchParams.get("service_type") || "").trim();
  const officer = (searchParams.get("officer") || "").trim();
  const pickupStatus = (searchParams.get("pickup_status") || "").trim();
  const dateFrom = (searchParams.get("dateFrom") || "").trim();
  const dateTo = (searchParams.get("dateTo") || "").trim();
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const pageSize = Math.min(2000, Math.max(1, Number(searchParams.get("pageSize") || searchParams.get("limit") || 50)));
  const offset = (page - 1) * pageSize;

  const where: string[] = [];
  const params: unknown[] = [];

  if (station && station !== "ALL") {
    where.push(`station_name = ?`);
    params.push(station);
  }
  if (serviceType && serviceType !== "ALL") {
    where.push(`service_type = ?`);
    params.push(serviceType);
  }
  if (officer && officer !== "ALL") {
    where.push(`production_officer = ?`);
    params.push(officer);
  }
  if (pickupStatus === "PICKED_UP") {
    where.push(`((pickup_name IS NOT NULL AND pickup_name != '') OR (pickup_date IS NOT NULL AND pickup_date != ''))`);
  } else if (pickupStatus === "PENDING") {
    where.push(`((pickup_name IS NULL OR pickup_name = '') AND (pickup_date IS NULL OR pickup_date = ''))`);
  }
  if (dateFrom) {
    where.push(`date_brought >= ?`);
    params.push(dateFrom);
  }
  if (dateTo) {
    where.push(`date_brought <= ?`);
    params.push(dateTo);
  }
  if (search) {
    where.push(
      `(station_name LIKE ? OR production_officer LIKE ? OR date_range LIKE ? OR comment LIKE ? OR extra_comments LIKE ? OR pickup_name LIKE ? OR recorded_by LIKE ?)`
    );
    const like = `%${search}%`;
    params.push(like, like, like, like, like, like, like);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const records = await query<ProductionRecordRow>(
    `SELECT * FROM production_records ${whereSql}
     ORDER BY COALESCE(date_brought, '0000-00-00') DESC, id DESC
     LIMIT ${pageSize} OFFSET ${offset}`,
    params
  );

  const [totals] = await query<{
    total_batches: number;
    total_exported: number;
    total_prepared: number;
    total_confirmed: number;
    total_non_conforming: number;
  }>(
    `SELECT
       COUNT(*) AS total_batches,
       COALESCE(SUM(cards_exported), 0) AS total_exported,
       COALESCE(SUM(prepared_records), 0) AS total_prepared,
       COALESCE(SUM(confirmed_prints), 0) AS total_confirmed,
       COALESCE(SUM(non_conforming_cards), 0) AS total_non_conforming
     FROM production_records ${whereSql}`,
    params
  );

  const stations = await query<{ station_name: string }>(
    `SELECT DISTINCT station_name FROM production_records ORDER BY station_name ASC`
  );
  const officers = await query<{ production_officer: string }>(
    `SELECT DISTINCT production_officer FROM production_records WHERE production_officer != '' ORDER BY production_officer ASC`
  );

  return NextResponse.json({
    records,
    pagination: {
      page,
      pageSize,
      total: Number(totals?.total_batches || 0),
      totalPages: Math.max(1, Math.ceil(Number(totals?.total_batches || 0) / pageSize)),
    },
    totals: totals || {
      total_batches: 0,
      total_exported: 0,
      total_prepared: 0,
      total_confirmed: 0,
      total_non_conforming: 0,
    },
    filters: {
      stations: stations.map((s) => s.station_name),
      officers: officers.map((o) => o.production_officer),
    },
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasMinRole(session, "Production Officer")) {
    return NextResponse.json({ error: "Production Officer or higher required to log batches" }, { status: 403 });
  }

  const body = await req.json();
  const stationName = normalizeStationName(body.station_name);
  if (!stationName) {
    return NextResponse.json({ error: "Station name is required" }, { status: 400 });
  }

  const serviceType = normalizeServiceType(body.service_type || "Regular");
  const dateRange = String(body.date_range || "").trim();
  const cardsExported = parseCardCount(body.cards_exported);
  const preparedRecords = parseCardCount(body.prepared_records);
  const confirmedPrints = parseCardCount(body.confirmed_prints);
  const nonConforming = parseCardCount(body.non_conforming_cards);
  const officer = normalizeOfficerName(body.production_officer || session.name);
  const comment = String(body.comment || "").trim();
  const extraComments = String(body.extra_comments || "").trim();
  const pickupName = String(body.pickup_name || "").trim();
  const pickupNumber = String(body.pickup_number || "").trim();
  const pickupDate = String(body.pickup_date || "").trim() || null;
  const dateBrought =
    String(body.date_brought || "").trim() || new Date().toISOString().slice(0, 10);
  const recordedBy = String(body.recorded_by || session.name).trim();
  const forceDuplicate = Boolean(body.force_duplicate);

  // Duplicate Batch Guard: check if same station + service + date_range (or same date_brought + confirmed_prints) already exists
  if (!forceDuplicate) {
    const existingDup = dateRange
      ? await query<ProductionRecordRow>(
          `SELECT id, station_name, service_type, date_range, confirmed_prints, date_brought, production_officer
           FROM production_records
           WHERE LOWER(station_name) = LOWER(?)
             AND LOWER(service_type) = LOWER(?)
             AND LOWER(TRIM(COALESCE(date_range, ''))) = LOWER(?)
           ORDER BY id DESC
           LIMIT 1`,
          [stationName, serviceType, dateRange]
        )
      : await query<ProductionRecordRow>(
          `SELECT id, station_name, service_type, date_range, confirmed_prints, date_brought, production_officer
           FROM production_records
           WHERE LOWER(station_name) = LOWER(?)
             AND LOWER(service_type) = LOWER(?)
             AND date_brought = ?
             AND confirmed_prints = ?
           ORDER BY id DESC
           LIMIT 1`,
          [stationName, serviceType, dateBrought, confirmedPrints]
        );

    if (existingDup.length > 0) {
      return NextResponse.json(
        {
          error: "A matching production batch already exists for this station, service type, and date range.",
          code: "DUPLICATE_BATCH",
          duplicate: existingDup[0],
        },
        { status: 409 }
      );
    }
  }

  // Ensure station exists
  await execute(`INSERT OR IGNORE INTO stations (name, region) VALUES (?, 'Ghana')`, [stationName]).catch(
    async () => {
      await execute(`INSERT IGNORE INTO stations (name, region) VALUES (?, 'Ghana')`, [stationName]).catch(
        () => {}
      );
    }
  );

  const res = await execute(
    `INSERT INTO production_records
      (station_name, service_type, date_range, cards_exported, prepared_records, confirmed_prints,
       non_conforming_cards, production_officer, comment, extra_comments,
       pickup_name, pickup_number, pickup_date, date_brought, recorded_by, source_sheet, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Manual', ?)`,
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
      session.id,
    ]
  );

  await logAudit(
    session,
    "CREATE_RECORD",
    "production_record",
    res.insertId,
    `${stationName} (${serviceType}) — ${confirmedPrints} confirmed prints`
  );

  return NextResponse.json({ id: res.insertId, ok: true }, { status: 201 });
}
