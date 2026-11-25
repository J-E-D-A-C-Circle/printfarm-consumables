import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionFromRequest, hasMinRole } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasMinRole(session, "Production Supervisor")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const logs = await query(
    `SELECT id, user_id, user_name, action, entity_type, entity_id, details, created_at
     FROM audit_logs
     ORDER BY id DESC
     LIMIT 200`
  );
  return NextResponse.json({ logs });
}
