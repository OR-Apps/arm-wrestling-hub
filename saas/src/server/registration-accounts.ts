import "server-only";
import type { z } from "zod";
import { withIdentity, type Identity } from "./actor-context";
import { audit, permission, readReason } from "./tournament-store";
import { HttpError } from "./http-errors";
import type {
  registrationAccountSearchSchema,
  RegistrationAccount,
} from "../contracts/registration-workflow";

// Recheck current event capability on every page; never cache the global name projection across actors/support sessions.
export function searchRegistrationAccounts(
  actor: Identity,
  eventId: string,
  input: z.infer<typeof registrationAccountSearchSchema>,
) {
  return withIdentity(
    actor,
    readReason(actor, "registration account search"),
    async (client) => {
      await permission(client, eventId, "registration.manage");
      const event = (
        await client.query<{ id: string; organization_id: string }>(
          "select id,organization_id from app.tournaments where id=$1",
          [eventId],
        )
      ).rows[0];
      if (!event) throw new HttpError(404, "Not found.");
      const limited = await client.query(
        "select private.consume_rate_limit($1,60,60) allowed",
        [`registration-account-search:${actor.id}`],
      );
      if (!limited.rows[0].allowed)
        throw new HttpError(
          429,
          "Too many searches. Please wait a minute and try again.",
        );
      const result = await client.query(
        "select * from private.search_registration_accounts($1,$2,$3)",
        [eventId, input.query, input.offset],
      );
      const accounts: RegistrationAccount[] = result.rows
        .slice(0, 20)
        .map((row) => ({
          selectionId: row.selection_id,
          displayName: row.display_name,
          nickname: row.nickname,
          state: row.state,
          country: row.country,
          participantId: row.participant_id,
          participantName: row.participant_name,
        }));
      await audit(client, actor, event, "registration.accounts.searched", {
        queryLength: input.query.length,
        returned: accounts.length,
        offset: input.offset,
      });
      return {
        accounts,
        hasMore: result.rows.length > 20,
        offset: input.offset,
      };
    },
  );
}
