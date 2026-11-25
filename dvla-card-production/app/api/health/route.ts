import { NextResponse } from "next/server";
import { getActiveDbDriver, query } from "@/lib/db";

export async function GET() {
  try {
    const rows = await query<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM production_records`);
    return NextResponse.json({
      status: "ok",
      service: "dvla-card-production",
      driver: getActiveDbDriver(),
      records: rows[0]?.cnt ?? 0,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { status: "error", error: err instanceof Error ? err.message : "DB error" },
      { status: 500 }
    );
  }
}
