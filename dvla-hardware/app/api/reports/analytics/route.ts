import { NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";

export const dynamic = "force-dynamic";

interface ParsedMachineSeq {
  prefix: string;
  numStr: string;
  seq: number;
  suffix: string;
  seriesKey: string;
}

function normalizePrefixKey(prefix: string): string {
  return prefix.toLowerCase().replace(/[\s\-_/]+/g, "");
}

function parseMachineSequence(name: string): ParsedMachineSeq | null {
  const trimmed = name.trim();
  if (!trimmed) return null;

  // Prefer digits immediately before `_DVLA` (or ` DVLA`, `-DVLA`), ignoring year suffixes like UPS-04_DVLA-25
  const dvlaMatch = trimmed.match(/^(.*?)(\d+)([\s_-]+dvla.*)$/i);
  if (dvlaMatch) {
    const [, prefix, numStr, suffix] = dvlaMatch;
    const seq = parseInt(numStr, 10);
    const seriesKey = `${normalizePrefixKey(prefix)}||_dvla`;
    return { prefix, numStr, seq, suffix, seriesKey };
  }

  const genericMatch = trimmed.match(/^(.*?)(\d+)([^0-9]*)$/);
  if (!genericMatch) return null;
  const [, prefix, numStr, suffix] = genericMatch;
  const seq = parseInt(numStr, 10);
  const seriesKey = `${normalizePrefixKey(prefix)}||${suffix.trim().toLowerCase()}`;
  return { prefix, numStr, seq, suffix, seriesKey };
}

function formatSeqName(prefix: string, seq: number, padLen: number, suffix: string): string {
  const numStr = padLen > 0 ? String(seq).padStart(padLen, "0") : String(seq);
  return `${prefix}${numStr}${suffix}`;
}

function computeMissedNames(
  seqs: Set<number>,
  prefix: string,
  padLen: number,
  suffix: string,
  startFromOne: boolean
): { missed_count: number; missed_names: string[] } {
  if (seqs.size === 0) return { missed_count: 0, missed_names: [] };
  let minSeq = Infinity;
  let maxSeq = -Infinity;
  for (const n of seqs) {
    if (n < minSeq) minSeq = n;
    if (n > maxSeq) maxSeq = n;
  }
  const rangeStart = startFromOne || minSeq <= 5 ? 1 : minSeq;
  if (maxSeq < rangeStart) return { missed_count: 0, missed_names: [] };

  // Safety guard against absurd outlier numbers (e.g. accidental 6-digit serial entered as machine name)
  if (maxSeq - rangeStart > 5000) {
    return { missed_count: 0, missed_names: [] };
  }

  let missedCount = 0;
  const missedNames: string[] = [];
  for (let n = rangeStart; n <= maxSeq; n++) {
    if (!seqs.has(n)) {
      missedCount++;
      if (missedNames.length < 100) {
        missedNames.push(formatSeqName(prefix, n, padLen, suffix));
      }
    }
  }
  return { missed_count: missedCount, missed_names: missedNames };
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
  // Allow flexible separator matching (-, _, /, space, or omitted) right before the digits
  const basePrefix = trimmedPrefix.replace(/[-_/\s]+$/, "");
  const prefixPattern = escapeRegexWithWildcard(basePrefix);
  const suffixPattern = escapeRegexWithWildcard(trimmedSuffix);
  return new RegExp(`^(${prefixPattern}([-_/\\s]?))(\\d+)(${suffixPattern})$`, "i");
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

    interface SeriesBucket {
      seriesKey: string;
      count: number;
      seqs: Set<number>;
      bestSeq: number;
      bestId: number;
      lastMachineName: string;
      stationName: string;
      canonicalPrefix: string;
      canonicalSuffix: string;
      padLen: number;
      isDvlaSeries: boolean;
    }

    const byCatBuckets = new Map<
      string,
      {
        category: string;
        named_count: number;
        series: Map<string, SeriesBucket>;
        fallbackLast: string | null;
        fallbackStation: string | null;
      }
    >();

    for (const c of allCategories) {
      byCatBuckets.set(c.name, {
        category: c.name,
        named_count: 0,
        series: new Map(),
        fallbackLast: null,
        fallbackStation: null,
      });
    }

    for (const row of namedDevices) {
      const cat = row.category || "Other";
      let catEntry = byCatBuckets.get(cat);
      if (!catEntry) {
        catEntry = {
          category: cat,
          named_count: 0,
          series: new Map(),
          fallbackLast: null,
          fallbackStation: null,
        };
        byCatBuckets.set(cat, catEntry);
      }
      catEntry.named_count++;
      if (!catEntry.fallbackLast) {
        catEntry.fallbackLast = row.machine_name;
        catEntry.fallbackStation = row.station_name;
      }

      const parsed = parseMachineSequence(row.machine_name);
      if (!parsed) continue;

      let bucket = catEntry.series.get(parsed.seriesKey);
      const isDvla = parsed.seriesKey.endsWith("||_dvla");
      // Prefer clean `_DVLA` suffix over year-tagged `_DVLA-25` when formatting suggestions
      const cleanSuffix = isDvla && /^_dvla$/i.test(parsed.suffix) ? parsed.suffix : parsed.suffix;

      if (!bucket) {
        bucket = {
          seriesKey: parsed.seriesKey,
          count: 0,
          seqs: new Set(),
          bestSeq: -1,
          bestId: -1,
          lastMachineName: row.machine_name,
          stationName: row.station_name,
          canonicalPrefix: parsed.prefix,
          canonicalSuffix: cleanSuffix,
          padLen: parsed.numStr.length >= 2 && parsed.numStr.startsWith("0") ? parsed.numStr.length : 0,
          isDvlaSeries: isDvla,
        };
        catEntry.series.set(parsed.seriesKey, bucket);
      }

      bucket.count++;
      bucket.seqs.add(parsed.seq);
      if (parsed.numStr.length >= 2 && parsed.numStr.startsWith("0") && parsed.numStr.length > bucket.padLen) {
        bucket.padLen = parsed.numStr.length;
      }

      const isBetter =
        parsed.seq > bucket.bestSeq ||
        (parsed.seq === bucket.bestSeq && row.id > bucket.bestId);

      if (isBetter) {
        bucket.bestSeq = parsed.seq;
        bucket.bestId = row.id;
        bucket.lastMachineName = row.machine_name;
        bucket.stationName = row.station_name;
        bucket.canonicalPrefix = parsed.prefix;
        bucket.canonicalSuffix = isDvla ? (parsed.suffix.match(/^_dvla/i)?.[0] || "_DVLA") : parsed.suffix;
      }
    }

    // Also build a global series index across ALL categories so machines accidentally filed
    // under another category (e.g. LAPTOP-247_DVLA or PRT-18_DVLA under Desktop / AIO) are STILL captured!
    const globalSeriesMap = new Map<string, SeriesBucket>();
    for (const row of namedDevices) {
      const parsed = parseMachineSequence(row.machine_name);
      if (!parsed) continue;
      const isDvla = parsed.seriesKey.endsWith("||_dvla");
      let gBucket = globalSeriesMap.get(parsed.seriesKey);
      if (!gBucket) {
        gBucket = {
          seriesKey: parsed.seriesKey,
          count: 0,
          seqs: new Set(),
          bestSeq: -1,
          bestId: -1,
          lastMachineName: row.machine_name,
          stationName: row.station_name,
          canonicalPrefix: parsed.prefix,
          canonicalSuffix: isDvla ? "_DVLA" : parsed.suffix,
          padLen: parsed.numStr.length >= 2 && parsed.numStr.startsWith("0") ? parsed.numStr.length : 0,
          isDvlaSeries: isDvla,
        };
        globalSeriesMap.set(parsed.seriesKey, gBucket);
      }
      gBucket.count++;
      gBucket.seqs.add(parsed.seq);
      if (parsed.numStr.length >= 2 && parsed.numStr.startsWith("0") && parsed.numStr.length > gBucket.padLen) {
        gBucket.padLen = parsed.numStr.length;
      }
      const isBetter =
        parsed.seq > gBucket.bestSeq ||
        (parsed.seq === gBucket.bestSeq && row.id > gBucket.bestId);
      if (isBetter) {
        gBucket.bestSeq = parsed.seq;
        gBucket.bestId = row.id;
        gBucket.lastMachineName = row.machine_name;
        gBucket.stationName = row.station_name;
        gBucket.canonicalPrefix = parsed.prefix;
        gBucket.canonicalSuffix = isDvla ? (parsed.suffix.match(/^[\s_-]+dvla/i)?.[0]?.replace(/^[\s-]+/, "_") || "_DVLA") : parsed.suffix;
      }
    }

    const lastMachineNames = Array.from(byCatBuckets.values())
      .map((catEntry) => {
        // Pick the dominant series in this category (prefer DVLA standard series when it has >= 2 items, otherwise largest bucket)
        const buckets = Array.from(catEntry.series.values());
        buckets.sort((a, b) => {
          const aScore = a.count + (a.isDvlaSeries && a.count >= 2 ? 1000 : 0);
          const bScore = b.count + (b.isDvlaSeries && b.count >= 2 ? 1000 : 0);
          if (bScore !== aScore) return bScore - aScore;
          return b.bestSeq - a.bestSeq;
        });

        const localDominant = buckets[0];
        if (!localDominant) {
          return {
            category: catEntry.category,
            last_machine_name: catEntry.fallbackLast,
            suggested_next_name: null,
            station_name: catEntry.fallbackStation,
            named_count: catEntry.named_count,
            missed_count: 0,
            missed_names: [] as string[],
          };
        }

        // Merge with the global bucket for this dominant series so cross-category items are never missed!
        const dominant = globalSeriesMap.get(localDominant.seriesKey) || localDominant;

        const nextName = formatSeqName(
          dominant.canonicalPrefix,
          dominant.bestSeq + 1,
          dominant.padLen,
          dominant.canonicalSuffix
        );
        const { missed_count, missed_names } = computeMissedNames(
          dominant.seqs,
          dominant.canonicalPrefix,
          dominant.padLen,
          dominant.canonicalSuffix,
          false
        );

        return {
          category: catEntry.category,
          last_machine_name: dominant.lastMachineName,
          suggested_next_name: nextName,
          station_name: dominant.stationName,
          named_count: Math.max(catEntry.named_count, dominant.count),
          missed_count,
          missed_names,
        };
      })
      .sort((a, b) => {
        if (a.named_count > 0 && b.named_count === 0) return -1;
        if (a.named_count === 0 && b.named_count > 0) return 1;
        return a.category.localeCompare(b.category);
      });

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
      const matchedSeqs = new Set<number>();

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
        matchedSeqs.add(seq);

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
          bestNumLen = Math.max(
            numStr.length >= 2 && numStr.startsWith("0") ? numStr.length : 0,
            Number(rule.pad_length || 0)
          );
        }
      }

      const nextSeq = bestSeq >= 0 ? bestSeq + 1 : 1;
      const outPrefix = matchedPrefixUsed ?? rule.prefix.replace(/\*/g, "");
      const outSuffix = matchedSuffixUsed ?? (rule.suffix || "").replace(/\*/g, "");
      const suggestedNextName = formatSeqName(outPrefix, nextSeq, bestNumLen, outSuffix);

      const { missed_count, missed_names } = computeMissedNames(
        matchedSeqs,
        outPrefix,
        bestNumLen,
        outSuffix,
        true
      );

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
        missed_count,
        missed_names,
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
