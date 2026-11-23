import { NextRequest, NextResponse } from "next/server";
import { query, execute } from "@/lib/db";
import { getSessionFromRequest, canManageHardware, canManageUsers } from "@/lib/auth";
import { logAudit, getClientIp } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settingsRows = await query<{ setting_key: string; setting_value: string }>(
      `SELECT setting_key, setting_value FROM cms_settings`
    );
    const settings: Record<string, string> = {};
    for (const r of settingsRows) {
      settings[r.setting_key] = r.setting_value;
    }

    const suppliers = await query<{
      id: number;
      name: string;
      contact: string;
      notes: string;
      is_active: number;
    }>(`SELECT id, name, contact, notes, is_active FROM suppliers WHERE is_active = 1 ORDER BY name ASC`);

    return NextResponse.json({ settings, suppliers });
  } catch (err) {
    console.error("GET /api/cms error:", err);
    return NextResponse.json({ error: "Failed to load CMS configuration" }, { status: 500 });
  }
}

// Update CMS settings
export async function PATCH(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canManageUsers(session.role)) {
      return NextResponse.json({ error: "Forbidden: Administrator role required." }, { status: 403 });
    }

    const body = await req.json();
    const settings = body.settings as Record<string, string> | undefined;
    if (!settings || typeof settings !== "object") {
      return NextResponse.json({ error: "Settings payload required." }, { status: 400 });
    }

    for (const [key, val] of Object.entries(settings)) {
      const updated = await execute(
        `UPDATE cms_settings
         SET setting_value = ?, updated_by = ?, updated_at = datetime('now')
         WHERE setting_key = ?`,
        [String(val ?? ""), session.name, key]
      );
      if (updated.affectedRows === 0) {
        await execute(
          `INSERT INTO cms_settings (setting_key, setting_value, updated_by, updated_at)
           VALUES (?, ?, ?, datetime('now'))`,
          [key, String(val ?? ""), session.name]
        );
      }
    }

    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "UPDATE_CMS_SETTINGS",
      tableName: "cms_settings",
      newValues: settings,
      ipAddress: getClientIp(req.headers),
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("PATCH /api/cms error:", err);
    return NextResponse.json({ error: "Failed to save CMS settings" }, { status: 500 });
  }
}

// Add supplier
export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canManageHardware(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const name = String(body.name || "").trim();
    const contact = String(body.contact || "").trim();
    const notes = String(body.notes || "").trim();

    if (!name) {
      return NextResponse.json({ error: "Supplier name is required." }, { status: 400 });
    }

    const updated = await execute(
      `UPDATE suppliers SET contact = ?, notes = ?, is_active = 1 WHERE LOWER(name) = LOWER(?)`,
      [contact, notes, name]
    );
    let recordId = 0;
    if (updated.affectedRows === 0) {
      const res = await execute(
        `INSERT INTO suppliers (name, contact, notes, is_active) VALUES (?, ?, ?, 1)`,
        [name, contact, notes]
      );
      recordId = res.insertId;
    }

    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "ADD_SUPPLIER",
      tableName: "suppliers",
      recordId,
      newValues: { name, contact, notes },
      ipAddress: getClientIp(req.headers),
    });

    return NextResponse.json({ success: true, id: recordId }, { status: 201 });
  } catch (err) {
    console.error("POST /api/cms error:", err);
    return NextResponse.json({ error: "Failed to add supplier" }, { status: 500 });
  }
}

// Delete supplier
export async function DELETE(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canManageHardware(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get("supplierId"));
    if (!id) {
      return NextResponse.json({ error: "Supplier ID required." }, { status: 400 });
    }

    await execute(`DELETE FROM suppliers WHERE id = ?`, [id]);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/cms error:", err);
    return NextResponse.json({ error: "Failed to delete supplier" }, { status: 500 });
  }
}
