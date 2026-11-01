import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { clubsOpenApi } from "../../scripts/clubs-openapi";

// Documentation drift must be visible when the strict live request contracts change.
it("keeps the published club request specification derived from runtime schemas", () => {
  expect(JSON.parse(readFileSync("api/clubs.openapi.json", "utf8"))).toEqual(
    clubsOpenApi(),
  );
});
