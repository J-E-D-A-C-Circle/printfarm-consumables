import { NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const thresholdRow = await queryOne<{ setting_value: string }>(
      `SELECT setting_value FROM cms_settings WHERE setting_key = 'low_stock_threshold'`
    );
    const lowStockThreshold = Math.max(0, Number(thresholdRow?.setting_value ?? 5));

    const [byStatus, byStationType, topStations, faultyStations, monthlyTrend, storeBalances] =
      await Promise.all([
        query<{ status: string; count: number; units: number }>(`
          SELECT status, COUNT(id) AS count, COALESCE(SUM(quantity_purchased), 0) AS units
          FROM hardware_items
          GROUP BY status
          ORDER BY units DESC
        `),
        query<{ station_type: string; station_count: number; total_units: number; faulty_count: number }>(`
          SELECT
            COALESCE(s.station_type, 'District Station') AS station_type,
            COUNT(DISTINCT s.id) AS station_count,
            COALESCE(SUM(h.quantity_purchased), 0) AS total_units,
            SUM(CASE WHEN h.status = 'Faulty' THEN 1 ELSE 0 END) AS faulty_count
          FROM stations s
          LEFT JOIN hardware_items h ON h.station_id = s.id
          WHERE s.is_active = 1
          GROUP BY s.station_type
          ORDER BY total_units DESC
        `),
        query<{ name: string; station_type: string; total_units: number; distributed_units: number; faulty_count: number }>(`
          SELECT
            s.name,
            s.station_type,
            COALESCE(SUM(h.quantity_purchased), 0) AS total_units,
            COALESCE(SUM(h.quantity_distributed), 0) AS distributed_units,
            SUM(CASE WHEN h.status = 'Faulty' THEN 1 ELSE 0 END) AS faulty_count
          FROM stations s
          JOIN hardware_items h ON h.station_id = s.id
          WHERE s.name != 'Central Store'
          GROUP BY s.id
          ORDER BY total_units DESC
          LIMIT 12
        `),
        query<{ name: string; station_type: string; faulty_count: number; total_units: number }>(`
          SELECT
            s.name,
            s.station_type,
            SUM(CASE WHEN h.status = 'Faulty' THEN 1 ELSE 0 END) AS faulty_count,
            COALESCE(SUM(h.quantity_purchased), 0) AS total_units
          FROM stations s
          JOIN hardware_items h ON h.station_id = s.id
          GROUP BY s.id
          HAVING faulty_count > 0
          ORDER BY faulty_count DESC, total_units DESC
          LIMIT 10
        `),
        query<{ month: string; records: number; units: number }>(`
          SELECT
            substr(purchase_date, 1, 7) AS month,
            COUNT(id) AS records,
            COALESCE(SUM(quantity_purchased), 0) AS units
          FROM hardware_items
          WHERE purchase_date IS NOT NULL AND length(TRIM(purchase_date)) >= 7
          GROUP BY substr(purchase_date, 1, 7)
          ORDER BY month DESC
          LIMIT 12
        `),
        query<{ category: string; available_units: number }>(`
          SELECT
            c.name AS category,
            COALESCE(SUM(
              CASE
                WHEN h.status = 'In Store' OR h.quantity_remaining > 0
                THEN CASE WHEN h.quantity_remaining > 0 THEN h.quantity_remaining ELSE h.quantity_purchased END
                ELSE 0
              END
            ), 0) AS available_units
          FROM hardware_categories c
          LEFT JOIN hardware_items h ON h.category = c.name
          WHERE c.is_active = 1
          GROUP BY c.name
          ORDER BY available_units ASC, c.name ASC
        `),
      ]);

    const lowStockCategories = storeBalances.filter(
      (b) => Number(b.available_units || 0) <= lowStockThreshold
    );

    return NextResponse.json({
      low_stock_threshold: lowStockThreshold,
      low_stock_categories: lowStockCategories,
      by_status: byStatus,
      by_station_type: byStationType,
      top_stations: topStations,
      faulty_stations: faultyStations,
      monthly_trend: [...monthlyTrend].reverse(),
    });
  } catch (err) {
    console.error("GET /api/reports/analytics error:", err);
    return NextResponse.json({ error: "Failed to load analytics" }, { status: 500 });
  }
}
