import { NextResponse } from "next/server";
import { authClient } from "@/server/supabase";
import { configuration } from "@/server/config";
import { authDestination } from "@/contracts/foundation";
import { cookies } from "next/headers";

// Exchange the single-use PKCE code on the server and allow only known local return paths.
export async function GET(request: Request) {
  const url = new URL(request.url),
    origin = configuration().APP_ORIGIN;
  const code = url.searchParams.get("code");
  if (code) {
    const auth = await authClient();
    const { error } = await auth.auth.exchangeCodeForSession(code);
    if (!error) {
      const jar = await cookies(),
        destination = authDestination(
          url.searchParams.get("next") ?? jar.get("hub-return")?.value ?? null,
        );
      jar.delete("hub-return");
      return NextResponse.redirect(new URL(destination, origin));
    }
  }
  return NextResponse.redirect(
    new URL("/sign-in?message=link-expired", origin),
  );
}
