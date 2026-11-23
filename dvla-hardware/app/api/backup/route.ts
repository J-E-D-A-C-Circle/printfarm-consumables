import { NextRequest, NextResponse } from "next/server";
import { query, getActiveDbDriver } from "@/lib/db";
import { getSessionFromRequest, canManageUsers } from "@/lib/auth";
import { logAudit, getClientIp } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canManageUsers(session.role)) {
      return NextResponse.json(
        { error: "Forbidden: Administrator role required." },
        { status: 403 }
      );
    }

    const [stations, categories, hardware_items, hardware_movements, suppliers, cms_settings] =
      await Promise.all([
        query(`SELECT * FROM stations ORDER BY id ASC`),
        query(`SELECT * FROM hardware_categories ORDER BY id ASC`),
        query(`SELECT * FROM hardware_items ORDER BY id ASC`),
        query(`SELECT * FROM hardware_movements ORDER BY id ASC`),
        query(`SELECT * FROM suppliers ORDER BY id ASC`),
        query(`SELECT * FROM cms_settings ORDER BY setting_key ASC`),
      ]);

    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "EXPORT_BACKUP",
      tableName: "system",
      newValues: {
        stations: stations.length,
        hardware_items: hardware_items.length,
        hardware_movements: hardware_movements.length,
      },
      ipAddress: getClientIp(req.headers),
    });

    return NextResponse.json({
      exported_at: new Date().toISOString(),
      exported_by: session.name,
      database_driver: getActiveDbDriver(),
      counts: {
        stations: stations.length,
        categories: categories.length,
        hardware_items: hardware_items.length,
        hardware_movements: hardware_movements.length,
        suppliers: suppliers.length,
      },
      data: {
        stations,
        categories,
        hardware_items,
        hardware_movements,
        suppliers,
        cms_settings,
      },
    });
  } catch (err) {
    console.error("GET /api/backup error:", err);
    return NextResponse.json({ error: "Failed to export backup." }, { status: 500 });
  }
}
