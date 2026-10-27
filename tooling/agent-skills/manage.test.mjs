import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// Each test owns a fresh ignored checkout simulation; it never edits the real catalog/installation.
const home = dirname(fileURLToPath(import.meta.url));
const repository = resolve(home, "../..");
const scratch = resolve(repository, ".local/agent-reliability-validation");
mkdirSync(scratch, { recursive: true });
const managedFile = "frontend-design/SKILL.md";
const customFile = "armwrestling-tenant-security/SKILL.md";

function fixture() {
  const root = mkdtempSync(resolve(scratch, "suite-"));
  const tooling = resolve(root, "tooling/agent-skills");
  mkdirSync(tooling, { recursive: true });
  for (const name of ["manage.mjs", "manifest.json", "catalog"])
    cpSync(resolve(home, name), resolve(tooling, name), { recursive: true });
  cpSync(
    resolve(repository, "skills-lock.json"),
    resolve(root, "skills-lock.json"),
  );
  return { root, tooling, installed: resolve(root, ".agents/skills") };
}

function run(context, args, success = true, cwd = context.root) {
  const result = spawnSync(
    process.execPath,
    [resolve(context.tooling, "manage.mjs"), ...args],
    {
      cwd,
      encoding: "utf8",
      // Git/npm/Python cannot be discovered: a fresh installation uses only the pinned Node runtime.
      env: { ...process.env, PATH: "" },
      windowsHide: true,
    },
  );
  assert.equal(result.error, undefined);
  if (success) assert.equal(result.status, 0, result.stderr);
  else assert.notEqual(result.status, 0, result.stdout);
  return result;
}

function put(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

test("fresh offline checkout installs every locked resource and preserves an unrelated skill", () => {
  const context = fixture();
  put(
    resolve(context.installed, "personal-skill/note.md"),
    "personal instructions\n",
  );
  run(context, ["install"]);
  run(context, ["verify"]);
  const manifest = JSON.parse(
    readFileSync(resolve(context.tooling, "manifest.json"), "utf8"),
  );
  let files = 0;
  for (const [name, skill] of Object.entries(manifest.skills))
    for (const file of Object.keys(skill.files)) {
      assert.equal(
        readFileSync(resolve(context.installed, name, file), "utf8"),
        readFileSync(
          resolve(context.tooling, "catalog", name, file),
          "utf8",
        ).replace(/\r\n/g, "\n"),
      );
      files++;
    }
  assert.equal(files, 139);
  assert.equal(
    readFileSync(resolve(context.installed, "personal-skill/note.md"), "utf8"),
    "personal instructions\n",
  );
  assert.match(run(context, ["install"]).stdout, /wrote 0 files/);
});

test("Windows CRLF installation verifies without replacement", () => {
  const context = fixture();
  run(context, ["install"]);
  const path = resolve(context.installed, managedFile);
  writeFileSync(path, readFileSync(path, "utf8").replace(/\n/g, "\r\n"));
  run(context, ["verify"]);
  assert.match(run(context, ["install"]).stdout, /wrote 0 files/);
});

test("an edited installation fails before any missing package is copied", () => {
  const context = fixture();
  put(resolve(context.installed, managedFile), "user edit\n");
  assert.match(
    run(context, ["install"], false).stderr,
    /Edited installed file/,
  );
  assert.equal(existsSync(resolve(context.installed, customFile)), false);
  assert.equal(
    readFileSync(resolve(context.installed, managedFile), "utf8"),
    "user edit\n",
  );
});

test("explicit reviewed replacement updates managed text", () => {
  const context = fixture();
  put(resolve(context.installed, managedFile), "reviewed obsolete text\n");
  run(context, ["install", "--replace"]);
  run(context, ["verify"]);
});

test("extra files inside a managed package are preserved and block even replacement", () => {
  const context = fixture();
  const path = resolve(context.installed, "frontend-design/personal-note.md");
  put(path, "keep me\n");
  assert.match(
    run(context, ["install", "--replace"], false).stderr,
    /Unexpected installed file/,
  );
  assert.equal(readFileSync(path, "utf8"), "keep me\n");
  assert.equal(existsSync(resolve(context.installed, customFile)), false);
});

test("tampered supporting rule blocks installation before writes", () => {
  const context = fixture();
  const path = resolve(
    context.tooling,
    "catalog/vercel-react-best-practices/rules/async-parallel.md",
  );
  writeFileSync(path, readFileSync(path, "utf8") + "\nUnreviewed change\n");
  assert.match(
    run(context, ["install"], false).stderr,
    /Catalog differs from manifest/,
  );
  assert.equal(existsSync(context.installed), false);
});

test("missing supporting files and extra catalog files invalidate the complete inventory", () => {
  const missing = fixture();
  renameSync(
    resolve(missing.tooling, "catalog/frontend-design/LICENSE.txt"),
    resolve(missing.root, "preserved-test-license.txt"),
  );
  run(missing, ["install"], false);
  assert.equal(existsSync(missing.installed), false);
  const context = fixture();
  // Exercise an unexpected file as well as a missing resource; preserve all generated test content.
  cpSync(
    resolve(context.tooling, "catalog", managedFile),
    resolve(context.tooling, "catalog/frontend-design/unreviewed-copy.md"),
  );
  run(context, ["verify", "--source-only"], false);
  assert.equal(existsSync(context.installed), false);
});

test("source-only verification does not create an installation", () => {
  const context = fixture();
  run(context, ["verify", "--source-only"]);
  assert.equal(existsSync(context.installed), false);
  assert.match(run(context, ["verify"], false).stderr, /missing files/);
});

test("an explicitly reviewed catalog update locks then installs", () => {
  const context = fixture();
  const path = resolve(context.tooling, "catalog", customFile);
  writeFileSync(
    path,
    readFileSync(path, "utf8") + "\nReviewed domain clarification.\n",
  );
  run(context, ["verify", "--source-only"], false);
  run(context, ["lock"]);
  run(context, ["install"]);
  run(context, ["verify"]);
});

test("commands resolve their own checkout when invoked from another working directory", () => {
  const context = fixture();
  run(
    context,
    ["install", "--target", ".local/isolated/skills"],
    true,
    repository,
  );
  run(
    context,
    ["verify", "--target", ".local/isolated/skills"],
    true,
    repository,
  );
  assert.equal(existsSync(context.installed), false);
  assert.equal(
    existsSync(resolve(context.root, ".local/isolated/skills", customFile)),
    true,
  );
});

test("application, traversal and incomplete targets fail without creating destinations", () => {
  const context = fixture();
  for (const args of [
    ["install", "--target", "saas"],
    ["install", "--target", "../outside"],
    ["install", "--target"],
    ["verify", "--replace"],
    ["verify", "--source-only", "--target", ".local/test"],
  ])
    run(context, args, false);
  assert.equal(existsSync(resolve(context.root, "saas")), false);
  assert.equal(existsSync(context.installed), false);
});

test("directory links cannot redirect the installation outside its intended path", () => {
  const context = fixture();
  const real = resolve(context.root, ".local/actual");
  const linked = resolve(context.root, ".local/linked");
  mkdirSync(real, { recursive: true });
  symlinkSync(real, linked, process.platform === "win32" ? "junction" : "dir");
  assert.match(
    run(context, ["install", "--target", ".local/linked/skills"], false).stderr,
    /without links/,
  );
  assert.equal(existsSync(resolve(real, "skills")), false);
});

test("invalid UTF-8 and mismatched entrypoint names fail before locking or installing", () => {
  const invalid = fixture();
  writeFileSync(
    resolve(invalid.tooling, "catalog", customFile),
    Buffer.from([0xff]),
  );
  run(invalid, ["install"], false);
  assert.equal(existsSync(invalid.installed), false);
  const wrongName = fixture();
  const path = resolve(wrongName.tooling, "catalog", customFile);
  writeFileSync(
    path,
    readFileSync(path, "utf8").replace(
      "name: armwrestling-tenant-security",
      "name: different-skill",
    ),
  );
  assert.match(run(wrongName, ["lock"], false).stderr, /frontmatter/);
});
