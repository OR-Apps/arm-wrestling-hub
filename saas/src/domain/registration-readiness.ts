// Opening registration preserves the existing lifecycle and class locks; the server evaluates this against its locked current event.
export const registrationOpenFrom = [
  "draft",
  "published",
  "registration_closed",
  "check_in",
  "postponed",
];
export function registrationOpeningProblem(
  event: { status: string; registration_closes_at: string | null },
  classCount: number,
  now: number,
) {
  if (!registrationOpenFrom.includes(event.status))
    return "Registration cannot be opened from the tournament's current status.";
  if (!classCount) return "Add at least one class before opening registration.";
  if (
    event.registration_closes_at &&
    new Date(event.registration_closes_at).getTime() <= now
  )
    return "The registration deadline has passed. Update it in Settings before opening registration.";
  return null;
}
