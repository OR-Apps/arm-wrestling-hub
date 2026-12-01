"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { currentIdentity, withIdentity } from "./identity";
import {
  alphaWorkspaces,
  managerCookie,
  operatorKey,
} from "./workspace-navigation";

// Fixed destinations keep this presentation-only action independent of tournament authority.
export async function changeManagerMode(
  expectedOperator: string,
  enable: boolean,
  stay: boolean,
) {
  const actor = await currentIdentity();
  if (!actor || operatorKey(actor) !== expectedOperator) redirect("/sign-in");
  const jar = await cookies();
  if (enable)
    jar.set(managerCookie, expectedOperator, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.APP_ORIGIN?.startsWith("https:"),
    });
  else jar.delete(managerCookie);
  if (enable && !stay) redirect("/tournaments?scope=manage");
}

// Recheck the session on submission and serialize the setting and its audit record in one transaction.
export async function changeWorkspaceVisibility(
  expectedOperator: string,
  path: string,
  visible: boolean,
) {
  const actor = await currentIdentity();
  if (
    !actor?.is_platform_admin ||
    actor.support ||
    operatorKey(actor) !== expectedOperator
  )
    return "Administrator access changed. Reload before editing.";
  if (
    !alphaWorkspaces.some((item) => item.path === path) ||
    typeof visible !== "boolean"
  )
    return "Unknown workspace setting.";
  const reason = "Update site navigation visibility";
  try {
    await withIdentity(actor, reason, async (db) => {
      await db.query("select id from app.users where id=$1 for share", [
        actor.id,
      ]);
      const result = await db.query(
        "update app.workspace_navigation set visible=$2 where path=$1 returning path",
        [path, visible],
      );
      if (!result.rowCount) throw new Error("Setting unavailable");
      await db.query(
        "insert into app.audit_events(actor_id,action,reason,details) values($1,'workspace.navigation.updated',$2,$3)",
        [actor.id, reason, JSON.stringify({ path, visible })],
      );
    });
  } catch {
    return "Could not save this setting. Reload and try again.";
  }
  revalidatePath("/", "layout");
  return visible ? "Shown in navigation." : "Hidden from navigation.";
}
