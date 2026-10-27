import "server-only";
import { z } from "zod";

// Resolve lazily so an unconfigured Render service can still serve its public setup page.
const schema = z.object({
  APP_ORIGIN: z.url(),
  SUPABASE_URL: z.url(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(10),
  DATABASE_URL: z.string().min(10),
  AUTH_PROVIDERS: z.string().default(""),
});
export function configuration() {
  const result = schema.safeParse(process.env);
  if (!result.success)
    throw new Error("Application configuration is incomplete.");
  const origin = new URL(result.data.APP_ORIGIN);
  if (
    process.env.NODE_ENV === "production" &&
    origin.protocol !== "https:" &&
    !["127.0.0.1", "localhost"].includes(origin.hostname)
  )
    throw new Error("Hosted APP_ORIGIN must use HTTPS.");
  return result.data;
}
export function isConfigured() {
  return schema.safeParse(process.env).success;
}
