import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

// Production is triggered only for a published version whose exact commit passed the release checks.
const tag = process.env.RELEASE_TAG,
  version = JSON.parse(readFileSync("package.json", "utf8")).version;
if (!tag || !/^v\d+\.\d+\.\d+$/.test(tag) || tag !== `v${version}`)
  throw new Error("Release tag must match package.json version.");
const commit = execFileSync(
  "git",
  ["rev-parse", "--verify", `${tag}^{commit}`],
  { encoding: "utf8" },
).trim();
execFileSync("git", ["merge-base", "--is-ancestor", commit, "origin/main"], {
  stdio: "ignore",
});
if (!process.env.RENDER_DEPLOY_HOOK || !process.env.RENDER_SERVICE_URL)
  throw new Error(
    "Set the protected Render deploy-hook secret and public service URL before releasing.",
  );
// Parse privately: native URL errors can otherwise include a malformed secret hook value.
let hook, site;
try {
  hook = new URL(process.env.RENDER_DEPLOY_HOOK);
  site = new URL(process.env.RENDER_SERVICE_URL);
} catch {
  throw new Error("Render deployment URLs are not configured correctly.");
}
if (
  hook.protocol !== "https:" ||
  hook.hostname !== "api.render.com" ||
  !/^\/deploy\/srv-[a-z0-9]+$/.test(hook.pathname) ||
  !hook.searchParams.has("key")
)
  throw new Error("Invalid Render deploy hook configuration.");
if (
  site.protocol !== "https:" ||
  site.username ||
  site.password ||
  site.search ||
  site.hash
)
  throw new Error("Service URL must be a public HTTPS origin.");
hook.searchParams.set("ref", commit);
let response;
try {
  response = await fetch(hook, {
    method: "POST",
    signal: AbortSignal.timeout(30000),
    redirect: "error",
  });
} catch {
  throw new Error(
    "Render deployment request failed; no secret URL is included in logs.",
  );
}
if (![200, 202].includes(response.status))
  throw new Error(`Render rejected deployment (HTTP ${response.status}).`);
console.log(
  `Render accepted ${tag} at ${commit.slice(0, 12)}. Checking the running service…`,
);
// Poll the application's public health projection instead of adding a broader Render account API credential.
for (let attempt = 0; attempt < 120; attempt++) {
  try {
    const health = await fetch(new URL("/api/ready", site), {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    const state = await health.json();
    if (
      health.ok &&
      state.ready &&
      state.version === version &&
      state.commit === commit &&
      state.configured
    ) {
      console.log(`Verified ${tag}: exact commit is healthy and configured.`);
      process.exit(0);
    }
  } catch {
    /* A previous release may remain live while the new instance starts. */
  }
  await new Promise((resolve) => setTimeout(resolve, 10000));
}
throw new Error(
  "The released commit did not become healthy/configured within 20 minutes. Inspect Render; do not assume a successful deployment.",
);
