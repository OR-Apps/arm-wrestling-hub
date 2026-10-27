import { spawnSync } from "node:child_process";

// Report prerequisite failures without exposing environment variables or connection strings.
if (Number(process.versions.node.split(".")[0]) !== 24)
  throw new Error("Use the pinned Node 24 runtime.");
const docker = spawnSync("docker", ["info", "--format", "{{.ServerVersion}}"], {
  encoding: "utf8",
  windowsHide: true,
});
if (docker.status !== 0)
  throw new Error(
    "Docker Desktop must be running with Linux containers for local Supabase.",
  );
console.log(
  `Node ${process.versions.node}; Docker ${docker.stdout.trim()}: ready for local setup.`,
);
