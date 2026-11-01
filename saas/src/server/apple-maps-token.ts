import "server-only";
import { createPrivateKey, sign } from "node:crypto";

export type AppleMapsSigningConfiguration = {
  teamId: string;
  keyId: string;
  privateKey: string;
  appOrigin: string;
};

// This signer never accepts a caller-selected domain or scope; only protected server configuration reaches it.
export function signAppleMapsToken(
  configuration: AppleMapsSigningConfiguration,
  now = Math.floor(Date.now() / 1000),
) {
  try {
    const origin = new URL(configuration.appOrigin);
    if (
      !/^[A-Z0-9]{10}$/.test(configuration.teamId) ||
      !/^[A-Z0-9]{10}$/.test(configuration.keyId) ||
      origin.username ||
      origin.password ||
      origin.pathname !== "/" ||
      origin.search ||
      origin.hash ||
      (origin.protocol !== "https:" &&
        !(
          origin.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(origin.hostname)
        )) ||
      !Number.isSafeInteger(now) ||
      now < 0
    )
      throw new Error();
    const key = createPrivateKey(configuration.privateKey);
    if (
      key.asymmetricKeyType !== "ec" ||
      key.asymmetricKeyDetails?.namedCurve !== "prime256v1"
    )
      throw new Error();
    const encode = (value: unknown) =>
      Buffer.from(JSON.stringify(value)).toString("base64url");
    const payload = `${encode({ alg: "ES256", kid: configuration.keyId, typ: "JWT" })}.${encode({ iss: configuration.teamId, iat: now, exp: now + 300, scope: "mapkit_js", origin: origin.hostname })}`;
    // JOSE uses the fixed-width R/S signature, not OpenSSL's default DER encoding.
    const signature = sign("sha256", Buffer.from(payload), {
      key,
      dsaEncoding: "ieee-p1363",
    }).toString("base64url");
    return { token: `${payload}.${signature}`, expiresAt: now + 300 };
  } catch {
    // Never return crypto diagnostics, PEM text or environment values to a browser or log.
    throw new Error("Apple Maps configuration is incomplete or invalid.");
  }
}

// Signing material is separate from required database/Auth settings, so a missing map setup cannot disable club lists.
export function configuredAppleMapsToken() {
  const teamId = process.env.APPLE_MAPS_TEAM_ID,
    keyId = process.env.APPLE_MAPS_KEY_ID,
    encodedKey = process.env.APPLE_MAPS_PRIVATE_KEY_BASE64,
    appOrigin = process.env.APP_ORIGIN;
  if (!teamId || !keyId || !encodedKey || !appOrigin)
    throw new Error("Apple Maps configuration is incomplete or invalid.");
  return signAppleMapsToken({
    teamId,
    keyId,
    privateKey: Buffer.from(encodedKey, "base64").toString("utf8"),
    appOrigin,
  });
}
