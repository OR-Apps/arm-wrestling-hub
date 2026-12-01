"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useFormReady } from "./use-form-ready";
import { useEffect, useRef, useState } from "react";
import { BracketView } from "./bracket-view";
import { RegistrationShare } from "./registration-share";
import { LegacyHistory } from "./legacy-history";
import { ParticipantLink } from "./puller-identity";
import { RegistrationDesk } from "./registration-desk";
import {
  TournamentAvailability,
  TournamentStatusControls,
} from "./tournament-status";
import { DeleteTournament } from "./tournament-trash";
import {
  DivisionEditor,
  RegistrationForm,
  TournamentSettings,
  type Mutate,
} from "./tournament-forms";
import {
  DataForm,
  options,
  reasonField,
  usePost,
  ClientRequestError,
} from "./data-form";
import type { EventSnapshot, Bracket } from "../contracts/tournament-view";
import type { MatchNode } from "../domain/bracket";
import type { TournamentCommand } from "../contracts/tournaments";
import { ClassFilters, useClassFilters } from "./class-filters";
import { classWeight, competitionDivision } from "../domain/tournament-classes";
import { EntrantReview } from "./entrant-review";
import { EventScheduleAndRules } from "./tournament-schedule";

function when(value: string, zone: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
// Poll only committed snapshots. Lost connectivity leaves the last display visible and blocks new operations.
export function TournamentWorkspace({
  initial,
  publicView: publicEndpoint = false,
  registrationPage = false,
  actorId,
  actorName = "",
  zones = [],
  initialView = "overview",
}: {
  initial: EventSnapshot;
  publicView?: boolean;
  registrationPage?: boolean;
  actorId?: string;
  actorName?: string;
  zones?: string[];
  initialView?: string;
}) {
  const [snapshot, setSnapshot] = useState(initial),
    [tab, setTab] = useState(registrationPage ? "registration" : initialView),
    [connected, setConnected] = useState(true),
    [notice, setNotice] = useState(""),
    [error, setError] = useState("");
  const classFilters = useClassFilters(
    snapshot.divisions,
    initial.divisions.find((d) => d.arm === "Right")?.id ??
      initial.divisions[0]?.id ??
      "",
  );
  const divisionId = classFilters.selected;
  const publicView = publicEndpoint || !snapshot.permissions.length;
  // A URL preference survives reloads on this event and never supplies staff authority.
  const query = useSearchParams();
  const ready = useFormReady();
  const dayMode = !publicView && query.get("mode") === "day";
  const [selectedPerson, setSelectedPerson] = useState(""),
    [feedback, setFeedback] = useState("");
  const [preview, setPreview] = useState<{
    bracketId: string;
    nodeKey: string;
    revision: number;
    invalidated: string[];
  } | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const tag = useRef(""),
    lastEvent = useRef(initial.events[0]?.id),
    post = usePost();
  const endpoint = `/api/v1/${publicEndpoint && !initial.ownedRegistrationOnly ? "public/" : ""}tournaments/${initial.tournament.id}`;
  async function refresh() {
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setSnapshot((current) =>
        data.tournament.revision >= current.tournament.revision
          ? data
          : current,
      );
      setConnected(true);
    } catch (failure) {
      setConnected(false);
      setError((failure as Error).message);
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    let running = false;
    const update = async () => {
      if (running || document.visibilityState === "hidden") return;
      running = true;
      try {
        const response = await fetch(endpoint, {
          cache: "no-store",
          signal: controller.signal,
          headers: tag.current ? { "If-None-Match": tag.current } : {},
        });
        if (response.status === 304) {
          setConnected(true);
          return;
        }
        const data = (await response.json()) as EventSnapshot & {
          error?: string;
        };
        if (!response.ok) throw new Error(data.error ?? "Refresh failed.");
        tag.current = response.headers.get("ETag") ?? "";
        if (controller.signal.aborted) return;
        setSnapshot((current) =>
          data.tournament.revision >= current.tournament.revision
            ? data
            : current,
        );
        setConnected(true);
        const latest = data.events[0];
        if (latest && latest.id !== lastEvent.current) {
          lastEvent.current = latest.id;
          const bracket = data.brackets.find(
              (b) => b.id === latest.payload.bracketId,
            ),
            decision = bracket?.graph.decisions.find(
              (d) =>
                d.node === latest.payload.nodeKey &&
                d.winner === latest.payload.winnerId,
            );
          if (
            latest.action === "match.score" &&
            decision &&
            Date.now() - new Date(latest.created_at).getTime() < 20000
          )
            setFeedback(
              `${data.participants.find((person) => person.id === decision.winner)?.display_name ?? "Competitor"} wins`,
            );
          else setFeedback("");
        }
      } catch (failure) {
        if (!controller.signal.aborted) {
          setConnected(false);
          setError((failure as Error).message || "Connection lost.");
        }
      } finally {
        running = false;
      }
    };
    void update();
    const timer = window.setInterval(update, 2500);
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
    };
  }, [endpoint]);
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(""), 8000);
    return () => window.clearTimeout(timer);
  }, [feedback]);
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);
  const can = (permission: string) =>
    !publicView && snapshot.permissions.includes(permission);
  const event = snapshot.tournament,
    names = new Map(
      snapshot.participants.map((person) => [person.id, person.display_name]),
    ),
    bracket = snapshot.brackets.find((item) => item.division_id === divisionId);
  const mutate: Mutate = async (command, revision) => {
    if (!connected)
      throw new Error(
        "This display is stale. Reconnect before making changes.",
      );
    const result = await post(`/api/v1/tournaments/${event.id}/commands`, {
      expectedRevision: revision ?? snapshot.tournament.revision,
      command,
    }).catch(async (failure) => {
      if (failure instanceof ClientRequestError && failure.status === 412)
        await refresh();
      throw failure;
    });
    setNotice(result.message ?? "Saved.");
    setError("");
    await refresh();
    return result;
  };
  async function act(command: TournamentCommand) {
    try {
      await mutate(command);
    } catch (failure) {
      setError((failure as Error).message);
    }
  }
  function mayScore(item: Bracket, node: MatchNode) {
    if (
      ["completed", "archived", "cancelled", "postponed"].includes(event.status)
    )
      return false;
    if (!connected || !can("match.record")) return false;
    const staff = snapshot.staff.find(
      (member) => member.user_id === actorId && member.status === "active",
    );
    return (
      !staff ||
      staff.role !== "scorekeeper" ||
      staff.table_number === null ||
      snapshot.tables.some(
        (call) =>
          call.bracket_id === item.id &&
          call.node_key === node.id &&
          call.table_number === staff.table_number,
      )
    );
  }
  async function undo(item: Bracket, node: MatchNode) {
    try {
      const response = await fetch(
          `/api/v1/tournaments/${event.id}/correction?bracket=${item.id}&match=${encodeURIComponent(node.id)}`,
          { cache: "no-store" },
        ),
        data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setPreview({
        bracketId: item.id,
        nodeKey: node.id,
        revision: data.revision,
        invalidated: data.invalidated,
      });
    } catch (failure) {
      setError((failure as Error).message);
    }
  }
  const registrationOpen =
    !snapshot.ownedRegistrationOnly &&
    event.status === "registration_open" &&
    (!event.registration_closes_at ||
      new Date(event.registration_closes_at).getTime() > clock);
  const tabs = publicView
    ? [
        { id: "overview", label: "Event details" },
        { id: "registration", label: "Registration" },
        { id: "entrants", label: "Pullers" },
        ...(!snapshot.ownedRegistrationOnly
          ? [
              { id: "brackets", label: "Brackets & results" },
              { id: "tables", label: "Live tables" },
            ]
          : []),
      ]
    : [
        { id: "overview", label: "Overview" },
        ...(can("registration.manage")
          ? [{ id: "registration", label: "Registration" }]
          : []),
        { id: "entrants", label: "Pullers" },
        { id: "brackets", label: "Bracket management" },
        { id: "tables", label: "Announcer & tables" },
        ...(can("tournament.configure")
          ? [{ id: "classes", label: "Classes" }]
          : []),
        ...(can("tournament.details")
          ? [{ id: "settings", label: "Settings" }]
          : []),
        ...(can("tournament.staff")
          ? [{ id: "staff", label: "Staff & roles" }]
          : []),
        ...(can("registration.share")
          ? [{ id: "share", label: "Share & QR" }]
          : []),
      ];
  const dayTabs = [
    "overview",
    "registration",
    "entrants",
    "brackets",
    "tables",
    "share",
  ];
  const visibleTabs = dayMode
    ? tabs.filter((item) => dayTabs.includes(item.id))
    : tabs;
  const activeTab = visibleTabs.some((item) => item.id === tab)
    ? tab
    : "overview";
  function toggleDayMode() {
    const url = new URL(location.href);
    if (dayMode) url.searchParams.delete("mode");
    else {
      url.searchParams.set("mode", "day");
      // Keep an operational tab and its in-progress inputs mounted when switching layouts.
      if (!dayTabs.includes(activeTab)) {
        setTab("overview");
        url.searchParams.set("view", "overview");
      }
    }
    // A fresh state lets Next synchronize useSearchParams with this same-document URL update.
    history.replaceState(null, "", url);
  }
  function navigate(next: string) {
    setTab(next);
    const url = new URL(location.href);
    url.searchParams.set("view", next);
    history.replaceState(history.state, "", url);
  }
  return (
    <div className="stack tournament-workspace" data-day-mode={dayMode}>
      <section className="event-heading">
        <div>
          <span className="tag">{event.status.replaceAll("_", " ")}</span>
          <p className="muted">
            {event.promoter} · {when(event.starts_at, event.time_zone)} ·{" "}
            {event.time_zone}
          </p>
          <p>{event.venue}</p>
        </div>
        <div className="toolbar">
          {!publicView && (
            <button
              type="button"
              className="button day-mode-switch"
              role="switch"
              disabled={!ready}
              aria-checked={dayMode}
              onClick={toggleDayMode}
            >
              <span className="day-switch-track" aria-hidden="true" />{" "}
              Tournament day mode
            </button>
          )}
          {dayMode && (
            <span className="muted day-operator">Operating as {actorName}</span>
          )}
          {!dayMode &&
            !publicView &&
            event.published_at &&
            event.visibility !== "private" && (
              <Link className="button" href={`/t/${event.id}`}>
                Open public event
              </Link>
            )}
          {!dayMode && can("tournament.export") && (
            <>
              <a
                className="button"
                href={`/api/v1/tournaments/${event.id}/export?format=csv`}
              >
                Export CSV
              </a>
              <a
                className="button"
                href={`/api/v1/tournaments/${event.id}/export?format=json`}
              >
                Export JSON
              </a>
            </>
          )}
          <span className={`connection-badge${connected ? "" : " offline"}`}>
            {connected ? "Connected" : "Connection lost · read only"} · revision{" "}
            {event.revision}
          </span>
        </div>
      </section>
      <TournamentAvailability event={event} now={clock} staff={!publicView} />
      {!connected && (
        <p className="notice error" role="alert">
          The last received state is shown. Reconnect before registering or
          scoring. {error}
        </p>
      )}
      {connected && error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {!dayMode && snapshot.legacy && activeTab === "overview" && (
        <LegacyHistory archive={snapshot.legacy} />
      )}
      <nav className="event-tabs" aria-label="Tournament areas">
        {visibleTabs.map((item) => (
          <button
            className={activeTab === item.id ? "active" : ""}
            aria-current={activeTab === item.id ? "page" : undefined}
            key={item.id}
            onClick={() => navigate(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      {!publicView &&
        can("registration.manage") &&
        ["overview", "registration"].includes(activeTab) && (
          <RegistrationDesk
            snapshot={snapshot}
            connected={connected}
            clock={clock}
            mutate={mutate}
            navigate={navigate}
            showSetup={!dayMode}
          />
        )}
      {activeTab === "entrants" && (
        <EntrantReview
          snapshot={snapshot}
          staff={!publicView && can("registration.manage")}
          onAdd={() => navigate("registration")}
          onManage={(id) => {
            setSelectedPerson(id);
            navigate("registration");
            requestAnimationFrame(() => {
              const section = document.getElementById("entry-management");
              section?.scrollIntoView({ block: "start" });
              section?.focus({ preventScroll: true });
            });
          }}
        />
      )}
      {activeTab === "overview" && <EventScheduleAndRules event={event} />}
      {activeTab === "overview" && (
        <>
          <div className={snapshot.ownedRegistrationOnly ? "grid two" : "grid"}>
            <section className="card">
              <small>
                {snapshot.ownedRegistrationOnly ? "YOUR CLASSES" : "CLASSES"}
              </small>
              <div className="stat">{snapshot.divisions.length}</div>
              <p>Independent right and left arms.</p>
            </section>
            <section className="card">
              <small>
                {snapshot.ownedRegistrationOnly
                  ? "YOUR CONFIRMED ENTRIES"
                  : "ENTRIES"}
              </small>
              <div className="stat">
                {snapshot.divisions.reduce(
                  (count, d) => count + Number(d.registered ?? 0),
                  0,
                )}
              </div>
              <p>Confirmed division entries.</p>
            </section>
            {!snapshot.ownedRegistrationOnly && (
              <section className="card">
                <small>TABLES</small>
                <div className="stat">{event.table_count}</div>
                <p>
                  {
                    snapshot.tables.filter(
                      (table) => table.table_number !== null,
                    ).length
                  }{" "}
                  tables called.
                </p>
              </section>
            )}
          </div>
          {!dayMode && (
            <section className="card">
              <h2>About the tournament</h2>
              <p className="preserve-lines">
                {event.description ||
                  (snapshot.ownedRegistrationOnly
                    ? "Your registration is managed by the promoter. Open Registration to review your class entries and check-in status."
                    : "Choose Registration for class availability, or follow the brackets and live tables.")}
              </p>
              <p>
                {event.registration_closes_at
                  ? `Registration deadline: ${when(event.registration_closes_at, event.time_zone)}`
                  : "Registration availability is controlled by the promoter."}
              </p>
              {publicView && (
                <button
                  className="button primary"
                  onClick={() => setTab("registration")}
                >
                  View registration
                </button>
              )}
            </section>
          )}
          {can("tournament.publish") && (
            <TournamentStatusControls
              event={event}
              classCount={snapshot.divisions.length}
              now={clock}
              connected={connected}
              mutate={mutate}
            />
          )}
        </>
      )}
      {activeTab === "registration" && (
        <>
          {publicView ? (
            <section className="card">
              <h2>
                {snapshot.ownedRegistrationOnly
                  ? "Your tournament registration"
                  : registrationOpen
                    ? "Register for this tournament"
                    : "Registration is closed"}
              </h2>
              {registrationOpen ? (
                actorId ? (
                  <RegistrationForm
                    snapshot={snapshot}
                    assisted={false}
                    defaultName={actorName}
                    disabled={!connected}
                    onSubmit={async (registration) => {
                      if (!connected)
                        throw new Error("Reconnect before registering.");
                      const result = await post(
                        `/api/v1/tournaments/${event.id}/register`,
                        {
                          expectedRevision: snapshot.tournament.revision,
                          registration,
                        },
                      );
                      await refresh();
                      return result;
                    }}
                  />
                ) : (
                  <>
                    <p>
                      Sign in or create your account to register. You will
                      return to this tournament.
                    </p>
                    <div className="toolbar">
                      <Link
                        className="button primary"
                        href={`/sign-in?next=${encodeURIComponent(`/t/${event.id}/register`)}`}
                      >
                        Sign in to register
                      </Link>
                      <Link
                        className="button"
                        href={`/sign-up?next=${encodeURIComponent(`/t/${event.id}/register`)}`}
                      >
                        Create an account
                      </Link>
                    </div>
                  </>
                )
              ) : (
                <p>
                  {snapshot.ownedRegistrationOnly
                    ? "This is a private tournament. Contact the promoter to change your entries. Current status: "
                    : "This tournament is currently "}
                  {event.status.replaceAll("_", " ")}
                  {event.registration_closes_at
                    ? `; its deadline is ${when(event.registration_closes_at, event.time_zone)}`
                    : ""}
                  .{" "}
                  {!snapshot.ownedRegistrationOnly &&
                    "Your printed link will continue to show the current event information."}
                </p>
              )}
              {snapshot.entries.length > 0 && (
                <>
                  <h3>Your entries</h3>
                  {snapshot.entries.map((entry) => (
                    <div className="roster-item" key={entry.id}>
                      <span>
                        {
                          snapshot.divisions.find(
                            (d) => d.id === entry.division_id,
                          )?.name
                        }{" "}
                        ·{" "}
                        {
                          snapshot.divisions.find(
                            (d) => d.id === entry.division_id,
                          )?.arm
                        }{" "}
                        · <strong>{entry.status}</strong>
                      </span>
                      {entry.status !== "cancelled" && registrationOpen && (
                        <DataForm
                          fields={[reasonField]}
                          label="Cancel my entry"
                          onSubmit={(values) =>
                            mutate({
                              type: "registration.cancel",
                              entryId: entry.id,
                              reason: values.reason,
                            } as TournamentCommand)
                          }
                        />
                      )}
                    </div>
                  ))}
                </>
              )}
            </section>
          ) : (
            <>
              <section className="card">
                <h2>Add competitors</h2>
                <p className="muted">
                  Select an existing account, add a walk-in, or reuse a
                  tournament competitor to add classes and arms.
                </p>
                <RegistrationForm
                  snapshot={snapshot}
                  assisted
                  disabled={
                    !connected ||
                    !["registration_open", "check_in", "running"].includes(
                      event.status,
                    )
                  }
                  onSubmit={(registration, accountProfileId) =>
                    mutate(
                      (accountProfileId
                        ? {
                            type: "registration.account",
                            accountProfileId,
                            registration,
                          }
                        : {
                            type: "registration.assisted",
                            registration,
                          }) as TournamentCommand,
                    )
                  }
                />
              </section>
              <section className="card" id="entry-management" tabIndex={-1}>
                <h2>Entry management</h2>
                <div className="field">
                  <label htmlFor="highlight-person">
                    Highlight a competitor across classes
                  </label>
                  <select
                    id="highlight-person"
                    value={selectedPerson}
                    onChange={(event) => setSelectedPerson(event.target.value)}
                  >
                    <option value="">All competitors</option>
                    {snapshot.participants.map((person) => (
                      <option key={person.id} value={person.id}>
                        {person.display_name} · {person.id.slice(0, 6)}
                      </option>
                    ))}
                  </select>
                </div>
                {snapshot.divisions.map((d) => {
                  const entries = snapshot.entries.filter(
                    (entry) =>
                      entry.division_id === d.id &&
                      entry.status !== "cancelled",
                  );
                  return (
                    <details
                      key={d.id}
                      open={
                        !!selectedPerson &&
                        entries.some(
                          (entry) => entry.participant_id === selectedPerson,
                        )
                      }
                    >
                      <summary>
                        {d.name} · {d.arm} ({entries.length})
                      </summary>
                      {!entries.length && (
                        <p className="muted">No entries yet.</p>
                      )}
                      {entries.map((entry) => (
                        <div
                          className={`roster-item${selectedPerson === entry.participant_id ? " highlighted" : ""}`}
                          key={entry.id}
                        >
                          <strong>
                            <ParticipantLink id={entry.participant_id}>
                              {names.get(entry.participant_id)}
                            </ParticipantLink>
                          </strong>
                          {snapshot.participants.find(
                            (person) => person.id === entry.participant_id,
                          )?.account_linked === true && (
                            <span className="tag">Account linked</span>
                          )}
                          <span className="tag">{entry.status}</span>
                          <span>
                            {entry.checked_in ? "Checked in" : "Not checked in"}{" "}
                            ·{" "}
                            {entry.weighed_in ? "Weighed in" : "Not weighed in"}
                          </span>
                          <div className="toolbar">
                            <button
                              className="button quiet"
                              onClick={() =>
                                act({
                                  type: "registration.checkin",
                                  entryId: entry.id,
                                  checkedIn: !entry.checked_in,
                                  weighedIn: entry.weighed_in,
                                })
                              }
                            >
                              Toggle check-in
                            </button>
                            <button
                              className="button quiet"
                              onClick={() =>
                                act({
                                  type: "registration.checkin",
                                  entryId: entry.id,
                                  checkedIn: entry.checked_in,
                                  weighedIn: !entry.weighed_in,
                                })
                              }
                            >
                              Toggle weigh-in
                            </button>
                          </div>
                          <details>
                            <summary>Move or cancel entry</summary>
                            <DataForm
                              fields={[
                                {
                                  name: "divisionId",
                                  label: "Move to division",
                                  options: snapshot.divisions
                                    .filter((target) => target.id !== d.id)
                                    .map((target) => ({
                                      value: target.id,
                                      label: `${target.name} · ${target.arm}`,
                                    })),
                                },
                                reasonField,
                              ]}
                              label="Move entry"
                              onSubmit={(values) =>
                                mutate({
                                  type: "registration.move",
                                  entryId: entry.id,
                                  divisionId: values.divisionId,
                                  reason: values.reason,
                                } as TournamentCommand)
                              }
                            />
                            <DataForm
                              fields={[reasonField]}
                              label="Cancel entry"
                              onSubmit={(values) =>
                                mutate({
                                  type: "registration.cancel",
                                  entryId: entry.id,
                                  reason: values.reason,
                                } as TournamentCommand)
                              }
                            />
                          </details>
                        </div>
                      ))}
                    </details>
                  );
                })}
                {selectedPerson && (
                  <DataForm
                    key={selectedPerson}
                    fields={[
                      {
                        name: "displayName",
                        label: "Correct competitor name",
                        value: names.get(selectedPerson),
                      },
                      reasonField,
                    ]}
                    label="Save competitor name"
                    onSubmit={(values) =>
                      mutate({
                        type: "participant.rename",
                        participantId: selectedPerson,
                        displayName: values.displayName,
                        reason: values.reason,
                      } as TournamentCommand)
                    }
                  />
                )}
              </section>
            </>
          )}
        </>
      )}
      {activeTab === "classes" && can("tournament.configure") && (
        <section className="card form-card">
          <h2>Classes & eligibility</h2>
          <p className="muted">
            Age and weight bounds are optional. Class labels alone do not
            certify eligibility; staff verify competitors at check-in.
          </p>
          <DivisionEditor snapshot={snapshot} mutate={mutate} />
        </section>
      )}
      {activeTab === "settings" && can("tournament.details") && (
        <section className="card form-card">
          <h2>Tournament settings</h2>
          <TournamentSettings event={event} zones={zones} mutate={mutate} />
        </section>
      )}
      {activeTab === "share" && can("registration.share") && (
        <RegistrationShare
          key={`${event.id}:${event.visibility}:${event.status}`}
          eventId={event.id}
        />
      )}
      {activeTab === "staff" && can("tournament.staff") && (
        <section className="card">
          <h2>Event staff</h2>
          <p className="muted">
            Directors manage this tournament. Scorekeepers record results only
            in their assigned event or table.
          </p>
          <StaffAssignment
            eventId={event.id}
            tableCount={event.table_count}
            mutate={mutate}
          />
          <ul>
            {snapshot.staff.map((member) => (
              <li key={member.user_id}>
                {member.display_name ?? member.user_id.slice(0, 8)} ·{" "}
                {member.role} ·{" "}
                {member.table_number
                  ? `Table ${member.table_number}`
                  : "All tables"}{" "}
                · {member.status}
              </li>
            ))}
          </ul>
        </section>
      )}
      {activeTab === "brackets" && (
        <section className="card bracket-section">
          <ClassFilters
            divisions={snapshot.divisions}
            value={classFilters.filter}
            onChange={(filter) => {
              classFilters.setFilter(filter);
              setPreview(null);
            }}
            allowAllArms={false}
          />
          <div
            className="bracket-class-choices"
            role="group"
            aria-label="Matching brackets"
          >
            {classFilters.matching.map((d) => {
              const draw = snapshot.brackets.find(
                (b) => b.division_id === d.id,
              );
              return (
                <button
                  type="button"
                  key={d.id}
                  className={`bracket-class-choice${d.id === divisionId ? " selected" : ""}`}
                  aria-pressed={d.id === divisionId}
                  aria-label={`View ${d.name} · ${d.arm}`}
                  onClick={() => {
                    classFilters.select(d.id);
                    setPreview(null);
                  }}
                >
                  <strong>{classWeight(d)}</strong>
                  <span>
                    {competitionDivision(d)} · {d.arm}
                  </span>
                  <small>
                    {d.registered ?? 0} registered ·{" "}
                    {draw
                      ? draw.finalized
                        ? "Finalized"
                        : draw.graph.completed
                          ? "Results ready"
                          : "Draw created"
                      : "No draw"}
                  </small>
                </button>
              );
            })}
          </div>
          {!classFilters.matching.length && (
            <p className="notice">
              No classes match these filters. Choose another division or weight.
            </p>
          )}
          {!bracket ? (
            <>
              <p className="empty">
                No bracket has been created for this class and arm.
              </p>
              {can("bracket.manage") && divisionId && (
                <fieldset
                  className="action-fields"
                  disabled={
                    !connected ||
                    (snapshot.divisions.find((d) => d.id === divisionId)
                      ?.registered ?? 0) < 2
                  }
                >
                  <DataForm
                    key={divisionId}
                    fields={[reasonField]}
                    label="Start double-elimination bracket"
                    onSubmit={(values) =>
                      mutate({
                        type: "bracket.start",
                        divisionId,
                        reason: values.reason,
                      } as TournamentCommand)
                    }
                  />
                </fieldset>
              )}
              {divisionId &&
                (snapshot.divisions.find((d) => d.id === divisionId)
                  ?.registered ?? 0) < 2 && (
                  <p className="notice">
                    Register at least two competitors in this class and arm
                    before creating its draw.
                  </p>
                )}
            </>
          ) : (
            <>
              <div className="toolbar">
                <span className="tag">Draw version {bracket.version}</span>
                <span className="tag">
                  {bracket.status}
                  {bracket.finalized ? " · finalized" : ""}
                </span>
              </div>
              {can("bracket.manage") &&
                !snapshot.competitionStarted &&
                bracket.status === "running" &&
                !bracket.finalized && (
                  <details className="reshuffle-review">
                    <summary>Reshuffle before the first match</summary>
                    <p>
                      The current unplayed draw will be retained as an earlier
                      version. Review this choice before creating a new random
                      order.
                    </p>
                    <fieldset className="action-fields" disabled={!connected}>
                      <DataForm
                        fields={[
                          reasonField,
                          {
                            name: "confirm",
                            label:
                              "I reviewed the unplayed draw and want a new shuffle",
                            type: "checkbox",
                            required: true,
                          },
                        ]}
                        label="Reshuffle bracket"
                        onSubmit={(values) =>
                          mutate({
                            type: "bracket.reshuffle",
                            bracketId: bracket.id,
                            reason: String(values.reason),
                          })
                        }
                      />
                    </fieldset>
                  </details>
                )}
              {preview && preview.bracketId === bracket.id && (
                <section className="notice correction-preview">
                  <h3>Review correction impact</h3>
                  <p>
                    This will clear {preview.invalidated.length} recorded result
                    {preview.invalidated.length === 1 ? "" : "s"}:{" "}
                    {preview.invalidated.join(", ")}. Independent results
                    remain.
                  </p>
                  <DataForm
                    fields={[reasonField]}
                    label="Confirm undo and clear dependent results"
                    onSubmit={async (values) => {
                      const result = await mutate(
                        {
                          type: "match.undo",
                          bracketId: preview.bracketId,
                          nodeKey: preview.nodeKey,
                          confirmedInvalidated: preview.invalidated,
                          reason: values.reason,
                        } as TournamentCommand,
                        preview.revision,
                      );
                      setPreview(null);
                      return result;
                    }}
                  />
                  <button
                    className="button quiet"
                    onClick={() => setPreview(null)}
                  >
                    Keep current results
                  </button>
                </section>
              )}
              <BracketView
                key={bracket.id}
                bracket={bracket}
                participants={snapshot.participants}
                tables={snapshot.tables}
                canScore={(node) => mayScore(bracket, node)}
                onScore={
                  can("match.record")
                    ? (node, winner) =>
                        act({
                          type: "match.score",
                          bracketId: bracket.id,
                          nodeKey: node.id,
                          winnerId: winner,
                        })
                    : undefined
                }
                onUndo={
                  can("match.correct")
                    ? (node) => undo(bracket, node)
                    : undefined
                }
              />
              {can("bracket.manage") && (
                <details>
                  <summary>Reset, cancel or finalize this bracket</summary>
                  <div className="grid two">
                    {(!bracket.finalized
                      ? [
                          {
                            type: "bracket.reset",
                            label: "Reset with the original draw",
                          },
                          {
                            type: "bracket.cancel",
                            label: "Cancel bracket and keep entries",
                          },
                          ...(bracket.graph.completed
                            ? [
                                {
                                  type: "bracket.finalize",
                                  label: "Finalize results",
                                },
                              ]
                            : []),
                        ]
                      : [
                          {
                            type: "bracket.reopen",
                            label: "Reopen finalized results",
                          },
                        ]
                    ).map((action) => (
                      <DataForm
                        key={action.type}
                        fields={[reasonField]}
                        label={action.label}
                        onSubmit={(values) =>
                          mutate({
                            type: action.type,
                            bracketId: bracket.id,
                            reason: values.reason,
                          } as TournamentCommand)
                        }
                      />
                    ))}
                  </div>
                </details>
              )}
            </>
          )}
        </section>
      )}
      {activeTab === "tables" && (
        <>
          {can("table.manage") && (
            <section className="card">
              <h2>Table setup</h2>
              <DataForm
                key={event.id}
                fields={[
                  {
                    name: "tableCount",
                    label: "Number of tables",
                    type: "number",
                    min: 1,
                    max: 20,
                    value: event.table_count,
                  },
                  {
                    name: "autoAssign",
                    label: "Automatically assign ready matches",
                    type: "checkbox",
                    value: event.auto_assign ?? true,
                  },
                  reasonField,
                ]}
                label="Save table setup"
                onSubmit={(values) =>
                  mutate({
                    type: "table.configure",
                    tableCount: Number(values.tableCount),
                    autoAssign: Boolean(values.autoAssign),
                    reason: String(values.reason),
                  })
                }
              />
            </section>
          )}
          <div className="grid two">
            {Array.from(
              { length: event.table_count },
              (_, index) => index + 1,
            ).map((table) => {
              const call = snapshot.tables.find(
                  (row) => row.table_number === table,
                ),
                item = snapshot.brackets.find((b) => b.id === call?.bracket_id),
                node = item?.graph.nodes.find((n) => n.id === call?.node_key);
              return (
                <section className="card table-panel" key={table}>
                  <div className="table-title">
                    <h2>Table {table}</h2>
                    <span className="tag">
                      {call ? call.state.replace("_", " ") : "Open"}
                    </span>
                  </div>
                  {call && node ? (
                    <>
                      <p>
                        {
                          snapshot.divisions.find(
                            (d) => d.id === item!.division_id,
                          )?.name
                        }{" "}
                        ·{" "}
                        {
                          snapshot.divisions.find(
                            (d) => d.id === item!.division_id,
                          )?.arm
                        }
                      </p>
                      <div className="versus">
                        <strong>
                          <ParticipantLink id={call.p1}>
                            {names.get(call.p1) ?? "Competitor"}
                          </ParticipantLink>
                        </strong>
                        <span>VS</span>
                        <strong>
                          <ParticipantLink id={call.p2}>
                            {names.get(call.p2) ?? "Competitor"}
                          </ParticipantLink>
                        </strong>
                      </div>
                      <div className="toolbar">
                        {can("table.manage") && (
                          <>
                            <button
                              className="button"
                              onClick={() =>
                                act({
                                  type: "table.start",
                                  assignmentId: call.id,
                                })
                              }
                            >
                              Start match
                            </button>
                            <button
                              className="button quiet"
                              onClick={() =>
                                act({
                                  type: "table.unassign",
                                  assignmentId: call.id,
                                })
                              }
                            >
                              Unassign and hold
                            </button>
                          </>
                        )}
                        {item &&
                          mayScore(item, node) &&
                          !item.finalized &&
                          [call.p1, call.p2].map((person) => (
                            <button
                              className="button primary"
                              key={person}
                              onClick={() =>
                                act({
                                  type: "match.score",
                                  bracketId: item.id,
                                  nodeKey: node.id,
                                  winnerId: person,
                                })
                              }
                            >
                              {names.get(person)} wins
                            </button>
                          ))}
                      </div>
                    </>
                  ) : (
                    <p className="muted">
                      Waiting for the next eligible match.
                    </p>
                  )}
                </section>
              );
            })}
          </div>
          <section className="card">
            <h2>Upcoming & ready matches</h2>
            <p className="muted">
              Automatic assignment avoids calling the same competitor to two
              tables, including across arms and classes.
            </p>
            <ol className="queue-list">
              {snapshot.brackets.flatMap((item) =>
                item.graph.nodes
                  .filter(
                    (node) =>
                      node.state === "ready" &&
                      !snapshot.tables.some(
                        (call) =>
                          call.bracket_id === item.id &&
                          call.node_key === node.id,
                      ),
                  )
                  .map((node) => (
                    <li key={`${item.id}:${node.id}`}>
                      {node.p1 ? (
                        <ParticipantLink id={node.p1}>
                          {names.get(node.p1) ?? "Competitor"}
                        </ParticipantLink>
                      ) : (
                        "Awaiting opponent"
                      )}{" "}
                      vs{" "}
                      {node.p2 ? (
                        <ParticipantLink id={node.p2}>
                          {names.get(node.p2) ?? "Competitor"}
                        </ParticipantLink>
                      ) : (
                        "Awaiting opponent"
                      )}
                      <small>
                        {
                          snapshot.divisions.find(
                            (d) => d.id === item.division_id,
                          )?.name
                        }{" "}
                        ·{" "}
                        {
                          snapshot.divisions.find(
                            (d) => d.id === item.division_id,
                          )?.arm
                        }{" "}
                        · {node.id}
                      </small>
                    </li>
                  )),
              )}
            </ol>
          </section>
          {can("table.manage") && (
            <section className="card">
              <h2>Manual table assignment</h2>
              <DataForm
                fields={[
                  {
                    name: "match",
                    label: "Ready match",
                    options: snapshot.brackets.flatMap((item) =>
                      item.graph.nodes
                        .filter((node) => node.state === "ready")
                        .map((node) => ({
                          value: `${item.id}|${node.id}`,
                          label: `${names.get(node.p1!) ?? "Competitor"} vs ${names.get(node.p2!) ?? "Competitor"} · ${snapshot.divisions.find((d) => d.id === item.division_id)?.arm} · ${node.id}`,
                        })),
                    ),
                  },
                  {
                    name: "table",
                    label: "Table",
                    type: "number",
                    min: 1,
                    max: event.table_count,
                    value: 1,
                  },
                ]}
                label="Assign match to table"
                onSubmit={(values) => {
                  const [bracketId, nodeKey] = String(values.match).split("|");
                  return mutate({
                    type: "table.assign",
                    bracketId,
                    nodeKey,
                    tableNumber: Number(values.table),
                  });
                }}
              />
              <button
                className="button"
                onClick={() => act({ type: "table.resume" })}
              >
                Resume automatic queue, including held matches
              </button>
              {snapshot.tables.some((table) => table.state === "held") && (
                <p className="notice">
                  {
                    snapshot.tables.filter((table) => table.state === "held")
                      .length
                  }{" "}
                  match(es) held after manual unassignment.
                </p>
              )}
            </section>
          )}
        </>
      )}
      {feedback && (
        <div className="winner-feedback" role="status">
          🏆 {feedback}
        </div>
      )}
      {!dayMode &&
        !publicView &&
        can("tournament.delete") &&
        ["overview", "settings"].includes(activeTab) && (
          <DeleteTournament
            event={event}
            entryCount={snapshot.entries.length}
            bracketCount={snapshot.brackets.length}
            connected={connected}
          />
        )}
    </div>
  );
}
function StaffAssignment({
  eventId,
  tableCount,
  mutate,
}: {
  eventId: string;
  tableCount: number;
  mutate: Mutate;
}) {
  const [user, setUser] = useState<{ id: string; display_name: string } | null>(
      null,
    ),
    [lookup, setLookup] = useState(""),
    post = usePost();
  return (
    <div className="stack">
      <DataForm
        fields={[{ name: "email", label: "Staff member email", type: "email" }]}
        label="Find existing account"
        onSubmit={async (values) => {
          const data = await post("/api/v1/user-lookup", {
              eventId,
              email: values.email,
            }),
            users = data.users as { id: string; display_name: string }[];
          setUser(users[0] ?? null);
          setLookup(
            users[0]
              ? `Selected ${users[0].display_name}`
              : "No active account found. Ask this person to create an account first.",
          );
          return {
            message: users[0]
              ? "Account selected."
              : "No active account found.",
          };
        }}
      />
      <p>{lookup}</p>
      {user && (
        <DataForm
          fields={[
            {
              name: "role",
              label: "Event role",
              options: options(["director", "scorekeeper"]),
            },
            {
              name: "tableNumber",
              label: "Limit scorekeeper to table (optional)",
              type: "number",
              min: 1,
              max: tableCount,
              required: false,
            },
            {
              name: "status",
              label: "Assignment status",
              options: options(["active", "revoked"]),
            },
            reasonField,
          ]}
          label="Save event staff"
          onSubmit={(values) =>
            mutate({
              type: "staff",
              userId: user.id,
              role: values.role,
              tableNumber:
                values.tableNumber === ""
                  ? undefined
                  : Number(values.tableNumber),
              status: values.status,
              reason: values.reason,
            } as TournamentCommand)
          }
        />
      )}
    </div>
  );
}
