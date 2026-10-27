import "server-only";
import { uuidSchema } from "../contracts/foundation";
import {
  followPromoterSchema,
  promoterProfileSchema,
  promoterUpdateSchema,
  optoutSchema,
} from "../contracts/promoters";
import { currentIdentity } from "./identity";
import { HttpError, json } from "./http";
import {
  promoterDirectory,
  followPromoter,
  savePromoterProfile,
  publishPromoterUpdate,
  unsubscribePromoter,
} from "./promoters";

// Resource scope and strict contracts are checked here; services recheck authority inside their transactions.
export async function promoterPost(
  path: string[],
  request: Request,
  body: unknown,
) {
  if (path.join("/") === "promoters/unsubscribe")
    return json(await unsubscribePromoter(optoutSchema.parse(body).token));
  const actor = await currentIdentity();
  if (!actor)
    throw new HttpError(401, "Sign in to manage follows or promoter profiles.");
  if (path.length !== 3) throw new HttpError(404, "Not found.");
  const id = uuidSchema.parse(path[1]);
  if (path[2] === "follow")
    return json(
      await followPromoter(
        actor,
        id,
        followPromoterSchema.parse(body).following,
      ),
    );
  const key = uuidSchema.parse(request.headers.get("Idempotency-Key"));
  if (path[2] === "profile")
    return json(
      await savePromoterProfile(
        actor,
        id,
        promoterProfileSchema.parse(body),
        key,
      ),
    );
  if (path[2] === "updates")
    return json(
      await publishPromoterUpdate(
        actor,
        id,
        promoterUpdateSchema.parse(body),
        key,
      ),
    );
  throw new HttpError(404, "Not found.");
}
export async function promoterGet(path: string[]) {
  if (path.length !== 1) throw new HttpError(404, "Not found.");
  return json({ promoters: await promoterDirectory(await currentIdentity()) });
}
