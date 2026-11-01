import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Refresh provider sessions before server rendering; no authorization decision trusts a cookie alone.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (
    !url ||
    !key ||
    !request.cookies.getAll().some((cookie) => cookie.name.startsWith("sb-"))
  )
    return response;
  const auth = createServerClient(url, key, {
    cookieOptions: {
      httpOnly: true,
      secure: process.env.APP_ORIGIN?.startsWith("https:"),
      sameSite: "lax",
      path: "/",
    },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (values) => {
        for (const { name, value } of values) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of values)
          response.cookies.set(name, value, options);
      },
    },
  });
  await auth.auth.getUser();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = {
  matcher: [
    "/dashboard/:path*",
    "/profile/:path*",
    "/pullers/:path*",
    "/challenges/:path*",
    "/discover/:path*",
    "/clubs/:path*",
    "/organizations/:path*",
    "/promoters/:path*",
    "/roadmap/:path*",
    "/admin/:path*",
    "/users/:path*",
    "/tournaments/:path*",
    "/t/:path*",
    "/api/v1/:path*",
    "/auth/:path*",
  ],
};
