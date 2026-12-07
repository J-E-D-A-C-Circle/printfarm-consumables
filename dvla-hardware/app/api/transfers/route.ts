import { NextRequest, NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const search = (searchParams.get("search") || "").trim();
    const action = (searchParams.get("action") || "all").trim();
    const station = (searchParams.get("station") || "all").trim();
    const dateFrom = (searchParams.get("dateFrom") || "").trim();
    const dateTo = (searchParams.get("dateTo") || "").trim();
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = Math.min(200, Math.max(1, Number(searchParams.get("limit") || 25)));
    const offset = (page - 1) * limit;

    const where: string[] = [];
    const params: unknown[] = [];

    if (action && action !== "all") {
      where.push(`m.action = ?`);
      params.push(action);
    }
    if (station && station !== "all") {
      where.push(`(m.from_station = ? OR m.to_station = ?)`);
      params.push(station, station);
    }
    if (dateFrom) {
      where.push(`substr(m.created_at, 1, 10) >= ?`);
      params.push(dateFrom);
    }
    if (dateTo) {
      where.push(`substr(m.created_at, 1, 10) <= ?`);
      params.push(dateTo);
    }
    if (search) {
      const like = `%${search}%`;
      where.push(`(
        h.item_name LIKE ? OR h.serial_number LIKE ? OR h.machine_name LIKE ? OR
        m.from_user LIKE ? OR m.to_user LIKE ? OR m.to_user_staff_id LIKE ? OR
        m.to_user_department LIKE ? OR m.from_station LIKE ? OR m.to_station LIKE ? OR
        m.performed_by LIKE ? OR m.notes LIKE ?
      )`);
      params.push(like, like, like, like, like, like, like, like, like, like, like);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

    const countRow = await queryOne<{ cnt: number }>(
      `SELECT COUNT(m.id) AS cnt
       FROM hardware_movements m
       LEFT JOIN hardware_items h ON h.id = m.hardware_id
       ${whereSql}`,
      params
    );

    const rows = await query(
      `SELECT
         m.*,
         h.item_name,
         h.category,
         h.serial_number,
         h.machine_name AS current_machine_name
       FROM hardware_movements m
       LEFT JOIN hardware_items h ON h.id = m.hardware_id
       ${whereSql}
       ORDER BY m.id DESC
       LIMIT ${limit} OFFSET ${offset}`,
      params
    );

    const total = Number(countRow?.cnt || 0);

    return NextResponse.json({
      data: rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error("GET /api/transfers error:", err);
    return NextResponse.json({ error: "Failed to load transfer register" }, { status: 500 });
  }
}
