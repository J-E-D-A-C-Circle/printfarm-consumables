"use server";

import { redirect } from "next/navigation";
import { query } from "@/lib/db";
import { verifyPassword } from "@/lib/passwords";
import { createSession, destroySession, getSession, type UserRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  station_name: string | null;
  is_active: number;
}

export async function loginAction(
  _prevState: { error?: string } | null,
  formData: FormData
): Promise<{ error?: string }> {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");

  if (!email || !password) {
    return { error: "Please enter both email and password." };
  }

  const users = await query<UserRow>(
    `SELECT id, name, email, password_hash, role, station_name, is_active FROM users WHERE LOWER(email) = ? LIMIT 1`,
    [email]
  );

  const user = users[0];
  if (!user || !user.is_active) {
    return { error: "Invalid credentials or account deactivated." };
  }

  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    return { error: "Invalid email or password." };
  }

  const sessionUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    stationName: user.station_name,
  };

  await createSession(sessionUser);
  await logAudit(sessionUser, "LOGIN", "user", user.id, `Signed in as ${user.role}`);
  redirect("/");
}

export async function logoutAction(): Promise<void> {
  const session = await getSession();
  if (session) {
    await logAudit(session, "LOGOUT", "user", session.id, "Signed out");
  }
  await destroySession();
  redirect("/login");
}
