import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSession, hasMinRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session || !hasMinRole(session, "IT Supervisor")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const logs = await query(`SELECT * FROM audit_logs ORDER BY id DESC LIMIT 200`);
  return NextResponse.json({ logs });
}
