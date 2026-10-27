import "server-only";
import pg, { type PoolClient, type QueryResultRow } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { configuration } from "./config";
import { postgresOptions } from "./postgres-options";

// A small pool fits initial Render instances; identity is always transaction-local.
const globalDatabase = globalThis as unknown as { hubPool?: pg.Pool };
export function pool() {
  if (!globalDatabase.hubPool)
    globalDatabase.hubPool = new pg.Pool({
      ...postgresOptions(configuration().DATABASE_URL),
      max: 5,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000,
    });
  return globalDatabase.hubPool;
}
export function orm(client: PoolClient) {
  return drizzle(client);
}
export async function withActor<T>(
  actor: string | null,
  reason: string | null,
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("begin");
    await client.query(
      "select set_config('app.actor_id',$1,true),set_config('app.reason',$2,true)",
      [actor ?? "", reason ?? ""],
    );
    const result = await work(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
// Parameterized row reads are also used for projections not yet represented in the ORM schema.
export async function rows<T extends QueryResultRow>(
  client: PoolClient,
  query: string,
  values: unknown[] = [],
): Promise<T[]> {
  return (await client.query<T>(query, values)).rows;
}
