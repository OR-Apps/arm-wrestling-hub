import { NextResponse } from "next/server";
import project from "../../../../package.json";
import { configuration, isConfigured } from "@/server/config";
import { withActor } from "@/server/database";

export const dynamic = "force-dynamic";

// Readiness proves a restricted database connection and reachable Auth, without exposing provider details.
export async function GET() {
  let ready = false;
  if (isConfigured()) {
    try {
      const database = await withActor(null, null, (client) =>
        client.query(
          "select r.rolname='app_runtime' and not r.rolsuper and not r.rolbypassrls and c.relowner<>r.oid as safe from pg_roles r cross join pg_class c join pg_namespace n on n.oid=c.relnamespace where r.rolname=current_user and n.nspname='app' and c.relname='users'",
        ),
      );
      const config = configuration();
      const auth = await fetch(`${config.SUPABASE_URL}/auth/v1/health`, {
        headers: { apikey: config.SUPABASE_PUBLISHABLE_KEY },
        cache: "no-store",
        signal: AbortSignal.timeout(3000),
      });
      ready = database.rows[0]?.safe === true && auth.ok;
    } catch {
      /* Public readiness never returns connection strings, driver errors or API keys. */
    }
  }
  return NextResponse.json(
    {
      ready,
      configured: isConfigured(),
      version: project.version,
      commit:
        process.env.RENDER_GIT_COMMIT ?? process.env.APP_COMMIT ?? "local",
    },
    { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
