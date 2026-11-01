import "server-only";
import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { withIdentity, type Identity } from "./actor-context";
import { HttpError } from "./http-errors";
import {
  audit,
  assertRosterOpen,
  bump,
  lockedEvent,
  once,
  readReason,
} from "./tournament-store";
import type { Division, Tournament } from "../contracts/tournament-view";
import type {
  DivisionFields,
  RegistrationInput,
} from "../contracts/tournaments";
import { validateEligibility } from "../domain/eligibility";
import { collectBirthDate } from "./private-profile";

export function divisionRules(division: Division): DivisionFields {
  return {
    name: division.name,
    divisionName: division.division_name,
    category: division.category,
    skill: division.skill,
    minAge: division.min_age ?? undefined,
    maxAge: division.max_age ?? undefined,
    minWeight:
      division.min_weight === null ? undefined : Number(division.min_weight),
    maxWeight:
      division.max_weight === null ? undefined : Number(division.max_weight),
    weightUnit: division.weight_unit,
    capacity: division.capacity ?? undefined,
  };
}
// One aggregate transaction registers all selected arms/classes or none; capacity is serialized by the event lock.
export async function registerEntries(
  client: PoolClient,
  actor: Identity,
  event: Tournament,
  input: RegistrationInput,
  assisted: boolean,
  accountProfileId?: string,
) {
  if (accountProfileId && (!assisted || input.participantId))
    throw new HttpError(
      400,
      "Choose an account or an existing tournament competitor, not both.",
    );
  if (
    !["registration_open", "check_in", "running"].includes(event.status) ||
    (!assisted && event.status !== "registration_open")
  )
    throw new HttpError(409, "Registration is not open for this tournament.");
  if (
    !assisted &&
    event.registration_closes_at &&
    new Date(event.registration_closes_at).getTime() <= Date.now()
  )
    throw new HttpError(409, "The registration deadline has passed.");
  if (!input.publicDisplay)
    throw new HttpError(
      400,
      "Confirm permission to display this competitor name in brackets and results.",
    );
  if (
    event.waiver_text &&
    (!input.waiverAccepted || input.waiverVersion !== event.waiver_version)
  )
    throw new HttpError(
      400,
      "Review and accept the current tournament waiver before registering.",
    );
  if (!assisted && input.participantId)
    throw new HttpError(
      400,
      "Self-registration uses your verified account identity.",
    );
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: event.time_zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(event.starts_at));
  const divisions: Division[] = [];
  for (const id of [...input.divisionIds].sort()) {
    const division = (
      await client.query<Division>(
        "select * from app.divisions where id=$1 and tournament_id=$2 and active",
        [id, event.id],
      )
    ).rows[0];
    if (!division)
      throw new HttpError(404, "A selected division is unavailable.");
    await assertRosterOpen(client, id);
    try {
      validateEligibility(input, divisionRules(division), date, assisted);
    } catch (error) {
      throw new HttpError(400, (error as Error).message);
    }
    divisions.push(division);
  }
  let person: { id: string; display_name: string } | undefined;
  // The selected account is revalidated/locked inside this transaction before its stable event identity is created or reused.
  const selectedParticipant = accountProfileId
    ? ((
        await client.query(
          "select private.registration_account_identity($1,$2,$3,$4) id",
          [event.id, accountProfileId, input.displayName, input.publicDisplay],
        )
      ).rows[0].id as string)
    : input.participantId;
  if (selectedParticipant)
    person = (
      await client.query(
        "select id,display_name from app.event_participants where id=$1 and tournament_id=$2",
        [selectedParticipant, event.id],
      )
    ).rows[0];
  else if (!assisted)
    person = (
      await client.query(
        "select id,display_name from app.event_participants where tournament_id=$1 and user_id=$2",
        [event.id, actor.id],
      )
    ).rows[0];
  if (selectedParticipant && !person)
    throw new HttpError(404, "Competitor not found in this tournament.");
  if (person) {
    // Stable identity links both arms; never merge two walk-ins merely because their names match.
    const locked = (
      await client.query(
        "select exists(select 1 from app.registration_entries e where e.participant_id=$1 and private.division_locked(e.division_id)) locked",
        [person.id],
      )
    ).rows[0].locked;
    if (locked && person.display_name !== input.displayName)
      throw new HttpError(
        409,
        "This competitor's name is frozen while a bracket is active.",
      );
    const previous = (
      await client.query(
        "select birth_date::text,weight,weight_unit,category,guardian_name,guardian_confirmed from app.participant_private where participant_id=$1",
        [person.id],
      )
    ).rows[0];
    if (
      locked &&
      previous &&
      JSON.stringify([
        previous.birth_date ?? "",
        previous.weight ? Number(previous.weight) : null,
        previous.weight_unit,
        previous.category,
        previous.guardian_name,
        previous.guardian_confirmed,
      ]) !==
        JSON.stringify([
          input.birthDate,
          input.weight ?? null,
          input.weightUnit,
          input.category,
          input.guardianName,
          input.guardianConfirmed,
        ])
    )
      throw new HttpError(
        409,
        "Eligibility details are frozen while this competitor has an active bracket.",
      );
    const existingDivisions = (
      await client.query<Division>(
        "select d.* from app.divisions d join app.registration_entries e on e.division_id=d.id where e.participant_id=$1 and e.status<>'cancelled'",
        [person.id],
      )
    ).rows;
    for (const existingDivision of existingDivisions) {
      try {
        validateEligibility(
          input,
          divisionRules(existingDivision),
          date,
          assisted,
        );
      } catch (error) {
        throw new HttpError(400, (error as Error).message);
      }
    }
    if (person.display_name !== input.displayName)
      await client.query(
        "update app.event_participants set display_name=$1 where id=$2",
        [input.displayName, person.id],
      );
  } else {
    person = { id: randomUUID(), display_name: input.displayName };
    await client.query(
      "insert into app.event_participants(id,organization_id,tournament_id,user_id,display_name,public_display,created_by) values($1,$2,$3,$4,$5,true,$6)",
      [
        person.id,
        event.organization_id,
        event.id,
        assisted ? null : actor.id,
        input.displayName,
        actor.id,
      ],
    );
  }
  const acknowledgement: {
    divisionId: string;
    status: string;
    entryId: string;
  }[] = [];
  for (const division of divisions) {
    const existing = (
      await client.query(
        "select id,status from app.registration_entries where participant_id=$1 and division_id=$2",
        [person.id, division.id],
      )
    ).rows[0];
    if (existing && existing.status !== "cancelled")
      throw new HttpError(
        409,
        "This competitor already has an entry in a selected division.",
      );
    const occupied = Number(
      (
        await client.query("select private.registration_count($1) count", [
          division.id,
        ])
      ).rows[0].count,
    );
    const full = division.capacity !== null && occupied >= division.capacity;
    if (full && !input.allowWaitlist)
      throw new HttpError(409, `${division.name} is full.`);
    const status = full ? "waitlisted" : "registered",
      entryId = existing?.id ?? randomUUID();
    await client.query(
      "insert into app.registration_entries(id,organization_id,tournament_id,participant_id,division_id,status) values($1,$2,$3,$4,$5,$6) on conflict(division_id,participant_id) do update set status=excluded.status,checked_in=false,weighed_in=false,created_at=now()",
      [
        entryId,
        event.organization_id,
        event.id,
        person.id,
        division.id,
        status,
      ],
    );
    acknowledgement.push({ divisionId: division.id, status, entryId });
  }
  await client.query(
    "insert into app.participant_private(organization_id,tournament_id,participant_id,birth_date,weight,weight_unit,category,guardian_name,guardian_confirmed,waiver_version,waiver_accepted_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,case when $11 then now() else null end) on conflict(participant_id) do update set birth_date=excluded.birth_date,weight=excluded.weight,weight_unit=excluded.weight_unit,category=excluded.category,guardian_name=excluded.guardian_name,guardian_confirmed=excluded.guardian_confirmed,waiver_version=excluded.waiver_version,waiver_accepted_at=excluded.waiver_accepted_at",
    [
      event.organization_id,
      event.id,
      person.id,
      input.birthDate || null,
      input.weight ?? null,
      input.weightUnit,
      input.category,
      input.guardianName,
      input.guardianConfirmed,
      event.waiver_version,
      input.waiverAccepted,
    ],
  );
  if (!assisted) await collectBirthDate(client, actor, input.birthDate);
  await audit(
    client,
    actor,
    event,
    accountProfileId
      ? "registration.account"
      : assisted
        ? "registration.assisted"
        : "registration.self",
    {
      participantId: person.id,
      entries: acknowledgement.map((entry) => entry.entryId),
    },
  );
  return { participantId: person.id, entries: acknowledgement };
}
export function selfRegister(
  actor: Identity,
  eventId: string,
  revision: number,
  input: RegistrationInput,
  requestId: string,
) {
  return withIdentity(actor, readReason(actor, "self registration"), (client) =>
    once(
      client,
      actor,
      requestId,
      { eventId, revision, input, self: true },
      async () => {
        const event = await lockedEvent(client, eventId, revision);
        if (
          !(
            await client.query("select private.public_event($1) allowed", [
              eventId,
            ])
          ).rows[0].allowed
        )
          throw new HttpError(404, "Not found.");
        const result = await registerEntries(
          client,
          actor,
          event,
          input,
          false,
        );
        return {
          ...result,
          revision: await bump(client, event),
          message:
            "Registration saved. Review each division's confirmed or waitlist status.",
        };
      },
    ),
  );
}
