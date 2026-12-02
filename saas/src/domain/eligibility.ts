import type {
  DivisionFields,
  EventFields,
  RegistrationInput,
} from "../contracts/tournaments";

// Interpret event-local wall times explicitly; reject nonexistent DST times and choose the earlier repeated instant.
export function eventInstant(value: string, zone: string): string {
  const format = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  if (
    /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(
      value,
    )
  ) {
    // Date parsing normalizes impossible calendar days; validate the supplied calendar before applying its offset.
    const calendar = value.slice(0, 10);
    const day = new Date(`${calendar}T00:00:00Z`);
    if (
      !Number.isFinite(day.getTime()) ||
      day.toISOString().slice(0, 10) !== calendar
    )
      throw new Error("Enter a valid date and time.");
    const instant = new Date(value);
    if (!Number.isFinite(instant.getTime()))
      throw new Error("Enter a valid date and time.");
    return instant.toISOString();
  }
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value))
    throw new Error("Enter a date and time in the event time zone.");
  const candidate = Date.parse(`${value}:00Z`);
  for (let offset = -14 * 60; offset <= 14 * 60; offset += 15) {
    const instant = new Date(candidate + offset * 60000),
      parts = Object.fromEntries(
        format.formatToParts(instant).map((part) => [part.type, part.value]),
      );
    if (
      `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}` ===
      value
    )
      return instant.toISOString();
  }
  throw new Error("That local time does not exist in the selected time zone.");
}
export function validateEventDates(settings: EventFields) {
  const startsAt = eventInstant(settings.startsAt, settings.timeZone);
  const endsAt = settings.endsAt
    ? eventInstant(settings.endsAt, settings.timeZone)
    : null;
  const closesAt = settings.registrationClosesAt
    ? eventInstant(settings.registrationClosesAt, settings.timeZone)
    : null;
  if (endsAt && endsAt < startsAt)
    throw new Error("The event must end after it starts.");
  const agenda = settings.schedule
    ?.map((block) => {
      const starts_at = eventInstant(block.startsAt, settings.timeZone),
        ends_at = eventInstant(block.endsAt, settings.timeZone);
      if (ends_at <= starts_at)
        throw new Error("Each schedule block must end after it starts.");
      return { title: block.title, starts_at, ends_at };
    })
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  return { startsAt, endsAt, closesAt, agenda };
}
export function ageOn(birthDate: string, eventDate: string) {
  const [year, month, day] = birthDate.split("-").map(Number),
    [cutoffYear, cutoffMonth, cutoffDay] = eventDate.split("-").map(Number);
  return (
    cutoffYear -
    year -
    (cutoffMonth < month || (cutoffMonth === month && cutoffDay < day) ? 1 : 0)
  );
}

// Labels alone never impose hidden federation rules; only explicit division bounds are enforced.
export function validateEligibility(
  registration: RegistrationInput,
  division: DivisionFields,
  eventDate: string,
  assisted = false,
) {
  const age = registration.birthDate
    ? ageOn(registration.birthDate, eventDate)
    : null;
  if (age !== null && (age < 0 || age > 120))
    throw new Error("Enter a valid birth date.");
  // Even an all-ages class needs a date for a Youth declaration so minor consent is checked.
  if (registration.category === "Youth" && age === null)
    throw new Error(
      "Enter a birth date for the Youth eligibility declaration.",
    );
  if (
    (division.minAge !== undefined || division.maxAge !== undefined) &&
    age === null
  )
    throw new Error(`${division.name} requires a birth date for eligibility.`);
  if (
    age !== null &&
    ((division.minAge !== undefined && age < division.minAge) ||
      (division.maxAge !== undefined && age > division.maxAge))
  )
    throw new Error(`Age is outside ${division.name}'s configured range.`);
  if (
    age !== null &&
    age < 18 &&
    (!registration.guardianConfirmed || registration.guardianName.length < 2)
  )
    throw new Error("A minor needs a guardian name and confirmation.");
  if (!(assisted && registration.category === "Open")) {
    if (division.category === "Women" && registration.category !== "Women")
      throw new Error(
        `${division.name} requires the Women eligibility declaration.`,
      );
    if (division.category === "Men" && registration.category !== "Men")
      throw new Error(
        `${division.name} requires the Men eligibility declaration.`,
      );
  }
  if (division.minWeight !== undefined || division.maxWeight !== undefined) {
    if (!registration.weight)
      throw new Error(`${division.name} requires a weight.`);
    const weight =
      registration.weightUnit === division.weightUnit
        ? registration.weight
        : registration.weightUnit === "lb"
          ? registration.weight * 0.45359237
          : registration.weight / 0.45359237;
    if (
      (division.minWeight !== undefined && weight <= division.minWeight) ||
      (division.maxWeight !== undefined && weight > division.maxWeight)
    )
      throw new Error(`Weight is outside ${division.name}'s configured range.`);
  }
}
