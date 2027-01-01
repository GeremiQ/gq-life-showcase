import type { Day, Rule, Settings } from "./types.ts";
export function validDay(day: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    !Number.isNaN(Date.parse(day + "T00:00:00Z")) &&
    new Date(day + "T00:00:00Z").toISOString().slice(0, 10) === day
  );
}
export function addDays(day: Day, amount: number): Day {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + amount);
  return d.toISOString().slice(0, 10);
}
export function daysBetween(a: Day, b: Day): number {
  return Math.round(
    (Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000,
  );
}
export const weekday = (day: Day) => new Date(day + "T12:00:00Z").getUTCDay();
export function todayIn(timezone: string, instant = new Date()): Day {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  return `${p.find((x) => x.type === "year")!.value}-${p.find((x) => x.type === "month")!.value}-${p.find((x) => x.type === "day")!.value}`;
}
export function validZone(zone: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}
export function zoneFor(settings: Settings, day?: Day) {
  const changes = [...settings.zoneChanges].sort((a, b) =>
    a.from.localeCompare(b.from),
  );
  return (
    changes.filter((z) => !day || z.from <= day).at(-1)?.timezone ||
    settings.timezone
  );
}
export function planningToday(settings: Settings, now = new Date()) {
  let zone = settings.timezone;
  for (const c of [...settings.zoneChanges].sort((a, b) =>
    a.from.localeCompare(b.from),
  )) {
    if (todayIn(zone, now) >= c.from) zone = c.timezone;
  }
  return todayIn(zone, now);
}
export function formatDay(
  day: Day,
  options: Intl.DateTimeFormatOptions = { month: "long", day: "numeric" },
) {
  return new Intl.DateTimeFormat("en-US", {
    ...options,
    timeZone: "UTC",
  }).format(new Date(day + "T12:00:00Z"));
}
export function formatTime(time: string) {
  if (!time) return "";
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
export const minutes = (time: string) =>
  time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : -1;
export function ruleMatches(rule: Rule, day: Day) {
  if (day < rule.start || (rule.end && day > rule.end)) return false;
  const interval = Math.max(1, rule.interval);
  if (rule.frequency === "structure") return true;
  if (rule.frequency === "day")
    return daysBetween(rule.start, day) % interval === 0;
  if (rule.frequency === "week") {
    const anchor = addDays(rule.start, -((weekday(rule.start) + 6) % 7));
    return (
      Math.floor(daysBetween(anchor, day) / 7) % interval === 0 &&
      rule.weekdays.includes(weekday(day))
    );
  }
  const [y, m, d] = day.split("-").map(Number),
    [sy, sm] = rule.start.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (rule.monthWeekday) {
    const { weekday: wd, ordinal } = rule.monthWeekday;
    const target =
      ordinal === "last"
        ? last - ((new Date(Date.UTC(y, m - 1, last)).getUTCDay() - wd + 7) % 7)
        : 1 +
          ((wd - new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 7) % 7) +
          (ordinal - 1) * 7;
    return ((y - sy) * 12 + m - sm) % interval === 0 && d === target;
  }
  return (
    ((y - sy) * 12 + m - sm) % interval === 0 &&
    d === Math.min(rule.monthDay, last)
  );
}
export function ruleLabel(rule: Rule) {
  const n = rule.interval || 1;
  if (rule.frequency === "structure") return "Structure schedule";
  if (rule.frequency === "day")
    return n === 1 ? "Every day" : `Every ${n} days`;
  if (rule.frequency === "month" && rule.monthWeekday) {
    const { weekday: wd, ordinal } = rule.monthWeekday;
    return `${n === 1 ? "Monthly" : `Every ${n} months`} · ${ordinal === "last" ? "last" : ["", "first", "second", "third", "fourth"][ordinal]} ${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][wd]}`;
  }
  if (rule.frequency === "month")
    return `${n === 1 ? "Monthly" : `Every ${n} months`} · day ${rule.monthDay}`;
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return `${n === 1 ? "Weekly" : `Every ${n} weeks`} · ${rule.weekdays.map((n) => names[n]).join(", ")}`;
}

export function nextRuleDate(rule: Rule, from: Day): Day {
  const start = from > rule.start ? from : rule.start,
    n = Math.max(1, rule.interval),
    finish = (d: string) => (rule.end && d > rule.end ? "" : d);
  if (rule.end && start > rule.end) return "";
  if (rule.frequency === "structure") return finish(start);
  if (rule.frequency === "day")
    return finish(
      addDays(start, (n - (daysBetween(rule.start, start) % n)) % n),
    );
  if (rule.frequency === "week") {
    const anchor = addDays(rule.start, -((weekday(rule.start) + 6) % 7)),
      week = Math.floor(daysBetween(anchor, start) / 7),
      aligned = week + ((n - (week % n)) % n);
    for (const w of [aligned, aligned + n])
      for (const wd of [...rule.weekdays].sort(
        (a, b) => ((a + 6) % 7) - ((b + 6) % 7),
      )) {
        const d = addDays(anchor, w * 7 + ((wd + 6) % 7));
        if (d >= start) return finish(d);
      }
    return "";
  }
  const [sy, sm] = rule.start.split("-").map(Number),
    [fy, fm] = start.split("-").map(Number),
    elapsed = (fy - sy) * 12 + fm - sm,
    aligned = elapsed + ((n - (elapsed % n)) % n);
  for (const offset of [aligned, aligned + n]) {
    const first = new Date(Date.UTC(sy, sm - 1 + offset, 1)),
      y = first.getUTCFullYear(),
      m = first.getUTCMonth() + 1,
      last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    let d = Math.min(rule.monthDay, last);
    if (rule.monthWeekday) {
      const { weekday: wd, ordinal } = rule.monthWeekday;
      d =
        ordinal === "last"
          ? last -
            ((new Date(Date.UTC(y, m - 1, last)).getUTCDay() - wd + 7) % 7)
          : 1 + ((wd - first.getUTCDay() + 7) % 7) + (ordinal - 1) * 7;
    }
    const result = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (result >= start) return finish(result);
  }
  return "";
}
