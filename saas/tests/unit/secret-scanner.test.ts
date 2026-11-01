import { execFileSync, spawnSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { expect, it } from "vitest";

// An isolated disposable repository proves real signing material is blocked without loading any developer/hosted credential.
it("detects raw/encoded Apple keys in candidate files and browser bundles without printing their contents", () => {
  const root = mkdtempSync(join(tmpdir(), "aw-club-scan-"));
  try {
    execFileSync("git", ["init", "--quiet", root], { windowsHide: true });
    mkdirSync(join(root, "saas/scripts"), { recursive: true });
    mkdirSync(join(root, ".local"));
    mkdirSync(join(root, "saas/.next/static"), { recursive: true });
    writeFileSync(join(root, ".gitignore"), ".local/\nsaas/.next/\n");
    writeFileSync(
      join(root, "saas/scripts/scan-secrets.mjs"),
      readFileSync("scripts/scan-secrets.mjs"),
    );
    const key = generateKeyPairSync("ec", { namedCurve: "prime256v1" })
      .privateKey.export({ type: "pkcs8", format: "pem" })
      .toString();
    writeFileSync(join(root, ".local/apple-maps-development.p8"), key);
    writeFileSync(
      join(root, ".local/apple-maps-setup.env"),
      `APPLE_MAPS_DEV_PRIVATE_KEY_PATH=${root}/.local/apple-maps-development.p8\n`,
    );
    // Long setup paths are not credentials and must not make ordinary setup documentation fail.
    const candidate = join(root, "candidate.txt"),
      bundle = join(root, "saas/.next/static/synthetic.js");
    writeFileSync(candidate, `${root}/.local/apple-maps-development.p8`);
    const scan = () =>
      spawnSync(
        process.execPath,
        [join(root, "saas/scripts/scan-secrets.mjs")],
        { encoding: "utf8", windowsHide: true },
      );
    expect(scan().status).toBe(0);
    for (const material of [
      key,
      Buffer.from(key).toString("base64"),
      key.split(/\r?\n/)[1],
    ]) {
      writeFileSync(candidate, material);
      const failure = scan();
      expect(failure.status).toBe(1);
      expect(failure.stderr).toContain("candidate.txt");
      expect(failure.stderr).not.toContain(material);
    }
    writeFileSync(candidate, "Safe source");
    writeFileSync(bundle, Buffer.from(key).toString("base64"));
    const failure = scan();
    expect(failure.status).toBe(1);
    expect(failure.stderr).toContain(
      "generated browser bundle (path redacted)",
    );
    expect(failure.stderr).not.toContain(key.split(/\r?\n/)[1]);
  } finally {
    // Verify the generated absolute target remains one direct temporary child before recursive cleanup on Windows.
    if (
      dirname(resolve(root)) !== resolve(tmpdir()) ||
      !basename(root).startsWith("aw-club-scan-")
    )
      throw Error("Unexpected temporary repository path");
    rmSync(root, { recursive: true, force: true });
  }
});
