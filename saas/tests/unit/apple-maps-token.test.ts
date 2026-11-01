import { describe, expect, it, vi } from "vitest";
import { generateKeyPairSync, verify } from "node:crypto";
import { signAppleMapsToken } from "../../src/server/apple-maps-token";

// Only this unit harness replaces Next's build-time marker; the application keeps its real server-only import.
vi.mock("server-only", () => ({}));
const keys = generateKeyPairSync("ec", { namedCurve: "prime256v1" }),
  configuration = {
    teamId: "TESTTEAM01",
    keyId: "TESTKEY001",
    privateKey: keys.privateKey
      .export({ type: "pkcs8", format: "pem" })
      .toString(),
    appOrigin: "https://arm-wrestling-hub.onrender.com",
  };

describe("Apple Maps origin-restricted server signing", () => {
  it("creates a verifiable ES256 token with only the mapkit_js scope and a five-minute lifetime", () => {
    const result = signAppleMapsToken(configuration, 1800000000),
      [header, payload, signature] = result.token.split("."),
      decoded = (value: string) =>
        JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    expect(decoded(header)).toEqual({
      alg: "ES256",
      kid: "TESTKEY001",
      typ: "JWT",
    });
    expect(decoded(payload)).toEqual({
      iss: "TESTTEAM01",
      iat: 1800000000,
      exp: 1800000300,
      scope: "mapkit_js",
      origin: "arm-wrestling-hub.onrender.com",
    });
    expect(result.expiresAt).toBe(1800000300);
    expect(Buffer.from(signature, "base64url")).toHaveLength(64);
    expect(
      verify(
        "sha256",
        Buffer.from(`${header}.${payload}`),
        { key: keys.publicKey, dsaEncoding: "ieee-p1363" },
        Buffer.from(signature, "base64url"),
      ),
    ).toBe(true);
  });

  it("allows the dedicated loopback development domain without wildcard origins", () => {
    const result = signAppleMapsToken({
      ...configuration,
      appOrigin: "http://127.0.0.1:3000",
    });
    expect(
      JSON.parse(
        Buffer.from(result.token.split(".")[1], "base64url").toString(),
      ).origin,
    ).toBe("127.0.0.1");
  });

  for (const appOrigin of [
    "http://arm-wrestling-hub.onrender.com",
    "https://user:password@example.com",
    "https://example.com/another-app",
    "https://example.com?scope=server_api",
    "https://example.com#other",
    "not-an-origin",
  ])
    it("rejects insecure or non-origin configuration", () => {
      expect(() => signAppleMapsToken({ ...configuration, appOrigin })).toThrow(
        "Apple Maps configuration is incomplete or invalid.",
      );
    });

  it("rejects incorrect signing curves and masks malformed private-key diagnostics", () => {
    const wrongCurve = generateKeyPairSync("ec", { namedCurve: "secp384r1" })
      .privateKey.export({ type: "pkcs8", format: "pem" })
      .toString();
    for (const privateKey of [wrongCurve, "private synthetic malformed input"])
      expect(() =>
        signAppleMapsToken({ ...configuration, privateKey }),
      ).toThrow("Apple Maps configuration is incomplete or invalid.");
  });
});
