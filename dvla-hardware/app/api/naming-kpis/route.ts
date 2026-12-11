import { NextRequest, NextResponse } from "next/server";
import { query, execute } from "@/lib/db";
import { getSessionFromRequest, canManageHardware } from "@/lib/auth";
import { logAudit, getClientIp } from "@/lib/audit";

export const dynamic = "force-dynamic";

export interface NamingKpiRow {
  id: number;
  label: string;
  prefix: string;
  suffix: string;
  pad_length: number;
  category: string | null;
  station_name: string | null;
  department: string | null;
  created_at: string;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const includeSuggestions = searchParams.get("suggest") === "1";

    const rows = await query<NamingKpiRow>(
      `SELECT id, label, prefix, COALESCE(suffix, '') AS suffix,
              COALESCE(pad_length, 0) AS pad_length, category, station_name, department, created_at
       FROM naming_kpis
       ORDER BY id ASC`
    );

    if (!includeSuggestions) {
      return NextResponse.json({ kpis: rows });
    }

    // Scan existing machine names to detect special naming patterns not yet tracked
    const existingNames = await query<{ machine_name: string; station_name: string }>(
      `SELECT TRIM(machine_name) AS machine_name, station_name
       FROM hardware_items
       WHERE machine_name IS NOT NULL AND TRIM(machine_name) != ''`
    );

    const trackedPrefixes = new Set(
      rows.map((r) => `${r.prefix.replace(/[-_]+$/, "").toLowerCase()}||${(r.suffix || "").toLowerCase()}`)
    );

    const detectedMap = new Map<
      string,
      {
        prefix: string;
        suffix: string;
        pad_length: number;
        count: number;
        sample: string;
        station_name: string;
      }
    >();

    for (const item of existingNames) {
      const m = item.machine_name.match(/^(.*?)(\d+)([^0-9]*)$/);
      if (!m) continue;
      const [, rawPrefix, numStr, rawSuffix] = m;
      const cleanPrefix = rawPrefix.trim();
      const cleanSuffix = rawSuffix.trim();
      if (!cleanPrefix || cleanPrefix.length < 2) continue;

      const normKey = `${cleanPrefix.replace(/[-_]+$/, "").toLowerCase()}||${cleanSuffix.toLowerCase()}`;
      if (trackedPrefixes.has(normKey)) continue;

      const prev = detectedMap.get(normKey);
      const inferredPad = numStr.startsWith("0") && numStr.length > 1 ? numStr.length : 0;
      if (!prev) {
        detectedMap.set(normKey, {
          prefix: cleanPrefix,
          suffix: cleanSuffix,
          pad_length: inferredPad,
          count: 1,
          sample: item.machine_name,
          station_name: item.station_name,
        });
      } else {
        prev.count++;
        if (inferredPad > prev.pad_length) prev.pad_length = inferredPad;
      }
    }

    const suggestions = Array.from(detectedMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    return NextResponse.json({ kpis: rows, suggestions });
  } catch (err) {
    console.error("GET /api/naming-kpis error:", err);
    return NextResponse.json({ error: "Failed to load naming KPIs." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canManageHardware(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const label = String(body.label || "").trim().slice(0, 150);
    const prefix = String(body.prefix || "").trim().slice(0, 80);
    const suffix = String(body.suffix || "").trim().slice(0, 80);
    const padLength = Math.min(8, Math.max(0, Number(body.pad_length || 0)));
    const category = body.category && body.category !== "all" ? String(body.category).trim().slice(0, 100) : null;
    const stationName = body.station_name && body.station_name !== "all" ? String(body.station_name).trim().slice(0, 150) : null;
    const department = body.department && body.department !== "all" ? String(body.department).trim().slice(0, 150) : null;

    if (!label) {
      return NextResponse.json({ error: "KPI label is required." }, { status: 400 });
    }
    if (!prefix) {
      return NextResponse.json({ error: "Machine name prefix is required (e.g. WKS-AA or PRN-HQ-)." }, { status: 400 });
    }

    const res = await execute(
      `INSERT INTO naming_kpis (label, prefix, suffix, pad_length, category, station_name, department, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [label, prefix, suffix, padLength, category, stationName, department, session.id]
    );

    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "CREATE_NAMING_KPI",
      tableName: "naming_kpis",
      recordId: res.insertId,
      newValues: { label, prefix, suffix, padLength, category, stationName, department },
      ipAddress: getClientIp(req.headers),
    });

    return NextResponse.json({ success: true, id: res.insertId }, { status: 201 });
  } catch (err) {
    console.error("POST /api/naming-kpis error:", err);
    return NextResponse.json({ error: "Failed to create naming KPI." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canManageHardware(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get("id") || 0);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Valid KPI id is required." }, { status: 400 });
    }

    await execute(`DELETE FROM naming_kpis WHERE id = ?`, [id]);

    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "DELETE_NAMING_KPI",
      tableName: "naming_kpis",
      recordId: id,
      ipAddress: getClientIp(req.headers),
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/naming-kpis error:", err);
    return NextResponse.json({ error: "Failed to delete naming KPI." }, { status: 500 });
  }
}
