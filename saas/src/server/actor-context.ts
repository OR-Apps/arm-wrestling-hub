import "server-only";
import type { PoolClient } from "pg";
import { withActor } from "./database";

export type Identity = {
  id: string;
  email: string;
  display_name: string;
  is_platform_admin: boolean;
  status: string;
  authSessionId?: string;
  authenticatedAt?: number;
  support?: {
    id: string;
    realActorId: string;
    realActorName: string;
    expiresAt: string;
    reason: string;
  };
};
// Domain/application services depend on verified context, not Next's request or navigation runtime.
export function withIdentity<T>(
  actor: Identity,
  reason: string | null,
  work: (client: PoolClient) => Promise<T>,
) {
  return withActor(
    actor.id,
    reason ?? actor.support?.reason ?? null,
    work,
    actor.support && actor.authSessionId
      ? {
          realActorId: actor.support.realActorId,
          id: actor.support.id,
          authSessionId: actor.authSessionId,
        }
      : undefined,
  );
}
