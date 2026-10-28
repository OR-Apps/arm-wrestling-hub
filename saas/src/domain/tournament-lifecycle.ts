// Shared transition choices keep visible status buttons aligned with the server; competition guards still run under the event lock.
export const tournamentTransitions: Record<string, string[]> = {
  draft: ["published", "cancelled"],
  published: ["draft", "registration_open", "cancelled", "postponed"],
  registration_open: [
    "registration_closed",
    "check_in",
    "cancelled",
    "postponed",
  ],
  registration_closed: [
    "registration_open",
    "check_in",
    "running",
    "cancelled",
    "postponed",
  ],
  check_in: [
    "registration_open",
    "registration_closed",
    "running",
    "cancelled",
    "postponed",
  ],
  running: ["completed", "cancelled", "postponed"],
  completed: ["archived", "running"],
  postponed: [
    "published",
    "registration_open",
    "registration_closed",
    "cancelled",
  ],
  cancelled: ["archived"],
  archived: [],
};

export const tournamentStatusLabels: Record<string, string> = {
  draft: "Draft",
  published: "Published",
  registration_open: "Registration open",
  registration_closed: "Registration closed",
  check_in: "Check-in",
  running: "Tournament running",
  completed: "Completed",
  archived: "Archived",
  cancelled: "Cancelled",
  postponed: "Postponed",
};

// Publication, online entry and connectivity are separate states; a connected screen does not mean registration is open.
export function tournamentAvailability(
  event: {
    status: string;
    visibility?: string;
    published_at?: string | null;
    registration_closes_at: string | null;
  },
  now: number,
) {
  const published = event.status !== "draft" && !!event.published_at;
  const privateEvent = event.visibility === "private";
  const expired =
    !!event.registration_closes_at &&
    new Date(event.registration_closes_at).getTime() <= now;
  return {
    status: tournamentStatusLabels[event.status] ?? event.status,
    publication: !published
      ? "Draft · not published"
      : privateEvent
        ? "Private · staff only"
        : event.visibility === "unlisted"
          ? "Live · link only"
          : "Live · public tournament list",
    registration: privateEvent
      ? "Staff entry only"
      : event.status === "registration_open" && published && !expired
        ? "Online registration open"
        : expired && event.status === "registration_open"
          ? "Registration deadline passed"
          : "Online registration closed",
    open:
      published &&
      !privateEvent &&
      event.status === "registration_open" &&
      !expired,
  };
}
