import { spawnSync } from "node:child_process";

// Cross-platform invocation disables telemetry without shell-specific environment assignments.
const result = spawnSync(
  process.execPath,
  ["node_modules/next/dist/bin/next", "build"],
  {
    stdio: "inherit",
    windowsHide: true,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
  },
);
process.exit(result.status ?? 1);
