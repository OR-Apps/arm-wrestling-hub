import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

// This offline tool installs reviewed instructions only; it never executes bundled skill scripts.
const home = dirname(fileURLToPath(import.meta.url));
const root = resolve(home, "../..");
const catalog = resolve(home, "catalog");
const manifestFile = resolve(home, "manifest.json");
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const namePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function fail(message) {
  throw new Error(message);
}

function inside(parent, child) {
  const path = relative(parent, child);
  return (
    path !== "" &&
    path !== ".." &&
    !path.startsWith(`..${sep}`) &&
    !isAbsolute(path)
  );
}

// Reject junctions/symlinks as well as path traversal before accessing a destination.
function regularPath(path, directory = false) {
  const parent = dirname(path);
  if (parent !== path) regularPath(parent, true);
  if (!existsSync(path)) {
    // lstat also detects dangling links, which existsSync intentionally does not follow.
    try {
      lstatSync(path);
      fail("A broken link occupies a managed path.");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    return;
  }
  const stat = lstatSync(path);
  if (
    stat.isSymbolicLink() ||
    (directory ? !stat.isDirectory() : !stat.isFile())
  )
    fail("Managed paths must be regular files and directories, without links.");
}

function readText(path) {
  regularPath(path);
  const bytes = readFileSync(path);
  if (bytes.includes(0))
    fail("Skill snapshots must contain UTF-8 text, not binary assets.");
  // Git checks out LF here; accept equivalent CRLF in an existing Windows installation.
  return decoder.decode(bytes).replace(/\r\n/g, "\n");
}

function digest(text) {
  return createHash("sha256").update(text).digest("hex");
}

function filesAt(directory, prefix = "") {
  regularPath(directory, true);
  return readdirSync(directory, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .flatMap((entry) => {
      const name = prefix + entry.name;
      const path = resolve(directory, entry.name);
      if (entry.isSymbolicLink()) fail("Skill snapshots cannot contain links.");
      if (entry.isDirectory()) return filesAt(path, name + "/");
      regularPath(path);
      return [name];
    });
}

function snapshot() {
  regularPath(catalog, true);
  const original = JSON.parse(readText(resolve(root, "skills-lock.json")));
  const names = readdirSync(catalog).sort();
  if (names.length !== 10)
    fail("Expected the seven installed and three project skills.");
  for (const name of Object.keys(original.skills))
    if (!names.includes(name))
      fail("An original installed skill is missing from the catalog.");
  const skills = {};
  for (const name of names) {
    if (!namePattern.test(name) || name.length >= 64)
      fail("Invalid skill directory name.");
    const directory = resolve(catalog, name);
    const files = filesAt(directory);
    const entry = readText(resolve(directory, "SKILL.md"));
    const frontmatter = entry.match(/^---\n([\s\S]*?)\n---(?:\n|$)/)?.[1];
    if (
      !frontmatter ||
      !frontmatter.match(/^description:\s*\S/m) ||
      frontmatter.match(/^name:\s*(.+)$/m)?.[1].trim() !== name
    )
      fail(`Unreadable skill frontmatter: ${name}`);
    skills[name] = {
      // Original installer hashes are provenance only, not this tool's content-hash format.
      provenance: original.skills[name] ?? {
        source: "project",
        sourceType: "local",
      },
      files: Object.fromEntries(
        files.map((file) => [file, digest(readText(resolve(directory, file)))]),
      ),
    };
  }
  return { version: 1, hashFormat: "sha256-utf8-lf", skills };
}

function verifiedSnapshot() {
  const actual = snapshot();
  const locked = JSON.parse(readText(manifestFile));
  if (JSON.stringify(actual) !== JSON.stringify(locked))
    fail(
      "Catalog differs from manifest. Review changes before running the lock command.",
    );
  return actual;
}

function destination(value) {
  const target = resolve(root, value ?? ".agents/skills");
  // Alternate destinations are isolated local checks, never application or global agent directories.
  if (
    target !== resolve(root, ".agents/skills") &&
    !inside(resolve(root, ".local"), target)
  )
    fail(
      "Target must be .agents/skills or a directory inside this checkout's .local folder.",
    );
  regularPath(target, true);
  return target;
}

function installationPlan(manifest, target, replace) {
  const plan = [];
  for (const [name, skill] of Object.entries(manifest.skills)) {
    const directory = resolve(target, name);
    regularPath(directory, true);
    // Unknown skill folders are preserved; extra files inside a managed package need review.
    if (existsSync(directory))
      for (const file of filesAt(directory))
        if (!Object.hasOwn(skill.files, file))
          fail(
            `Unexpected installed file in ${name}; archive it before installing.`,
          );
    for (const [file, hash] of Object.entries(skill.files)) {
      const path = resolve(directory, file);
      regularPath(path);
      const present = existsSync(path);
      if (present && digest(readText(path)) === hash) continue;
      if (present && !replace)
        fail(
          `Edited installed file in ${name}; review it before using --replace.`,
        );
      plan.push({ path, text: readText(resolve(catalog, name, file)) });
    }
  }
  return plan;
}

function verifyInstallation(manifest, target) {
  const plan = installationPlan(manifest, target, false);
  if (plan.length)
    fail(`Installation has ${plan.length} missing files. Run install first.`);
}

function main() {
  if (process.version !== "v24.22.1") fail("Use project-pinned Node 24.22.1.");
  const [command = "verify", ...args] = process.argv.slice(2);
  if (command === "--help") {
    console.log(
      "Usage: node tooling/agent-skills/manage.mjs install [--replace] [--target .local/<directory>]\n       node tooling/agent-skills/manage.mjs verify [--source-only] [--target .local/<directory>]\n       node tooling/agent-skills/manage.mjs lock\nOffline only. Install never deletes files. --replace permits reviewed managed-file updates.",
    );
    return;
  }
  let targetArg;
  let sourceOnly = false;
  let replace = false;
  while (args.length) {
    const arg = args.shift();
    if (arg === "--target" && args.length && !args[0].startsWith("--"))
      targetArg = args.shift();
    else if (arg === "--source-only" && command === "verify") sourceOnly = true;
    else if (arg === "--replace" && command === "install") replace = true;
    else fail("Unknown or incomplete option; use --help.");
  }
  if (
    !["lock", "install", "verify"].includes(command) ||
    (command === "lock" && targetArg) ||
    (sourceOnly && targetArg)
  )
    fail("Invalid command options; use --help.");
  if (command === "lock") {
    regularPath(manifestFile);
    writeFileSync(manifestFile, JSON.stringify(snapshot(), null, 2) + "\n");
    console.log(
      "Locked reviewed catalog. Inspect the manifest diff before committing.",
    );
    return;
  }
  const manifest = verifiedSnapshot();
  const target = sourceOnly ? undefined : destination(targetArg);
  if (command === "install") {
    // Validate the entire source and destination before the first write; never overwrite by default.
    const plan = installationPlan(manifest, target, replace);
    for (const item of plan) {
      regularPath(item.path);
      mkdirSync(dirname(item.path), { recursive: true });
      writeFileSync(item.path, item.text);
    }
    verifyInstallation(manifest, target);
    console.log(
      `Installed/verified 10 skills; wrote ${plan.length} files. No network or skill scripts used.`,
    );
  } else {
    if (!sourceOnly) verifyInstallation(manifest, target);
    const count = Object.values(manifest.skills).reduce(
      (sum, skill) => sum + Object.keys(skill.files).length,
      0,
    );
    console.log(
      `Verified 10 skills / ${count} UTF-8 files${sourceOnly ? " in catalog" : " in catalog and installation"}.`,
    );
  }
}

try {
  main();
} catch (error) {
  // Report paths/validation failures without dumping instruction files or arbitrary process state.
  console.error(`Agent skill check failed: ${error.code ?? error.message}`);
  process.exitCode = 1;
}
