import "server-only";
import { cache } from "react";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { isConfigured } from "./config";
import { withActor } from "./database";
import type { Identity } from "./identity";

export const alphaWorkspaces = [
  { path: "/pullers", label: "Pullers" },
  { path: "/organizations", label: "Promoters" },
  { path: "/challenges", label: "Challenges" },
] as const;

// React deduplicates reads within one render, including the admin controls and both menus.
export const hiddenWorkspaces = cache(async () => {
  if (!isConfigured()) return new Set<string>();
  const hidden = await withActor(null, null, (db) =>
    db.query<{ path: string }>(
      "select path from app.workspace_navigation where not visible",
    ),
  );
  return new Set(hidden.rows.map((row) => row.path));
});

// A presentation preference belongs to one login and effective operator on this browser.
export const managerCookie = "hub-tournament-mode";
export function operatorKey(actor: Identity) {
  return createHash("sha256")
    .update(JSON.stringify([actor.id, actor.authSessionId, actor.support?.id]))
    .digest("hex");
}
export async function managerMode(actor?: Identity | null) {
  return (
    !!actor &&
    (await cookies()).get(managerCookie)?.value === operatorKey(actor)
  );
}
