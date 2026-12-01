import { spawnSync } from "node:child_process";

// Run isolated real-service suites in order, sharing only generated local fixture records and stopping on failure.
for (const [file, server] of [
  ["security.ts", false],
  ["tournaments.ts", true],
  ["registration-workflow.ts", true],
  ["event-setup.ts", true],
  ["publication-trash.ts", true],
  ["legacy-import.ts", false],
  ["legacy-workflows.ts", true],
  ["promoters.ts", true],
  ["roadmap.ts", true],
  ["pullers.ts", true],
  ["private-profile.ts", true],
  ["password-reset.ts", true],
]) {
  const result = spawnSync(
    process.execPath,
    [
      ...(server ? ["--conditions=react-server"] : []),
      "--env-file=.env.local",
      "--import",
      "tsx",
      `tests/integration/${file}`,
    ],
    { stdio: "inherit", windowsHide: true },
  );
  if (result.status !== 0) process.exit(result.status ?? 1);
}
