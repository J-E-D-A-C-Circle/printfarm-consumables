import { NextRequest, NextResponse } from "next/server";
import { execute, query } from "@/lib/db";
import { getSessionFromRequest, hasMinRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { deduplicateRecords, parseProductionWorkbook } from "@/lib/excel-parser";

function makeBatchSignature(r: {
  station_name: string;
  service_type: string;
  date_range: string;
  confirmed_prints: number;
  date_brought: string | null;
}): string {
  const st = (r.station_name || "").trim().toLowerCase();
  const sv = (r.service_type || "").trim().toLowerCase();
  const dr = (r.date_range || "").trim().toLowerCase();
  if (dr) {
    return `dr|${st}|${sv}|${dr}|${Number(r.confirmed_prints || 0)}`;
  }
  return `dt|${st}|${sv}|${(r.date_brought || "").trim()}|${Number(r.confirmed_prints || 0)}`;
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasMinRole(session, "Production Officer")) {
    return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
  }

  const formData = await req.formData();
  const file = formData.get("file");
  const skipDuplicates = String(formData.get("skipDuplicates") ?? "true") !== "false";

  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "Please upload an Excel (.xlsx/.xls) or CSV file" }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const { records, sheetSummary } = parseProductionWorkbook(buffer);
  const unified = deduplicateRecords(records);

  if (unified.length === 0) {
    return NextResponse.json(
      { error: "No valid production records found in the uploaded file." },
      { status: 400 }
    );
  }

  // Duplicate Batch Guard against existing DB records
  const existingKeys = new Set<string>();
  if (skipDuplicates) {
    const existingRows = await query<{
      station_name: string;
      service_type: string;
      date_range: string;
      confirmed_prints: number;
      date_brought: string | null;
    }>(`SELECT station_name, service_type, date_range, confirmed_prints, date_brought FROM production_records`);
    for (const row of existingRows) {
      existingKeys.add(makeBatchSignature(row));
    }
  }

  let inserted = 0;
  let skippedDuplicates = 0;
  const sampleSkipped: { station_name: string; service_type: string; date_range: string; confirmed_prints: number }[] = [];

  for (const r of unified) {
    const sig = makeBatchSignature(r);
    if (skipDuplicates && existingKeys.has(sig)) {
      skippedDuplicates++;
      if (sampleSkipped.length < 5) {
        sampleSkipped.push({
          station_name: r.station_name,
          service_type: r.service_type,
          date_range: r.date_range,
          confirmed_prints: r.confirmed_prints,
        });
      }
      continue;
    }

    await execute(
      `INSERT INTO production_records
        (station_name, service_type, date_range, cards_exported, prepared_records, confirmed_prints,
         non_conforming_cards, production_officer, comment, extra_comments,
         pickup_name, pickup_number, pickup_date, date_brought, recorded_by, source_sheet, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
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
        r.pickup_date,
        r.date_brought,
        r.recorded_by || session.name,
        r.source_sheet,
        session.id,
      ]
    );
    existingKeys.add(sig);
    inserted++;
  }

  await logAudit(
    session,
    "IMPORT_EXCEL",
    "production_record",
    null,
    `Imported ${inserted} new records (${skippedDuplicates} duplicates skipped) from ${file.name}`
  );

  return NextResponse.json({
    ok: true,
    imported: inserted,
    skippedDuplicates,
    sampleSkipped,
    rawCount: records.length,
    sheetSummary,
  });
}
