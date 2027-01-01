import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";

// Serve only this demo's runtime assets. No file paths come from the request.
const files = new Map();
for (const name of [
  "index.html",
  "theme.css",
  "style.css",
  "demo.ts",
  "view.ts",
  ...["engine", "dates", "frequency", "types", "order", "schedules"].map(
    (n) => "planner/" + n + ".ts",
  ),
]) {
  const src = readFileSync(new URL(name, import.meta.url), "utf8");
  const ts = name.endsWith(".ts");
  files.set("/" + name, [
    ts ? "text/javascript" : name.endsWith(".css") ? "text/css" : "text/html",
    ts ? stripTypeScriptTypes(src) : src,
  ]);
}
const server = createServer((req, res) => {
  const route = req.url.split("?")[0];
  const file = files.get(route === "/" ? "/index.html" : route);
  if (!file || !["HEAD", "GET"].includes(req.method)) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, {
    "Content-Type": file[0] + "; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Security-Policy":
      "default-src 'self'; connect-src 'none'; frame-ancestors 'none'; form-action 'none'; object-src 'none'; base-uri 'none'; img-src 'self' data:",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(file[1]);
});
server.listen(Number(process.env.PORT ?? 4175), "127.0.0.1", () =>
  console.log("GQ Life • http://127.0.0.1:" + server.address().port),
);
