import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { buildArrangedProductionWorkbook, type ParsedProductionRecord } from "@/lib/excel-parser";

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
  const rows = await query<Record<string, unknown>>(
    `SELECT * FROM production_records ${whereSql} ORDER BY COALESCE(date_brought, '0000-00-00') DESC, id DESC`,
    params
  );

  const normalized: ParsedProductionRecord[] = rows.map((r) => ({
    station_name: String(r.station_name || ""),
    raw_station: String(r.station_name || ""),
    service_type: String(r.service_type || "Regular"),
    date_range: String(r.date_range || ""),
    cards_exported: Number(r.cards_exported || 0),
    prepared_records: Number(r.prepared_records || 0),
    confirmed_prints: Number(r.confirmed_prints || 0),
    non_conforming_cards: Number(r.non_conforming_cards || 0),
    production_officer: String(r.production_officer || ""),
    comment: String(r.comment || ""),
    extra_comments: String(r.extra_comments || ""),
    pickup_name: String(r.pickup_name || ""),
    pickup_number: String(r.pickup_number || ""),
    pickup_date: (r.pickup_date as string) || null,
    date_brought: (r.date_brought as string) || null,
    recorded_by: String(r.recorded_by || ""),
    source_sheet: String(r.source_sheet || "Database"),
  }));

  const buffer = buildArrangedProductionWorkbook(normalized);
  const stamp = new Date().toISOString().slice(0, 10);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="DVLA_Card_Production_Arranged_By_Station_${stamp}.xlsx"`,
    },
  });
}
