"use server";

import { redirect } from "next/navigation";
import { queryOne, execute } from "@/lib/db";
import { createSession, destroySession } from "@/lib/auth";
import { verifyPassword } from "@/lib/passwords";
import { logAudit } from "@/lib/audit";

interface DBUser {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  password_hash: string;
  role: "Administrator" | "Supervisor" | "Store Officer" | "Station Officer" | "Viewer";
  status: string;
  must_change_password: number;
  failed_login_attempts: number;
  locked_until: string | null;
}

export interface LoginState {
  error?: string;
}

export async function login(
  _prevState: LoginState,
  formData: FormData
): Promise<LoginState> {
  const email = formData.get("email")?.toString().trim() ?? "";
  const password = formData.get("password")?.toString() ?? "";

  if (!email || !password) {
    return { error: "Email and password are required." };
  }

  const user = await queryOne<DBUser>(
    `SELECT * FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1`,
    [email]
  );

  if (!user) {
    return { error: "Invalid email or password." };
  }

  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    return { error: "Account temporarily locked. Try again later." };
  }

  if (user.status === "Inactive") {
    return { error: "Your account has been deactivated. Contact an administrator." };
  }

  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    const attempts = user.failed_login_attempts + 1;
    const lockUntil = attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString().slice(0, 19).replace("T", " ") : null;
    await execute(
      `UPDATE users SET failed_login_attempts = ?, locked_until = ? WHERE id = ?`,
      [attempts, lockUntil, user.id]
    );
    await logAudit({
      userId: user.id,
      userName: `${user.first_name} ${user.last_name}`,
      action: attempts >= 5 ? "ACCOUNT_LOCKED" : "LOGIN_FAILED",
      newValues: { email, attempts },
    });
    return { error: "Invalid email or password." };
  }

  await execute(
    `UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = datetime('now') WHERE id = ?`,
    [user.id]
  );

  await createSession({
    id: user.id,
    email: user.email,
    name: `${user.first_name} ${user.last_name}`,
    role: user.role,
    mustChangePassword: user.must_change_password === 1,
  });

  await logAudit({
    userId: user.id,
    userName: `${user.first_name} ${user.last_name}`,
    action: "LOGIN",
  });

  redirect("/");
}

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/login");
}
