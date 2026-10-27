import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { authClient } from "./supabase";
import { withActor, rows } from "./database";
import { isConfigured } from "./config";

export type Identity = {
  id: string;
  email: string;
  display_name: string;
  is_platform_admin: boolean;
  status: string;
};

// Provider verification and current database activation/role checks precede every private request.
export const currentIdentity = cache(async (): Promise<Identity | null> => {
  if (!isConfigured()) return null;
  const auth = await authClient();
  const { data, error } = await auth.auth.getUser();
  if (error || !data.user || !data.user.email_confirmed_at) return null;
  const profiles = await withActor(data.user.id, null, (client) =>
    rows<Omit<Identity, "email">>(
      client,
      "select id,display_name,is_platform_admin,status from app.users where id=$1",
      [data.user.id],
    ),
  );
  return profiles[0] ? { ...profiles[0], email: data.user.email ?? "" } : null;
});
export async function requireIdentity() {
  const actor = await currentIdentity();
  if (!actor) redirect("/sign-in");
  return actor;
}
