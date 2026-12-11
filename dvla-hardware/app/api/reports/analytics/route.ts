import { NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";

export const dynamic = "force-dynamic";

function extractSequenceNumber(name: string): number {
  const matches = name.match(/\d+/g);
  if (!matches || matches.length === 0) return -1;
  return parseInt(matches[matches.length - 1], 10);
}

function suggestNextMachineName(lastName: string | null): string | null {
  if (!lastName) return null;
  const match = lastName.match(/^(.*?)(\d+)([^0-9]*)$/);
  if (!match) return null;
  const [, prefix, numStr, suffix] = match;
  const nextNum = String(parseInt(numStr, 10) + 1).padStart(numStr.length, "0");
  return `${prefix}${nextNum}${suffix}`;
}

function escapeRegexWithWildcard(s: string): string {
  // Escape regex metacharacters except `*`, which becomes a dynamic segment wildcard
  return s
    .split("*")
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*?");
}

function buildDynamicPattern(prefix: string, suffix: string): RegExp {
  const trimmedPrefix = prefix.trim();
  const trimmedSuffix = (suffix || "").trim();
  const prefixPattern = escapeRegexWithWildcard(trimmedPrefix);
  const suffixPattern = escapeRegexWithWildcard(trimmedSuffix);
  // If prefix does not end with a separator (-, _, /), allow an optional separator before the digits
  const endsWithSep = /[-_/\s]$/.test(trimmedPrefix);
  const sepGroup = endsWithSep ? "()" : "([-_/]?)";
  return new RegExp(`^(${prefixPattern}${sepGroup})(\\d+)(${suffixPattern})$`, "i");
}

export async function GET() {
  try {
    const thresholdRow = await queryOne<{ setting_value: string }>(
      `SELECT setting_value FROM cms_settings WHERE setting_key = 'low_stock_threshold'`
    );
    const lowStockThreshold = Math.max(0, Number(thresholdRow?.setting_value ?? 5));

    const [
      byStatus,
      byStationType,
      topStations,
      faultyStations,
      monthlyTrend,
      storeBalances,
      namedDevices,
      allCategories,
      customKpiRules,
      purchaseIdRows,
    ] = await Promise.all([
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
      query<{
        id: number;
        category: string;
        machine_name: string;
        station_name: string;
        department: string | null;
        created_at: string;
      }>(`
        SELECT id, category, TRIM(machine_name) AS machine_name, station_name, department, created_at
        FROM hardware_items
        WHERE machine_name IS NOT NULL AND TRIM(machine_name) != ''
        ORDER BY id DESC
      `),
      query<{ name: string }>(`
        SELECT name FROM hardware_categories WHERE is_active = 1 ORDER BY name ASC
      `),
      query<{
        id: number;
        label: string;
        prefix: string;
        suffix: string;
        pad_length: number;
        category: string | null;
        station_name: string | null;
        department: string | null;
      }>(`
        SELECT id, label, prefix, COALESCE(suffix, '') AS suffix,
               COALESCE(pad_length, 0) AS pad_length, category, station_name, department
        FROM naming_kpis
        ORDER BY id ASC
      `),
      query<{ purchase_id: string }>(`
        SELECT purchase_id FROM hardware_items
        WHERE purchase_id IS NOT NULL AND TRIM(purchase_id) != ''
      `),
    ]);

    // Compute next sequential consistent Item ID (e.g. P907)
    let maxPurchaseNum = 0;
    for (const r of purchaseIdRows) {
      const m = String(r.purchase_id || "").trim().match(/^P(\d+)$/i);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxPurchaseNum) maxPurchaseNum = n;
      }
    }
    const nextItemId = `P${String(maxPurchaseNum + 1).padStart(3, "0")}`;

    const byCatMap = new Map<
      string,
      {
        category: string;
        last_machine_name: string | null;
        suggested_next_name: string | null;
        station_name: string | null;
        named_count: number;
        bestSeq: number;
        bestId: number;
      }
    >();

    for (const c of allCategories) {
      byCatMap.set(c.name, {
        category: c.name,
        last_machine_name: null,
        suggested_next_name: null,
        station_name: null,
        named_count: 0,
        bestSeq: -1,
        bestId: -1,
      });
    }

    for (const row of namedDevices) {
      const cat = row.category || "Other";
      let entry = byCatMap.get(cat);
      if (!entry) {
        entry = {
          category: cat,
          last_machine_name: null,
          suggested_next_name: null,
          station_name: null,
          named_count: 0,
          bestSeq: -1,
          bestId: -1,
        };
        byCatMap.set(cat, entry);
      }
      entry.named_count++;
      const seq = extractSequenceNumber(row.machine_name);
      const isBetter =
        entry.last_machine_name === null ||
        seq > entry.bestSeq ||
        (seq === entry.bestSeq && row.id > entry.bestId);
      if (isBetter) {
        entry.last_machine_name = row.machine_name;
        entry.suggested_next_name = suggestNextMachineName(row.machine_name);
        entry.station_name = row.station_name;
        entry.bestSeq = seq;
        entry.bestId = row.id;
      }
    }

    const lastMachineNames = Array.from(byCatMap.values())
      .sort((a, b) => {
        if (a.named_count > 0 && b.named_count === 0) return -1;
        if (a.named_count === 0 && b.named_count > 0) return 1;
        return a.category.localeCompare(b.category);
      })
      .map(({ bestSeq: _s, bestId: _i, ...rest }) => rest);

    const customNamingKpis = customKpiRules.map((rule) => {
      const pattern = buildDynamicPattern(rule.prefix, rule.suffix || "");
      let lastMachineName: string | null = null;
      let lastStationName: string | null = null;
      let matchedPrefixUsed: string | null = null;
      let matchedSuffixUsed: string | null = null;
      let namedCount = 0;
      let bestSeq = -1;
      let bestId = -1;
      let bestNumLen = Math.max(0, Number(rule.pad_length || 0));

      for (const row of namedDevices) {
        if (rule.category && row.category.toLowerCase() !== rule.category.toLowerCase()) continue;
        if (rule.station_name && row.station_name.toLowerCase() !== rule.station_name.toLowerCase()) continue;
        if (rule.department && (row.department || "").toLowerCase() !== rule.department.toLowerCase()) continue;

        const m = row.machine_name.match(pattern);
        if (!m) continue;

        namedCount++;
        const actualPrefix = m[1];
        const numStr = m[3];
        const actualSuffix = m[4] || "";
        const seq = parseInt(numStr, 10);
        const isBetter =
          lastMachineName === null ||
          seq > bestSeq ||
          (seq === bestSeq && row.id > bestId);

        if (isBetter) {
          lastMachineName = row.machine_name;
          lastStationName = row.station_name;
          matchedPrefixUsed = actualPrefix;
          matchedSuffixUsed = actualSuffix;
          bestSeq = seq;
          bestId = row.id;
          bestNumLen = Math.max(numStr.length, Number(rule.pad_length || 0));
        }
      }

      const nextSeq = bestSeq >= 0 ? bestSeq + 1 : 1;
      const nextNumStr =
        bestNumLen > 0 ? String(nextSeq).padStart(bestNumLen, "0") : String(nextSeq);
      const outPrefix = matchedPrefixUsed ?? rule.prefix.replace(/\*/g, "");
      const outSuffix = matchedSuffixUsed ?? (rule.suffix || "").replace(/\*/g, "");
      const suggestedNextName = `${outPrefix}${nextNumStr}${outSuffix}`;

      return {
        id: rule.id,
        label: rule.label,
        prefix: rule.prefix,
        suffix: rule.suffix || "",
        pad_length: Number(rule.pad_length || 0),
        category: rule.category,
        station_name: rule.station_name || lastStationName,
        department: rule.department,
        last_machine_name: lastMachineName,
        suggested_next_name: suggestedNextName,
        named_count: namedCount,
      };
    });

    const lowStockCategories = storeBalances.filter(
      (b) => Number(b.available_units || 0) <= lowStockThreshold
    );

    return NextResponse.json({
      next_item_id: nextItemId,
      low_stock_threshold: lowStockThreshold,
      low_stock_categories: lowStockCategories,
      by_status: byStatus,
      by_station_type: byStationType,
      top_stations: topStations,
      faulty_stations: faultyStations,
      monthly_trend: [...monthlyTrend].reverse(),
      last_machine_names: lastMachineNames,
      custom_naming_kpis: customNamingKpis,
    });
  } catch (err) {
    console.error("GET /api/reports/analytics error:", err);
    return NextResponse.json({ error: "Failed to load analytics" }, { status: 500 });
  }
}
