import { NextResponse } from "next/server";
import { getActiveDbDriver, queryOne } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await queryOne(`SELECT 1 AS ok`);
    return NextResponse.json({
      status: "ok",
      service: "dvla-helpdesk",
      driver: getActiveDbDriver(),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { status: "error", error: err instanceof Error ? err.message : "DB error" },
      { status: 500 }
    );
  }
}
