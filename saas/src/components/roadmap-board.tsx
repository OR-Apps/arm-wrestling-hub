"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Check,
  LoaderCircle,
  Circle,
  Star,
  Archive,
  Map,
  Plus,
  Pencil,
  Search,
  ChevronDown,
  Globe,
  Monitor,
} from "lucide-react";
import { DataForm, reasonField, usePost } from "./data-form";
import {
  roadmapStatuses,
  roadmapDeliveries,
  roadmapProgress,
  roadmapPhaseStatus,
  statusLabels,
  type RoadmapItem,
  type RoadmapPhase,
  type RoadmapStatus,
} from "../domain/roadmap";

const icons = {
  complete: Check,
  in_progress: LoaderCircle,
  planned: Circle,
  backlog: Archive,
  future: Star,
};
function StatusMark({ status }: { status: RoadmapStatus }) {
  const Icon = icons[status];
  return (
    <Icon
      size={18}
      className={`roadmap-status-icon ${status}`}
      aria-hidden="true"
    />
  );
}
// Progress counts tracked active work only; deferred ideas stay visible without implying an artificial release deadline.
export function RoadmapBoard({
  phases,
  items,
  administrator,
  selectedKey,
}: {
  phases: RoadmapPhase[];
  items: RoadmapItem[];
  administrator: boolean;
  selectedKey?: string;
}) {
  const [filter, setFilter] = useState("all"),
    [search, setSearch] = useState(""),
    [manager, setManager] = useState(false),
    [editing, setEditing] = useState<string | null>(null),
    [newPhase, setNewPhase] = useState(false);
  const router = useRouter(),
    post = usePost(),
    progress = roadmapProgress(items.filter((item) => item.is_public));
  const visible = items.filter(
    (item) =>
      (filter === "all" || item.status === filter) &&
      `${item.title} ${item.summary}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const current = items.find((item) => item.id === editing);
  useEffect(() => {
    if (!selectedKey) return;
    const target = document.getElementById(`roadmap-${selectedKey}`);
    if (target) {
      const phase = target.closest("details");
      if (phase) phase.open = true;
      target.scrollIntoView({ block: "center", behavior: "instant" });
    }
  }, [selectedKey]);
  function toggleAll(expand: boolean) {
    document
      .querySelectorAll<HTMLDetailsElement>("#roadmap-phases>details")
      .forEach((detail) => {
        detail.open = expand;
      });
  }
  return (
    <div className="stack roadmap-board">
      <section className="roadmap-intro">
        <span className="tag">
          <Map size={14} /> THE BUILD LOG
        </span>
        <h2>What’s built. What’s next.</h2>
        <p>
          Follow the platform’s progress, from tournament-day essentials to the
          ideas saved for later.
        </p>
        <div className="roadmap-legend">
          {roadmapStatuses.map((status) => (
            <span key={status}>
              <StatusMark status={status} />
              {statusLabels[status]}
            </span>
          ))}
        </div>
        <div className="roadmap-progress-label">
          <span>
            Active plan · {progress.complete} of {progress.total} items complete
          </span>
          <strong>{progress.percent}%</strong>
        </div>
        <progress
          className="roadmap-progress"
          aria-label="Active roadmap progress"
          value={progress.complete}
          max={progress.total || 1}
        />
        <p className="roadmap-note">
          Local preview badges identify work that is built but awaiting a hosted
          release. Backlog and future ideas sit outside the active plan.
        </p>
      </section>
      <div className="roadmap-toolbar">
        <div className="directory-search">
          <Search size={17} />
          <input
            aria-label="Search roadmap"
            placeholder="Search features…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          aria-label="Filter roadmap status"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">All statuses</option>
          {roadmapStatuses.map((status) => (
            <option key={status} value={status}>
              {statusLabels[status]}
            </option>
          ))}
        </select>
        <button className="button" onClick={() => toggleAll(true)}>
          Expand all
        </button>
        <button className="button" onClick={() => toggleAll(false)}>
          Collapse all
        </button>
        {administrator && (
          <button
            className="button primary"
            onClick={() => {
              setManager(!manager);
              setEditing(null);
            }}
          >
            <Pencil size={15} />
            Manage roadmap
          </button>
        )}
      </div>
      {administrator && manager && (
        <section className="card roadmap-manager" id="roadmap-manager">
          <div className="section-title">
            <h2>
              {newPhase
                ? "Add milestone"
                : current
                  ? "Edit roadmap item"
                  : "Add roadmap item"}
            </h2>
            <button
              className="button"
              onClick={() => {
                setNewPhase(!newPhase);
                setEditing(null);
              }}
            >
              <Plus size={15} />
              {newPhase ? "Add item" : "Add milestone"}
            </button>
          </div>
          {newPhase ? (
            <DataForm
              fields={[
                { name: "title", label: "Milestone title", maxLength: 100 },
                {
                  name: "summary",
                  label: "Milestone summary",
                  type: "textarea",
                  maxLength: 300,
                  required: false,
                },
                {
                  name: "sortOrder",
                  label: "Display order",
                  type: "number",
                  value: 100,
                  min: 0,
                  max: 10000,
                },
                reasonField,
              ]}
              label="Save milestone"
              onSubmit={async (values) => {
                const result = await post("/api/v1/roadmap/phases", {
                  ...values,
                  sortOrder: Number(values.sortOrder),
                });
                setNewPhase(false);
                router.refresh();
                return result;
              }}
            />
          ) : (
            <DataForm
              key={`${current?.id ?? "new"}:${current?.revision ?? 0}`}
              fields={[
                {
                  name: "phaseId",
                  label: "Milestone",
                  value: current?.phase_id ?? phases[0]?.id,
                  options: phases.map((phase) => ({
                    value: phase.id,
                    label: phase.title,
                  })),
                },
                {
                  name: "title",
                  label: "Feature title",
                  value: current?.title ?? "",
                  maxLength: 150,
                },
                {
                  name: "summary",
                  label: "Feature description",
                  type: "textarea",
                  value: current?.summary ?? "",
                  maxLength: 1200,
                },
                {
                  name: "status",
                  label: "Feature status",
                  value: current?.status ?? "planned",
                  options: roadmapStatuses.map((status) => ({
                    value: status,
                    label: statusLabels[status],
                  })),
                },
                {
                  name: "delivery",
                  label: "Availability",
                  value: current?.delivery ?? "planned",
                  options: roadmapDeliveries.map((value) => ({
                    value,
                    label:
                      value === "live"
                        ? "Live release"
                        : value === "local"
                          ? "Local preview"
                          : "Not released",
                  })),
                },
                {
                  name: "priority",
                  label: "Priority",
                  value: current?.priority ?? "medium",
                  options: ["high", "medium", "low"].map((value) => ({
                    value,
                    label: value[0].toUpperCase() + value.slice(1),
                  })),
                },
                {
                  name: "isPublic",
                  label: "Show on public roadmap",
                  type: "checkbox",
                  value: current?.is_public ?? true,
                },
                {
                  name: "sortOrder",
                  label: "Display order",
                  type: "number",
                  value: current?.sort_order ?? 100,
                  min: 0,
                  max: 10000,
                },
                reasonField,
              ]}
              label={current ? "Save roadmap item" : "Add roadmap item"}
              onSubmit={async (values) => {
                const result = await post(
                  `/api/v1/roadmap/items${current ? `/${current.id}` : ""}`,
                  {
                    ...values,
                    sortOrder: Number(values.sortOrder),
                    expectedRevision: current?.revision ?? 0,
                  },
                );
                setEditing(null);
                setManager(false);
                router.refresh();
                return result;
              }}
            />
          )}
        </section>
      )}
      <div className="stack" id="roadmap-phases">
        {phases.map((phase) => {
          const phaseItems = visible.filter(
            (item) => item.phase_id === phase.id,
          );
          if (!phaseItems.length) return null;
          const phaseProgress = roadmapProgress(phaseItems),
            allComplete = phaseItems.every(
              (item) => item.status === "complete",
            ),
            backlog = phaseItems.every((item) => item.status === "backlog"),
            future = phaseItems.every((item) => item.status === "future"),
            phaseStatus = roadmapPhaseStatus(phaseItems);
          return (
            <details
              className="roadmap-phase card"
              key={phase.id}
              data-phase={phase.phase_key}
              {...(!allComplete ||
              phaseItems.some((item) => item.item_key === selectedKey)
                ? { open: true }
                : {})}
            >
              <summary>
                <span className="roadmap-phase-title">
                  <StatusMark
                    status={
                      allComplete
                        ? "complete"
                        : backlog
                          ? "backlog"
                          : future
                            ? "future"
                            : phaseStatus
                    }
                  />
                  <span>
                    <strong>{phase.title}</strong>
                    <small>{phase.summary}</small>
                  </span>
                </span>
                <span className="roadmap-phase-meta">
                  {phaseProgress.total > 0 && (
                    <small>
                      {phaseProgress.complete}/{phaseProgress.total} done
                    </small>
                  )}
                  <span
                    className={`roadmap-badge ${allComplete ? "complete" : backlog ? "backlog" : future ? "future" : phaseStatus}`}
                  >
                    {allComplete
                      ? "Complete"
                      : backlog
                        ? "Backlog"
                        : future
                          ? "Future"
                          : statusLabels[phaseStatus]}
                  </span>
                  <ChevronDown size={16} />
                </span>
              </summary>
              <div className="roadmap-item-grid">
                {phaseItems.map((item) => (
                  <article
                    id={`roadmap-${item.item_key}`}
                    key={item.id}
                    className={`roadmap-item ${item.status}${selectedKey === item.item_key ? " selected" : ""}`}
                  >
                    <StatusMark status={item.status} />
                    <div>
                      <div className="roadmap-item-title">
                        <h3>{item.title}</h3>
                        <span className={`roadmap-badge ${item.status}`}>
                          {statusLabels[item.status]}
                        </span>
                      </div>
                      <p>{item.summary}</p>
                      <div className="roadmap-item-footer">
                        {item.delivery !== "planned" && (
                          <span className={`delivery-badge ${item.delivery}`}>
                            {item.delivery === "live" ? (
                              <Globe size={12} />
                            ) : (
                              <Monitor size={12} />
                            )}{" "}
                            {item.delivery === "live"
                              ? "Live release"
                              : "Local preview"}
                          </span>
                        )}
                        {item.priority === "high" &&
                          item.status !== "complete" && (
                            <span className="priority-badge">
                              High priority
                            </span>
                          )}
                        {!item.is_public && (
                          <span className="tag">Private</span>
                        )}
                        <Link
                          href={`/roadmap?feature=${item.item_key}`}
                          aria-label={`Link to ${item.title}`}
                          className="roadmap-permalink"
                        >
                          #
                        </Link>
                        {administrator && (
                          <button
                            className="button quiet roadmap-edit"
                            onClick={() => {
                              setEditing(item.id);
                              setManager(true);
                              setNewPhase(false);
                              setTimeout(
                                () =>
                                  document
                                    .getElementById("roadmap-manager")
                                    ?.scrollIntoView({ block: "center" }),
                                0,
                              );
                            }}
                          >
                            Edit
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </details>
          );
        })}
      </div>
      {!visible.length && (
        <section className="card directory-empty">
          <h2>No matching roadmap items</h2>
          <p>Try another search or status.</p>
        </section>
      )}
      <section className="card roadmap-outro">
        <h2>Built around tournament day.</h2>
        <p>
          The roadmap keeps completed work, the active plan and future ideas in
          one place.
        </p>
        <Link href="/tournaments" className="button primary">
          Open tournaments
        </Link>
      </section>
    </div>
  );
}
