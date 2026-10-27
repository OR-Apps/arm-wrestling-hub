import { NextResponse } from "next/server";
import { authClient } from "@/server/supabase";
import { configuration } from "@/server/config";
import { authDestination } from "@/contracts/foundation";

// Exchange the single-use PKCE code on the server and allow only known local return paths.
export async function GET(request: Request) {
  const url = new URL(request.url),
    origin = configuration().APP_ORIGIN;
  const code = url.searchParams.get("code");
  if (code) {
    const auth = await authClient();
    const { error } = await auth.auth.exchangeCodeForSession(code);
    if (!error)
      return NextResponse.redirect(
        new URL(authDestination(url.searchParams.get("next")), origin),
      );
  }
  return NextResponse.redirect(
    new URL("/sign-in?message=link-expired", origin),
  );
}
