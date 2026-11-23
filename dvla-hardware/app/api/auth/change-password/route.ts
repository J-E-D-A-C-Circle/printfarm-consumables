import { NextRequest, NextResponse } from "next/server";
import { queryOne, execute } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { verifyPassword, hashPassword } from "@/lib/passwords";
import { logAudit, getClientIp } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const currentPassword = String(body.currentPassword || "");
    const newPassword = String(body.newPassword || "");

    if (!currentPassword || !newPassword) {
      return NextResponse.json(
        { error: "Current password and new password are required." },
        { status: 400 }
      );
    }

    if (newPassword.length < 8) {
      return NextResponse.json(
        { error: "New password must be at least 8 characters long." },
        { status: 400 }
      );
    }

    const user = await queryOne<{ id: number; password_hash: string }>(
      `SELECT id, password_hash FROM users WHERE id = ?`,
      [session.id]
    );
    if (!user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const valid = await verifyPassword(currentPassword, user.password_hash);
    if (!valid) {
      return NextResponse.json(
        { error: "Current password is incorrect." },
        { status: 400 }
      );
    }

    const nextHash = await hashPassword(newPassword);
    await execute(
      `UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = datetime('now') WHERE id = ?`,
      [nextHash, session.id]
    );

    await logAudit({
      userId: session.id,
      userName: session.name,
      action: "CHANGE_PASSWORD",
      tableName: "users",
      recordId: session.id,
      ipAddress: getClientIp(req.headers),
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("POST /api/auth/change-password error:", err);
    return NextResponse.json({ error: "Failed to change password." }, { status: 500 });
  }
}
