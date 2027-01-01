import { ruleMatches } from "./dates.ts";
import { type ScheduleConfig, type StructureSchedule } from "./types.ts";
export function scheduleMatches(s: StructureSchedule, day: string) {
  return (
    s.from <= day && (!s.until || day <= s.until) && ruleMatches(s.pattern, day)
  );
}
export function winningSchedule(config: ScheduleConfig, day: string) {
  return config.rules
    .filter((s) => scheduleMatches(s, day))
    .sort(
      (a, b) =>
        a.priority - b.priority ||
        a.createdAt.localeCompare(b.createdAt) ||
        a.id.localeCompare(b.id),
    )
    .at(-1);
}
