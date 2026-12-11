import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE_NAME,
  verifySessionToken,
  type UserRole,
} from "@/lib/auth";

const allowedRoles: Record<string, UserRole[]> = {
  "/admin": ["admin"],
  "/manager": ["admin", "manager"],
  "/petugas": ["admin", "manager", "staff"],
  "/staff": ["admin", "manager", "staff"],
};

function getRequiredRoles(pathname: string): UserRole[] | null {
  const route = Object.keys(allowedRoles).find(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  return route ? allowedRoles[route] : null;
}

export async function middleware(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  if (!session) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set(
      "callbackUrl",
      `${request.nextUrl.pathname}${request.nextUrl.search}`,
    );

    const response = NextResponse.redirect(loginUrl);
    if (token) {
      response.cookies.delete(SESSION_COOKIE_NAME);
    }
    return response;
  }

  const requiredRoles = getRequiredRoles(request.nextUrl.pathname);
  if (requiredRoles && !requiredRoles.includes(session.role)) {
    return NextResponse.redirect(new URL("/?error=forbidden", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/admin/:path*",
    "/manager/:path*",
    "/petugas/:path*",
    "/staff/:path*",
  ],
};
