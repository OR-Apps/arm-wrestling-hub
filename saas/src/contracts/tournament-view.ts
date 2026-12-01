import type { BracketGraph } from "../domain/bracket";
import type { ScheduleBlock } from "./event-setup";

// Public and staff screens share typed display data; private eligibility/contact records never enter this projection.
export type Tournament = {
  id: string;
  organization_id?: string;
  name: string;
  description: string;
  venue: string;
  starts_at: string;
  ends_at: string | null;
  time_zone: string;
  registration_closes_at: string | null;
  visibility?: string;
  status: string;
  published_at?: string | null;
  table_count: number;
  auto_assign?: boolean;
  waiver_text: string;
  waiver_version: number;
  revision: number;
  rules_text?: string;
  agenda?: ScheduleBlock[];
  promoter?: string;
  viewer_is_staff?: boolean;
  viewer_has_registration?: boolean;
  viewer_entry_count?: number;
};
export type TrashedTournament = {
  id: string;
  name: string;
  promoter: string;
  status: string;
  revision: number;
  deleted_at: string;
  visibility: string;
  published_at: string | null;
  entry_count: number;
  bracket_count: number;
};
export type Division = {
  id: string;
  division_name?: string;
  name: string;
  arm: "Right" | "Left";
  category: "Men" | "Women" | "Masters" | "Kids" | "Open" | "Custom";
  skill: "Amateur" | "Pro" | "Open";
  min_age: number | null;
  max_age: number | null;
  min_weight: string | number | null;
  max_weight: string | number | null;
  weight_unit: "lb" | "kg";
  capacity: number | null;
  active?: boolean;
  registered?: number;
};
export type Participant = {
  id: string;
  display_name: string;
  account_linked?: boolean | null;
};
export type Entry = {
  id: string;
  participant_id: string;
  division_id: string;
  status: "registered" | "waitlisted" | "cancelled";
  checked_in: boolean;
  weighed_in: boolean;
};
export type Bracket = {
  id: string;
  division_id: string;
  version: number;
  status: string;
  graph: BracketGraph;
  draw: (string | null)[];
  finalized: boolean;
  ruleset_snapshot?: Division;
};
export type TableCall = {
  id: string;
  bracket_id: string;
  node_key: string;
  table_number: number | null;
  state: string;
  p1: string;
  p2: string;
};
export type EventUpdate = {
  id: string;
  action: string;
  payload: {
    winnerId?: string;
    nodeKey?: string;
    bracketId?: string;
    invalidated?: string[];
  };
  revision: number;
  created_at: string;
};
export type EventSnapshot = {
  competitionStarted?: boolean;
  publicRoster?: {
    participant_id: string;
    division_id: string;
    status: "registered";
  }[];
  tournament: Tournament;
  divisions: Division[];
  participants: Participant[];
  entries: Entry[];
  brackets: Bracket[];
  tables: TableCall[];
  queueHolds?: Pick<TableCall, "bracket_id" | "node_key">[];
  staff: {
    user_id: string;
    display_name?: string;
    role: string;
    table_number: number | null;
    status: string;
  }[];
  events: EventUpdate[];
  permissions: string[];
  ownParticipantId?: string;
  ownedRegistrationOnly?: boolean;
  legacy?: {
    divisions: unknown[];
    players: unknown[];
    results: unknown[];
    placements: unknown[];
  } | null;
};
