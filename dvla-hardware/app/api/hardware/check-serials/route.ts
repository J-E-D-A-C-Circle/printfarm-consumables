import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawSerials: string[] = Array.isArray(body.serials)
      ? body.serials
          .map((s: unknown) => String(s || "").trim())
          .filter(Boolean)
      : [];
    const excludeId = body.excludeId ? Number(body.excludeId) : null;

    if (rawSerials.length === 0) {
      return NextResponse.json({ duplicates: [] });
    }

    const uniqueLower = Array.from(new Set(rawSerials.map((s) => s.toLowerCase()))).slice(0, 500);
    const placeholders = uniqueLower.map(() => "?").join(",");

    const sql = excludeId
      ? `SELECT id, serial_number, item_name, station_name, status
         FROM hardware_items
         WHERE serial_number IS NOT NULL
           AND LOWER(TRIM(serial_number)) IN (${placeholders})
           AND id != ?`
      : `SELECT id, serial_number, item_name, station_name, status
         FROM hardware_items
         WHERE serial_number IS NOT NULL
           AND LOWER(TRIM(serial_number)) IN (${placeholders})`;

    const params = excludeId ? [...uniqueLower, excludeId] : uniqueLower;

    const matches = await query<{
      id: number;
      serial_number: string;
      item_name: string;
      station_name: string;
      status: string;
    }>(sql, params);

    return NextResponse.json({ duplicates: matches });
  } catch (err) {
    console.error("POST /api/hardware/check-serials error:", err);
    return NextResponse.json({ error: "Failed to check serial numbers" }, { status: 500 });
  }
}
