# GQ Life

A daily planner built around one distinction: **moving a task today shouldn’t rewrite the routine it came from.** This runnable edition uses a fictional pottery studio to demonstrate the scheduling engine behind [GQ Life](https://geremiquashie.com/projects/life).

![A studio day with completed morning tasks, a carried delivery and a wheel session in progress](docs/studio-week.png)

## Run locally

Use Node.js 24. No dependencies, account, database or environment variables are required.

```sh
npm test
npm start
```

Open http://127.0.0.1:4175. Set `PORT` to use a different port. The local server uses Node’s built-in TypeScript stripping, which may emit an experimental warning. Stop it with Ctrl+C.

## Try the planner

1. On Wednesday, use the arrow beside **Trim yesterday’s cups** to move it to **Glaze workshop**. Switch to Thursday: the task still belongs to **Wheel session**.
2. Complete **Unpack the porcelain delivery**. Tuesday still shows the original task unfinished, Wednesday records its completion, and Thursday no longer carries it forward.
3. Add a daily task to **Open the studio**. Select Saturday to see the market schedule take priority. The new task follows the same time block even though its label changed.

Refresh to keep edits or choose **Reset demo** to restore the sample. The clock stays on Wednesday, April 10, 2030. You can plan across the week, but only mark tasks complete on the demo’s current day.

## How a day is built

- [Schedules](planner/schedules.ts) select a version by effective date, recurrence and priority. [Date helpers](planner/dates.ts) evaluate calendar rules, including monthly schedules that cross short months.
- [The day engine](planner/engine.ts) expands routines into dated occurrences. Logical IDs survive version changes; occurrence IDs distinguish Wednesday’s task from Thursday’s. A date-specific move patches the occurrence rather than the template.
- Completion is a sequence of dated events, not a single flag on the recurring task. The engine checks the history when projecting unfinished work into a later day.
- [The studio adapter](demo.ts) supplies the fictional records. [The interface](view.ts) replays up to 250 edits from local storage, so the initial schedule remains reproducible.

## Scope and tradeoffs

This is a selected slice of the original TypeScript planner with its theme and a purpose-built browser interface. The full application’s account system, cloud sync, reminders and personal schedules are not included. A fixed week makes changes easy to compare, but it isn’t a rolling calendar. Local storage is single-browser, not encrypted or synchronized; use sample data only.

The [tests](planner.test.mjs) exercise scheduling boundaries, carryovers, undo, stable ordering and day-specific changes.
