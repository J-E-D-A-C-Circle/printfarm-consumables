import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";

const FALLBACK_DEV_SECRET = "dvla-hardware-fallback-secret-change-in-production";

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (process.env.NODE_ENV === "production") {
    if (!secret || secret === FALLBACK_DEV_SECRET || secret.length < 32) {
      console.warn(
        "[SECURITY WARNING] JWT_SECRET should be set to a strong 32+ character random value in production."
      );
    }
  }
  return new TextEncoder().encode(secret || FALLBACK_DEV_SECRET);
}

const JWT_SECRET = getJwtSecret();
export const COOKIE_NAME = "dvla_hw_session";
const EXPIRES_IN = "8h";

export type UserRole =
  | "Administrator"
  | "Supervisor"
  | "Store Officer"
  | "Station Officer"
  | "Viewer";

export interface SessionUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  mustChangePassword: boolean;
}

export async function createSession(user: SessionUser): Promise<void> {
  const token = await new SignJWT({ ...user })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(EXPIRES_IN)
    .sign(JWT_SECRET);

  const cookieStore = await cookies();
  const isSecure = process.env.COOKIE_SECURE === "true";
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: isSecure,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
}

export async function getSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyToken(token);
}

export async function getSessionFromRequest(
  req: NextRequest
): Promise<SessionUser | null> {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyToken(token);
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

async function verifyToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return payload as unknown as SessionUser;
  } catch {
    return null;
  }
}

export const ROLES: Record<UserRole, number> = {
  Administrator: 5,
  Supervisor: 4,
  "Store Officer": 3,
  "Station Officer": 2,
  Viewer: 1,
};

export function hasMinRole(
  user: SessionUser | null | undefined,
  minRole: UserRole
): boolean {
  if (!user || !user.role) return false;
  return (ROLES[user.role] || 0) >= ROLES[minRole];
}

export function canManageUsers(role?: string | null): boolean {
  return role === "Administrator";
}

export function canManageHardware(role?: string | null): boolean {
  return Boolean(role && role !== "Viewer");
}

export function canDeleteHardware(role?: string | null): boolean {
  return role === "Administrator" || role === "Supervisor";
}
