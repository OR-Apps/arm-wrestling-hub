import "server-only";
import type { z } from "zod";
import type { RoadmapItem, RoadmapPhase } from "../domain/roadmap";
import type {
  roadmapItemSchema,
  roadmapPhaseSchema,
} from "../contracts/roadmap";
import { withActor } from "./database";
import { withIdentity, type Identity } from "./actor-context";
import { HttpError } from "./http-errors";
import { once, readReason } from "./tournament-store";

// Public RLS projections omit updater identities and all private items for non-administrators.
export async function readRoadmap(actor: Identity | null) {
  const read = async (client: import("pg").PoolClient) => ({
    phases: (
      await client.query<RoadmapPhase>(
        "select id,phase_key,title,summary,sort_order from app.roadmap_phases order by sort_order,id",
      )
    ).rows,
    items: (
      await client.query<RoadmapItem>(
        "select id,item_key,phase_id,title,summary,status,delivery,priority,is_public,sort_order,revision,updated_at from app.roadmap_items order by sort_order,id",
      )
    ).rows,
  });
  return actor
    ? withIdentity(actor, readReason(actor, "roadmap review"), read)
    : withActor(null, null, read);
}
export async function saveRoadmapItem(
  actor: Identity,
  id: string | null,
  input: z.infer<typeof roadmapItemSchema>,
  key: string,
) {
  if (!actor.is_platform_admin || actor.support)
    throw new HttpError(404, "Not found.");
  return withIdentity(actor, input.reason, (client) =>
    once(client, actor, key, { id, input, scope: "roadmap.item" }, async () => {
      // Lock the administrator record against concurrent deactivation; current SQL authority is always rechecked.
      await client.query("select id from app.users where id=$1 for share", [
        actor.id,
      ]);
      if (
        !(await client.query("select private.can_manage_roadmap() allowed"))
          .rows[0].allowed
      )
        throw new HttpError(404, "Not found.");
      if (id) {
        const current = (
          await client.query(
            "select revision from app.roadmap_items where id=$1 for update",
            [id],
          )
        ).rows[0];
        if (!current) throw new HttpError(404, "Item not found.");
        if (current.revision !== input.expectedRevision)
          throw new HttpError(
            412,
            "This roadmap item changed. Reload and review before saving.",
          );
      } else if (input.expectedRevision !== 0)
        throw new HttpError(400, "A new item starts at revision zero.");
      const values = [
        input.phaseId,
        input.title,
        input.summary,
        input.status,
        input.delivery,
        input.priority,
        input.isPublic,
        input.sortOrder,
        actor.id,
      ];
      const result = id
        ? await client.query(
            "update app.roadmap_items set phase_id=$1,title=$2,summary=$3,status=$4,delivery=$5,priority=$6,is_public=$7,sort_order=$8,updated_by=$9,revision=revision+1,updated_at=now() where id=$10 returning id,item_key",
            [...values, id],
          )
        : await client.query(
            "insert into app.roadmap_items(phase_id,title,summary,status,delivery,priority,is_public,sort_order,updated_by) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id,item_key",
            values,
          );
      await client.query(
        "insert into app.audit_events(actor_id,action,reason,details) values($1,$2,$3,$4)",
        [
          actor.id,
          id ? "roadmap.item.updated" : "roadmap.item.created",
          input.reason,
          JSON.stringify({
            itemId: result.rows[0].id,
            status: input.status,
            delivery: input.delivery,
          }),
        ],
      );
      return { ...result.rows[0], message: "Roadmap saved." };
    }),
  );
}
export async function createRoadmapPhase(
  actor: Identity,
  input: z.infer<typeof roadmapPhaseSchema>,
  key: string,
) {
  if (!actor.is_platform_admin || actor.support)
    throw new HttpError(404, "Not found.");
  return withIdentity(actor, input.reason, (client) =>
    once(client, actor, key, { input, scope: "roadmap.phase" }, async () => {
      // Serialize phase creation with administrator deactivation, just as item edits do.
      await client.query("select id from app.users where id=$1 for share", [
        actor.id,
      ]);
      if (
        !(await client.query("select private.can_manage_roadmap() allowed"))
          .rows[0].allowed
      )
        throw new HttpError(404, "Not found.");
      const row = (
        await client.query(
          "insert into app.roadmap_phases(phase_key,title,summary,sort_order) values('phase-'||gen_random_uuid()::text,$1,$2,$3) returning id",
          [input.title, input.summary, input.sortOrder],
        )
      ).rows[0];
      await client.query(
        "insert into app.audit_events(actor_id,action,reason,details) values($1,'roadmap.phase.created',$2,$3)",
        [actor.id, input.reason, JSON.stringify({ phaseId: row.id })],
      );
      return { ...row, message: "Milestone added." };
    }),
  );
}
