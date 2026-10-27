import { NextResponse } from "next/server";
import { isConfigured } from "@/server/config";
import project from "../../../../package.json";

export const dynamic = "force-dynamic";

// Liveness starts without infrastructure secrets; readiness reports only safe configuration status.
export function GET() {
  return NextResponse.json(
    {
      status: "ok",
      version: project.version,
      commit:
        process.env.RENDER_GIT_COMMIT ?? process.env.APP_COMMIT ?? "local",
      configured: isConfigured(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
