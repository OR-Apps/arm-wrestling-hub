"use client";
import { useMemo, useState } from "react";
import type { EventSnapshot } from "../contracts/tournament-view";
import { classWeight, competitionDivision } from "../domain/tournament-classes";
import { ClassFilters, useClassFilters, matchesClass } from "./class-filters";
import { ParticipantLink } from "./puller-identity";

// The public view receives only consented confirmed roster rows; private entries and check-in state are never fetched for that directory.
export function EntrantReview({
  snapshot,
  staff,
  onAdd,
  onManage,
}: {
  snapshot: EventSnapshot;
  staff: boolean;
  onAdd?: () => void;
  onManage?: (id: string) => void;
}) {
  const { filter, setFilter } = useClassFilters(snapshot.divisions, "", {
    prefix: "entrants-",
    allArms: true,
  });
  const [query, setQuery] = useState(""),
    [status, setStatus] = useState("active");
  const rows = useMemo(() => {
    const term = query.trim().toLowerCase();
    const names = new Map(
      snapshot.participants.map((p) => [p.id, p.display_name]),
    );
    const divisions = new Map(snapshot.divisions.map((d) => [d.id, d]));
    const entries =
      staff || snapshot.ownedRegistrationOnly
        ? snapshot.entries
        : (snapshot.publicRoster ?? []);
    return entries
      .flatMap((entry) => {
        const division = divisions.get(entry.division_id),
          name = names.get(entry.participant_id) ?? "Competitor";
        return division &&
          matchesClass(division, filter) &&
          name.toLowerCase().includes(term) &&
          (status === "all" ||
            (status === "active"
              ? entry.status !== "cancelled"
              : entry.status === status))
          ? [{ entry, division, name }]
          : [];
      })
      .sort(
        (a, b) =>
          a.name.localeCompare(b.name) ||
          competitionDivision(a.division).localeCompare(
            competitionDivision(b.division),
          ) ||
          a.division.arm.localeCompare(b.division.arm) ||
          a.division.name.localeCompare(b.division.name),
      );
  }, [snapshot, filter, query, status, staff]);
  return (
    <section className="card entrant-review">
      <div className="section-heading">
        <div>
          <h2>
            {snapshot.ownedRegistrationOnly
              ? "Your registered classes"
              : "Registered competitors"}
          </h2>
          <p className="muted">
            Check the arm, division and weight class before the first draw.
          </p>
        </div>
        {staff && (
          <button type="button" className="button primary" onClick={onAdd}>
            Add existing account or walk-in
          </button>
        )}
      </div>
      <ClassFilters
        divisions={snapshot.divisions}
        value={filter}
        onChange={setFilter}
      />
      <div className="toolbar">
        <div className="field">
          <label htmlFor="entrant-name-filter">Find a competitor</label>
          <input
            id="entrant-name-filter"
            type="search"
            maxLength={150}
            autoComplete="off"
            name="entrant-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {staff && (
          <div className="field">
            <label htmlFor="entrant-status-filter">Registration status</label>
            <select
              id="entrant-status-filter"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="active">Active entries</option>
              <option value="registered">Registered</option>
              <option value="waitlisted">Waitlisted</option>
              <option value="cancelled">Cancelled</option>
              <option value="all">All entries</option>
            </select>
          </div>
        )}
        <p role="status">
          {rows.length} class entries ·{" "}
          {new Set(rows.map((r) => r.entry.participant_id)).size} competitors
        </p>
      </div>
      <div className="table-scroll">
        <table className="entrant-table">
          <caption className="sr-only">
            Registered competitors by arm, division and weight
          </caption>
          <thead>
            <tr>
              <th scope="col">Competitor</th>
              <th scope="col">Arm</th>
              <th scope="col">Division</th>
              <th scope="col">Weight class</th>
              <th scope="col">Entry</th>
              {staff && (
                <>
                  <th scope="col">Check-in</th>
                  <th scope="col">Manage</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ entry, division, name }, index) => (
              <tr key={`${entry.participant_id}-${entry.division_id}-${index}`}>
                <td>
                  <ParticipantLink id={entry.participant_id}>
                    {name}
                  </ParticipantLink>
                </td>
                <td>{division.arm}</td>
                <td>{competitionDivision(division)}</td>
                <td>{classWeight(division)}</td>
                <td>
                  <span className={`tag ${entry.status}`}>{entry.status}</span>
                </td>
                {staff && (
                  <>
                    <td>
                      {"checked_in" in entry && entry.checked_in
                        ? "Checked in"
                        : "Not checked in"}
                      {"weighed_in" in entry && entry.weighed_in
                        ? " · Weighed in"
                        : ""}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="button quiet"
                        onClick={() => onManage?.(entry.participant_id)}
                      >
                        Manage {name}
                      </button>
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && (
        <p className="notice">No entries match these filters.</p>
      )}
      {!staff && !snapshot.ownedRegistrationOnly && (
        <p className="muted">
          Only confirmed entries with permission to display the competitor are
          listed.
        </p>
      )}
    </section>
  );
}
