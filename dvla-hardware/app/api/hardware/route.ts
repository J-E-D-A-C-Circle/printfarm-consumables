import { NextRequest, NextResponse } from "next/server";
import { query, queryOne, execute } from "@/lib/db";
import { getSessionFromRequest, canManageHardware, canDeleteHardware } from "@/lib/auth";
import { logAudit, getClientIp } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const search = (searchParams.get("search") || "").trim();
    const station = (searchParams.get("station") || "").trim();
    const stationType = (searchParams.get("stationType") || "").trim();
    const category = (searchParams.get("category") || "").trim();
    const department = (searchParams.get("department") || "").trim();
    const status = (searchParams.get("status") || "").trim();
    const supplier = (searchParams.get("supplier") || "").trim();
    const dateFrom = (searchParams.get("dateFrom") || "").trim();
    const dateTo = (searchParams.get("dateTo") || "").trim();
    const exportAll = searchParams.get("all") === "1";
    const sortBy = (searchParams.get("sortBy") || "id").trim();
    const sortDir = (searchParams.get("sortDir") || "desc").toLowerCase() === "asc" ? "ASC" : "DESC";

    const sortColumnMap: Record<string, string> = {
      id: "h.id",
      purchase_id: "h.purchase_id",
      station_name: "h.station_name",
      item_name: "h.item_name",
      category: "h.category",
      serial_number: "h.serial_number",
      machine_name: "h.machine_name",
      quantity_purchased: "h.quantity_purchased",
      purchase_date: "h.purchase_date",
      status: "h.status",
    };
    const orderColumn = sortColumnMap[sortBy] || "h.id";
    const orderSql = `${orderColumn} ${sortDir}, h.id DESC`;

    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = Math.min(200, Math.max(1, Number(searchParams.get("limit") || 25)));
    const offset = (page - 1) * limit;

    const where: string[] = [];
    const params: unknown[] = [];

    if (search) {
      const like = `%${search}%`;
      where.push(`(
        h.purchase_id LIKE ? OR
        h.item_name LIKE ? OR
        h.specification LIKE ? OR
        h.serial_number LIKE ? OR
        h.machine_name LIKE ? OR
        h.station_name LIKE ? OR
        h.supplier_name LIKE ? OR
        h.received_by LIKE ? OR
        h.assigned_to LIKE ? OR
        h.department LIKE ? OR
        h.comments LIKE ?
      )`);
      params.push(like, like, like, like, like, like, like, like, like, like, like);
    }

    if (station && station !== "all") {
      where.push(`h.station_name = ?`);
      params.push(station);
    }

    if (stationType && stationType !== "all") {
      where.push(`s.station_type = ?`);
      params.push(stationType);
    }

    if (category && category !== "all") {
      where.push(`h.category = ?`);
      params.push(category);
    }

    if (department && department !== "all") {
      if (department === "__none__") {
        where.push(`(h.department IS NULL OR TRIM(h.department) = '')`);
      } else {
        where.push(`LOWER(TRIM(COALESCE(h.department, ''))) = LOWER(?)`);
        params.push(department);
      }
    }

    if (status && status !== "all") {
      where.push(`h.status = ?`);
      params.push(status);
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

    const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

    const summary = await queryOne<{
      total_records: number;
      total_purchased: number;
      total_distributed: number;
      total_remaining: number;
      active_count: number;
      faulty_count: number;
      in_store_count: number;
      station_count: number;
    }>(
      `SELECT
        COUNT(h.id) AS total_records,
        COALESCE(SUM(h.quantity_purchased), 0) AS total_purchased,
        COALESCE(SUM(h.quantity_distributed), 0) AS total_distributed,
        COALESCE(SUM(h.quantity_remaining), 0) AS total_remaining,
        SUM(CASE WHEN h.status = 'Active' THEN 1 ELSE 0 END) AS active_count,
        SUM(CASE WHEN h.status = 'Faulty' THEN 1 ELSE 0 END) AS faulty_count,
        SUM(CASE WHEN h.status = 'In Store' THEN 1 ELSE 0 END) AS in_store_count,
        COUNT(DISTINCT h.station_id) AS station_count
      FROM hardware_items h
      LEFT JOIN stations s ON s.id = h.station_id
      ${whereSql}`,
      params
    );

    const limitSql = exportAll ? "" : `LIMIT ? OFFSET ?`;
    const rowParams = exportAll ? params : [...params, limit, offset];

    const rows = await query(
      `SELECT
        h.*,
        s.station_type
      FROM hardware_items h
      LEFT JOIN stations s ON s.id = h.station_id
      ${whereSql}
      ORDER BY ${orderSql}
      ${limitSql}`,
      rowParams
    );

    const suppliers = await query<{ supplier_name: string }>(
      `SELECT DISTINCT supplier_name FROM hardware_items WHERE supplier_name IS NOT NULL AND TRIM(supplier_name) != '' ORDER BY supplier_name ASC`
    );

    return NextResponse.json({
      data: rows,
      summary: summary || {
        total_records: 0,
        total_purchased: 0,
        total_distributed: 0,
        total_remaining: 0,
        active_count: 0,
        faulty_count: 0,
        in_store_count: 0,
        station_count: 0,
      },
      suppliers: suppliers.map((s) => s.supplier_name),
      pagination: { page, limit },
    });
  } catch (err) {
    console.error("GET /api/hardware error:", err);
    return NextResponse.json({ error: "Failed to load hardware inventory" }, { status: 500 });
  }
}

async function generateNextItemId(): Promise<string> {
  const rows = await query<{ purchase_id: string }>(
    `SELECT purchase_id FROM hardware_items WHERE purchase_id IS NOT NULL AND TRIM(purchase_id) != ''`
  );
  let maxNum = 0;
  for (const r of rows) {
    const m = String(r.purchase_id || "").trim().match(/^P(\d+)$/i);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  if (maxNum === 0) {
    const cnt = await queryOne<{ c: number }>(`SELECT COUNT(id) AS c FROM hardware_items`);
    maxNum = Number(cnt?.c || 0);
  }
  return `P${String(maxNum + 1).padStart(3, "0")}`;
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canManageHardware(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const stationName = String(body.station_name || "").trim();
    const itemName = String(body.item_name || "").trim();
    const category = String(body.category || "Cables & Accessories").trim();

    if (!stationName) {
      return NextResponse.json({ error: "Station is required." }, { status: 400 });
    }
    if (!itemName) {
      return NextResponse.json({ error: "Item Name is required." }, { status: 400 });
    }

    // Resolve or auto-create station
    let station = await queryOne<{ id: number; name: string }>(
      `SELECT id, name FROM stations WHERE LOWER(name) = LOWER(?) LIMIT 1`,
      [stationName]
    );
    if (!station) {
      const stationType = body.station_type || (/ultra/i.test(stationName) ? "Ultra Station" : "District Station");
      const created = await execute(
        `INSERT INTO stations (name, station_type, is_active) VALUES (?, ?, 1)`,
        [stationName, stationType]
      );
      station = { id: created.insertId, name: stationName };
    }

    // Ensure category exists
    await execute(
      `INSERT OR IGNORE INTO hardware_categories (name, is_active) VALUES (?, 1)`,
      [category]
    );

    const qtyPurchased = Math.max(1, Number(body.quantity_purchased ?? 1));
    const qtyDistributed = Math.max(0, Number(body.quantity_distributed ?? qtyPurchased));
    const qtyRemaining =
      body.quantity_remaining !== undefined && body.quantity_remaining !== ""
        ? Math.max(0, Number(body.quantity_remaining))
        : Math.max(0, qtyPurchased - qtyDistributed);

    let purchaseId = body.purchase_id ? String(body.purchase_id).trim() : null;
    if (!purchaseId) {
      purchaseId = await generateNextItemId();
    } else {
      // Ensure auto-generated P### IDs never collide if two users submit concurrently
      if (/^P\d+$/i.test(purchaseId)) {
        const existingPid = await queryOne<{ id: number }>(
          `SELECT id FROM hardware_items WHERE LOWER(TRIM(purchase_id)) = LOWER(?) LIMIT 1`,
          [purchaseId]
        );
        if (existingPid) {
          purchaseId = await generateNextItemId();
        }
      }
    }
    const specification = body.specification ? String(body.specification).trim() : null;
    const serialNumber = body.serial_number ? String(body.serial_number).trim() : null;
    const machineName = body.machine_name ? String(body.machine_name).trim() : null;
    const unit = String(body.unit || "pcs").trim();
    const supplierName = body.supplier_name ? String(body.supplier_name).trim() : null;
    const purchaseDate = body.purchase_date ? String(body.purchase_date).trim() : null;
    const receivedBy = body.received_by ? String(body.received_by).trim() : null;
    const assignedTo = body.assigned_to ? String(body.assigned_to).trim() : null;
    const department = body.department ? String(body.department).trim() : null;
    const status = String(body.status || "Active").trim();
    const comments = body.comments ? String(body.comments).trim() : null;

    if (serialNumber && !body.allow_duplicate) {
      const dup = await queryOne<{ id: number; item_name: string; station_name: string }>(
        `SELECT id, item_name, station_name FROM hardware_items
         WHERE serial_number IS NOT NULL AND LOWER(TRIM(serial_number)) = LOWER(?) LIMIT 1`,
        [serialNumber]
      );
      if (dup) {
        return NextResponse.json(
          {
            error: `Duplicate serial number "${serialNumber}" already exists on ${dup.item_name} at ${dup.station_name} (ID #${dup.id}).`,
            duplicate: dup,
          },
          { status: 409 }
        );
      }
    }

    const res = await execute(
      `INSERT INTO hardware_items (
        purchase_id, station_id, station_name, category, item_name,
        specification, serial_number, machine_name,
        quantity_purchased, quantity_distributed, quantity_remaining, unit,
        supplier_name, purchase_date, received_by, assigned_to, department, status, comments,
        created_by, updated_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        purchaseId,
        station.id,
        station.name,
        category,
        itemName,
        specification,
        serialNumber,
        machineName,
        qtyPurchased,
        qtyDistributed,
        qtyRemaining,
        unit,
        supplierName,
        purchaseDate,
        receivedBy,
        assignedTo,
        department,
        status,
        comments,
        session.id,
        session.id,
      ]
    );

    await execute(
      `INSERT INTO hardware_movements (
        hardware_id, action, from_station, to_station, from_status, to_status,
        quantity, received_by, assigned_to, notes, performed_by
      ) VALUES (?, 'REGISTERED', NULL, ?, NULL, ?, ?, ?, ?, ?, ?)`,
      [
        res.insertId,
        station.name,
        status,
        qtyPurchased,
        receivedBy,
        assignedTo,
        comments,
        session.name,
      ]
    );

    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "CREATE_HARDWARE",
      tableName: "hardware_items",
      recordId: res.insertId,
      newValues: { station_name: station.name, item_name: itemName, category, serial_number: serialNumber, machine_name: machineName },
      ipAddress: getClientIp(req.headers),
    });

    return NextResponse.json({ id: res.insertId, success: true }, { status: 201 });
  } catch (err) {
    console.error("POST /api/hardware error:", err);
    return NextResponse.json({ error: "Failed to add hardware record" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canManageHardware(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const id = Number(body.id);
    if (!id) {
      return NextResponse.json({ error: "Hardware ID is required." }, { status: 400 });
    }

    const existing = await queryOne<Record<string, unknown>>(
      `SELECT * FROM hardware_items WHERE id = ?`,
      [id]
    );
    if (!existing) {
      return NextResponse.json({ error: "Hardware record not found." }, { status: 404 });
    }

    const stationName = String(body.station_name || existing.station_name).trim();
    let station = await queryOne<{ id: number; name: string }>(
      `SELECT id, name FROM stations WHERE LOWER(name) = LOWER(?) LIMIT 1`,
      [stationName]
    );
    if (!station) {
      const created = await execute(
        `INSERT INTO stations (name, station_type, is_active) VALUES (?, 'District Station', 1)`,
        [stationName]
      );
      station = { id: created.insertId, name: stationName };
    }

    const qtyPurchased = Math.max(1, Number(body.quantity_purchased ?? existing.quantity_purchased ?? 1));
    const qtyDistributed = Math.max(0, Number(body.quantity_distributed ?? existing.quantity_distributed ?? 0));
    const qtyRemaining =
      body.quantity_remaining !== undefined && body.quantity_remaining !== ""
        ? Math.max(0, Number(body.quantity_remaining))
        : Math.max(0, qtyPurchased - qtyDistributed);

    const nextSerial = body.serial_number ? String(body.serial_number).trim() : null;
    if (nextSerial && !body.allow_duplicate) {
      const dup = await queryOne<{ id: number; item_name: string; station_name: string }>(
        `SELECT id, item_name, station_name FROM hardware_items
         WHERE serial_number IS NOT NULL AND LOWER(TRIM(serial_number)) = LOWER(?) AND id != ? LIMIT 1`,
        [nextSerial, id]
      );
      if (dup) {
        return NextResponse.json(
          {
            error: `Duplicate serial number "${nextSerial}" already exists on ${dup.item_name} at ${dup.station_name} (ID #${dup.id}).`,
            duplicate: dup,
          },
          { status: 409 }
        );
      }
    }

    const nextStatus = String(body.status || existing.status || "Active").trim();

    await execute(
      `UPDATE hardware_items SET
        purchase_id = ?,
        station_id = ?,
        station_name = ?,
        category = ?,
        item_name = ?,
        specification = ?,
        serial_number = ?,
        machine_name = ?,
        quantity_purchased = ?,
        quantity_distributed = ?,
        quantity_remaining = ?,
        unit = ?,
        supplier_name = ?,
        purchase_date = ?,
        received_by = ?,
        assigned_to = ?,
        department = ?,
        status = ?,
        comments = ?,
        updated_by = ?,
        updated_at = datetime('now')
      WHERE id = ?`,
      [
        body.purchase_id ? String(body.purchase_id).trim() : null,
        station.id,
        station.name,
        String(body.category || existing.category).trim(),
        String(body.item_name || existing.item_name).trim(),
        body.specification ? String(body.specification).trim() : null,
        nextSerial,
        body.machine_name ? String(body.machine_name).trim() : null,
        qtyPurchased,
        qtyDistributed,
        qtyRemaining,
        String(body.unit || existing.unit || "pcs").trim(),
        body.supplier_name ? String(body.supplier_name).trim() : null,
        body.purchase_date ? String(body.purchase_date).trim() : null,
        body.received_by ? String(body.received_by).trim() : null,
        body.assigned_to ? String(body.assigned_to).trim() : null,
        body.department !== undefined ? (body.department ? String(body.department).trim() : null) : existing.department,
        nextStatus,
        body.comments ? String(body.comments).trim() : null,
        session.id,
        id,
      ]
    );

    if (existing.station_name !== station.name || existing.status !== nextStatus) {
      await execute(
        `INSERT INTO hardware_movements (
          hardware_id, action, from_station, to_station, from_status, to_status,
          quantity, received_by, assigned_to, notes, performed_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          existing.station_name !== station.name ? "REASSIGNED" : "STATUS_CHANGE",
          String(existing.station_name || ""),
          station.name,
          String(existing.status || ""),
          nextStatus,
          qtyPurchased,
          body.received_by ? String(body.received_by).trim() : null,
          body.assigned_to ? String(body.assigned_to).trim() : null,
          body.comments ? String(body.comments).trim() : null,
          session.name,
        ]
      );
    }

    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "UPDATE_HARDWARE",
      tableName: "hardware_items",
      recordId: id,
      oldValues: existing,
      newValues: body,
      ipAddress: getClientIp(req.headers),
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("PATCH /api/hardware error:", err);
    return NextResponse.json({ error: "Failed to update hardware record" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !canDeleteHardware(session.role)) {
      return NextResponse.json({ error: "Forbidden: Supervisor or Administrator role required." }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get("id"));
    if (!id) {
      return NextResponse.json({ error: "Hardware ID required." }, { status: 400 });
    }

    const existing = await queryOne<Record<string, unknown>>(
      `SELECT * FROM hardware_items WHERE id = ?`,
      [id]
    );
    if (!existing) {
      return NextResponse.json({ error: "Hardware record not found." }, { status: 404 });
    }

    await execute(`DELETE FROM hardware_items WHERE id = ?`, [id]);

    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "DELETE_HARDWARE",
      tableName: "hardware_items",
      recordId: id,
      oldValues: existing,
      ipAddress: getClientIp(req.headers),
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/hardware error:", err);
    return NextResponse.json({ error: "Failed to delete hardware record" }, { status: 500 });
  }
}
