import type { Rule } from "./types.ts";
const names = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
export function canonicalRule(rule: Rule): Rule {
  return rule.frequency === "week" &&
    rule.interval === 1 &&
    new Set(rule.weekdays).size === 7
    ? { ...rule, frequency: "day", interval: 1 }
    : rule;
}
export function frequencyKey(rule: Rule) {
  const r = canonicalRule(rule);
  return r.frequency === "structure"
    ? "unscheduled"
    : r.frequency + ":" + r.interval;
}
export function frequencyName(rule: Rule) {
  const r = canonicalRule(rule),
    n = r.interval;
  if (r.frequency === "structure") return "Not scheduled";
  if (r.frequency === "day") return n === 1 ? "Daily" : `Every ${n} days`;
  if (r.frequency === "week") return n === 1 ? "Weekly" : `Every ${n} weeks`;
  return n === 1 ? "Monthly" : `Every ${n} months`;
}
export function frequencyText(rule: Rule) {
  const r = canonicalRule(rule),
    base = frequencyName(r);
  if (r.frequency === "day" || r.frequency === "structure") return base;
  if (r.frequency === "week") {
    const days = [...r.weekdays]
      .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
      .map((d) => names[d]);
    return (
      base +
      " on " +
      new Intl.ListFormat("en", { style: "long", type: "conjunction" }).format(
        days,
      )
    );
  }
  if (r.monthWeekday) {
    const { weekday, ordinal } = r.monthWeekday;
    return (
      base +
      " on the " +
      (ordinal === "last"
        ? "last"
        : ["", "first", "second", "third", "fourth"][ordinal]) +
      " " +
      names[weekday]
    );
  }
  return base + " on day " + r.monthDay;
}
export function isDailyRule(rule: Rule) {
  return frequencyKey(rule) === "day:1";
}
