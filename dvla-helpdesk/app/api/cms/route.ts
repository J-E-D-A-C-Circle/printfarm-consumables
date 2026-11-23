import { NextRequest, NextResponse } from "next/server";
import { query, execute } from "@/lib/db";
import { getSession, hasMinRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session || !hasMinRole(session, "Administrator")) {
    return NextResponse.json({ error: "Administrator role required" }, { status: 403 });
  }

  const [stations, categories, cannedReplies, settingsRows] = await Promise.all([
    query(`SELECT * FROM stations ORDER BY name ASC`),
    query(`SELECT * FROM ticket_categories ORDER BY name ASC`),
    query(`SELECT * FROM canned_replies ORDER BY id DESC`),
    query<{ setting_key: string; setting_value: string | null }>(`SELECT * FROM cms_settings`),
  ]);

  const settings: Record<string, string> = {};
  for (const row of settingsRows) {
    settings[row.setting_key] = row.setting_value || "";
  }

  return NextResponse.json({ stations, categories, cannedReplies, settings });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session || !hasMinRole(session, "Administrator")) {
    return NextResponse.json({ error: "Administrator role required" }, { status: 403 });
  }

  const body = await req.json();
  const entity = String(body.entity || "");

  if (entity === "station") {
    const code = String(body.code || "").trim().toUpperCase();
    const name = String(body.name || "").trim();
    const region = String(body.region || "Greater Accra").trim();
    if (!code || !name) {
      return NextResponse.json({ error: "Station code and name are required." }, { status: 400 });
    }
    const res = await execute(
      `INSERT INTO stations (code, name, region, is_active) VALUES (?, ?, ?, 1)`,
      [code, name, region]
    );
    await logAudit({ userId: session.id, userName: session.name, action: "CMS_STATION_ADDED", targetTable: "stations", targetId: res.insertId, details: { code, name, region } });
    return NextResponse.json({ id: res.insertId }, { status: 201 });
  }

  if (entity === "category") {
    const name = String(body.name || "").trim();
    const defaultPriority = ["Critical", "High", "Medium", "Low"].includes(body.default_priority)
      ? body.default_priority
      : "Medium";
    if (!name) return NextResponse.json({ error: "Category name is required." }, { status: 400 });
    const res = await execute(
      `INSERT INTO ticket_categories (name, default_priority, is_active) VALUES (?, ?, 1)`,
      [name, defaultPriority]
    );
    await logAudit({ userId: session.id, userName: session.name, action: "CMS_CATEGORY_ADDED", targetTable: "ticket_categories", targetId: res.insertId, details: { name, defaultPriority } });
    return NextResponse.json({ id: res.insertId }, { status: 201 });
  }

  if (entity === "canned_reply") {
    const label = String(body.label || "").trim();
    const text = String(body.body || "").trim();
    if (!label || !text) {
      return NextResponse.json({ error: "Label and reply text are required." }, { status: 400 });
    }
    const res = await execute(
      `INSERT INTO canned_replies (label, body, is_active) VALUES (?, ?, 1)`,
      [label, text]
    );
    await logAudit({ userId: session.id, userName: session.name, action: "CMS_REPLY_ADDED", targetTable: "canned_replies", targetId: res.insertId, details: { label } });
    return NextResponse.json({ id: res.insertId }, { status: 201 });
  }

  if (entity === "settings") {
    const entries = body.settings as Record<string, string>;
    for (const [k, v] of Object.entries(entries || {})) {
      const existing = await query(`SELECT setting_key FROM cms_settings WHERE setting_key = ?`, [k]);
      if (existing.length > 0) {
        await execute(`UPDATE cms_settings SET setting_value = ?, updated_at = NOW() WHERE setting_key = ?`, [String(v ?? ""), k]);
      } else {
        await execute(`INSERT INTO cms_settings (setting_key, setting_value) VALUES (?, ?)`, [k, String(v ?? "")]);
      }
    }
    await logAudit({ userId: session.id, userName: session.name, action: "CMS_SETTINGS_UPDATED", targetTable: "cms_settings", details: entries });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown CMS entity" }, { status: 400 });
}

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session || !hasMinRole(session, "Administrator")) {
    return NextResponse.json({ error: "Administrator role required" }, { status: 403 });
  }

  const body = await req.json();
  const entity = String(body.entity || "");
  const id = Number(body.id);
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  if (entity === "station") {
    await execute(`UPDATE stations SET is_active = ? WHERE id = ?`, [body.is_active ? 1 : 0, id]);
    return NextResponse.json({ ok: true });
  }
  if (entity === "category") {
    await execute(`UPDATE ticket_categories SET is_active = ? WHERE id = ?`, [body.is_active ? 1 : 0, id]);
    return NextResponse.json({ ok: true });
  }
  if (entity === "canned_reply") {
    await execute(`UPDATE canned_replies SET is_active = ? WHERE id = ?`, [body.is_active ? 1 : 0, id]);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown entity" }, { status: 400 });
}

export async function DELETE(req: NextRequest) {
  const session = await getSession();
  if (!session || !hasMinRole(session, "Administrator")) {
    return NextResponse.json({ error: "Administrator role required" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const entity = searchParams.get("entity");
  const id = Number(searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  if (entity === "canned_reply") {
    await execute(`DELETE FROM canned_replies WHERE id = ?`, [id]);
    return NextResponse.json({ ok: true });
  }
  if (entity === "category") {
    await execute(`DELETE FROM ticket_categories WHERE id = ?`, [id]);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Cannot delete this entity" }, { status: 400 });
}
