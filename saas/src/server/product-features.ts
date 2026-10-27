import "server-only";
import { withActor } from "./database";
// The database flag guards UI, API, triggers and delivery; a saved preference cannot enable a backlogged feature.
export async function followEmailsEnabled() {
  return withActor(
    null,
    null,
    async (client) =>
      (await client.query("select private.follow_emails_enabled() enabled"))
        .rows[0].enabled === true,
  );
}
