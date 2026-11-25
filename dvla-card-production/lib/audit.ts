import { execute } from "./db";
import type { SessionUser } from "./auth";

export async function logAudit(
  user: SessionUser | null,
  action: string,
  entityType: string,
  entityId?: string | number | null,
  details?: string | null
): Promise<void> {
  try {
    await execute(
      `INSERT INTO audit_logs (user_id, user_name, action, entity_type, entity_id, details)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        user?.id ?? null,
        user?.name ?? "System",
        action,
        entityType,
        entityId !== undefined && entityId !== null ? String(entityId) : null,
        details ?? null,
      ]
    );
  } catch (err) {
    console.error("[audit] failed to log:", err);
  }
}
