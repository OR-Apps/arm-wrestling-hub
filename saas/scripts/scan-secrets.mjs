import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

// Check committed and candidate files without printing matched values or uploading source metadata.
const root = resolve(import.meta.dirname, "../..");
const files = [
  ...new Set(
    execFileSync(
      "git",
      ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
      { cwd: root, encoding: "utf8" },
    )
      .split("\0")
      .filter(Boolean),
  ),
];
const patterns = [
  /\bgh[pousr]_[A-Za-z0-9]{30,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{30,}\b/,
  /\bsb_(?:secret|publishable)_[A-Za-z0-9_-]{16,}\b/,
  /\bsbp_[A-Za-z0-9_-]{20,}\b/,
  /\brnd_[A-Za-z0-9_-]{20,}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/,
  /https:\/\/api\.render\.com\/deploy\/srv-[^\s"']+\?key=[A-Za-z0-9_-]{8,}/,
];
const secrets = [];
// Include hosted operator/runtime material in exact-value scans while keeping the files ignored.
for (const name of [
  "saas/.env.local",
  ".local/hosted-operator.env",
  ".local/hosted-render.env",
  ".local/apple-maps-setup.env",
]) {
  const envFile = resolve(root, name);
  if (existsSync(envFile))
    for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
      const index = line.indexOf("=");
      if (index < 0) continue;
      const key = line.slice(0, index),
        value = line.slice(index + 1);
      if (
        /KEY|SECRET|PASSWORD|TOKEN|DATABASE_URL/.test(key) &&
        !key.endsWith("_PATH") &&
        value.length > 15
      )
        secrets.push(value);
    }
}
// Apple signing files stay server/operator-only; also detect a PEM body or encoded key accidentally copied into a bundle.
for (const name of ["development", "hosted"]) {
  const file = resolve(root, `.local/apple-maps-${name}.p8`);
  if (existsSync(file)) {
    const key = readFileSync(file, "utf8");
    secrets.push(key, Buffer.from(key).toString("base64"));
    for (const line of key.split(/\r?\n/))
      if (line.length > 20 && !line.startsWith("-----")) secrets.push(line);
  }
}
const runtimeFile = resolve(root, ".local/hosted-runtime.json");
if (existsSync(runtimeFile)) {
  const runtime = JSON.parse(readFileSync(runtimeFile, "utf8"));
  for (const key of ["password", "verifier"])
    if (typeof runtime[key] === "string" && runtime[key].length > 15)
      secrets.push(runtime[key]);
}
for (const name of ["local", "hosted"]) {
  const file = resolve(root, `.local/admin-logins-${name}.md`);
  if (existsSync(file))
    for (const match of readFileSync(file, "utf8").matchAll(
      /^Password: (.+)$/gm,
    ))
      secrets.push(match[1]);
}
const findings = [];
// Inspect browser bundles as well as repository candidates, using exact local secrets when available.
function browserFiles(directory) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? browserFiles(resolve(directory, entry.name))
      : [resolve(directory, entry.name)],
  );
}
const bundles = browserFiles(resolve(root, "saas/.next/static"));
for (const path of bundles) {
  const text = readFileSync(path, "utf8");
  if (
    patterns.some((pattern) => pattern.test(text)) ||
    secrets.some((secret) => text.includes(secret))
  )
    findings.push("generated browser bundle (path redacted)");
}
for (const name of files) {
  const path = resolve(root, name);
  if (!existsSync(path)) continue;
  const data = readFileSync(path);
  if (data.includes(0)) continue;
  const text = data.toString("utf8");
  if (
    patterns.some((pattern) => pattern.test(text)) ||
    secrets.some((secret) => text.includes(secret))
  )
    findings.push(name);
}
if (findings.length) {
  console.error("Potential credentials found in these files only:", findings);
  process.exit(1);
}
console.log(
  `Credential scan passed for ${files.length} candidate files and ${bundles.length} browser bundles; no matched values were logged.`,
);
