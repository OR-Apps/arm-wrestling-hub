import { z } from "zod";
import { HttpError, json } from "./http";
import { CompetitionError } from "../domain/bracket";

// Only known validation/domain errors reach users; SQL, Auth and connection diagnostics never include credentials.
export function apiError(error: unknown) {
  if (error instanceof HttpError)
    return json({ error: error.message }, error.status);
  if (error instanceof z.ZodError)
    return json(
      { error: error.issues[0]?.message ?? "Check the form fields." },
      400,
    );
  if (error instanceof CompetitionError)
    return json({ error: error.message }, 409);
  const { code, message } = error as { code?: string; message?: string };
  if (code === "P0002" || code === "42501")
    return json({ error: "Not found or permission denied." }, 404);
  if (code === "23505")
    return json(
      { error: "That entry, class, table or request already exists." },
      409,
    );
  if (code === "P0001" && message === "stale_revision")
    return json(
      { error: "This record changed. Refresh and review before trying again." },
      412,
    );
  if (code === "22023" && message === "invalid_confirmation")
    return json(
      {
        error:
          "Type the exact tournament name and give a reason before continuing.",
      },
      400,
    );
  if (
    code === "P0001" &&
    [
      "Profiles must be public and open to challenges.",
      "Daily challenge limit reached.",
    ].includes(message ?? "")
  )
    return json({ error: message }, 409);
  if (code === "23514") {
    const messages: Record<string, string> = {
      last_administrator: "Keep at least one active platform administrator.",
      last_owner: "Assign another active owner first.",
      transfer_ownership_first:
        "Transfer the user's promoter ownership before deactivation.",
    };
    return json(
      {
        error:
          messages[message ?? ""] ??
          "This change conflicts with the tournament or account rules.",
      },
      409,
    );
  }
  console.error("operation_failed", { code: code ?? "internal" });
  return json(
    { error: "Unable to complete this request. Please try again." },
    500,
  );
}
