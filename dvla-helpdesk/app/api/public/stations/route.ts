import { NextResponse } from "next/server";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const [stations, categories, settingsRows] = await Promise.all([
    query(`SELECT id, code, name, region FROM stations WHERE is_active = 1 ORDER BY name ASC`),
    query(`SELECT id, name, default_priority FROM ticket_categories WHERE is_active = 1 ORDER BY name ASC`),
    query<{ setting_key: string; setting_value: string | null }>(`SELECT setting_key, setting_value FROM cms_settings`),
  ]);

  const settings: Record<string, string> = {};
  for (const r of settingsRows) settings[r.setting_key] = r.setting_value || "";

  return NextResponse.json({
    stations,
    categories,
    announcement:
      settings.announcement_enabled === "true" && settings.announcement_text?.trim()
        ? settings.announcement_text.trim()
        : null,
    supportPhone: settings.support_phone || "",
  });
}
