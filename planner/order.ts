import {
  read,
  values,
  type RoutineOrder,
  type Store,
  type Version,
} from "./types.ts";

// Replace only the occupied slots. New tasks and unrelated structures keep their
// established positions when an older ordering record does not mention them.
export function orderedSlots<T>(
  items: T[],
  ids: string[],
  key: (item: T) => string,
): T[] {
  const byId = new Map(items.map((item) => [key(item), item])),
    seen = new Set<string>();
  const ordered = ids.flatMap((id) => {
    const item = byId.get(id);
    if (item === undefined || seen.has(id)) return [];
    seen.add(id);
    return [item];
  });
  let i = 0;
  return items.map((item) => (seen.has(key(item)) ? ordered[i++] : item));
}
export function effectiveOrders(
  store: Store,
  day: string,
  blockLogicalId: string,
  structureId: string,
  version?: Version,
  versionFrom = "",
  orders = values<RoutineOrder>(store, "routineOrder"),
) {
  return orders
    .filter(
      (r) =>
        r.from <= day &&
        r.blockLogicalId === blockLogicalId &&
        (!r.structureId || r.structureId === structureId) &&
        (!r.structureId ||
          !version ||
          !(r.createdAt < version.createdAt && r.from <= versionFrom)),
    )
    .sort(
      (a, b) =>
        a.from.localeCompare(b.from) ||
        a.createdAt.localeCompare(b.createdAt) ||
        a.id.localeCompare(b.id),
    );
}
export function orderId(
  structureId: string,
  blockLogicalId: string,
  from: string,
) {
  return `${structureId || "independent"}:${blockLogicalId}:${from}`;
}
