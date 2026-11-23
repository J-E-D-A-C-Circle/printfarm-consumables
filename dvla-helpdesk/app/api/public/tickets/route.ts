import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { queryOne, execute } from "@/lib/db";
import { computeSlaDueAt, type TicketPriority } from "@/lib/constants";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let title = "";
    let description = "";
    let category = "Other";
    let priority: TicketPriority = "Medium";
    let stationName = "Headquarters (Cantonments / 37)";
    let department: string | null = null;
    let assetTag: string | null = null;
    let requesterName = "";
    let staffId: string | null = null;
    let requesterContact: string | null = null;
    let attachmentUrl: string | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      title = String(form.get("title") || "").trim();
      description = String(form.get("description") || "").trim();
      category = String(form.get("category") || "Other").trim();
      const rawPrio = String(form.get("priority") || "Medium");
      priority = (["Critical", "High", "Medium", "Low"].includes(rawPrio)
        ? rawPrio
        : "Medium") as TicketPriority;
      stationName = String(form.get("station_name") || stationName).trim();
      department = String(form.get("department") || "").trim() || null;
      assetTag = String(form.get("asset_tag") || "").trim() || null;
      requesterName = String(form.get("requester_name") || "").trim();
      staffId = String(form.get("staff_id") || "").trim() || null;
      requesterContact = String(form.get("requester_contact") || "").trim() || null;

      const file = form.get("attachment");
      if (file && typeof file === "object" && "arrayBuffer" in file && file.size > 0) {
        if (file.size > MAX_UPLOAD_BYTES) {
          return NextResponse.json(
            { error: "Attachment must be smaller than 5MB." },
            { status: 400 }
          );
        }
        const ext = ALLOWED_IMAGE_TYPES[file.type];
        if (!ext) {
          return NextResponse.json(
            { error: "Only JPG, PNG, WEBP, or GIF images are allowed." },
            { status: 400 }
          );
        }
        const uploadsDir = path.join(process.cwd(), "data", "uploads");
        fs.mkdirSync(uploadsDir, { recursive: true });
        const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
        const bytes = Buffer.from(await file.arrayBuffer());
        fs.writeFileSync(path.join(uploadsDir, filename), bytes);
        attachmentUrl = `/api/uploads/${filename}`;
      }
    } else {
      const body = await req.json();
      title = String(body.title || "").trim();
      description = String(body.description || "").trim();
      category = String(body.category || "Other").trim();
      priority = (["Critical", "High", "Medium", "Low"].includes(body.priority)
        ? body.priority
        : "Medium") as TicketPriority;
      stationName = String(body.station_name || stationName).trim();
      department = body.department ? String(body.department).trim() : null;
      assetTag = body.asset_tag ? String(body.asset_tag).trim() : null;
      requesterName = String(body.requester_name || "").trim();
      staffId = body.staff_id ? String(body.staff_id).trim() : null;
      requesterContact = body.requester_contact ? String(body.requester_contact).trim() : null;
    }

    if (!requesterName || !title || !description) {
      return NextResponse.json(
        { error: "Your name, issue subject, and description are required." },
        { status: 400 }
      );
    }

    const year = new Date().getFullYear();
    const lastRow = await queryOne<{ max_id: number }>(
      `SELECT COALESCE(MAX(id), 0) AS max_id FROM tickets`
    );
    const nextSeq = Number(lastRow?.max_id || 0) + 1;
    const ticketNumber = `TKT-${year}-${String(nextSeq).padStart(4, "0")}`;
    const slaDueAt = computeSlaDueAt(priority);

    const res = await execute(
      `INSERT INTO tickets (
        ticket_number, title, description, category, priority, status,
        station_name, department, asset_tag, attachment_url,
        requester_name, staff_id, requester_contact, sla_due_at
      ) VALUES (?, ?, ?, ?, ?, 'Open', ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ticketNumber,
        title,
        description,
        category,
        priority,
        stationName,
        department,
        assetTag,
        attachmentUrl,
        requesterName,
        staffId,
        requesterContact,
        slaDueAt,
      ]
    );

    const created = await queryOne(`SELECT * FROM tickets WHERE id = ?`, [res.insertId]);

    await logAudit({
      userName: `${requesterName} (Employee Self-Service)`,
      action: "PUBLIC_TICKET_SUBMITTED",
      targetTable: "tickets",
      targetId: ticketNumber,
      details: { title, priority, category, stationName, staffId },
    });

    return NextResponse.json({ ticket: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to submit ticket" },
      { status: 500 }
    );
  }
}
