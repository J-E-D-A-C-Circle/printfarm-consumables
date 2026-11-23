import { NextRequest, NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";
import { getSessionFromRequest, hasMinRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !hasMinRole(session, "Supervisor")) {
      return NextResponse.json(
        { error: "Forbidden: Supervisor or Administrator role required." },
        { status: 403 }
      );
    }
    const { searchParams } = new URL(req.url);
    const search = (searchParams.get("search") || "").trim();
    const action = (searchParams.get("action") || "").trim();
    const user = (searchParams.get("user") || "").trim();
    const dateFrom = (searchParams.get("dateFrom") || "").trim();
    const dateTo = (searchParams.get("dateTo") || "").trim();

    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = Math.min(200, Math.max(1, Number(searchParams.get("limit") || 50)));
    const offset = (page - 1) * limit;

    const where: string[] = [];
    const params: unknown[] = [];

    if (search) {
      const like = `%${search}%`;
      where.push(`(
        user_name LIKE ? OR
        action LIKE ? OR
        table_name LIKE ? OR
        old_values LIKE ? OR
        new_values LIKE ?
      )`);
      params.push(like, like, like, like, like);
    }

    if (action && action !== "all") {
      where.push(`action = ?`);
      params.push(action);
    }

    if (user && user !== "all") {
      where.push(`user_name = ?`);
      params.push(user);
    }

    if (dateFrom) {
      where.push(`substr(created_at, 1, 10) >= ?`);
      params.push(dateFrom);
    }

    if (dateTo) {
      where.push(`substr(created_at, 1, 10) <= ?`);
      params.push(dateTo);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

    const [countRow, rows, actions, users] = await Promise.all([
      queryOne<{ total: number }>(`SELECT COUNT(id) AS total FROM audit_log ${whereSql}`, params),
      query(
        `SELECT * FROM audit_log ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      ),
      query<{ action: string }>(`SELECT DISTINCT action FROM audit_log ORDER BY action ASC`),
      query<{ user_name: string }>(
        `SELECT DISTINCT user_name FROM audit_log WHERE user_name IS NOT NULL AND TRIM(user_name) != '' ORDER BY user_name ASC`
      ),
    ]);

    return NextResponse.json({
      data: rows,
      total: countRow?.total ?? 0,
      actions: actions.map((a) => a.action),
      users: users.map((u) => u.user_name),
      pagination: { page, limit },
    });
  } catch (err) {
    console.error("GET /api/audit-logs error:", err);
    return NextResponse.json({ error: "Failed to load audit logs" }, { status: 500 });
  }
}
