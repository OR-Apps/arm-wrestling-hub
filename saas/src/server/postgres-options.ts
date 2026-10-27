import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ClientConfig } from "pg";

// Keep certificate and hostname verification enabled even when URI SSL options are present.
export function postgresOptions(connectionString: string): ClientConfig {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error("Invalid database configuration.");
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol))
    throw new Error("Invalid database protocol.");
  if (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    return { connectionString };
  for (const key of [...url.searchParams.keys()]) {
    // pg's URI parser can replace an explicit SSL object; remote settings are controlled here.
    if (/^ssl|^uselibpqcompat$/i.test(key)) url.searchParams.delete(key);
  }
  const supabase =
    url.hostname.endsWith(".pooler.supabase.com") ||
    (url.hostname.startsWith("db.") && url.hostname.endsWith(".supabase.co"));
  return {
    connectionString: url.toString(),
    ssl: {
      rejectUnauthorized: true,
      ...(supabase
        ? {
            ca: readFileSync(
              resolve(process.cwd(), "certs/supabase-root-2021.crt"),
              "utf8",
            ),
          }
        : {}),
    },
  };
}
