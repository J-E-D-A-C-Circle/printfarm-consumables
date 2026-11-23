import { execute } from "./db";

export async function logAudit(params: {
  userId?: number | null;
  userName?: string | null;
  action: string;
  targetTable?: string | null;
  targetId?: string | number | null;
  details?: Record<string, unknown> | string | null;
}) {
  try {
    const detailStr =
      typeof params.details === "string"
        ? params.details
        : params.details
        ? JSON.stringify(params.details)
        : null;
    await execute(
      `INSERT INTO audit_logs (user_id, user_name, action, target_table, target_id, details) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        params.userId ?? null,
        params.userName ?? null,
        params.action,
        params.targetTable ?? null,
        params.targetId != null ? String(params.targetId) : null,
        detailStr,
      ]
    );
  } catch (err) {
    console.error("[Audit] Failed to write audit log:", err);
  }
}
