import { NextRequest, NextResponse } from "next/server";
import { query, execute, runTransaction } from "@/lib/db";
import { getSessionFromRequest, canManageHardware } from "@/lib/auth";
import { logAudit, getClientIp } from "@/lib/audit";
import type { ParsedHardwareRow } from "@/lib/hardware-excel-parser";

export const dynamic = "force-dynamic";

type SyncMode = "safe_sync" | "insert_new_only" | "overwrite_existing";

interface DbHardwareRow {
  id: number;
  purchase_id: string | null;
  station_id: number;
  station_name: string;
  department: string | null;
  category: string;
  item_name: string;
  specification: string | null;
  serial_number: string | null;
  machine_name: string | null;
  quantity_purchased: number;
  quantity_distributed: number;
  quantity_remaining: number;
  supplier_name: string | null;
  purchase_date: string | null;
  received_by: string | null;
  assigned_to: string | null;
  status: string;
  comments: string | null;
}

interface ConflictDetail {
  rowNumber: number;
  matchedBy: "serial_number" | "machine_name";
  existingId: number;
  serial_number: string | null;
  item_name: string;
  serverStation: string;
  excelStation: string;
  serverMachineName: string | null;
  excelMachineName: string | null;
  serverDepartment: string | null;
  excelDepartment: string | null;
  differences: string[];
}

interface EnrichDetail {
  rowNumber: number;
  existingId: number;
  item_name: string;
  station_name: string;
  serial_number: string | null;
  machine_name: string | null;
  fieldsToFill: string[];
}

interface InsertPreview {
  rowNumber: number;
  station_name: string;
  department: string | null;
  category: string;
  item_name: string;
  specification: string | null;
  serial_number: string | null;
  machine_name: string | null;
  quantity_purchased: number;
}

interface IntraDupDetail {
  rowNumber: number;
  duplicateOfRow: number;
  reason: string;
  item_name: string;
  station_name: string;
  serial_number: string | null;
  machine_name: string | null;
}

function norm(val: string | null | undefined): string {
  return String(val ?? "").replace(/\s+/g, " ").trim().toLowerCase();
}

function isBlank(val: string | null | undefined): boolean {
  return !val || !String(val).trim();
}

function bulkKey(r: {
  station_name: string;
  item_name: string;
  specification: string | null;
  purchase_id: string | null;
}): string {
  return [
    norm(r.station_name),
    norm(r.item_name),
    norm(r.specification),
    norm(r.purchase_id),
  ].join("||");
}

function sanitizeIncomingRow(raw: ParsedHardwareRow): ParsedHardwareRow {
  const validStatuses = new Set([
    "Active",
    "In Store",
    "Reserved",
    "Faulty",
    "Replaced",
    "Reassigned",
  ]);
  const validTypes = new Set([
    "Head Office",
    "Regional Office",
    "District Station",
    "Ultra Station",
  ]);
  return {
    rowNumber: Number(raw.rowNumber || 0),
    purchase_id: raw.purchase_id ? String(raw.purchase_id).trim().slice(0, 50) : null,
    station_name: String(raw.station_name || "Central Store").trim().slice(0, 150),
    station_type: validTypes.has(raw.station_type) ? raw.station_type : "District Station",
    department: raw.department ? String(raw.department).trim().slice(0, 150) : null,
    category: String(raw.category || "Desktop / AIO").trim().slice(0, 100),
    item_name: String(raw.item_name || "Hardware Unit").trim().slice(0, 200),
    specification: raw.specification ? String(raw.specification).trim().slice(0, 255) : null,
    serial_number: raw.serial_number ? String(raw.serial_number).trim().slice(0, 150) : null,
    machine_name: raw.machine_name ? String(raw.machine_name).trim().slice(0, 150) : null,
    quantity_purchased: Math.max(1, Number(raw.quantity_purchased || 1)),
    quantity_distributed: Math.max(0, Number(raw.quantity_distributed || 0)),
    quantity_remaining: Math.max(0, Number(raw.quantity_remaining || 0)),
    unit: String(raw.unit || "pcs").trim().slice(0, 30),
    supplier_name: raw.supplier_name ? String(raw.supplier_name).trim().slice(0, 200) : null,
    purchase_date: raw.purchase_date ? String(raw.purchase_date).trim().slice(0, 30) : null,
    received_by: raw.received_by ? String(raw.received_by).trim().slice(0, 200) : null,
    assigned_to: raw.assigned_to ? String(raw.assigned_to).trim().slice(0, 200) : null,
    status: validStatuses.has(raw.status) ? raw.status : "Active",
    comments: raw.comments ? String(raw.comments).trim() : null,
  };
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canManageHardware(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const mode: SyncMode =
      body.mode === "insert_new_only" || body.mode === "overwrite_existing"
        ? body.mode
        : "safe_sync";
    const dryRun = Boolean(body.dryRun);
    const rawRows: ParsedHardwareRow[] = Array.isArray(body.rows) ? body.rows : [];

    if (rawRows.length === 0) {
      return NextResponse.json({ error: "No rows provided for sync." }, { status: 400 });
    }
    if (rawRows.length > 5000) {
      return NextResponse.json(
        { error: "Maximum 5,000 rows per sync upload." },
        { status: 400 }
      );
    }

    const incomingRows = rawRows.map(sanitizeIncomingRow);

    // Load existing hardware, stations, categories, departments
    const [existingItems, existingStations, existingCategories, existingDepartments] =
      await Promise.all([
        query<DbHardwareRow>(
          `SELECT id, purchase_id, station_id, station_name, department, category,
                  item_name, specification, serial_number, machine_name,
                  quantity_purchased, quantity_distributed, quantity_remaining,
                  supplier_name, purchase_date, received_by, assigned_to, status, comments
           FROM hardware_items`
        ),
        query<{ id: number; name: string }>("SELECT id, name FROM stations"),
        query<{ name: string }>("SELECT name FROM hardware_categories"),
        query<{ name: string }>("SELECT name FROM departments"),
      ]);

    const stationMap = new Map<string, { id: number; name: string }>();
    for (const s of existingStations) {
      stationMap.set(norm(s.name), s);
    }
    const categorySet = new Set(existingCategories.map((c) => norm(c.name)));
    const departmentSet = new Set(existingDepartments.map((d) => norm(d.name)));

    // Index existing DB items for fast deduplication
    const bySerial = new Map<string, DbHardwareRow>();
    const byMachine = new Map<string, DbHardwareRow[]>();
    const byBulk = new Map<string, DbHardwareRow>();

    for (const item of existingItems) {
      const sKey = norm(item.serial_number);
      if (sKey && sKey.length >= 4 && !bySerial.has(sKey)) {
        bySerial.set(sKey, item);
      }
      const mKey = norm(item.machine_name);
      if (mKey) {
        const list = byMachine.get(mKey) || [];
        list.push(item);
        byMachine.set(mKey, list);
      }
      if (!sKey && !mKey) {
        const bKey = bulkKey(item);
        if (!byBulk.has(bKey)) byBulk.set(bKey, item);
      }
    }

    // Track intra-file duplicates
    const seenSerialInFile = new Map<string, number>();
    const seenMachineInFile = new Map<string, { rowNumber: number; serial: string | null }>();
    const seenBulkInFile = new Map<string, number>();

    const toInsert: ParsedHardwareRow[] = [];
    const toEnrich: { row: ParsedHardwareRow; existing: DbHardwareRow; updates: Record<string, string | null> }[] = [];
    const toOverwrite: { row: ParsedHardwareRow; existing: DbHardwareRow; changedFields: string[] }[] = [];
    const conflicts: ConflictDetail[] = [];
    const intraFileDuplicates: IntraDupDetail[] = [];
    const newStationsMap = new Map<string, ParsedHardwareRow["station_type"]>();
    let unchangedCount = 0;

    for (const row of incomingRows) {
      // Track stations that will need to be created
      if (!stationMap.has(norm(row.station_name)) && !newStationsMap.has(norm(row.station_name))) {
        newStationsMap.set(norm(row.station_name), row.station_type);
      }

      const sKey = norm(row.serial_number);
      const mKey = norm(row.machine_name);

      // 1. Check intra-file duplicates
      if (sKey && sKey.length >= 4) {
        if (seenSerialInFile.has(sKey)) {
          intraFileDuplicates.push({
            rowNumber: row.rowNumber,
            duplicateOfRow: seenSerialInFile.get(sKey)!,
            reason: `Duplicate serial ${row.serial_number} in file`,
            item_name: row.item_name,
            station_name: row.station_name,
            serial_number: row.serial_number,
            machine_name: row.machine_name,
          });
          continue;
        }
        seenSerialInFile.set(sKey, row.rowNumber);
      } else if (mKey) {
        const prev = seenMachineInFile.get(mKey);
        if (prev && (!prev.serial || !sKey || norm(prev.serial) === sKey)) {
          intraFileDuplicates.push({
            rowNumber: row.rowNumber,
            duplicateOfRow: prev.rowNumber,
            reason: `Duplicate machine name ${row.machine_name} in file`,
            item_name: row.item_name,
            station_name: row.station_name,
            serial_number: row.serial_number,
            machine_name: row.machine_name,
          });
          continue;
        }
        seenMachineInFile.set(mKey, { rowNumber: row.rowNumber, serial: row.serial_number });
      } else {
        const bKey = bulkKey(row);
        if (seenBulkInFile.has(bKey)) {
          intraFileDuplicates.push({
            rowNumber: row.rowNumber,
            duplicateOfRow: seenBulkInFile.get(bKey)!,
            reason: `Duplicate non-serialized item in file`,
            item_name: row.item_name,
            station_name: row.station_name,
            serial_number: null,
            machine_name: null,
          });
          continue;
        }
        seenBulkInFile.set(bKey, row.rowNumber);
      }

      // 2. Match against existing DB records
      let matched: DbHardwareRow | undefined;
      let matchedBy: "serial_number" | "machine_name" | "composite" | null = null;

      if (sKey && sKey.length >= 4 && bySerial.has(sKey)) {
        matched = bySerial.get(sKey);
        matchedBy = "serial_number";
      } else if (mKey && byMachine.has(mKey)) {
        // Only match by machine_name if it doesn't have a DIFFERENT valid serial_number!
        const candidates = byMachine.get(mKey)!;
        const compatible = candidates.find((c) => {
          const cSerial = norm(c.serial_number);
          if (sKey && cSerial && sKey !== cSerial) return false;
          // Prefer same station if multiple stations share a short machine name
          return true;
        });
        if (compatible) {
          // If both lack serial and station differs, only match if same station OR machine name is globally unique (contains DVLA)
          const isGloballyUniqueName = /dvla/i.test(row.machine_name || "");
          if (
            norm(compatible.station_name) === norm(row.station_name) ||
            isGloballyUniqueName ||
            (sKey && !norm(compatible.serial_number))
          ) {
            matched = compatible;
            matchedBy = "machine_name";
          }
        }
      } else if (!sKey && !mKey) {
        const bKey = bulkKey(row);
        if (byBulk.has(bKey)) {
          matched = byBulk.get(bKey);
          matchedBy = "composite";
        }
      }

      // Brand-new hardware item!
      if (!matched) {
        toInsert.push(row);
        continue;
      }

      // Existing item matched — check for server vs Excel differences (renamed/relocated)
      const diffs: string[] = [];
      if (norm(matched.station_name) !== norm(row.station_name)) {
        diffs.push(`Station: Server "${matched.station_name}" vs Excel "${row.station_name}"`);
      }
      if (
        !isBlank(matched.machine_name) &&
        !isBlank(row.machine_name) &&
        norm(matched.machine_name) !== norm(row.machine_name)
      ) {
        diffs.push(`Machine Name: Server "${matched.machine_name}" vs Excel "${row.machine_name}"`);
      }
      if (
        !isBlank(matched.department) &&
        !isBlank(row.department) &&
        norm(matched.department) !== norm(row.department)
      ) {
        diffs.push(`Department: Server "${matched.department}" vs Excel "${row.department}"`);
      }

      if (diffs.length > 0 && (matchedBy === "serial_number" || matchedBy === "machine_name")) {
        conflicts.push({
          rowNumber: row.rowNumber,
          matchedBy,
          existingId: matched.id,
          serial_number: matched.serial_number || row.serial_number,
          item_name: matched.item_name,
          serverStation: matched.station_name,
          excelStation: row.station_name,
          serverMachineName: matched.machine_name,
          excelMachineName: row.machine_name,
          serverDepartment: matched.department,
          excelDepartment: row.department,
          differences: diffs,
        });
      }

      if (mode === "insert_new_only") {
        unchangedCount++;
        continue;
      }

      if (mode === "safe_sync") {
        // Fill ONLY blank/null fields on the existing server record — NEVER overwrite existing server edits!
        const blankUpdates: Record<string, string | null> = {};
        if (isBlank(matched.purchase_id) && !isBlank(row.purchase_id)) {
          blankUpdates.purchase_id = row.purchase_id;
        }
        if (isBlank(matched.specification) && !isBlank(row.specification)) {
          blankUpdates.specification = row.specification;
        }
        if (isBlank(matched.serial_number) && !isBlank(row.serial_number)) {
          blankUpdates.serial_number = row.serial_number;
        }
        if (isBlank(matched.machine_name) && !isBlank(row.machine_name)) {
          blankUpdates.machine_name = row.machine_name;
        }
        if (isBlank(matched.department) && !isBlank(row.department)) {
          blankUpdates.department = row.department;
        }
        if (isBlank(matched.supplier_name) && !isBlank(row.supplier_name)) {
          blankUpdates.supplier_name = row.supplier_name;
        }
        if (isBlank(matched.purchase_date) && !isBlank(row.purchase_date)) {
          blankUpdates.purchase_date = row.purchase_date;
        }
        if (isBlank(matched.received_by) && !isBlank(row.received_by)) {
          blankUpdates.received_by = row.received_by;
        }
        if (isBlank(matched.comments) && !isBlank(row.comments)) {
          blankUpdates.comments = row.comments;
        }

        if (Object.keys(blankUpdates).length > 0) {
          toEnrich.push({ row, existing: matched, updates: blankUpdates });
        } else {
          unchangedCount++;
        }
        continue;
      }

      // mode === "overwrite_existing"
      const changedFields: string[] = [];
      if (norm(matched.station_name) !== norm(row.station_name)) changedFields.push("station_name");
      if (!isBlank(row.machine_name) && norm(matched.machine_name) !== norm(row.machine_name))
        changedFields.push("machine_name");
      if (!isBlank(row.department) && norm(matched.department) !== norm(row.department))
        changedFields.push("department");
      if (!isBlank(row.specification) && norm(matched.specification) !== norm(row.specification))
        changedFields.push("specification");
      if (!isBlank(row.supplier_name) && norm(matched.supplier_name) !== norm(row.supplier_name))
        changedFields.push("supplier_name");
      if (!isBlank(row.purchase_date) && norm(matched.purchase_date) !== norm(row.purchase_date))
        changedFields.push("purchase_date");
      if (!isBlank(row.received_by) && norm(matched.received_by) !== norm(row.received_by))
        changedFields.push("received_by");
      if (!isBlank(row.comments) && norm(matched.comments) !== norm(row.comments))
        changedFields.push("comments");
      if (isBlank(matched.serial_number) && !isBlank(row.serial_number))
        changedFields.push("serial_number");

      if (changedFields.length > 0) {
        toOverwrite.push({ row, existing: matched, changedFields });
      } else {
        unchangedCount++;
      }
    }

    const newStationNames: string[] = [];
    for (const row of incomingRows) {
      const key = norm(row.station_name);
      if (newStationsMap.has(key) && !newStationNames.some((n) => norm(n) === key)) {
        newStationNames.push(row.station_name);
      }
    }

    // DRY RUN — return detailed preview without touching DB
    if (dryRun) {
      const insertSamples: InsertPreview[] = toInsert.slice(0, 60).map((r) => ({
        rowNumber: r.rowNumber,
        station_name: r.station_name,
        department: r.department,
        category: r.category,
        item_name: r.item_name,
        specification: r.specification,
        serial_number: r.serial_number,
        machine_name: r.machine_name,
        quantity_purchased: r.quantity_purchased,
      }));

      const enrichSamples: EnrichDetail[] = toEnrich.slice(0, 60).map((e) => ({
        rowNumber: e.row.rowNumber,
        existingId: e.existing.id,
        item_name: e.existing.item_name,
        station_name: e.existing.station_name,
        serial_number: e.existing.serial_number,
        machine_name: e.existing.machine_name,
        fieldsToFill: Object.keys(e.updates),
      }));

      return NextResponse.json({
        dryRun: true,
        mode,
        summary: {
          totalParsed: incomingRows.length,
          toInsert: toInsert.length,
          toEnrich: toEnrich.length,
          toOverwrite: toOverwrite.length,
          unchanged: unchangedCount,
          conflicts: conflicts.length,
          intraFileDuplicates: intraFileDuplicates.length,
          newStations: newStationNames.length,
        },
        newStations: newStationNames,
        samples: {
          toInsert: insertSamples,
          toEnrich: enrichSamples,
          conflicts: conflicts.slice(0, 60),
          intraFileDuplicates: intraFileDuplicates.slice(0, 40),
        },
      });
    }

    // EXECUTE SYNC inside transaction
    const result = await runTransaction(async () => {
      // 1. Ensure all needed stations exist
      const ensureStation = async (
        stationName: string,
        stationType: ParsedHardwareRow["station_type"]
      ): Promise<{ id: number; name: string }> => {
        const key = norm(stationName);
        const found = stationMap.get(key);
        if (found) return found;

        await execute(
          `INSERT OR IGNORE INTO stations (name, station_type) VALUES (?, ?)`,
          [stationName, stationType]
        );
        const rows = await query<{ id: number; name: string }>(
          "SELECT id, name FROM stations WHERE LOWER(name) = LOWER(?) LIMIT 1",
          [stationName]
        );
        const created = rows[0];
        stationMap.set(key, created);
        return created;
      };

      const ensureCategory = async (category: string) => {
        const key = norm(category);
        if (categorySet.has(key)) return;
        await execute(`INSERT OR IGNORE INTO hardware_categories (name) VALUES (?)`, [category]);
        categorySet.add(key);
      };

      const ensureDepartment = async (dept: string | null) => {
        if (!dept) return;
        const key = norm(dept);
        if (departmentSet.has(key)) return;
        await execute(`INSERT OR IGNORE INTO departments (name) VALUES (?)`, [dept]);
        departmentSet.add(key);
      };

      let inserted = 0;
      let enriched = 0;
      let overwritten = 0;

      // 2. Insert brand-new records
      for (const row of toInsert) {
        const station = await ensureStation(row.station_name, row.station_type);
        await ensureCategory(row.category);
        await ensureDepartment(row.department);

        const res = await execute(
          `INSERT INTO hardware_items (
            purchase_id, station_id, station_name, department, category, item_name,
            specification, serial_number, machine_name, quantity_purchased,
            quantity_distributed, quantity_remaining, unit, supplier_name,
            purchase_date, received_by, assigned_to, status, comments,
            created_by, updated_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            row.purchase_id,
            station.id,
            station.name,
            row.department,
            row.category,
            row.item_name,
            row.specification,
            row.serial_number,
            row.machine_name,
            row.quantity_purchased,
            row.quantity_distributed,
            row.quantity_remaining,
            row.unit,
            row.supplier_name,
            row.purchase_date,
            row.received_by,
            row.assigned_to,
            row.status,
            row.comments,
            session.id,
            session.id,
          ]
        );

        await execute(
          `INSERT INTO hardware_movements (
            hardware_id, action, to_station, to_status, quantity,
            received_by, assigned_to, to_machine_name, to_user_department,
            notes, performed_by
          ) VALUES (?, 'REGISTERED', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            res.insertId,
            station.name,
            row.status,
            row.quantity_purchased,
            row.received_by,
            row.assigned_to,
            row.machine_name,
            row.department,
            "Imported via Smart Excel Sync",
            session.name,
          ]
        );
        inserted++;
      }

      // 3. Safe Sync — enrich ONLY blank fields on existing server records
      for (const item of toEnrich) {
        if (item.updates.department) {
          await ensureDepartment(item.updates.department);
        }
        const cols = Object.keys(item.updates);
        const setSql = cols.map((c) => `${c} = ?`).join(", ");
        const vals = cols.map((c) => item.updates[c]);
        await execute(
          `UPDATE hardware_items SET ${setSql}, updated_by = ?, updated_at = datetime('now') WHERE id = ?`,
          [...vals, session.id, item.existing.id]
        );
        enriched++;
      }

      // 4. Overwrite Existing (only if explicitly selected) — with full trace logging!
      for (const item of toOverwrite) {
        const station = await ensureStation(item.row.station_name, item.row.station_type);
        await ensureDepartment(item.row.department);

        await execute(
          `UPDATE hardware_items
           SET station_id = ?,
               station_name = ?,
               department = COALESCE(?, department),
               specification = COALESCE(?, specification),
               serial_number = COALESCE(serial_number, ?),
               machine_name = COALESCE(?, machine_name),
               supplier_name = COALESCE(?, supplier_name),
               purchase_date = COALESCE(?, purchase_date),
               received_by = COALESCE(?, received_by),
               comments = COALESCE(?, comments),
               updated_by = ?,
               updated_at = datetime('now')
           WHERE id = ?`,
          [
            station.id,
            station.name,
            item.row.department,
            item.row.specification,
            item.row.serial_number,
            item.row.machine_name,
            item.row.supplier_name,
            item.row.purchase_date,
            item.row.received_by,
            item.row.comments,
            session.id,
            item.existing.id,
          ]
        );

        await execute(
          `INSERT INTO hardware_movements (
            hardware_id, action, from_station, to_station, from_status, to_status,
            quantity, from_machine_name, to_machine_name, to_user_department,
            notes, performed_by
          ) VALUES (?, 'SYNC_UPDATE', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            item.existing.id,
            item.existing.station_name,
            station.name,
            item.existing.status,
            item.existing.status,
            item.existing.quantity_purchased,
            item.existing.machine_name,
            item.row.machine_name || item.existing.machine_name,
            item.row.department || item.existing.department,
            `Excel Sync overwrite (${item.changedFields.join(", ")})`,
            session.name,
          ]
        );
        overwritten++;
      }

      return { inserted, enriched, overwritten };
    });

    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "SMART_EXCEL_SYNC",
      tableName: "hardware_items",
      newValues: {
        mode,
        totalParsed: incomingRows.length,
        inserted: result.inserted,
        enriched: result.enriched,
        overwritten: result.overwritten,
        unchanged: unchangedCount,
        conflictsPreserved: conflicts.length,
        intraFileDuplicates: intraFileDuplicates.length,
      },
      ipAddress: getClientIp(req.headers),
    });

    return NextResponse.json({
      success: true,
      mode,
      inserted: result.inserted,
      enriched: result.enriched,
      overwritten: result.overwritten,
      unchanged: unchangedCount,
      conflicts: conflicts.length,
      intraFileDuplicates: intraFileDuplicates.length,
    });
  } catch (err) {
    console.error("Smart Excel Sync error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to sync Excel data." },
      { status: 500 }
    );
  }
}
