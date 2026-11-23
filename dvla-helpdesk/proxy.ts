import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { COOKIE_NAME, getSessionFromRequest, hasMinRole } from "@/lib/auth";

const PUBLIC_PATHS = ["/login", "/logout", "/support", "/api/auth", "/api/health", "/api/public", "/api/uploads"];
const ADMIN_ONLY_PATHS = ["/users", "/api/users", "/cms", "/api/cms"];
const SUPERVISOR_PATHS = ["/audit-logs", "/api/audit-logs"];

function applySecurityHeaders(response: NextResponse): NextResponse {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "SAMEORIGIN");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  return response;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname === "/oop.png" ||
    pathname.endsWith(".png") ||
    pathname.endsWith(".svg") ||
    pathname.endsWith(".ico")
  ) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/logout")) {
    const res = applySecurityHeaders(NextResponse.next());
    res.cookies.delete(COOKIE_NAME);
    return res;
  }

  const session = await getSessionFromRequest(request);

  if (pathname.startsWith("/login")) {
    if (session) {
      return applySecurityHeaders(NextResponse.redirect(new URL("/", request.url)));
    }
    return applySecurityHeaders(NextResponse.next());
  }

  if (PUBLIC_PATHS.some((r) => pathname.startsWith(r))) {
    return applySecurityHeaders(NextResponse.next());
  }

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return applySecurityHeaders(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
    }
    const loginUrl = new URL("/login", request.url);
    if (pathname !== "/") loginUrl.searchParams.set("from", pathname);
    return applySecurityHeaders(NextResponse.redirect(loginUrl));
  }

  if (ADMIN_ONLY_PATHS.some((r) => pathname.startsWith(r))) {
    if (!hasMinRole(session, "Administrator")) {
      if (pathname.startsWith("/api/")) {
        return applySecurityHeaders(
          NextResponse.json({ error: "Forbidden: Administrator role required." }, { status: 403 })
        );
      }
      return applySecurityHeaders(NextResponse.redirect(new URL("/?access=denied", request.url)));
    }
  }

  if (SUPERVISOR_PATHS.some((r) => pathname.startsWith(r))) {
    if (!hasMinRole(session, "IT Supervisor")) {
      if (pathname.startsWith("/api/")) {
        return applySecurityHeaders(
          NextResponse.json({ error: "Forbidden: Supervisor role required." }, { status: 403 })
        );
      }
      return applySecurityHeaders(NextResponse.redirect(new URL("/?access=denied", request.url)));
    }
  }

  const response = applySecurityHeaders(NextResponse.next());
  response.headers.set("x-user-id", String(session.id));
  response.headers.set("x-user-role", session.role);
  response.headers.set("x-user-name", session.name);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
