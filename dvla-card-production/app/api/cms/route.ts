import { NextRequest, NextResponse } from "next/server";
import { execute, query } from "@/lib/db";
import { getSessionFromRequest, hasMinRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [stations, serviceTypes, officers, settingsRows] = await Promise.all([
    query<{
      station_name: string;
      batches: number;
      confirmed_prints: number;
    }>(`
      SELECT
        s.name AS station_name,
        COUNT(r.id) AS batches,
        COALESCE(SUM(r.confirmed_prints), 0) AS confirmed_prints
      FROM (
        SELECT name FROM stations
        UNION
        SELECT DISTINCT station_name AS name FROM production_records
      ) s
      LEFT JOIN production_records r ON r.station_name = s.name
      GROUP BY s.name
      ORDER BY s.name ASC
    `),
    query<{ id: number; name: string; description: string | null }>(
      `SELECT id, name, description FROM service_types ORDER BY name ASC`
    ),
    query<{ id: number; name: string; station_name: string | null; is_active: number }>(
      `SELECT id, name, station_name, is_active FROM production_officers ORDER BY name ASC`
    ),
    query<{ setting_key: string; setting_value: string }>(
      `SELECT setting_key, setting_value FROM cms_settings`
    ),
  ]);

  const settings: Record<string, string> = {};
  for (const row of settingsRows) {
    settings[row.setting_key] = row.setting_value;
  }

  return NextResponse.json({
    stations,
    serviceTypes,
    officers,
    settings,
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasMinRole(session, "Production Supervisor")) {
    return NextResponse.json({ error: "Supervisor or Admin required" }, { status: 403 });
  }

  const body = await req.json();
  const action = String(body.action || "");

  // --- STATIONS ---
  if (action === "add_station") {
    const name = String(body.name || "").trim();
    const region = String(body.region || "Ghana").trim();
    if (!name) return NextResponse.json({ error: "Station name is required" }, { status: 400 });
    await execute(`INSERT INTO stations (name, region) VALUES (?, ?)`, [name, region]).catch(() => {});
    await logAudit(session, "CMS_ADD_STATION", "station", name, `Added station ${name}`);
    return NextResponse.json({ ok: true });
  }

  if (action === "rename_station") {
    const fromName = String(body.from_name || "").trim();
    const toName = String(body.to_name || "").trim();
    if (!fromName || !toName || fromName === toName) {
      return NextResponse.json({ error: "Valid source and target station names required" }, { status: 400 });
    }
    const upd = await execute(
      `UPDATE production_records SET station_name = ?, updated_at = CURRENT_TIMESTAMP WHERE station_name = ?`,
      [toName, fromName]
    );
    await execute(`DELETE FROM stations WHERE name = ?`, [fromName]).catch(() => {});
    await execute(`INSERT INTO stations (name, region) VALUES (?, 'Ghana')`, [toName]).catch(() => {});
    await logAudit(
      session,
      "CMS_EDIT_STATION",
      "station",
      toName,
      `Renamed/merged "${fromName}" -> "${toName}" (${upd.affectedRows} production records updated)`
    );
    return NextResponse.json({ ok: true, updated: upd.affectedRows });
  }

  if (action === "delete_station") {
    const name = String(body.name || "").trim();
    const [cnt] = await query<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM production_records WHERE station_name = ?`,
      [name]
    );
    if ((cnt?.cnt ?? 0) > 0) {
      return NextResponse.json(
        { error: `Cannot delete "${name}" because it has ${cnt.cnt} records. Merge it into another station instead.` },
        { status: 400 }
      );
    }
    await execute(`DELETE FROM stations WHERE name = ?`, [name]);
    await logAudit(session, "CMS_DELETE_STATION", "station", name, `Deleted empty station ${name}`);
    return NextResponse.json({ ok: true });
  }

  // --- SERVICE TYPES ---
  if (action === "add_service_type") {
    const name = String(body.name || "").trim();
    const description = String(body.description || "").trim();
    if (!name) return NextResponse.json({ error: "Service type name required" }, { status: 400 });
    try {
      await execute(`INSERT INTO service_types (name, description) VALUES (?, ?)`, [name, description]);
      await logAudit(session, "CMS_ADD_SERVICE_TYPE", "service_type", name, description);
      return NextResponse.json({ ok: true });
    } catch {
      return NextResponse.json({ error: "Service type already exists" }, { status: 409 });
    }
  }

  if (action === "edit_service_type") {
    const id = Number(body.id);
    const name = String(body.name || "").trim();
    const description = String(body.description || "").trim();
    if (!id || !name) {
      return NextResponse.json({ error: "Service type ID and name are required" }, { status: 400 });
    }
    const existing = await query<{ id: number; name: string }>(
      `SELECT id, name FROM service_types WHERE id = ?`,
      [id]
    );
    if (!existing[0]) return NextResponse.json({ error: "Service type not found" }, { status: 404 });
    const oldName = existing[0].name;

    try {
      await execute(`UPDATE service_types SET name = ?, description = ? WHERE id = ?`, [
        name,
        description,
        id,
      ]);
      if (oldName !== name) {
        await execute(
          `UPDATE production_records SET service_type = ?, updated_at = CURRENT_TIMESTAMP WHERE service_type = ?`,
          [name, oldName]
        );
      }
      await logAudit(
        session,
        "CMS_EDIT_SERVICE_TYPE",
        "service_type",
        id,
        `Updated "${oldName}" -> "${name}"`
      );
      return NextResponse.json({ ok: true });
    } catch {
      return NextResponse.json({ error: "Another service type already has that name" }, { status: 409 });
    }
  }

  if (action === "delete_service_type") {
    const id = Number(body.id);
    await execute(`DELETE FROM service_types WHERE id = ?`, [id]);
    await logAudit(session, "CMS_DELETE_SERVICE_TYPE", "service_type", id, "Removed service type");
    return NextResponse.json({ ok: true });
  }

  // --- PRODUCTION OFFICERS ---
  if (action === "add_officer") {
    const name = String(body.name || "").trim();
    const stationName = String(body.station_name || "Headquarters").trim();
    if (!name) return NextResponse.json({ error: "Officer name required" }, { status: 400 });
    try {
      await execute(
        `INSERT INTO production_officers (name, station_name, is_active) VALUES (?, ?, 1)`,
        [name, stationName]
      );
      await logAudit(session, "CMS_ADD_OFFICER", "production_officer", name, `Station: ${stationName}`);
      return NextResponse.json({ ok: true });
    } catch {
      return NextResponse.json({ error: "Officer already exists" }, { status: 409 });
    }
  }

  if (action === "edit_officer") {
    const id = Number(body.id);
    const name = String(body.name || "").trim();
    const stationName = String(body.station_name || "Headquarters").trim();
    const isActive = body.is_active === false || body.is_active === 0 ? 0 : 1;
    if (!id || !name) {
      return NextResponse.json({ error: "Officer ID and name are required" }, { status: 400 });
    }
    const existing = await query<{ id: number; name: string }>(
      `SELECT id, name FROM production_officers WHERE id = ?`,
      [id]
    );
    if (!existing[0]) return NextResponse.json({ error: "Officer not found" }, { status: 404 });
    const oldName = existing[0].name;

    try {
      await execute(
        `UPDATE production_officers SET name = ?, station_name = ?, is_active = ? WHERE id = ?`,
        [name, stationName, isActive, id]
      );
      if (oldName !== name) {
        await execute(
          `UPDATE production_records SET production_officer = ?, updated_at = CURRENT_TIMESTAMP WHERE production_officer = ?`,
          [name, oldName]
        );
      }
      await logAudit(
        session,
        "CMS_EDIT_OFFICER",
        "production_officer",
        id,
        `Updated "${oldName}" -> "${name}" (station: ${stationName}, active: ${isActive})`
      );
      return NextResponse.json({ ok: true });
    } catch {
      return NextResponse.json({ error: "Another officer already has that name" }, { status: 409 });
    }
  }

  if (action === "delete_officer") {
    const id = Number(body.id);
    await execute(`DELETE FROM production_officers WHERE id = ?`, [id]);
    await logAudit(session, "CMS_DELETE_OFFICER", "production_officer", id, "Removed officer");
    return NextResponse.json({ ok: true });
  }

  if (action === "merge_officer") {
    const fromName = String(body.from_name || "").trim();
    const toName = String(body.to_name || "").trim();
    if (!fromName || !toName || fromName === toName) {
      return NextResponse.json({ error: "Valid source and target officer names required" }, { status: 400 });
    }
    const upd = await execute(
      `UPDATE production_records SET production_officer = ?, updated_at = CURRENT_TIMESTAMP WHERE production_officer = ?`,
      [toName, fromName]
    );
    await execute(`DELETE FROM production_officers WHERE name = ?`, [fromName]).catch(() => {});
    await execute(
      `INSERT INTO production_officers (name, station_name, is_active) VALUES (?, 'Headquarters', 1)`,
      [toName]
    ).catch(() => {});
    await logAudit(
      session,
      "CMS_MERGE_OFFICER",
      "production_officer",
      toName,
      `Merged officer "${fromName}" -> "${toName}" (${upd.affectedRows} records updated)`
    );
    return NextResponse.json({ ok: true, updated: upd.affectedRows });
  }

  // --- SYSTEM SETTINGS ---
  if (action === "save_settings") {
    const entries = Object.entries((body.settings || {}) as Record<string, string>);
    for (const [k, v] of entries) {
      const existing = await query<{ setting_key: string }>(
        `SELECT setting_key FROM cms_settings WHERE setting_key = ?`,
        [k]
      );
      if (existing.length > 0) {
        await execute(
          `UPDATE cms_settings SET setting_value = ?, updated_at = CURRENT_TIMESTAMP WHERE setting_key = ?`,
          [String(v ?? ""), k]
        );
      } else {
        await execute(`INSERT INTO cms_settings (setting_key, setting_value) VALUES (?, ?)`, [
          k,
          String(v ?? ""),
        ]);
      }
    }
    await logAudit(session, "CMS_UPDATE_SETTINGS", "cms_settings", null, "Updated CMS settings");
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: `Unknown CMS action: ${action}` }, { status: 400 });
}
