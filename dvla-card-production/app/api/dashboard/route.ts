import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [kpi] = await query<{
    total_batches: number;
    total_exported: number;
    total_prepared: number;
    total_confirmed: number;
    total_non_conforming: number;
    picked_up_batches: number;
    pending_pickup_batches: number;
    active_stations: number;
  }>(`
    SELECT
      COUNT(*) AS total_batches,
      COALESCE(SUM(cards_exported), 0) AS total_exported,
      COALESCE(SUM(prepared_records), 0) AS total_prepared,
      COALESCE(SUM(confirmed_prints), 0) AS total_confirmed,
      COALESCE(SUM(non_conforming_cards), 0) AS total_non_conforming,
      SUM(CASE WHEN (pickup_name IS NOT NULL AND pickup_name != '') OR (pickup_date IS NOT NULL AND pickup_date != '') THEN 1 ELSE 0 END) AS picked_up_batches,
      SUM(CASE WHEN (pickup_name IS NULL OR pickup_name = '') AND (pickup_date IS NULL OR pickup_date = '') THEN 1 ELSE 0 END) AS pending_pickup_batches,
      COUNT(DISTINCT station_name) AS active_stations
    FROM production_records
  `);

  const topStations = await query<{
    station_name: string;
    batches: number;
    confirmed_prints: number;
    non_conforming_cards: number;
    prepared_records: number;
  }>(`
    SELECT
      station_name,
      COUNT(*) AS batches,
      COALESCE(SUM(confirmed_prints), 0) AS confirmed_prints,
      COALESCE(SUM(non_conforming_cards), 0) AS non_conforming_cards,
      COALESCE(SUM(prepared_records), 0) AS prepared_records
    FROM production_records
    GROUP BY station_name
    ORDER BY confirmed_prints DESC
    LIMIT 10
  `);

  const byServiceType = await query<{
    service_type: string;
    batches: number;
    confirmed_prints: number;
  }>(`
    SELECT
      service_type,
      COUNT(*) AS batches,
      COALESCE(SUM(confirmed_prints), 0) AS confirmed_prints
    FROM production_records
    GROUP BY service_type
    ORDER BY confirmed_prints DESC
  `);

  const topOfficers = await query<{
    production_officer: string;
    batches: number;
    confirmed_prints: number;
    non_conforming_cards: number;
  }>(`
    SELECT
      production_officer,
      COUNT(*) AS batches,
      COALESCE(SUM(confirmed_prints), 0) AS confirmed_prints,
      COALESCE(SUM(non_conforming_cards), 0) AS non_conforming_cards
    FROM production_records
    WHERE production_officer IS NOT NULL AND production_officer != ''
    GROUP BY production_officer
    ORDER BY confirmed_prints DESC
    LIMIT 8
  `);

  const recentRecords = await query(`
    SELECT id, station_name, service_type, date_range, cards_exported, prepared_records,
           confirmed_prints, non_conforming_cards, production_officer,
           date_brought, pickup_name, pickup_date
    FROM production_records
    ORDER BY COALESCE(date_brought, '0000-00-00') DESC, id DESC
  `);

  const prep = Number(kpi?.total_prepared || 0);
  const conf = Number(kpi?.total_confirmed || 0);
  const nc = Number(kpi?.total_non_conforming || 0);
  const yieldRate = prep > 0 ? Number(((conf / prep) * 100).toFixed(1)) : 100;
  const defectRate = conf + nc > 0 ? Number(((nc / (conf + nc)) * 100).toFixed(2)) : 0;

  return NextResponse.json({
    kpi: {
      total_batches: Number(kpi?.total_batches || 0),
      total_exported: Number(kpi?.total_exported || 0),
      total_prepared: prep,
      total_confirmed: conf,
      total_non_conforming: nc,
      picked_up_batches: Number(kpi?.picked_up_batches || 0),
      pending_pickup_batches: Number(kpi?.pending_pickup_batches || 0),
      active_stations: Number(kpi?.active_stations || 0),
      yield_rate: yieldRate,
      defect_rate: defectRate,
    },
    topStations,
    byServiceType,
    topOfficers,
    recentRecords,
  });
}
