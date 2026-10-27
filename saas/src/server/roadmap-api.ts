import "server-only";
import { currentIdentity } from "./identity";
import { HttpError, json } from "./http";
import { uuidSchema } from "../contracts/foundation";
import { roadmapItemSchema, roadmapPhaseSchema } from "../contracts/roadmap";
import { readRoadmap, saveRoadmapItem, createRoadmapPhase } from "./roadmap";
// Only administrators mutate tracking records; browsing is public and every write is attributed.
export async function roadmapPost(
  path: string[],
  request: Request,
  body: unknown,
) {
  const actor = await currentIdentity();
  if (!actor) throw new HttpError(401, "Sign in required.");
  const key = uuidSchema.parse(request.headers.get("Idempotency-Key"));
  if (path.length === 2 && path[1] === "phases")
    return json(
      await createRoadmapPhase(actor, roadmapPhaseSchema.parse(body), key),
    );
  if (path[1] === "items" && (path.length === 2 || path.length === 3))
    return json(
      await saveRoadmapItem(
        actor,
        path[2] ? uuidSchema.parse(path[2]) : null,
        roadmapItemSchema.parse(body),
        key,
      ),
    );
  throw new HttpError(404, "Not found.");
}
export async function roadmapGet(path: string[]) {
  if (path.length !== 1) throw new HttpError(404, "Not found.");
  return json(await readRoadmap(await currentIdentity()));
}
