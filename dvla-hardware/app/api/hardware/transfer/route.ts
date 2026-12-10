import { NextRequest, NextResponse } from "next/server";
import { queryOne, execute, runTransaction } from "@/lib/db";
import { getSessionFromRequest, canManageHardware } from "@/lib/auth";
import { logAudit, getClientIp } from "@/lib/audit";

export const dynamic = "force-dynamic";

type TransferMode = "transfer" | "user_transfer" | "return_to_store";

export async function POST(req: NextRequest) {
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

    const mode: TransferMode =
      body.mode === "return_to_store"
        ? "return_to_store"
        : body.mode === "user_transfer"
        ? "user_transfer"
        : "transfer";

    const requestedStationName =
      mode === "return_to_store"
        ? "Central Store"
        : String(body.station_name || "").trim();

    const receivedBy = body.received_by ? String(body.received_by).trim() : null;
    const assignedTo = body.assigned_to ? String(body.assigned_to).trim() : null;
    const toUser = body.to_user ? String(body.to_user).trim() : null;
    const toUserStaffId = body.to_user_staff_id ? String(body.to_user_staff_id).trim() : null;
    const toUserDepartment = body.to_user_department ? String(body.to_user_department).trim() : null;
    const toUserContact = body.to_user_contact ? String(body.to_user_contact).trim() : null;
    const newMachineName = body.machine_name ? String(body.machine_name).trim() : null;
    const deviceCondition = body.device_condition ? String(body.device_condition).trim() : null;
    const accessories = Array.isArray(body.accessories)
      ? body.accessories.map((a: unknown) => String(a).trim()).filter(Boolean).join(", ") || null
      : body.accessories
      ? String(body.accessories).trim()
      : null;
    const notes = body.notes ? String(body.notes).trim() : null;
    const nextStatus =
      mode === "return_to_store"
        ? "In Store"
        : String(body.status || "Reassigned").trim();

    if (ids.length === 0) {
      return NextResponse.json({ error: "No hardware items selected." }, { status: 400 });
    }
    if (mode === "transfer" && !requestedStationName) {
      return NextResponse.json({ error: "Destination station is required." }, { status: 400 });
    }
    if (mode === "user_transfer" && !toUser) {
      return NextResponse.json({ error: "New user full name is required." }, { status: 400 });
    }

    const validStatuses = ["Active", "In Store", "Reserved", "Faulty", "Replaced", "Reassigned"];
    if (!validStatuses.includes(nextStatus)) {
      return NextResponse.json({ error: "Invalid status." }, { status: 400 });
    }

    const resolveStation = async (name: string) => {
      let station = await queryOne<{ id: number; name: string }>(
        `SELECT id, name FROM stations WHERE LOWER(name) = LOWER(?) LIMIT 1`,
        [name]
      );
      if (!station) {
        const stationType = /ultra/i.test(name)
          ? "Ultra Station"
          : name === "Central Store"
          ? "Head Office"
          : "District Station";
        const created = await execute(
          `INSERT INTO stations (name, station_type, is_active) VALUES (?, ?, 1)`,
          [name, stationType]
        );
        station = { id: created.insertId, name };
      }
      return station;
    };

    // Format display label for assigned_to when transferring to a user with credentials
    const formatNewAssignee = () => {
      if (!toUser) return assignedTo;
      const meta = [toUserStaffId, toUserDepartment].filter(Boolean).join(" • ");
      return meta ? `${toUser} (${meta})` : toUser;
    };

    const result = await runTransaction(async () => {
      let lastStationName = requestedStationName || "";

      const movedItems: Array<{
        id: number;
        item_name: string;
        serial_number: string | null;
        category: string;
        from_station: string;
        from_user: string | null;
        to_user: string | null;
        quantity: number;
      }> = [];

      for (const id of ids) {
        const existing = await queryOne<{
          id: number;
          item_name: string;
          serial_number: string | null;
          machine_name: string | null;
          category: string;
          station_id: number;
          station_name: string;
          status: string;
          received_by: string | null;
          assigned_to: string | null;
          quantity_purchased: number;
          comments: string | null;
        }>(
          `SELECT id, item_name, serial_number, machine_name, category, station_id, station_name,
                  status, received_by, assigned_to, quantity_purchased, comments
           FROM hardware_items WHERE id = ?`,
          [id]
        );
        if (!existing) continue;

        const targetStation = requestedStationName
          ? await resolveStation(requestedStationName)
          : { id: existing.station_id, name: existing.station_name };
        lastStationName = targetStation.name;

        const previousUser = existing.assigned_to || existing.received_by || "Unassigned";
        const previousMachine = existing.machine_name || null;
        const effectiveNewMachine = newMachineName || previousMachine;
        const formattedAssignee =
          mode === "user_transfer"
            ? formatNewAssignee()
            : mode === "return_to_store"
            ? null
            : assignedTo;

        const traceNote =
          mode === "user_transfer"
            ? `User Handover: ${previousUser} → ${toUser}${toUserStaffId ? ` [ID: ${toUserStaffId}]` : ""}${
                toUserDepartment ? ` (${toUserDepartment})` : ""
              }${notes ? ` — ${notes}` : ""}`
            : notes;

        const mergedComments = traceNote
          ? existing.comments
            ? `${existing.comments} | ${traceNote}`
            : traceNote
          : existing.comments;

        if (mode === "return_to_store") {
          await execute(
            `UPDATE hardware_items SET
              station_id = ?,
              station_name = ?,
              quantity_distributed = 0,
              quantity_remaining = quantity_purchased,
              status = 'In Store',
              received_by = COALESCE(?, received_by),
              assigned_to = NULL,
              comments = ?,
              updated_by = ?,
              updated_at = datetime('now')
            WHERE id = ?`,
            [
              targetStation.id,
              targetStation.name,
              receivedBy || session.name,
              mergedComments,
              session.id,
              id,
            ]
          );
        } else if (mode === "user_transfer") {
          await execute(
            `UPDATE hardware_items SET
              station_id = ?,
              station_name = ?,
              machine_name = COALESCE(?, machine_name),
              department = COALESCE(?, department),
              quantity_distributed = quantity_purchased,
              quantity_remaining = 0,
              status = ?,
              received_by = ?,
              assigned_to = ?,
              comments = ?,
              updated_by = ?,
              updated_at = datetime('now')
            WHERE id = ?`,
            [
              targetStation.id,
              targetStation.name,
              newMachineName,
              toUserDepartment,
              nextStatus,
              receivedBy || toUser,
              formattedAssignee,
              mergedComments,
              session.id,
              id,
            ]
          );
        } else {
          await execute(
            `UPDATE hardware_items SET
              station_id = ?,
              station_name = ?,
              quantity_distributed = quantity_purchased,
              quantity_remaining = 0,
              status = ?,
              received_by = COALESCE(?, received_by),
              assigned_to = COALESCE(?, assigned_to),
              comments = ?,
              updated_by = ?,
              updated_at = datetime('now')
            WHERE id = ?`,
            [
              targetStation.id,
              targetStation.name,
              nextStatus,
              receivedBy,
              assignedTo,
              mergedComments,
              session.id,
              id,
            ]
          );
        }

        const movementAction =
          mode === "return_to_store"
            ? "RETURN_TO_STORE"
            : mode === "user_transfer"
            ? "USER_TRANSFER"
            : "TRANSFER";

        await execute(
          `INSERT INTO hardware_movements (
            hardware_id, action, from_station, to_station, from_status, to_status,
            quantity, received_by, assigned_to,
            from_user, to_user, to_user_staff_id, to_user_department, to_user_contact,
            from_machine_name, to_machine_name,
            device_condition, accessories,
            notes, performed_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            movementAction,
            existing.station_name,
            targetStation.name,
            existing.status,
            nextStatus,
            existing.quantity_purchased,
            mode === "user_transfer" ? receivedBy || toUser : receivedBy,
            formattedAssignee,
            previousUser,
            mode === "user_transfer" ? toUser : assignedTo || receivedBy || null,
            mode === "user_transfer" ? toUserStaffId : null,
            mode === "user_transfer" ? toUserDepartment : null,
            mode === "user_transfer" ? toUserContact : null,
            previousMachine,
            effectiveNewMachine,
            deviceCondition,
            accessories,
            notes,
            session.name,
          ]
        );

        movedItems.push({
          id: existing.id,
          item_name: existing.item_name,
          serial_number: existing.serial_number,
          category: existing.category,
          from_station: existing.station_name,
          from_user: previousUser,
          to_user: mode === "user_transfer" ? toUser : assignedTo,
          quantity: existing.quantity_purchased,
        });
      }

      return { stationName: lastStationName, movedItems };
    });

    await logAudit({
      userId: session.id,
      userName: session.name,
      action:
        mode === "return_to_store"
          ? "RETURN_TO_STORE"
          : mode === "user_transfer"
          ? "USER_TRANSFER_HARDWARE"
          : "TRANSFER_HARDWARE",
      tableName: "hardware_items",
      recordId: ids.length === 1 ? ids[0] : null,
      newValues: {
        ids,
        mode,
        target_station: result.stationName,
        status: nextStatus,
        to_user: toUser,
        to_user_staff_id: toUserStaffId,
        to_user_department: toUserDepartment,
        to_user_contact: toUserContact,
        new_machine_name: newMachineName,
        received_by: receivedBy,
        assigned_to: assignedTo,
        notes,
      },
      ipAddress: getClientIp(req.headers),
    });

    const prefix = mode === "return_to_store" ? "RET" : mode === "user_transfer" ? "USR" : "TRF";
    const refNumber = `DVLA-${prefix}-${Date.now().toString().slice(-6)}`;

    return NextResponse.json({
      success: true,
      affected: result.movedItems.length,
      station_name: result.stationName,
      receipt: {
        ref_number: refNumber,
        type:
          mode === "return_to_store"
            ? "Return to Store"
            : mode === "user_transfer"
            ? "User-to-User Transfer"
            : "Station Transfer",
        date: new Date().toISOString(),
        issued_by: session.name,
        destination_station: result.stationName,
        from_user:
          result.movedItems.length === 1
            ? result.movedItems[0].from_user || ""
            : Array.from(new Set(result.movedItems.map((m) => m.from_user).filter(Boolean))).join(", "),
        received_by: receivedBy || toUser || "",
        assigned_to:
          mode === "user_transfer"
            ? [toUser, toUserStaffId, toUserDepartment, toUserContact].filter(Boolean).join(" • ")
            : assignedTo || "",
        device_condition: deviceCondition || "",
        accessories: accessories || "",
        notes: notes || "",
        items: result.movedItems,
      },
    });
  } catch (err) {
    console.error("POST /api/hardware/transfer error:", err);
    return NextResponse.json({ error: "Transfer failed." }, { status: 500 });
  }
}
