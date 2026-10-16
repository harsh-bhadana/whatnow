import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/auth.config";

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  // Check both req.auth and req.auth.user for defense-in-depth against error objects
  const isLoggedIn = Boolean(req.auth && typeof req.auth === "object" && req.auth.user);
  const { pathname } = req.nextUrl;
  const isOnAuthRoute = pathname.startsWith("/auth");

  if (isOnAuthRoute) {
    if (isLoggedIn) {
      return NextResponse.redirect(new URL("/", req.nextUrl));
    }
    return NextResponse.next();
  }

  if (!isLoggedIn && !pathname.startsWith("/api")) {
    return NextResponse.redirect(new URL("/auth/signin", req.nextUrl));
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|sw\\.js|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|webp|ico|txt)$).*)",
  ],
};
