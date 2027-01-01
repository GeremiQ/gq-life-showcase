import { sample, plan, days, today, add, toggle, move } from "./demo.ts";
import { formatDay, formatTime } from "./planner/dates.ts";
import { frequencyName } from "./planner/frequency.ts";

const $ = <T extends HTMLElement = HTMLElement>(s: string) =>
  document.querySelector<T>(s)!;
function node(tag: string, text = "", cls = "") {
  const n = document.createElement(tag);
  n.textContent = text;
  n.className = cls;
  return n;
}
const key = "studio-week-v1";
type Change =
  | ["add", string, string, string, string]
  | ["move", string, string, string]
  | ["toggle", string, string];
const store = sample();
let day = today;
let changes: Change[] = [];
let warning = "";
function apply(c: Change) {
  const [, date, id] = c;
  if (!days.includes(date) || typeof id !== "string")
    throw Error("Unknown day or task");
  if (c[0] === "toggle") toggle(store, date, id);
  else if (c[0] === "move") move(store, date, id, c[3]);
  else if (c[0] === "add" && ["daily", "weekly", "once"].includes(c[4]))
    add(store, date, id, c[3], c[4]);
  else throw Error("Unknown edit");
}
try {
  const raw = localStorage.getItem(key) ?? "[]";
  if (raw.length > 200000) throw Error();
  const edits = JSON.parse(raw);
  if (!Array.isArray(edits) || edits.length > 250) throw Error();
  for (const edit of edits) {
    apply(edit);
    changes.push(edit);
  }
} catch {
  warning =
    "Saved changes could not be fully loaded. Reset to restore the demo.";
}
function commit(c: Change) {
  if (changes.length >= 250) {
    warning = "Demo edit limit reached. Reset to start again.";
    render();
    return;
  }
  apply(c);
  changes.push(c);
  try {
    localStorage.setItem(key, JSON.stringify(changes));
  } catch {
    warning = "Storage unavailable. Changes last until refresh.";
  }
  render();
}
const modal = $<HTMLDialogElement>("dialog");
const form = $<HTMLFormElement>("form");
const field = (name: string) =>
  form.elements.namedItem(name) as HTMLInputElement;
function openDialog(mode: "move" | "add" | "reset", id = "") {
  const view = plan(store, day);
  const entry = view.blocks
    .flatMap((b) => b.occurrences)
    .find((o) => o.id === id);
  form.reset();
  field("title").setCustomValidity("");
  field("title").oninput = () => field("title").setCustomValidity("");
  $("#action").textContent = {
    move: "Move for this day",
    add: "Add a task",
    reset: "Reset studio week?",
  }[mode];
  $("#context").textContent =
    entry?.name ??
    (mode === "reset" ? "This clears all local demo edits." : formatDay(day));
  for (const name of ["title", "repeat", "block"]) {
    const hide = mode === "reset" || (name !== "block" && mode === "move");
    field(name).disabled = hide;
    field(name).parentElement!.hidden = hide;
  }
  field("block").replaceChildren(
    ...view.blocks
      .filter((b) => b.logicalId !== entry?.blockLogicalId)
      .map((b) => new Option(b.name, b.logicalId)),
  );
  $("#confirm").textContent = {
    move: "Move task",
    add: "Add task",
    reset: "Reset demo",
  }[mode];
  form.onsubmit = (e) => {
    e.preventDefault();
    if (mode === "add" && !field("title").value.trim()) {
      field("title").setCustomValidity("Enter a task name.");
      field("title").reportValidity();
      return;
    }
    modal.close();
    if (mode === "move") commit(["move", day, id, field("block").value]);
    else if (mode === "add")
      commit([
        "add",
        day,
        field("title").value,
        field("block").value,
        field("repeat").value,
      ]);
    else {
      try {
        localStorage.removeItem(key);
      } catch {}
      location.reload();
    }
  };
  modal.showModal();
}
$("#cancel").onclick = () => modal.close();
$("#reset").onclick = () => openDialog("reset");
$("#add").onclick = () => openDialog("add");

function render() {
  const view = plan(store, day);
  $("#notice").textContent =
    warning ||
    (view.projected
      ? "Preview only. Mark tasks complete on Wednesday, the demo’s current day."
      : day < today
        ? "Earlier in the week. Mark tasks complete on Wednesday, the demo’s current day."
        : "");
  $("#label").textContent = (day === today ? "Today · " : "") + view.name;
  $("#heading").textContent = formatDay(day, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  $("nav").replaceChildren(
    ...days.map((date) => {
      const tab = node("button", formatDay(date, { weekday: "short" }));
      tab.append(node("b", date.slice(-2).replace(/^0/, "")));
      tab.setAttribute("aria-pressed", String(day === date));
      tab.onclick = () => {
        day = date;
        render();
        $("nav button[aria-pressed=true]").focus({ preventScroll: true });
      };
      return tab;
    }),
  );
  $("#progress").textContent =
    view.completed + " of " + view.total + " complete";
  const bar = $<HTMLProgressElement>("progress");
  bar.max = view.total;
  bar.value = view.completed;
  $("#kind").textContent = "Daily progress";
  const next = view.blocks.find((b) => b.occurrences.length && !b.done);
  $("#next").textContent = next
    ? "Up next: " + next.occurrences.find((t) => !t.done)?.name
    : "All tasks complete.";
  $(".day-blocks").replaceChildren(
    ...view.blocks.map((b) => {
      const card = node(
        "section",
        "",
        "block-card" + (b === next ? " current-block" : ""),
      );
      const title = node("div", "", "title");
      const heading = node("h2", b.name);
      title.append(
        heading,
        node("span", formatTime(b.start) + " – " + formatTime(b.end)),
        node(
          "small",
          !b.occurrences.length
            ? "Free"
            : b.done
              ? "Complete"
              : b.occurrences.filter((o) => o.done).length +
                " / " +
                b.occurrences.length,
        ),
      );
      card.append(title);
      for (const t of b.occurrences) {
        const row = node("div", "", "task");
        const label = node("label");
        const box = document.createElement("input");
        box.type = "checkbox";
        box.checked = t.done;
        box.disabled = day !== today;
        box.dataset.id = t.id;
        box.onchange = () => {
          commit(["toggle", day, t.id]);
          document.querySelectorAll("input").forEach((n) => {
            if (n.dataset.id === t.id) n.focus({ preventScroll: true });
          });
        };
        label.append(box, node("span", t.name));
        const status = t.carried
          ? "Carried over"
          : t.rule?.frequency === "structure"
            ? "Routine"
            : t.rule
              ? frequencyName(t.rule)
              : "Once";
        const arrow = node("button", "→");
        arrow.title = "Move " + t.name;
        arrow.setAttribute("aria-label", arrow.title);
        arrow.onclick = () => openDialog("move", t.id);
        row.append(
          label,
          node("small", status, t.carried ? "carry" : ""),
          arrow,
        );
        card.append(row);
      }
      return card;
    }),
  );
}
render();
