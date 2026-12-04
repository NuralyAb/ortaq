import { NextResponse, NextRequest } from "next/server";
import { withAuth } from "next-auth/middleware";

// CORS headers for mobile API routes
function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };
}

export default function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Handle CORS for mobile API routes
  if (pathname.startsWith("/api/mobile") || pathname.startsWith("/api/cron")) {
    // Preflight
    if (req.method === "OPTIONS") {
      return new NextResponse(null, { status: 204, headers: corsHeaders() });
    }

    // Actual request — add CORS headers to response
    const response = NextResponse.next();
    Object.entries(corsHeaders()).forEach(([key, value]) => {
      response.headers.set(key, value);
    });
    return response;
  }

  // Protected web routes — NextAuth middleware
  const protectedPaths = [
    "/dashboard",
    "/profile",
    "/pgsi-test",
    "/diary",
    "/analytics",
    "/support",
    "/resources",
  ];

  const isProtected = protectedPaths.some(
    (path) => pathname.startsWith(path)
  );

  if (isProtected) {
    // @ts-ignore — withAuth returns a middleware function
    return withAuth({
      pages: { signIn: "/login" },
    })(req as any, {} as any);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/profile/:path*",
    "/pgsi-test/:path*",
    "/diary/:path*",
    "/analytics/:path*",
    "/support/:path*",
    "/resources/:path*",
    "/api/mobile/:path*",
    "/api/cron/:path*",
  ],
};
