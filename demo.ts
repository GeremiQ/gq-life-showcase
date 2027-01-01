import { addDays, weekday } from "./planner/dates.ts";
import { buildDay } from "./planner/engine.ts";
import {
  read,
  entityKey,
  type Store,
  type Rule,
  type Kind,
  type Data,
  type Version,
  type Completion,
  type DayOverride,
  type ScheduleConfig,
  type Item,
  type IndependentTask,
} from "./planner/types.ts";

// Freeze the demo clock so the same scenario works on any date.
export const first = "2030-04-08",
  today = addDays(first, 2);
export const days = Array.from({ length: 7 }, (_, i) => addDays(first, i));
export const plan = (s: Store, day: string) => {
  const view = buildDay(s, day, new Date(today + "T10:30:00Z"));
  // Unlike the full planner, this view counts tasks only. An emptied block
  // is free time, not an extra checkbox.
  view.total -= view.blocks.filter((b) => !b.occurrences.length).length;
  return view;
};
function save(s: Store, kind: Kind, id: string, value: Data) {
  const key = entityKey(kind, id);
  s[key] = { kind, key, value, revision: (s[key]?.revision ?? 0) + 1 };
}
function daily(start = first): Rule {
  return { frequency: "day", interval: 1, start, weekdays: [], monthDay: 1 };
}
export function sample() {
  const s: Store = {};
  save(s, "settings", "", {
    timezone: "UTC",
    zoneChanges: [],
    startedOn: first,
  });
  const studio: Version = {
    id: "studio",
    structureId: "studio",
    name: "Studio day",
    createdAt: first,
    blocks: [],
  };
  const rows: [string, string, string, string, string[]][] = [
    [
      "opening",
      "Open the studio",
      "08:00",
      "09:00",
      ["Check the kiln temperature", "Prepare clay for throwing"],
    ],
    [
      "wheel",
      "Wheel session",
      "09:00",
      "12:00",
      [
        "Throw a set of nesting bowls",
        "Trim yesterday’s cups",
        "Stamp the maker’s mark",
      ],
    ],
    [
      "glaze",
      "Glaze workshop",
      "13:30",
      "15:30",
      ["Mix a test batch of celadon", "Label the glaze samples"],
    ],
    [
      "close",
      "Close the studio",
      "16:00",
      "17:00",
      ["Clean the workbenches", "Log the day’s pieces"],
    ],
  ];
  for (const [id, name, start, end, tasks] of rows) {
    studio.blocks.push({
      id,
      logicalId: id,
      name,
      start,
      end,
      structureId: "studio",
      nextDay: false,
      tasks: tasks.map((name, i) => {
        const logicalId = id + i;
        return {
          id: logicalId,
          logicalId,
          blockId: id,
          name,
          time: "",
          description: "",
          rule: { ...daily(), frequency: "structure" },
        };
      }),
    });
  }
  const market: Version = {
    ...studio,
    id: "market",
    structureId: "market",
    name: "Market day",
    blocks: studio.blocks.map((b, i) => ({
      ...b,
      structureId: "market",
      name: [
        "Set up the stall",
        "Market morning",
        "Market afternoon",
        "Pack down",
      ][i],
      tasks: b.tasks.map((t, j) => ({
        ...t,
        logicalId: "market-" + t.id,
        id: "market-" + t.id,
        name: [
          ["Lay out the collection", "Set out the price cards"],
          ["Open the stall", "Restock the display", "Wrap display samples"],
          ["Run the pottery demo", "Count remaining pieces"],
          ["Pack unsold pottery", "Sweep the stall"],
        ][i][j],
      })),
    })),
  };
  for (const version of [studio, market])
    save(s, "version", version.id, version);
  const rules: ScheduleConfig["rules"] = [studio, market].map(
    ({ id }, priority) => ({
      id,
      scheduleId: id,
      structureId: id,
      versionId: id,
      from: first,
      pattern: priority
        ? { ...daily(), frequency: "week", weekdays: [6, 0] }
        : daily(),
      priority,
      createdAt: first,
    }),
  );
  save(s, "schedule", "main", { id: "main", rules });
  save(s, "item", "delivery", {
    id: "delivery",
    type: "task",
    name: "Unpack the porcelain delivery",
    date: addDays(first, 1),
    time: "",
    description: "",
    endTime: "",
    position: 10,
    blockLogicalId: "wheel",
  });
  for (const id of ["opening0", "opening1", "wheel0"])
    toggle(s, today, "r:" + id + ":" + today);
  return s;
}

export function toggle(s: Store, date: string, id: string) {
  const row = plan(s, date)
    .blocks.flatMap((b) => b.occurrences)
    .find((t) => t.id === id);
  if (!row || date !== today)
    throw Error("This task is not available for completion.");
  const ledger = read<Completion>(s, "completion:" + id) ?? { id, events: {} };
  const seq = Object.keys(ledger.events).length;
  const event = {
    id: String(seq),
    at: new Date(Date.parse(date + "T10:00:00Z") + seq).toISOString(),
    day: date,
    timezone: "UTC",
    done: !row.done,
  };
  save(s, "completion", id, {
    id,
    events: { ...ledger.events, [event.id]: event },
  });
}

export function move(s: Store, date: string, id: string, destination: string) {
  const view = plan(s, date);
  if (
    !view.blocks.some((b) => b.logicalId === destination) ||
    !view.blocks.some((b) => b.occurrences.some((o) => o.id === id))
  )
    throw Error("Unknown destination or task.");
  const record: DayOverride = read<DayOverride>(s, "override:" + date) ?? {
    id: date,
    blockPatches: {},
    addedBlocks: [],
    hiddenBlocks: [],
    blockOrder: [],
    taskOrders: {},
  };
  save(s, "override", date, {
    ...record,
    taskPatches: {
      ...record.taskPatches,
      [id]: { blockLogicalId: destination },
    },
  });
}

export function add(
  s: Store,
  date: string,
  name: string,
  blockLogicalId: string,
  repeat: string,
) {
  name = name.trim();
  if (
    !name ||
    name.length > 80 ||
    !plan(s, date).blocks.some((b) => b.logicalId === blockLogicalId)
  )
    throw Error("Enter a task and choose an existing block.");
  const id = "added-" + Object.keys(s).length;
  const base = {
    id,
    name,
    description: "",
    time: "",
    position: 100 + Object.keys(s).length,
    blockLogicalId,
  };
  if (repeat === "once") {
    const item: Item = { ...base, type: "task", date, endTime: "" };
    save(s, "item", id, item);
  } else {
    const rule = daily(date);
    if (repeat === "weekly") {
      rule.frequency = "week";
      rule.weekdays = [weekday(date)];
    }
    const task: IndependentTask = { ...base, logicalId: id, rule };
    save(s, "recurringTask", id, task);
  }
}
