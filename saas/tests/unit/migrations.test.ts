import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { canonicalMigrationSource } from "../../scripts/migrate";

// Cross-platform hash stability must not weaken detection of actual migration edits.
const digest = (source: string) =>
  createHash("sha256").update(canonicalMigrationSource(source)).digest("hex");
describe("immutable migration text across operating systems", () => {
  it("matches Git LF fingerprints for Windows CRLF SQL", () =>
    expect(digest("select 1;\r\nselect 2;\r\n")).toBe(
      digest("select 1;\nselect 2;\n"),
    ));
  it("retains meaningful SQL changes and whitespace differences", () => {
    expect(digest("select 1;\n")).not.toBe(digest("select 2;\n"));
    expect(digest("select 1;\n")).not.toBe(digest("select 1; \n"));
  });
  it("does not rewrite literal escape sequences or trim source", () =>
    expect(canonicalMigrationSource("select '\\r\\n';\r\n")).toBe(
      "select '\\r\\n';\n",
    ));
});
