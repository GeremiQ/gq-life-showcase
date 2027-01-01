export type ResourceLink = { label: string; url: string };
export type ResourceInfo = { description?: string; links?: ResourceLink[] };
export type Day = string;
export type ReminderOffset = 0 | 5 | 10 | 15 | 30 | 60;
export type Rule = {
  frequency: "structure" | "day" | "week" | "month";
  interval: number;
  start: Day;
  end?: Day;
  weekdays: number[];
  monthDay: number;
  monthWeekday?: { weekday: number; ordinal: 1 | 2 | 3 | 4 | "last" };
};
export type BlockOverride = {
  mode: "manual" | "automatic";
  durationMinutes?: number;
  endTime?: string;
  nextDay?: boolean;
  wholeSchedule?: boolean;
};
export type ActivityInfo = {
  blockOverride?: BlockOverride | null;
  endDate?: Day | "";
};
export type Task = ResourceInfo &
  ActivityInfo & {
    id: string;
    logicalId: string;
    blockId: string;
    name: string;
    description: string;
    time: string;
    reminder?: ReminderOffset | null;
    rule: Rule;
  };
export type Block = ResourceInfo & {
  id: string;
  logicalId: string;
  structureId: string;
  name: string;
  start: string;
  end: string;
  nextDay: boolean;
  taskIds: string[];
};
export type Structure = ResourceInfo & {
  id: string;
  name: string;
  blockIds: string[];
  archived?: boolean;
};
export type FrozenBlock = Omit<Block, "taskIds"> & { tasks: Task[] };
export type Version = ResourceInfo & {
  id: string;
  structureId: string;
  name: string;
  blocks: FrozenBlock[];
  createdAt: string;
};
export type Activation = {
  id: string;
  from: Day;
  assignments: Record<string, string>;
  createdAt: string;
};
export type StructureSchedule = {
  id: string;
  scheduleId: string;
  structureId: string;
  versionId: string;
  from: Day;
  until?: Day;
  pattern: Rule;
  priority: number;
  createdAt: string;
  legacy?: boolean;
};
export type ScheduleConfig = { id: "main"; rules: StructureSchedule[] };
export type IndependentTask = ResourceInfo &
  ActivityInfo & {
    id: string;
    logicalId: string;
    name: string;
    description: string;
    time: string;
    reminder?: ReminderOffset | null;
    rule: Rule;
    blockLogicalId: string;
    position: number;
  };
export type Settings = {
  timezone: string;
  startedOn: Day;
  zoneChanges: { from: Day; timezone: string }[];
};
export type Item = ResourceInfo &
  ActivityInfo & {
    id: string;
    type: "task" | "event";
    name: string;
    description: string;
    date: Day;
    time: string;
    reminder?: ReminderOffset | null;
    endTime: string;
    blockLogicalId: string;
    position: number;
  };
export type SeriesChange = {
  id: string;
  logicalId: string;
  from: Day;
  createdAt: string;
  reversedFrom?: Day;
  patch: Partial<
    Pick<
      Task,
      | "name"
      | "description"
      | "time"
      | "rule"
      | "reminder"
      | "links"
      | "blockOverride"
      | "endDate"
    >
  > & { blockLogicalId?: string };
  deleted: boolean;
};
export type OccurrenceRevision = {
  from: Day;
  patch: Partial<
    Pick<
      Task,
      | "name"
      | "description"
      | "time"
      | "reminder"
      | "links"
      | "blockOverride"
      | "endDate"
    >
  > & { blockLogicalId?: string; endTime?: string };
  deleted: boolean;
};
export type OccurrenceEdit = OccurrenceRevision & {
  id: string;
  history?: OccurrenceRevision[];
};
export type CompletionEvent = {
  id: string;
  at: string;
  day: Day;
  done: boolean;
  timezone: string;
};
export type Completion = {
  id: string;
  events: Record<string, CompletionEvent>;
};
export type DayOverride = {
  id: Day;
  blockPatches: Record<string, Partial<Omit<FrozenBlock, "tasks">>>;
  addedBlocks: FrozenBlock[];
  hiddenBlocks: string[];
  blockOrder: string[];
  taskOrders: Record<string, string[]>;
  taskPatches?: Record<
    string,
    {
      blockLogicalId?: string;
      time?: string;
      endTime?: string;
      reminder?: ReminderOffset | null;
    }
  >;
};
export type RoutineOrder = {
  id: string;
  structureId: string;
  blockLogicalId: string;
  from: Day;
  createdAt: string;
  logicalIds: string[];
};
export type Snapshot = ResourceInfo & {
  id: Day;
  name: string;
  versionId: string;
  blocks: FrozenBlock[];
  timezone: string;
};
export type Data =
  | Settings
  | Task
  | Block
  | Structure
  | Version
  | Activation
  | Item
  | SeriesChange
  | OccurrenceEdit
  | Completion
  | DayOverride
  | Snapshot
  | ScheduleConfig
  | IndependentTask
  | RoutineOrder;
export type Kind =
  | "settings"
  | "task"
  | "block"
  | "structure"
  | "version"
  | "activation"
  | "item"
  | "series"
  | "occurrence"
  | "completion"
  | "override"
  | "snapshot"
  | "schedule"
  | "recurringTask"
  | "routineOrder";
export type Entity = {
  key: string;
  kind: Kind;
  value: Data | null;
  revision: number;
};
export type Store = Record<string, Entity>;
export type Occurrence = ResourceInfo &
  ActivityInfo & {
    id: string;
    logicalId: string;
    sourceTaskId?: string;
    rule?: Rule;
    independent?: boolean;
    type: "task" | "event";
    name: string;
    description: string;
    time: string;
    reminder?: ReminderOffset | null;
    endTime?: string;
    date: Day;
    blockLogicalId: string;
    position: number;
    recurring: boolean;
    done: boolean;
    completedAt?: string;
    completedDay?: Day;
    carried: boolean;
  };
export type DisplayBlock = FrozenBlock & {
  occurrences: Occurrence[];
  done: boolean;
};
export type DayView = {
  date: Day;
  name: string;
  versionId: string;
  timezone: string;
  blocks: DisplayBlock[];
  unassigned: Occurrence[];
  carryovers: Occurrence[];
  completed: number;
  total: number;
  projected: boolean;
};
export const values = <T extends Data>(store: Store, kind: Kind): T[] =>
  Object.values(store)
    .filter((e) => e.kind === kind && e.value !== null)
    .map((e) => e.value as T);
export const read = <T extends Data>(
  store: Store,
  key: string,
): T | undefined => store[key]?.value as T | undefined;
export const uuid = () => crypto.randomUUID();
export const entityKey = (kind: Kind, id: string) =>
  kind === "settings" ? "settings" : `${kind}:${id}`;
