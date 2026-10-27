import "server-only";
import { currentIdentity } from "./identity";
import { json, HttpError } from "./http";
import { uuidSchema } from "../contracts/foundation";
import {
  pullerProfileSchema,
  photoSchema,
  challengeSchema,
  affiliationSchema,
} from "../contracts/pullers";
import {
  savePuller,
  savePhoto,
  sendChallenge,
  changeAffiliation,
  pullerPhoto,
  pullerProfile,
  profileActivity,
  myPuller,
  myChallenges,
  myAffiliations,
} from "./pullers";

// Public projections and owned writes share a thin adapter; caller IDs never select another person's edit target.
export async function pullerPost(
  path: string[],
  request: Request,
  body: unknown,
) {
  const actor = await currentIdentity();
  if (!actor) throw new HttpError(401, "Sign in required.");
  const key = uuidSchema.parse(request.headers.get("Idempotency-Key"));
  if (path.join("/") === "pullers/me")
    return json(await savePuller(actor, pullerProfileSchema.parse(body), key));
  if (path.join("/") === "pullers/me/photo")
    return json(await savePhoto(actor, photoSchema.parse(body), key));
  if (path.length === 1 && path[0] === "challenges")
    return json(await sendChallenge(actor, challengeSchema.parse(body), key));
  if (path.length === 1 && path[0] === "affiliations")
    return json(
      await changeAffiliation(actor, affiliationSchema.parse(body), key),
    );
  throw new HttpError(404, "Not found.");
}
export async function pullerGet(path: string[]) {
  const actor = await currentIdentity();
  if (path.join("/") === "pullers/me") {
    if (!actor) throw new HttpError(401, "Sign in required.");
    return json(await myPuller(actor));
  }
  if (path.length === 1 && ["challenges", "affiliations"].includes(path[0])) {
    if (!actor) throw new HttpError(401, "Sign in required.");
    return json(
      path[0] === "challenges"
        ? await myChallenges(actor)
        : await myAffiliations(actor),
    );
  }
  if (path[0] !== "pullers" || path.length < 2)
    throw new HttpError(404, "Not found.");
  const id = uuidSchema.parse(path[1]);
  if (path.length === 3 && path[2] === "photo") {
    const bytes = await pullerPhoto(id, actor);
    if (!bytes) throw new HttpError(404, "Photograph unavailable.");
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, no-store",
        Vary: "Cookie",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  if (path.length !== 2) throw new HttpError(404, "Not found.");
  const profile = await pullerProfile(id, actor);
  if (!profile) throw new HttpError(404, "Profile unavailable.");
  return json({ profile, activity: await profileActivity(id) });
}
