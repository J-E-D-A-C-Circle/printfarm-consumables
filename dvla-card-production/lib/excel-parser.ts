import * as XLSX from "xlsx";
import {
  excelSerialToIsoDate,
  extractLatestDateFromRange,
  normalizeOfficerName,
  normalizeServiceType,
  normalizeStationName,
  parseCardCount,
} from "./constants";

export interface ParsedProductionRecord {
  station_name: string;
  raw_station: string;
  service_type: string;
  date_range: string;
  cards_exported: number;
  prepared_records: number;
  confirmed_prints: number;
  non_conforming_cards: number;
  production_officer: string;
  comment: string;
  extra_comments: string;
  pickup_name: string;
  pickup_number: string;
  pickup_date: string | null;
  date_brought: string | null;
  recorded_by: string;
  source_sheet: string;
}

function cleanText(raw: unknown): string {
  return String(raw ?? "").replace(/\s+/g, " ").trim();
}

function isDateHeaderRow(row: unknown[]): string | null {
  const nonEmpty = row.map((c) => cleanText(c)).filter(Boolean);
  if (nonEmpty.length === 0 || nonEmpty.length > 2) return null;
  for (const cell of row) {
    if (cell === "" || cell === null || cell === undefined) continue;
    const iso = excelSerialToIsoDate(cell);
    if (iso) return iso;
  }
  return null;
}

function isHeaderRow(row: unknown[]): boolean {
  const joined = row.slice(0, 16).map((c) => cleanText(c).toLowerCase()).join("|");
  return joined.includes("station") && (joined.includes("service type") || joined.includes("confirmed prints") || joined.includes("prepared records"));
}

function isStationBannerRow(row: unknown[]): string | null {
  const nonEmptyIndices: number[] = [];
  for (let i = 0; i < Math.min(row.length, 16); i++) {
    if (cleanText(row[i])) nonEmptyIndices.push(i);
  }
  if (nonEmptyIndices.length !== 1) return null;
  const text = cleanText(row[nonEmptyIndices[0]]);
  if (!text) return null;
  const lower = text.toLowerCase();
  if (
    lower.includes("production records") ||
    lower === "pick up" ||
    lower === "pickup" ||
    lower.startsWith("total") ||
    /^\d+$/.test(text)
  ) {
    return null;
  }
  if (excelSerialToIsoDate(row[nonEmptyIndices[0]])) return null;
  return normalizeStationName(text);
}

export function parseProductionWorkbook(buffer: Buffer | ArrayBuffer): {
  records: ParsedProductionRecord[];
  sheetSummary: { sheet: string; count: number }[];
} {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const records: ParsedProductionRecord[] = [];
  const sheetSummary: { sheet: string; count: number }[] = [];

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "" });
    let sheetCount = 0;

    let currentBlockDate: string | null = null;
    let currentBannerStation: string | null = null;

    // Default column mapping for both DATES & STATIONS sheets:
    // col 1 = Station, col 2 = Service Type, col 3 = Date Range, col 4 = Cards Exported,
    // col 5 = Prepared Records, col 6 = Confirmed Prints, col 7 = Non conforming Cards,
    // col 8 = Production Officer, col 9 = Comment, col 10 = Extra Comments,
    // col 11 = Name, col 12 = Number, col 13 = Date, col 14 = Date Cards Were Brought, col 15 = RECORDED BY
    let colMap = {
      station: 1,
      serviceType: 2,
      dateRange: 3,
      cardsExported: 4,
      preparedRecords: 5,
      confirmedPrints: 6,
      nonConforming: 7,
      officer: 8,
      comment: 9,
      extraComments: 10,
      pickupName: 11,
      pickupNumber: 12,
      pickupDate: 13,
      dateBrought: 14,
      recordedBy: 15,
    };

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r] || [];

      if (isHeaderRow(row)) {
        // Dynamically refine column indices from header row
        for (let c = 0; c < Math.min(row.length, 20); c++) {
          const h = cleanText(row[c]).toLowerCase();
          if (h === "station") colMap.station = c;
          else if (h.includes("service type")) colMap.serviceType = c;
          else if (h.includes("date range")) colMap.dateRange = c;
          else if (h.includes("cards exported")) colMap.cardsExported = c;
          else if (h.includes("prepared")) colMap.preparedRecords = c;
          else if (h.includes("confirmed")) colMap.confirmedPrints = c;
          else if (h.includes("non conforming") || h.includes("non-conforming")) colMap.nonConforming = c;
          else if (h.includes("production officer") || h === "officer") colMap.officer = c;
          else if (h === "comment" || h === "comments") colMap.comment = c;
          else if (h.includes("extra comment")) colMap.extraComments = c;
          else if (h === "name" || h.includes("pick up name") || h.includes("pickup name")) colMap.pickupName = c;
          else if (h === "number" || h.includes("phone") || h.includes("pick up number")) colMap.pickupNumber = c;
          else if (h === "date" || h.includes("pick up date") || h.includes("pickup date")) colMap.pickupDate = c;
          else if (h.includes("date cards were brought") || h.includes("date brought")) colMap.dateBrought = c;
          else if (h.includes("recorded by")) colMap.recordedBy = c;
        }
        continue;
      }

      const dateHeader = isDateHeaderRow(row);
      if (dateHeader) {
        currentBlockDate = dateHeader;
        continue;
      }

      const stationBanner = isStationBannerRow(row);
      if (stationBanner) {
        currentBannerStation = stationBanner;
        continue;
      }

      const rawStation = cleanText(row[colMap.station]);
      const serviceRaw = cleanText(row[colMap.serviceType]);
      const dateRange = cleanText(row[colMap.dateRange]);
      const cardsExported = parseCardCount(row[colMap.cardsExported]);
      const preparedRecords = parseCardCount(row[colMap.preparedRecords]);
      const confirmedPrints = parseCardCount(row[colMap.confirmedPrints]);
      const nonConforming = parseCardCount(row[colMap.nonConforming]);
      const officer = cleanText(row[colMap.officer]);

      // Skip blank / summary / subtotal rows
      const stationLower = rawStation.toLowerCase();
      if (
        !rawStation ||
        stationLower === "station" ||
        stationLower === "total" ||
        stationLower.startsWith("total ") ||
        stationLower === "name" ||
        stationLower === "pick up"
      ) {
        continue;
      }

      // Must have at least one meaningful production field (numbers, officer, or date range)
      if (
        cardsExported === 0 &&
        preparedRecords === 0 &&
        confirmedPrints === 0 &&
        nonConforming === 0 &&
        !officer &&
        !dateRange
      ) {
        continue;
      }

      const stationName = normalizeStationName(rawStation) || currentBannerStation || rawStation;
      const pickupName = cleanText(row[colMap.pickupName]);
      const pickupNumber = cleanText(row[colMap.pickupNumber]);
      const pickupDate = excelSerialToIsoDate(row[colMap.pickupDate]);
      const explicitDateBrought = excelSerialToIsoDate(row[colMap.dateBrought]);
      const dateBrought =
        explicitDateBrought ||
        currentBlockDate ||
        extractLatestDateFromRange(dateRange) ||
        pickupDate ||
        null;

      records.push({
        station_name: stationName,
        raw_station: rawStation,
        service_type: normalizeServiceType(serviceRaw),
        date_range: dateRange,
        cards_exported: cardsExported,
        prepared_records: preparedRecords,
        confirmed_prints: confirmedPrints,
        non_conforming_cards: nonConforming,
        production_officer: normalizeOfficerName(officer),
        comment: cleanText(row[colMap.comment]),
        extra_comments: cleanText(row[colMap.extraComments]),
        pickup_name: pickupName,
        pickup_number: pickupNumber,
        pickup_date: pickupDate,
        date_brought: dateBrought,
        recorded_by: cleanText(row[colMap.recordedBy]),
        source_sheet: sheetName,
      });
      sheetCount++;
    }

    sheetSummary.push({ sheet: sheetName, count: sheetCount });
  }

  return { records, sheetSummary };
}

/**
 * Deduplicate records across sheets (preferring records with more populated fields, e.g. pickup/recorded_by)
 */
export function deduplicateRecords(records: ParsedProductionRecord[]): ParsedProductionRecord[] {
  const map = new Map<string, ParsedProductionRecord>();

  const score = (r: ParsedProductionRecord) =>
    (r.pickup_name ? 2 : 0) +
    (r.pickup_date ? 2 : 0) +
    (r.date_brought ? 2 : 0) +
    (r.recorded_by ? 2 : 0) +
    (r.extra_comments ? 1 : 0) +
    (r.comment ? 1 : 0);

  for (const rec of records) {
    const key = [
      rec.station_name.toLowerCase(),
      rec.service_type.toLowerCase(),
      rec.date_range.toLowerCase(),
      rec.cards_exported,
      rec.prepared_records,
      rec.confirmed_prints,
      rec.non_conforming_cards,
      rec.production_officer.toLowerCase(),
    ].join("|");

    const existing = map.get(key);
    if (!existing) {
      map.set(key, rec);
    } else if (score(rec) > score(existing)) {
      map.set(key, {
        ...existing,
        ...rec,
        date_brought: rec.date_brought || existing.date_brought,
        pickup_name: rec.pickup_name || existing.pickup_name,
        pickup_number: rec.pickup_number || existing.pickup_number,
        pickup_date: rec.pickup_date || existing.pickup_date,
        recorded_by: rec.recorded_by || existing.recorded_by,
        extra_comments: rec.extra_comments || existing.extra_comments,
        comment: rec.comment || existing.comment,
      });
    } else {
      // Merge any missing fields from rec into existing
      map.set(key, {
        ...existing,
        date_brought: existing.date_brought || rec.date_brought,
        pickup_name: existing.pickup_name || rec.pickup_name,
        pickup_number: existing.pickup_number || rec.pickup_number,
        pickup_date: existing.pickup_date || rec.pickup_date,
        recorded_by: existing.recorded_by || rec.recorded_by,
        extra_comments: existing.extra_comments || rec.extra_comments,
        comment: existing.comment || rec.comment,
      });
    }
  }

  return Array.from(map.values());
}

/**
 * Builds an Excel workbook arranging records in the exact Station-grouped layout
 * (just like the "Production Records(STATIONS)" sheet) plus an "All Records (Unified)" sheet
 * and a "Station Summary" sheet.
 */
export function buildArrangedProductionWorkbook(records: ParsedProductionRecord[]): Buffer {
  const wb = XLSX.utils.book_new();

  // Sort records newest first by date_brought
  const sortedAll = [...records].sort((a, b) =>
    (b.date_brought || "").localeCompare(a.date_brought || "")
  );

  // Sheet 1: Arranged by Station (exact Station-sheet layout!)
  const byStation = new Map<string, ParsedProductionRecord[]>();
  for (const r of sortedAll) {
    const list = byStation.get(r.station_name) || [];
    list.push(r);
    byStation.set(r.station_name, list);
  }

  const stationSheetRows: unknown[][] = [];
  const stationNames = Array.from(byStation.keys()).sort((a, b) => a.localeCompare(b));

  for (const st of stationNames) {
    const list = byStation.get(st)!;
    // Station banner row (same style as Production Records(STATIONS))
    stationSheetRows.push(["", "", "", "", st.toUpperCase()]);
    stationSheetRows.push([
      "No.",
      "Station",
      "Service Type",
      "Date Range",
      "Cards Exported",
      "Prepared Records",
      "Confirmed Prints",
      "Non conforming Cards",
      "Production Officer",
      "Comment",
      "Extra Comments",
      "Pick Up Name",
      "Pick Up Number",
      "Pick Up Date",
      "Date Cards Were Brought",
      "RECORDED BY",
    ]);

    let sumExp = 0;
    let sumPrep = 0;
    let sumConf = 0;
    let sumNc = 0;

    list.forEach((r, idx) => {
      sumExp += r.cards_exported;
      sumPrep += r.prepared_records;
      sumConf += r.confirmed_prints;
      sumNc += r.non_conforming_cards;
      stationSheetRows.push([
        idx + 1,
        r.station_name,
        r.service_type,
        r.date_range,
        r.cards_exported,
        r.prepared_records,
        r.confirmed_prints,
        r.non_conforming_cards,
        r.production_officer,
        r.comment,
        r.extra_comments,
        r.pickup_name,
        r.pickup_number,
        r.pickup_date || "",
        r.date_brought || "",
        r.recorded_by,
      ]);
    });

    stationSheetRows.push([
      "",
      `${st} SUBTOTAL (${list.length} batches)`,
      "",
      "",
      sumExp,
      sumPrep,
      sumConf,
      sumNc,
    ]);
    stationSheetRows.push([]);
  }

  const wsStations = XLSX.utils.aoa_to_sheet(stationSheetRows);
  wsStations["!cols"] = [
    { wch: 6 },
    { wch: 20 },
    { wch: 15 },
    { wch: 24 },
    { wch: 14 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 22 },
    { wch: 24 },
    { wch: 20 },
    { wch: 20 },
    { wch: 15 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsStations, "Arranged By Station");

  // Sheet 2: Station Summary
  const summaryRows: unknown[][] = [
    [
      "Station",
      "Batches",
      "Cards Exported",
      "Prepared Records",
      "Confirmed Prints",
      "Non-Conforming",
      "Yield %",
      "Picked Up",
      "Pending Pickup",
    ],
  ];

  for (const st of stationNames) {
    const list = byStation.get(st)!;
    const exp = list.reduce((s, r) => s + r.cards_exported, 0);
    const prep = list.reduce((s, r) => s + r.prepared_records, 0);
    const conf = list.reduce((s, r) => s + r.confirmed_prints, 0);
    const nc = list.reduce((s, r) => s + r.non_conforming_cards, 0);
    const picked = list.filter((r) => r.pickup_name || r.pickup_date).length;
    const yieldPct = prep > 0 ? Number(((conf / prep) * 100).toFixed(1)) : 0;
    summaryRows.push([st, list.length, exp, prep, conf, nc, `${yieldPct}%`, picked, list.length - picked]);
  }

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, "Station Summary");

  // Sheet 3: All Records (Newest First)
  const allRows: unknown[][] = [
    [
      "No.",
      "Date Brought",
      "Station",
      "Service Type",
      "Date Range",
      "Cards Exported",
      "Prepared Records",
      "Confirmed Prints",
      "Non-Conforming Cards",
      "Production Officer",
      "Comment",
      "Extra Comments",
      "Pick Up Name",
      "Pick Up Number",
      "Pick Up Date",
      "Recorded By",
    ],
    ...sortedAll.map((r, i) => [
      i + 1,
      r.date_brought || "",
      r.station_name,
      r.service_type,
      r.date_range,
      r.cards_exported,
      r.prepared_records,
      r.confirmed_prints,
      r.non_conforming_cards,
      r.production_officer,
      r.comment,
      r.extra_comments,
      r.pickup_name,
      r.pickup_number,
      r.pickup_date || "",
      r.recorded_by,
    ]),
  ];
  const wsAll = XLSX.utils.aoa_to_sheet(allRows);
  XLSX.utils.book_append_sheet(wb, wsAll, "All Records");

  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
