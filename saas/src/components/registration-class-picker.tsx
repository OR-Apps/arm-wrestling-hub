import type { Division, Entry } from "../contracts/tournament-view";
import { competitionDivision } from "../domain/tournament-classes";

// The same class can have independent arm entries. Keep the original IDs and
// full class names even when a promoter uses custom divisions or weight labels.
export function RegistrationClassPicker({
  divisions,
  existing,
  blocked,
  selected,
  onToggle,
}: {
  divisions: Division[];
  existing: Entry[];
  blocked: Set<string>;
  selected: string[];
  onToggle: (id: string, checked: boolean) => void;
}) {
  const groups = new Map<string, Map<string, Division[]>>();
  for (const division of divisions) {
    const name = competitionDivision(division);
    const group = groups.get(name) ?? new Map<string, Division[]>();
    const arms = group.get(division.name) ?? [];
    arms.push(division);
    group.set(division.name, arms);
    groups.set(name, group);
  }
  const preferred = ["Pro/Open", "Amateur", "Masters", "Woman", "Youth"];
  const names = [...new Set([...preferred, ...groups.keys()])].filter((name) =>
    groups.has(name),
  );
  const enrolled = new Map(
    existing.map((entry) => [entry.division_id, entry.status]),
  );
  return (
    <fieldset className="division-picker">
      <legend>Select classes and arms</legend>
      {names.length === 0 && (
        <p>No classes are available for this tournament.</p>
      )}
      {names.map((name) => {
        const classes = groups.get(name)!;
        const count = [...classes.values()]
          .flat()
          .filter((d) => selected.includes(d.id)).length;
        return (
          <details className="registration-division" key={name}>
            <summary>
              <strong>{name === "Woman" ? "Women" : name}</strong>
              <small>
                {count
                  ? `${count} selected`
                  : `${classes.size} ${classes.size === 1 ? "class" : "classes"}`}
              </small>
            </summary>
            {[...classes].map(([className, arms]) => (
              <div
                key={className}
                className="registration-class-row"
                role="group"
                aria-label={className}
              >
                <strong>
                  {className.startsWith(name + " — ")
                    ? className.slice(name.length + 3)
                    : className}
                </strong>
                <div className="registration-arm-options">
                  {arms.map((d) => {
                    const status = enrolled.get(d.id),
                      locked = blocked.has(d.id);
                    return (
                      <label
                        key={d.id}
                        className={status || locked ? "muted" : ""}
                      >
                        <input
                          type="checkbox"
                          checked={selected.includes(d.id)}
                          disabled={!!status || locked}
                          onChange={(event) =>
                            onToggle(d.id, event.target.checked)
                          }
                        />
                        <span>
                          {d.arm} arm
                          <small>
                            {d.registered ?? 0}
                            {d.capacity ? `/${d.capacity}` : ""} registered
                            {status
                              ? ` · ${status}`
                              : locked
                                ? " · draw started"
                                : ""}
                          </small>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </details>
        );
      })}
    </fieldset>
  );
}
