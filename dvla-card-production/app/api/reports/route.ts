import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const dateFrom = (searchParams.get("dateFrom") || "").trim();
  const dateTo = (searchParams.get("dateTo") || "").trim();
  const station = (searchParams.get("station") || "").trim();
  const serviceType = (searchParams.get("service_type") || "").trim();
  const officer = (searchParams.get("officer") || "").trim();

  const where: string[] = [];
  const params: unknown[] = [];

  if (dateFrom) {
    where.push(`date_brought >= ?`);
    params.push(dateFrom);
  }
  if (dateTo) {
    where.push(`date_brought <= ?`);
    params.push(dateTo);
  }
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

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const [summary] = await query<{
    total_batches: number;
    total_exported: number;
    total_prepared: number;
    total_confirmed: number;
    total_non_conforming: number;
    picked_up: number;
    pending_pickup: number;
    picked_up_cards: number;
    pending_pickup_cards: number;
  }>(
    `SELECT
       COUNT(*) AS total_batches,
       COALESCE(SUM(cards_exported), 0) AS total_exported,
       COALESCE(SUM(prepared_records), 0) AS total_prepared,
       COALESCE(SUM(confirmed_prints), 0) AS total_confirmed,
       COALESCE(SUM(non_conforming_cards), 0) AS total_non_conforming,
       SUM(CASE WHEN (pickup_name IS NOT NULL AND pickup_name != '') OR (pickup_date IS NOT NULL AND pickup_date != '') THEN 1 ELSE 0 END) AS picked_up,
       SUM(CASE WHEN (pickup_name IS NULL OR pickup_name = '') AND (pickup_date IS NULL OR pickup_date = '') THEN 1 ELSE 0 END) AS pending_pickup,
       COALESCE(SUM(CASE WHEN (pickup_name IS NOT NULL AND pickup_name != '') OR (pickup_date IS NOT NULL AND pickup_date != '') THEN confirmed_prints ELSE 0 END), 0) AS picked_up_cards,
       COALESCE(SUM(CASE WHEN (pickup_name IS NULL OR pickup_name = '') AND (pickup_date IS NULL OR pickup_date = '') THEN confirmed_prints ELSE 0 END), 0) AS pending_pickup_cards
     FROM production_records ${whereSql}`,
    params
  );

  const monthlyTrend = await query<{
    month: string;
    batches: number;
    prepared_records: number;
    confirmed_prints: number;
    non_conforming_cards: number;
  }>(
    `SELECT
       SUBSTR(date_brought, 1, 7) AS month,
       COUNT(*) AS batches,
       COALESCE(SUM(prepared_records), 0) AS prepared_records,
       COALESCE(SUM(confirmed_prints), 0) AS confirmed_prints,
       COALESCE(SUM(non_conforming_cards), 0) AS non_conforming_cards
     FROM production_records
     ${whereSql ? `${whereSql} AND date_brought IS NOT NULL AND date_brought != ''` : `WHERE date_brought IS NOT NULL AND date_brought != ''`}
     GROUP BY SUBSTR(date_brought, 1, 7)
     ORDER BY month ASC`,
    params
  );

  const byStation = await query<{
    station_name: string;
    batches: number;
    cards_exported: number;
    prepared_records: number;
    confirmed_prints: number;
    non_conforming_cards: number;
    picked_up: number;
  }>(
    `SELECT
       station_name,
       COUNT(*) AS batches,
       COALESCE(SUM(cards_exported), 0) AS cards_exported,
       COALESCE(SUM(prepared_records), 0) AS prepared_records,
       COALESCE(SUM(confirmed_prints), 0) AS confirmed_prints,
       COALESCE(SUM(non_conforming_cards), 0) AS non_conforming_cards,
       SUM(CASE WHEN (pickup_name IS NOT NULL AND pickup_name != '') OR (pickup_date IS NOT NULL AND pickup_date != '') THEN 1 ELSE 0 END) AS picked_up
     FROM production_records ${whereSql}
     GROUP BY station_name
     ORDER BY confirmed_prints DESC`,
    params
  );

  const byOfficer = await query<{
    production_officer: string;
    batches: number;
    confirmed_prints: number;
    non_conforming_cards: number;
  }>(
    `SELECT
       production_officer,
       COUNT(*) AS batches,
       COALESCE(SUM(confirmed_prints), 0) AS confirmed_prints,
       COALESCE(SUM(non_conforming_cards), 0) AS non_conforming_cards
     FROM production_records ${whereSql}
     GROUP BY production_officer
     ORDER BY confirmed_prints DESC`,
    params
  );

  const byServiceType = await query<{
    service_type: string;
    batches: number;
    confirmed_prints: number;
  }>(
    `SELECT
       service_type,
       COUNT(*) AS batches,
       COALESCE(SUM(confirmed_prints), 0) AS confirmed_prints
     FROM production_records ${whereSql}
     GROUP BY service_type
     ORDER BY confirmed_prints DESC`,
    params
  );

  const allStations = await query<{ station_name: string }>(
    `SELECT DISTINCT station_name FROM production_records ORDER BY station_name ASC`
  );
  const allOfficers = await query<{ production_officer: string }>(
    `SELECT DISTINCT production_officer FROM production_records WHERE production_officer != '' ORDER BY production_officer ASC`
  );

  return NextResponse.json({
    summary: summary || {
      total_batches: 0,
      total_exported: 0,
      total_prepared: 0,
      total_confirmed: 0,
      total_non_conforming: 0,
      picked_up: 0,
      pending_pickup: 0,
    },
    monthlyTrend,
    byStation,
    byOfficer,
    byServiceType,
    filters: {
      stations: allStations.map((s) => s.station_name),
      officers: allOfficers.map((o) => o.production_officer),
    },
  });
}
