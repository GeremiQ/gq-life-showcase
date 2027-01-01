import {
  addDays,
  planningToday,
  ruleMatches,
  weekday,
  zoneFor,
} from "./dates.ts";
import {
  read,
  values,
  type Activation,
  type Completion,
  type Day,
  type DayOverride,
  type DayView,
  type DisplayBlock,
  type FrozenBlock,
  type Item,
  type Occurrence,
  type OccurrenceEdit,
  type SeriesChange,
  type Settings,
  type Snapshot,
  type Store,
  type Task,
  type Version,
} from "./types.ts";
import { winningSchedule } from "./schedules.ts";

import { effectiveOrders, orderedSlots } from "./order.ts";
import type { IndependentTask, ScheduleConfig } from "./types.ts";
type EngineIndex = {
  orders: import("./types.ts").RoutineOrder[];
  activations: Activation[];
  series: Map<string, SeriesChange[]>;
};
function indexStore(store: Store): EngineIndex {
  const series = new Map<string, SeriesChange[]>();
  for (const c of values<SeriesChange>(store, "series")) {
    if (!series.has(c.logicalId)) series.set(c.logicalId, []);
    series.get(c.logicalId)!.push(c);
  }
  for (const list of series.values())
    list.sort(
      (a, b) =>
        a.from.localeCompare(b.from) || a.createdAt.localeCompare(b.createdAt),
    );
  return {
    orders: values<import("./types.ts").RoutineOrder>(store, "routineOrder"),
    activations: values<Activation>(store, "activation").sort(
      (a, b) =>
        a.from.localeCompare(b.from) ||
        a.createdAt.localeCompare(b.createdAt) ||
        a.id.localeCompare(b.id),
    ),
    series,
  };
}
export function activeVersion(
  store: Store,
  day: Day,
  index?: EngineIndex,
): Version | undefined {
  const config = read<ScheduleConfig>(store, "schedule:main");
  if (config) {
    const rule = winningSchedule(config, day);
    return rule ? read<Version>(store, `version:${rule.versionId}`) : undefined;
  }
  const list = (index || indexStore(store)).activations;
  let low = 0,
    high = list.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (list[mid].from <= day) low = mid + 1;
    else high = mid;
  }
  const a = list[low - 1];
  return a
    ? read<Version>(store, `version:${a.assignments[String(weekday(day))]}`)
    : undefined;
}
export function normalVersions(store: Store) {
  const index = indexStore(store);
  return (day: Day) => activeVersion(store, day, index);
}
function applySeries(
  store: Store,
  task: Task,
  day: Day,
  index: EngineIndex,
  version?: Version,
  versionFrom = "",
): Task | null {
  let t = structuredClone(task);
  for (const c of (index.series.get(task.logicalId) || []).filter(
    (c) => c.from <= day && (!c.reversedFrom || day < c.reversedFrom),
  )) {
    if (
      c.id.startsWith("move:") &&
      version &&
      c.createdAt < version.createdAt &&
      c.from <= versionFrom
    )
      continue;
    if (c.deleted) return null;
    t = { ...t, ...c.patch };
  }
  return t;
}
export function resolvedVersion(
  store: Store,
  version: Version,
  day: Day,
  index = indexStore(store),
  versionFrom = "",
): Version {
  const blocks = structuredClone(version.blocks).map((b) => ({
      ...b,
      tasks: [] as Task[],
    })),
    targets = new Map(blocks.map((b) => [b.logicalId, b]));
  for (const b of version.blocks)
    for (const original of b.tasks) {
      const t = applySeries(store, original, day, index, version, versionFrom);
      if (!t) continue;
      const placement = (t as Task & { blockLogicalId?: string })
          .blockLogicalId,
        target =
          targets.get(placement || b.logicalId) || targets.get(b.logicalId);
      if (target) {
        const routed = { ...t, blockId: target.id } as Task & {
          blockLogicalId?: string;
        };
        if (!placement || targets.has(placement)) delete routed.blockLogicalId;
        target.tasks.push(routed);
      }
    }
  for (const b of blocks)
    for (const order of effectiveOrders(
      store,
      day,
      b.logicalId,
      version.structureId,
      version,
      versionFrom,
      index.orders,
    ))
      b.tasks = orderedSlots(b.tasks, order.logicalIds, (t) => t.logicalId);
  return { ...version, blocks };
}
export function baseDay(
  store: Store,
  day: Day,
  index = indexStore(store),
): Snapshot {
  const version = activeVersion(store, day, index),
    settings = read<Settings>(store, "settings")!;
  const saved = read<Snapshot>(store, `snapshot:${day}`);
  const base = saved || {
    id: day,
    name: version?.name || "No structure scheduled",
    versionId: version?.id || "",
    description: version?.description,
    links: version?.links,
    blocks: version?.blocks || [],
    timezone: zoneFor(settings, day),
  };
  const definition =
      read<Version>(store, "version:" + base.versionId) || version,
    from = read<ScheduleConfig>(store, "schedule:main")
      ? winningSchedule(read<ScheduleConfig>(store, "schedule:main")!, day)
          ?.from || ""
      : "";
  const blocks: FrozenBlock[] = resolvedVersion(
    store,
    {
      id: base.versionId,
      structureId: definition?.structureId || "",
      name: base.name,
      createdAt: definition?.createdAt || "",
      blocks: base.blocks,
    },
    day,
    index,
    from,
  ).blocks;
  const o = read<DayOverride>(store, `override:${day}`);
  if (!o) return { ...base, blocks };
  const all = [...blocks, ...structuredClone(o.addedBlocks)]
    .filter((b) => !o.hiddenBlocks.includes(b.logicalId))
    .map((b) => ({ ...b, ...o.blockPatches[b.logicalId] }));
  if (o.blockOrder.length)
    all.sort(
      (a, b) =>
        orderIndex(o.blockOrder, a.logicalId) -
        orderIndex(o.blockOrder, b.logicalId),
    );
  return { ...base, blocks: all };
}
function orderIndex(order: string[], id: string) {
  const i = order.indexOf(id);
  return i < 0 ? 100000 : i;
}
export function completionState(store: Store, id: string, day: Day) {
  const events = Object.values(
    read<Completion>(store, `completion:${id}`)?.events || {},
  ).sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      a.at.localeCompare(b.at) ||
      a.id.localeCompare(b.id),
  );
  const asOf = events.filter((e) => e.day <= day).at(-1),
    eventual = events.at(-1);
  return {
    done: !!asOf?.done,
    completedAt: eventual?.done ? eventual.at : undefined,
    completedDay: eventual?.done ? eventual.day : undefined,
  };
}
function recurringOn(store: Store, day: Day, base: Snapshot): Occurrence[] {
  return base.blocks.flatMap((block) =>
    block.tasks.flatMap((task, position) =>
      ruleMatches(task.rule, day)
        ? [
            {
              id: `r:${task.logicalId}:${day}`,
              logicalId: task.logicalId,
              sourceTaskId: task.id,
              type: "task" as const,
              name: task.name,
              description: task.description,
              links: task.links,
              blockOverride: task.blockOverride,
              rule: task.rule,
              time: task.time,
              reminder: task.reminder,
              date: day,
              blockLogicalId:
                (task as Task & { blockLogicalId?: string }).blockLogicalId ??
                block.logicalId,
              position,
              recurring: true,
              carried: false,
              ...completionState(store, `r:${task.logicalId}:${day}`, day),
            },
          ]
        : [],
    ),
  );
}
function independentOn(
  store: Store,
  day: Day,
  index: EngineIndex,
  series: IndependentTask[],
): Occurrence[] {
  return series.flatMap((original) => {
    const task = applySeries(
      store,
      { ...original, blockId: original.blockLogicalId },
      day,
      index,
    );
    if (!task || !ruleMatches(task.rule, day)) return [];
    const id = `r:${task.logicalId}:${day}`;
    return [
      {
        id,
        logicalId: task.logicalId,
        sourceTaskId: task.id,
        independent: true,
        type: "task" as const,
        name: task.name,
        description: task.description,
        links: task.links,
        blockOverride: task.blockOverride,
        rule: task.rule,
        time: task.time,
        reminder: task.reminder,
        date: day,
        blockLogicalId:
          (task as Task & { blockLogicalId?: string }).blockLogicalId ??
          original.blockLogicalId,
        position: original.position,
        recurring: true,
        carried: false,
        ...completionState(store, id, day),
      },
    ];
  });
}
function editOccurrence(
  store: Store,
  o: Occurrence,
  day: Day,
): Occurrence | null {
  const record = read<OccurrenceEdit>(store, `occurrence:${o.id}`);
  const e = record
    ? [...(record.history || []), record]
        .filter((x) => x.from <= day)
        .sort((a, b) => a.from.localeCompare(b.from))
        .at(-1)
    : undefined;
  if (e) {
    if (e.deleted) return null;
    return { ...o, ...e.patch };
  }
  return o;
}
// History generation depends on the schedule, not completion mutations. Cache only
// original candidates; checkmark state and occurrence edits are evaluated anew.
export type DayBuildCache = { key?: string; candidates?: Occurrence[] };
export function buildDay(
  store: Store,
  day: Day,
  now = new Date(),
  history?: DayBuildCache,
): DayView {
  const settings = read<Settings>(store, "settings")!,
    today = planningToday(settings, now),
    cache = new Map<Day, Snapshot>(),
    index = indexStore(store);
  const independent = values<IndependentTask>(store, "recurringTask");
  const getBase = (d: Day) => {
    if (!cache.has(d)) cache.set(d, baseDay(store, d, index));
    return cache.get(d)!;
  };
  const base = getBase(day),
    occurrences = new Map<string, Occurrence>();
  const allOn = (d: Day) => {
    return [
      ...recurringOn(store, d, getBase(d)),
      ...independentOn(store, d, index, independent),
    ];
  };
  for (const o of allOn(day)) {
    const e = editOccurrence(store, o, day);
    if (e) occurrences.set(o.id, e);
  }
  // Reuse the historical schedule when only a checkmark changed. Include full
  // non-completion values, not revision alone, because optimistic edits share revisions.
  const historyKey = history
    ? JSON.stringify([
        day,
        today,
        Object.values(store).filter((e) => e.kind !== "completion"),
      ])
    : "";
  let candidates =
    history?.key === historyKey ? history?.candidates : undefined;
  if (!candidates) {
    candidates = [];
    // Derive due dates from immutable versions; never truncate carryovers.
    let original =
      settings.startedOn < day && settings.startedOn < today
        ? allOn(settings.startedOn)
        : [];
    for (
      let due = settings.startedOn;
      due < day && due < today;
      due = addDays(due, 1)
    ) {
      const previous = original;
      original = allOn(addDays(due, 1));
      if (!previous.length) continue;
      const next = new Set(original.map((o) => o.logicalId));
      for (const o of previous) if (!next.has(o.logicalId)) candidates.push(o);
    }
    if (history) {
      history.key = historyKey;
      history.candidates = candidates;
    }
  }
  for (const o of candidates) {
    const status = completionState(store, o.id, day);
    if (status.done && status.completedDay !== day) continue;
    const e = editOccurrence(store, { ...o, ...status, carried: true }, day);
    if (e) occurrences.set(o.id, e);
  }
  for (const item of values<Item>(store, "item")) {
    if (
      item.date > day ||
      (item.type === "event" && day > (item.endDate || item.date))
    )
      continue;
    if (item.type === "task" && item.date < day && item.date >= today) continue;
    const status = completionState(store, `o:${item.id}`, day);
    if (item.date < day && status.done && status.completedDay !== day) continue;
    const o = editOccurrence(
      store,
      {
        id: `o:${item.id}`,
        logicalId: item.id,
        type: item.type,
        name: item.name,
        description: item.description,
        links: item.links,
        blockOverride: item.blockOverride,
        endDate: item.endDate,
        time: item.time,
        reminder: item.reminder,
        endTime: item.endTime,
        date: item.date,
        blockLogicalId: item.blockLogicalId,
        position: item.position,
        recurring: false,
        carried: item.type === "task" && item.date < day,
        ...status,
      },
      day,
    );
    if (o) occurrences.set(o.id, o);
  }
  const override = read<DayOverride>(store, `override:${day}`),
    pool = [...occurrences.values()].map((o) => ({
      ...o,
      ...override?.taskPatches?.[o.id],
    }));
  const currentDefinition = activeVersion(store, day, index),
    versionFrom = read<ScheduleConfig>(store, "schedule:main")
      ? winningSchedule(read<ScheduleConfig>(store, "schedule:main")!, day)
          ?.from || ""
      : "";
  const blocks: DisplayBlock[] = base.blocks.map((block) => {
    const items = pool.filter((o) => o.blockLogicalId === block.logicalId),
      order = override?.taskOrders[block.logicalId];
    items.sort((a, b) =>
      order
        ? orderIndex(order, a.id) - orderIndex(order, b.id) ||
          a.date.localeCompare(b.date)
        : a.position - b.position ||
          a.date.localeCompare(b.date) ||
          a.id.localeCompare(b.id),
    );
    if (!order) {
      let due = items.filter((o) => o.recurring && o.date === day);
      for (const r of effectiveOrders(
        store,
        day,
        block.logicalId,
        currentDefinition?.structureId || "",
        currentDefinition,
        versionFrom,
        index.orders,
      ))
        due = orderedSlots(due, r.logicalIds, (o) => o.logicalId);
      let next = 0;
      for (let i = 0; i < items.length; i++)
        if (items[i].recurring && items[i].date === day) items[i] = due[next++];
    }
    const tasks = items.filter((o) => o.type === "task");
    return {
      ...block,
      occurrences: items,
      done: tasks.length
        ? tasks.every((t) => t.done)
        : completionState(store, `b:${block.logicalId}:${day}`, day).done,
    };
  });
  const ids = new Set(blocks.map((b) => b.logicalId)),
    orphaned = pool.filter((o) => !ids.has(o.blockLogicalId));
  const unassigned = orphaned
    .filter((o) => !o.carried)
    .sort(
      (a, b) =>
        (a.time || "99:99").localeCompare(b.time || "99:99") ||
        a.position - b.position,
    );
  const carryovers = orphaned
    .filter((o) => o.carried)
    .sort((a, b) => a.date.localeCompare(b.date) || a.position - b.position);
  let completed = 0,
    total = 0;
  for (const b of blocks) {
    const tasks = b.occurrences.filter((o) => o.type === "task");
    total += tasks.length || 1;
    completed += tasks.length
      ? tasks.filter((o) => o.done).length
      : Number(b.done);
  }
  for (const o of [...unassigned, ...carryovers])
    if (o.type === "task") {
      total++;
      if (o.done) completed++;
    }
  return {
    date: day,
    name: base.name,
    versionId: base.versionId,
    timezone: base.timezone,
    blocks,
    unassigned,
    carryovers,
    completed,
    total,
    projected: day > today,
  };
}
export function freezeStructure(
  store: Store,
  id: string,
  versionId: string,
  at: string,
): Version {
  const structure = read<import("./types.ts").Structure>(
    store,
    `structure:${id}`,
  )!;
  return {
    id: versionId,
    structureId: id,
    name: structure.name,
    description: structure.description,
    links: structure.links,
    createdAt: at,
    blocks: structure.blockIds
      .map((bid) => read<import("./types.ts").Block>(store, `block:${bid}`))
      .filter((b): b is import("./types.ts").Block => !!b)
      .map((b) => ({
        ...b,
        tasks: b.taskIds
          .map((tid) => read<Task>(store, `task:${tid}`))
          .filter((t): t is Task => !!t),
      })),
  };
}
