import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const stations = await query<{
    station_name: string;
    batches: number;
    cards_exported: number;
    prepared_records: number;
    confirmed_prints: number;
    non_conforming_cards: number;
    picked_up_batches: number;
    pending_pickup_batches: number;
    latest_date: string | null;
  }>(`
    SELECT
      station_name,
      COUNT(*) AS batches,
      COALESCE(SUM(cards_exported), 0) AS cards_exported,
      COALESCE(SUM(prepared_records), 0) AS prepared_records,
      COALESCE(SUM(confirmed_prints), 0) AS confirmed_prints,
      COALESCE(SUM(non_conforming_cards), 0) AS non_conforming_cards,
      SUM(CASE WHEN (pickup_name IS NOT NULL AND pickup_name != '') OR (pickup_date IS NOT NULL AND pickup_date != '') THEN 1 ELSE 0 END) AS picked_up_batches,
      SUM(CASE WHEN (pickup_name IS NULL OR pickup_name = '') AND (pickup_date IS NULL OR pickup_date = '') THEN 1 ELSE 0 END) AS pending_pickup_batches,
      MAX(date_brought) AS latest_date
    FROM production_records
    GROUP BY station_name
    ORDER BY confirmed_prints DESC, station_name ASC
  `);

  return NextResponse.json({ stations });
}
