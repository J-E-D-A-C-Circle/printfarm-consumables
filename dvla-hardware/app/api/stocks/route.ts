import { NextRequest, NextResponse } from "next/server";
import { query, queryOne, execute, runTransaction } from "@/lib/db";
import { getSessionFromRequest, canManageHardware } from "@/lib/auth";
import { logAudit, getClientIp } from "@/lib/audit";

export const dynamic = "force-dynamic";

// GET unused / undistributed hardware stocks
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const search = (searchParams.get("search") || "").trim();
    const category = (searchParams.get("category") || "").trim();
    const supplier = (searchParams.get("supplier") || "").trim();
    const dateFrom = (searchParams.get("dateFrom") || "").trim();
    const dateTo = (searchParams.get("dateTo") || "").trim();
    const exportAll = searchParams.get("all") === "1";

    const sortBy = (searchParams.get("sortBy") || "id").trim();
    const sortDir = (searchParams.get("sortDir") || "desc").toLowerCase() === "asc" ? "ASC" : "DESC";
    const sortColumnMap: Record<string, string> = {
      id: "h.id",
      purchase_id: "h.purchase_id",
      item_name: "h.item_name",
      category: "h.category",
      serial_number: "h.serial_number",
      quantity_remaining: "h.quantity_remaining",
      purchase_date: "h.purchase_date",
    };
    const orderSql = `${sortColumnMap[sortBy] || "h.id"} ${sortDir}, h.id DESC`;

    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = Math.min(200, Math.max(1, Number(searchParams.get("limit") || 25)));
    const offset = (page - 1) * limit;

    const where: string[] = [`(h.status = 'In Store' OR h.quantity_remaining > 0)`];
    const params: unknown[] = [];

    if (search) {
      const like = `%${search}%`;
      where.push(`(
        h.purchase_id LIKE ? OR
        h.item_name LIKE ? OR
        h.specification LIKE ? OR
        h.serial_number LIKE ? OR
        h.machine_name LIKE ? OR
        h.supplier_name LIKE ? OR
        h.received_by LIKE ? OR
        h.comments LIKE ?
      )`);
      params.push(like, like, like, like, like, like, like, like);
    }

    if (category && category !== "all") {
      where.push(`h.category = ?`);
      params.push(category);
    }

    if (supplier && supplier !== "all") {
      where.push(`LOWER(COALESCE(h.supplier_name, '')) LIKE LOWER(?)`);
      params.push(`%${supplier}%`);
    }

    if (dateFrom) {
      where.push(`h.purchase_date >= ?`);
      params.push(dateFrom);
    }

    if (dateTo) {
      where.push(`h.purchase_date <= ?`);
      params.push(dateTo);
    }

    const whereSql = `WHERE ${where.join(" AND ")}`;

    const [summary, thresholdRow] = await Promise.all([
      queryOne<{
        total_records: number;
        total_available_units: number;
        serialized_count: number;
        categories_in_stock: number;
      }>(
        `SELECT
          COUNT(h.id) AS total_records,
          COALESCE(SUM(CASE WHEN h.quantity_remaining > 0 THEN h.quantity_remaining ELSE h.quantity_purchased END), 0) AS total_available_units,
          SUM(CASE WHEN h.serial_number IS NOT NULL AND TRIM(h.serial_number) != '' THEN 1 ELSE 0 END) AS serialized_count,
          COUNT(DISTINCT h.category) AS categories_in_stock
        FROM hardware_items h
        ${whereSql}`,
        params
      ),
      queryOne<{ setting_value: string }>(
        `SELECT setting_value FROM cms_settings WHERE setting_key = 'low_stock_threshold'`
      ),
    ]);

    const limitSql = exportAll ? "" : `LIMIT ? OFFSET ?`;
    const rowParams = exportAll ? params : [...params, limit, offset];

    const rows = await query(
      `SELECT h.*
       FROM hardware_items h
       ${whereSql}
       ORDER BY ${orderSql}
       ${limitSql}`,
      rowParams
    );

    const balances = await query<{
      category: string;
      record_count: number;
      available_units: number;
      serialized_units: number;
    }>(`
      SELECT
        h.category,
        COUNT(h.id) AS record_count,
        COALESCE(SUM(CASE WHEN h.quantity_remaining > 0 THEN h.quantity_remaining ELSE h.quantity_purchased END), 0) AS available_units,
        SUM(CASE WHEN h.serial_number IS NOT NULL AND TRIM(h.serial_number) != '' THEN 1 ELSE 0 END) AS serialized_units
      FROM hardware_items h
      WHERE h.status = 'In Store' OR h.quantity_remaining > 0
      GROUP BY h.category
      ORDER BY available_units DESC, h.category ASC
    `);

    const suppliers = await query<{ supplier_name: string }>(
      `SELECT DISTINCT supplier_name FROM hardware_items
       WHERE (status = 'In Store' OR quantity_remaining > 0)
         AND supplier_name IS NOT NULL AND TRIM(supplier_name) != ''
       ORDER BY supplier_name ASC`
    );

    return NextResponse.json({
      data: rows,
      balances,
      suppliers: suppliers.map((s) => s.supplier_name),
      low_stock_threshold: Math.max(0, Number(thresholdRow?.setting_value ?? 5)),
      summary: summary || {
        total_records: 0,
        total_available_units: 0,
        serialized_count: 0,
        categories_in_stock: 0,
      },
      pagination: { page, limit },
    });
  } catch (err) {
    console.error("GET /api/stocks error:", err);
    return NextResponse.json({ error: "Failed to load unused stocks" }, { status: 500 });
  }
}

// POST bulk stock-in — separates every device into its own individual hardware record inside a transaction
export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canManageHardware(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const category = String(body.category || "Desktop / AIO").trim();
    const itemName = String(body.item_name || "").trim();
    const specification = body.specification ? String(body.specification).trim() : null;
    const supplierName = body.supplier_name ? String(body.supplier_name).trim() : null;
    const purchaseDate = body.purchase_date ? String(body.purchase_date).trim() : new Date().toISOString().slice(0, 10);
    const receivedBy = body.received_by ? String(body.received_by).trim() : session.name;
    const purchaseIdPrefix = body.purchase_id_prefix ? String(body.purchase_id_prefix).trim() : "";
    const unit = String(body.unit || "pcs").trim();
    const comments = body.comments ? String(body.comments).trim() : null;
    const storeStationName = String(body.station_name || "Central Store").trim();
    const allowDuplicates = Boolean(body.allow_duplicates);

    if (!itemName) {
      return NextResponse.json({ error: "Item Name is required." }, { status: 400 });
    }

    const rawItems: Array<{
      serial_number?: string;
      machine_name?: string;
      purchase_id?: string;
      quantity?: number;
    }> = Array.isArray(body.items) ? body.items : [];

    const fallbackCount = Math.max(0, Number(body.quantity || 0));
    const itemsToInsert =
      rawItems.length > 0
        ? rawItems
        : Array.from({ length: Math.max(1, fallbackCount) }, () => ({
            serial_number: "",
            machine_name: "",
            purchase_id: "",
            quantity: 1,
          }));

    if (itemsToInsert.length === 0) {
      return NextResponse.json({ error: "Provide at least one device or quantity." }, { status: 400 });
    }
    if (itemsToInsert.length > 500) {
      return NextResponse.json({ error: "Maximum 500 devices per bulk submission." }, { status: 400 });
    }

    // Check duplicate serial numbers (intra-batch and against DB)
    if (!allowDuplicates) {
      const seen = new Set<string>();
      const batchDups: string[] = [];
      const nonEmptySerials: string[] = [];

      for (const item of itemsToInsert) {
        const sn = item.serial_number ? String(item.serial_number).trim() : "";
        if (!sn) continue;
        const lower = sn.toLowerCase();
        if (seen.has(lower)) {
          batchDups.push(sn);
        } else {
          seen.add(lower);
          nonEmptySerials.push(lower);
        }
      }

      if (batchDups.length > 0) {
        return NextResponse.json(
          {
            error: `Duplicate serial number(s) found in your submission: ${Array.from(new Set(batchDups)).slice(0, 5).join(", ")}.`,
            duplicates: batchDups,
          },
          { status: 409 }
        );
      }

      if (nonEmptySerials.length > 0) {
        const placeholders = nonEmptySerials.map(() => "?").join(",");
        const existingDups = await query<{ serial_number: string; station_name: string }>(
          `SELECT serial_number, station_name FROM hardware_items
           WHERE serial_number IS NOT NULL AND LOWER(TRIM(serial_number)) IN (${placeholders})`,
          nonEmptySerials
        );
        if (existingDups.length > 0) {
          const preview = existingDups
            .slice(0, 5)
            .map((d) => `${d.serial_number} (${d.station_name})`)
            .join(", ");
          return NextResponse.json(
            {
              error: `${existingDups.length} serial number(s) already exist in the system: ${preview}.`,
              duplicates: existingDups,
            },
            { status: 409 }
          );
        }
      }
    }

    const { station, createdIds } = await runTransaction(async () => {
      let st = await queryOne<{ id: number; name: string }>(
        `SELECT id, name FROM stations WHERE LOWER(name) = LOWER(?) LIMIT 1`,
        [storeStationName]
      );
      if (!st) {
        const created = await execute(
          `INSERT INTO stations (name, code, station_type, is_active) VALUES (?, 'STORE', 'Head Office', 1)`,
          [storeStationName]
        );
        st = { id: created.insertId, name: storeStationName };
      }

      await execute(
        `INSERT OR IGNORE INTO hardware_categories (name, is_active) VALUES (?, 1)`,
        [category]
      );

      if (supplierName) {
        await execute(
          `INSERT OR IGNORE INTO suppliers (name, is_active) VALUES (?, 1)`,
          [supplierName]
        );
      }

      const ids: number[] = [];
      for (let i = 0; i < itemsToInsert.length; i++) {
        const row = itemsToInsert[i];
        const serial = row.serial_number ? String(row.serial_number).trim() : null;
        const machine = row.machine_name ? String(row.machine_name).trim() : null;
        const qty = Math.max(1, Number(row.quantity || 1));
        const pId = row.purchase_id
          ? String(row.purchase_id).trim()
          : purchaseIdPrefix
          ? `${purchaseIdPrefix}-${String(i + 1).padStart(2, "0")}`
          : null;

        const res = await execute(
          `INSERT INTO hardware_items (
            purchase_id, station_id, station_name, category, item_name,
            specification, serial_number, machine_name,
            quantity_purchased, quantity_distributed, quantity_remaining, unit,
            supplier_name, purchase_date, received_by, assigned_to, status, comments,
            created_by, updated_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, NULL, 'In Store', ?, ?, ?)`,
          [
            pId,
            st.id,
            st.name,
            category,
            itemName,
            specification,
            serial,
            machine,
            qty,
            qty,
            unit,
            supplierName,
            purchaseDate,
            receivedBy,
            comments,
            session.id,
            session.id,
          ]
        );

        await execute(
          `INSERT INTO hardware_movements (
            hardware_id, action, from_station, to_station, from_status, to_status,
            quantity, received_by, assigned_to, notes, performed_by
          ) VALUES (?, 'STOCK_IN', ?, ?, NULL, 'In Store', ?, ?, NULL, ?, ?)`,
          [
            res.insertId,
            supplierName || "Procurement",
            st.name,
            qty,
            receivedBy,
            comments,
            session.name,
          ]
        );

        ids.push(res.insertId);
      }

      return { station: st, createdIds: ids };
    });

    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "BULK_STOCK_IN",
      tableName: "hardware_items",
      newValues: {
        count: createdIds.length,
        category,
        item_name: itemName,
        supplier_name: supplierName,
        station_name: station.name,
      },
      ipAddress: getClientIp(req.headers),
    });

    return NextResponse.json(
      {
        success: true,
        inserted: createdIds.length,
        ids: createdIds,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/stocks error:", err);
    return NextResponse.json({ error: "Failed to save bulk stock" }, { status: 500 });
  }
}

// PATCH distribute 1 or more unused stock items (supports partial qty for multi-unit rows)
export async function PATCH(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canManageHardware(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const ids: number[] = Array.isArray(body.ids)
      ? body.ids.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)
      : body.id
      ? [Number(body.id)]
      : [];

    const targetStationName = String(body.station_name || "").trim();
    const receivedBy = body.received_by ? String(body.received_by).trim() : null;
    const assignedTo = body.assigned_to ? String(body.assigned_to).trim() : null;
    const machineName = body.machine_name ? String(body.machine_name).trim() : null;
    const comments = body.comments ? String(body.comments).trim() : null;
    const requestedQty = body.quantity ? Number(body.quantity) : null;

    if (ids.length === 0) {
      return NextResponse.json({ error: "No stock items selected." }, { status: 400 });
    }
    if (!targetStationName) {
      return NextResponse.json({ error: "Target station is required." }, { status: 400 });
    }

    const { station, distributedItems } = await runTransaction(async () => {
      let st = await queryOne<{ id: number; name: string }>(
        `SELECT id, name FROM stations WHERE LOWER(name) = LOWER(?) LIMIT 1`,
        [targetStationName]
      );
      if (!st) {
        const stationType = /ultra/i.test(targetStationName) ? "Ultra Station" : "District Station";
        const created = await execute(
          `INSERT INTO stations (name, station_type, is_active) VALUES (?, ?, 1)`,
          [targetStationName, stationType]
        );
        st = { id: created.insertId, name: targetStationName };
      }

      const itemsOut: Array<{
        id: number;
        item_name: string;
        serial_number: string | null;
        category: string;
        from_station: string;
        quantity: number;
      }> = [];

      for (const id of ids) {
        const existing = await queryOne<{
          id: number;
          purchase_id: string | null;
          station_name: string;
          category: string;
          item_name: string;
          specification: string | null;
          serial_number: string | null;
          machine_name: string | null;
          quantity_purchased: number;
          quantity_distributed: number;
          quantity_remaining: number;
          unit: string;
          supplier_name: string | null;
          purchase_date: string | null;
          status: string;
          comments: string | null;
        }>(`SELECT * FROM hardware_items WHERE id = ?`, [id]);

        if (!existing) continue;

        const avail = existing.quantity_remaining > 0 ? existing.quantity_remaining : existing.quantity_purchased;
        const isPartial =
          ids.length === 1 &&
          requestedQty !== null &&
          Number.isInteger(requestedQty) &&
          requestedQty > 0 &&
          requestedQty < avail;

        const mergedComments = comments
          ? existing.comments
            ? `${existing.comments} | ${comments}`
            : comments
          : existing.comments;

        if (isPartial) {
          // Decrement store balance on original record
          const newRemaining = avail - requestedQty;
          await execute(
            `UPDATE hardware_items SET
              quantity_remaining = ?,
              quantity_distributed = ?,
              updated_by = ?,
              updated_at = datetime('now')
            WHERE id = ?`,
            [
              newRemaining,
              Math.max(0, existing.quantity_purchased - newRemaining),
              session.id,
              id,
            ]
          );

          // Create a new distributed asset record at the destination station
          const inserted = await execute(
            `INSERT INTO hardware_items (
              purchase_id, station_id, station_name, category, item_name,
              specification, serial_number, machine_name,
              quantity_purchased, quantity_distributed, quantity_remaining, unit,
              supplier_name, purchase_date, received_by, assigned_to, status, comments,
              created_by, updated_by
            ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, 0, ?, ?, ?, ?, ?, 'Active', ?, ?, ?)`,
            [
              existing.purchase_id,
              st.id,
              st.name,
              existing.category,
              existing.item_name,
              existing.specification,
              machineName,
              requestedQty,
              requestedQty,
              existing.unit,
              existing.supplier_name,
              existing.purchase_date,
              receivedBy,
              assignedTo,
              mergedComments,
              session.id,
              session.id,
            ]
          );

          await execute(
            `INSERT INTO hardware_movements (
              hardware_id, action, from_station, to_station, from_status, to_status,
              quantity, received_by, assigned_to, notes, performed_by
            ) VALUES (?, 'DISTRIBUTED', ?, ?, ?, 'Active', ?, ?, ?, ?, ?)`,
            [
              inserted.insertId,
              existing.station_name,
              st.name,
              existing.status,
              requestedQty,
              receivedBy,
              assignedTo,
              comments,
              session.name,
            ]
          );

          itemsOut.push({
            id: inserted.insertId,
            item_name: existing.item_name,
            serial_number: null,
            category: existing.category,
            from_station: existing.station_name,
            quantity: requestedQty,
          });
        } else {
          await execute(
            `UPDATE hardware_items SET
              station_id = ?,
              station_name = ?,
              quantity_distributed = quantity_purchased,
              quantity_remaining = 0,
              received_by = COALESCE(?, received_by),
              assigned_to = COALESCE(?, assigned_to),
              machine_name = COALESCE(?, machine_name),
              status = 'Active',
              comments = ?,
              updated_by = ?,
              updated_at = datetime('now')
            WHERE id = ?`,
            [
              st.id,
              st.name,
              receivedBy,
              assignedTo,
              ids.length === 1 && machineName ? machineName : null,
              mergedComments,
              session.id,
              id,
            ]
          );

          await execute(
            `INSERT INTO hardware_movements (
              hardware_id, action, from_station, to_station, from_status, to_status,
              quantity, received_by, assigned_to, notes, performed_by
            ) VALUES (?, 'DISTRIBUTED', ?, ?, ?, 'Active', ?, ?, ?, ?, ?)`,
            [
              id,
              existing.station_name,
              st.name,
              existing.status,
              avail,
              receivedBy,
              assignedTo,
              comments,
              session.name,
            ]
          );

          itemsOut.push({
            id: existing.id,
            item_name: existing.item_name,
            serial_number: existing.serial_number,
            category: existing.category,
            from_station: existing.station_name,
            quantity: avail,
          });
        }
      }

      return { station: st, distributedItems: itemsOut };
    });

    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "DISTRIBUTE_STOCK",
      tableName: "hardware_items",
      newValues: {
        ids,
        target_station: station.name,
        received_by: receivedBy,
        assigned_to: assignedTo,
        quantity: requestedQty,
      },
      ipAddress: getClientIp(req.headers),
    });

    const refNumber = `DVLA-WB-${Date.now().toString().slice(-6)}`;

    return NextResponse.json({
      success: true,
      affected: distributedItems.length,
      station_name: station.name,
      receipt: {
        ref_number: refNumber,
        type: "Hardware Distribution Waybill",
        date: new Date().toISOString(),
        issued_by: session.name,
        destination_station: station.name,
        received_by: receivedBy || "",
        assigned_to: assignedTo || "",
        notes: comments || "",
        items: distributedItems,
      },
    });
  } catch (err) {
    console.error("PATCH /api/stocks error:", err);
    return NextResponse.json({ error: "Failed to distribute stock" }, { status: 500 });
  }
}
