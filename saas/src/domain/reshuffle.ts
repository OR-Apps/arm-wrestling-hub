import { createDraw } from "./bracket";

// Keep the frozen engine unchanged; a pre-start re-draw must actually change a two-person draw as well as larger fields.
export function reshuffledDraw(
  entrants: string[],
  previous: (string | null)[],
  seed: string,
) {
  const next = createDraw(entrants, seed);
  if (JSON.stringify(next) !== JSON.stringify(previous)) return next;
  const people = next.filter((id): id is string => id !== null);
  people.push(people.shift()!);
  let position = 0;
  return next.map((id) => (id === null ? null : people[position++]));
}
