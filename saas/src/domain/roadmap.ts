// Delivery and implementation are separate: completed local work must never imply a published release.
export const roadmapStatuses = [
  "complete",
  "in_progress",
  "planned",
  "backlog",
  "future",
] as const;
export const roadmapDeliveries = ["live", "local", "planned"] as const;
export type RoadmapStatus = (typeof roadmapStatuses)[number];
export type RoadmapPhase = {
  id: string;
  phase_key: string;
  title: string;
  summary: string;
  sort_order: number;
};
export type RoadmapItem = {
  id: string;
  item_key: string;
  phase_id: string;
  title: string;
  summary: string;
  status: RoadmapStatus;
  delivery: (typeof roadmapDeliveries)[number];
  priority: "high" | "medium" | "low";
  is_public: boolean;
  sort_order: number;
  revision: number;
  updated_at: string;
};
export const statusLabels: Record<RoadmapStatus, string> = {
  complete: "Complete",
  in_progress: "In progress",
  planned: "Planned",
  backlog: "Backlog",
  future: "Future",
};
export function roadmapProgress(items: Pick<RoadmapItem, "status">[]) {
  const active = items.filter(
    (item) => item.status !== "backlog" && item.status !== "future",
  );
  const complete = active.filter((item) => item.status === "complete").length;
  return {
    complete,
    total: active.length,
    percent: active.length ? Math.round((complete / active.length) * 100) : 0,
  };
}

// The milestone badge describes remaining work, so a planned phase is never mislabeled as in progress.
export function roadmapPhaseStatus(
  items: Pick<RoadmapItem, "status">[],
): RoadmapStatus {
  return (
    (["in_progress", "planned", "backlog", "future"] as const).find((status) =>
      items.some((item) => item.status === status),
    ) ?? "complete"
  );
}
