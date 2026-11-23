import { NextResponse } from "next/server";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const [stations, technicians, categories, cannedReplies] = await Promise.all([
    query(`SELECT id, code, name, region FROM stations WHERE is_active = 1 ORDER BY name ASC`),
    query(
      `SELECT id, first_name, last_name, email, role FROM users
       WHERE status = 'Active' AND role IN ('Administrator', 'IT Supervisor', 'IT Technician')
       ORDER BY first_name ASC`
    ),
    query(`SELECT id, name, default_priority FROM ticket_categories WHERE is_active = 1 ORDER BY name ASC`),
    query(`SELECT id, label, body FROM canned_replies WHERE is_active = 1 ORDER BY id DESC`),
  ]);
  return NextResponse.json({ stations, technicians, categories, cannedReplies });
}
