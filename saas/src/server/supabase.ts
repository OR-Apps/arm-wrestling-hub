import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { configuration } from "./config";

// Only server code reads Auth tokens; the browser receives HttpOnly cookies, never refresh-token JSON.
export async function authClient() {
  const jar = await cookies();
  const config = configuration();
  return createServerClient(
    config.SUPABASE_URL,
    config.SUPABASE_PUBLISHABLE_KEY,
    {
      cookieOptions: {
        httpOnly: true,
        secure: config.APP_ORIGIN.startsWith("https:"),
        sameSite: "lax",
        path: "/",
      },
      cookies: {
        getAll: () => jar.getAll(),
        setAll: (values) => {
          try {
            for (const { name, value, options } of values)
              jar.set(name, value, options);
          } catch {
            /* Server components cannot write cookies; the proxy refreshes them first. */
          }
        },
      },
    },
  );
}
