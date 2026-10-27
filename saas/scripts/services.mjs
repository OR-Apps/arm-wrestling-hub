import { execFileSync } from "node:child_process";

// Supabase prints local API keys at startup; capture that output rather than leaking it into CI logs.
console.log("Starting local database, Auth and mail services…");
try {
  execFileSync(
    process.execPath,
    [
      "node_modules/supabase/dist/supabase.js",
      "start",
      "-x",
      "storage-api,imgproxy,realtime,studio,edge-runtime,logflare,vector,supavisor",
    ],
    { stdio: ["ignore", "pipe", "pipe"], windowsHide: true },
  );
  console.log(
    "Local services are ready. Keys remain available only through ignored local setup.",
  );
} catch {
  console.error(
    "Local services could not start. Check that Docker Desktop has Linux containers enabled.",
  );
  process.exit(1);
}
