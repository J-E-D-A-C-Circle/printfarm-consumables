import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";

const FALLBACK_DEV_SECRET = "dvla-lcp-fallback-secret-change-in-production";

function getJwtSecret(): Uint8Array {
  return new TextEncoder().encode(process.env.JWT_SECRET || FALLBACK_DEV_SECRET);
}

const JWT_SECRET = getJwtSecret();
export const COOKIE_NAME = "dvla_lcp_session";
const EXPIRES_IN = "8h";

export type UserRole =
  | "Administrator"
  | "Production Supervisor"
  | "Production Officer"
  | "Dispatch Officer"
  | "Viewer";

export interface SessionUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  stationName: string | null;
}

export async function createSession(user: SessionUser): Promise<void> {
  const token = await new SignJWT({ ...user })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(EXPIRES_IN)
    .sign(JWT_SECRET);

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === "true",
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

export async function getSessionFromRequest(req: NextRequest): Promise<SessionUser | null> {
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
  "Production Supervisor": 4,
  "Production Officer": 3,
  "Dispatch Officer": 2,
  Viewer: 1,
};

export function hasMinRole(user: SessionUser | null | undefined, minRole: UserRole): boolean {
  if (!user || !user.role) return false;
  return (ROLES[user.role] || 0) >= ROLES[minRole];
}
