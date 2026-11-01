import "server-only";
import type { PoolClient } from "pg";
import { withIdentity, type Identity } from "./actor-context";
import { profileBirthDateSchema } from "../contracts/foundation";

// This self-only value never joins the public puller card, account search, identity payload or tournament snapshot.
export async function ownBirthDate(actor: Identity): Promise<string> {
  if (actor.support) return "";
  return withIdentity(
    actor,
    null,
    async (client) =>
      (
        await client.query(
          "select birth_date::text from app.user_birth_dates where user_id=$1",
          [actor.id],
        )
      ).rows[0]?.birth_date ?? "",
  );
}

// A profile edit changes only the reusable account value, never existing event entries or their results.
export async function setBirthDate(
  client: PoolClient,
  actor: Identity,
  value: string,
) {
  await client.query(
    "insert into app.user_birth_dates(user_id,birth_date) values($1,$2) on conflict(user_id) do update set birth_date=excluded.birth_date,updated_at=now()",
    [actor.id, value || null],
  );
}

// Only a real self-registration can fill an empty profile; staff/support entries and existing profile values are preserved.
export async function collectBirthDate(
  client: PoolClient,
  actor: Identity,
  value: string,
) {
  if (
    actor.support ||
    !value ||
    !profileBirthDateSchema.safeParse(value).success
  )
    return;
  const result = await client.query(
    "insert into app.user_birth_dates(user_id,birth_date) values($1,$2) on conflict(user_id) do update set birth_date=excluded.birth_date,updated_at=now() where app.user_birth_dates.birth_date is null returning user_id",
    [actor.id, value],
  );
  if (result.rowCount)
    await client.query(
      "insert into app.audit_events(actor_id,action) values($1,'profile.birth_date.collected')",
      [actor.id],
    );
}
