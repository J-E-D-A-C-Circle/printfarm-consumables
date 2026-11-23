import { NextResponse } from "next/server";
import { queryOne, getActiveDbDriver } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await queryOne(`SELECT 1 AS ok`);
    return NextResponse.json({
      status: "ok",
      database: getActiveDbDriver(),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Healthcheck failed:", err);
    return NextResponse.json(
      { status: "error", database: getActiveDbDriver() },
      { status: 503 }
    );
  }
}
