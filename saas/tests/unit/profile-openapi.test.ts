import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { profileOpenApi } from "../../scripts/profile-openapi";

// An API contract cannot silently drift from the runtime schemas used to accept private profile edits.
it("keeps the committed private profile API slice derived from current request schemas", () => {
  expect(JSON.parse(readFileSync("api/profile.openapi.json", "utf8"))).toEqual(
    profileOpenApi(),
  );
  expect(profileOpenApi().paths["/profile"].get.security).toHaveLength(1);
});
