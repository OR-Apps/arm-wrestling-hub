import { describe, expect, it } from "vitest";
import { parse } from "pg-connection-string";
import { postgresOptions } from "../../src/server/postgres-options";

// Exercise driver parsing as well as our options so URI parameters cannot discard the trusted CA.
describe("database TLS", () => {
  it("preserves isolated local development connections", () => {
    const connectionString =
      "postgresql://test:synthetic@127.0.0.1:54322/postgres";
    expect(postgresOptions(connectionString)).toEqual({ connectionString });
  });
  it("verifies hosted certificates and names despite unsafe URI options", () => {
    const options = postgresOptions(
      "postgresql://test:synthetic@aws-0-us-east-1.pooler.supabase.com:5432/postgres?sslmode=no-verify&sslrootcert=ignored&uselibpqcompat=true",
    );
    expect(parse(options.connectionString!).ssl).toBeUndefined();
    expect(options.ssl).toMatchObject({ rejectUnauthorized: true });
    expect(options.ssl).not.toHaveProperty("checkServerIdentity");
    expect((options.ssl as { ca: string }).ca).toContain("BEGIN CERTIFICATE");
  });
  it("uses system trust for other remote providers", () => {
    expect(
      postgresOptions(
        "postgres://test:synthetic@database.example.invalid/postgres",
      ).ssl,
    ).toEqual({ rejectUnauthorized: true });
  });
  it("does not include invalid credential-bearing input in errors", () => {
    expect(() => postgresOptions("bad secret value")).toThrow(
      "Invalid database configuration.",
    );
    expect(() => postgresOptions("https://example.invalid")).toThrow(
      "Invalid database protocol.",
    );
  });
});
