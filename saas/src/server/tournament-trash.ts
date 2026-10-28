import "server-only";
import type { z } from "zod";
import { withIdentity, type Identity } from "./actor-context";
import { once, readReason } from "./tournament-store";
import type { tournamentTrashSchema } from "../contracts/tournaments";
import type { TrashedTournament } from "../contracts/tournament-view";

// The SQL projection checks current promoter-owner/admin authority independently for every trashed event.
export function tournamentTrash(actor: Identity) {
  return withIdentity(
    actor,
    readReason(actor, "tournament trash"),
    async (client) =>
      (await client.query("select private.trashed_tournaments() events"))
        .rows[0].events as TrashedTournament[],
  );
}

// Keep cleanup under the same actor-bound receipt protocol as live competition commands, with an aggregate-locked SQL mutation.
export function changeTournamentTrash(
  actor: Identity,
  eventId: string,
  input: z.infer<typeof tournamentTrashSchema>,
  restore: boolean,
  requestId: string,
) {
  return withIdentity(actor, input.reason, (client) =>
    once(client, actor, requestId, { eventId, input, restore }, async () => {
      const revision = (
        await client.query(
          "select private.change_tournament_trash($1,$2,$3,$4) revision",
          [eventId, input.expectedRevision, input.confirmation, restore],
        )
      ).rows[0].revision as number;
      return {
        revision,
        message: restore
          ? "Tournament restored. Review its status before reopening registration."
          : "Tournament moved to Trash.",
        redirect: restore
          ? `/tournaments/${eventId}`
          : "/tournaments?scope=trash",
      };
    }),
  );
}
