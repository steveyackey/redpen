#!/usr/bin/env node
// Checks that the API of the example on the docs site (site/functions/example-api/) does what its pages say: it sends
// it the example of each endpoint and what should be refused, and compares the answers with the built pages.
//
// Usage: node scripts/check-example-api.mjs path/to/built/site
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const built = path.join(path.resolve(process.argv[2] ?? "site/public"), "docs/example-api");
// The file has no package.json that says what it is, so it is read as a module here.
const source = fs.readFileSync(path.join(root, "site/functions/example-api/[[path]].js"), "utf8");
const { onRequest } = await import("data:text/javascript," + encodeURIComponent(source));
const at = "https://use-redpen.dev/example-api";
const ask = async (url, { key, body, ...more } = {}) => {
  const response = await onRequest({ request: new Request(url.startsWith("/") ? at + url : url, { ...more, body, headers: { ...(key && { "X-API-Key": key }), ...more.headers } }) });
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "*");
  const text = await response.text();
  return { status: response.status, body: text && JSON.parse(text), headers: response.headers };
};

// ---- What the pages say -------------------------------------------------------
const pages = fs.readdirSync(built, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
assert.deepEqual(pages.sort(), ["add-planet", "delete-planet", "get-planet", "list-planets"]);
for (const page of pages) {
  const text = fs.readFileSync(path.join(built, page, "index.md"), "utf8");
  const curl = /```sh\n(curl [^]*?)\n```/.exec(text)[1];
  const headers = Object.fromEntries([...curl.matchAll(/-H '([^:]+): ([^']*)'/g)].map(([, name, value]) => [name, value === "KEY" ? "demo" : value]));
  const body = /-d '([^]*)'/.exec(curl)?.[1];
  const method = /-X (\w+)/.exec(curl)?.[1] ?? (body ? "POST" : "GET");
  const url = /'(https:[^']+)'/.exec(curl)[1];
  const good = await ask(url, { method, headers, body });
  const said = Object.fromEntries([...text.matchAll(/^(\d{3}):\n\n```json\n([^]*?)\n```/gm)].map(([, status, json]) => [status, JSON.parse(json)]));
  const first = /^### (2\d\d)$/m.exec(text)[1];
  assert.equal(String(good.status), first, page);
  if (said[first]) assert.deepEqual(good.body, said[first], page); else assert.equal(good.body, "", page);
  for (const [status, { error }] of Object.entries(said)) if (status >= 400) assert.ok(source.includes(`refuse(${status}, '${error}'`), `${page} says that ${status} is “${error}”`);
  // Before such a request, a browser asks whether it may send it.
  const asked = await ask(url, { method: "OPTIONS" });
  assert.equal(asked.status, 204);
  assert.ok(asked.headers.get("Access-Control-Allow-Methods").includes(method), page);
}

// ---- What it refuses, and what the start page tells people to try ---------------
const planet = (fields) => ({ method: "POST", key: "demo", body: typeof fields === "string" ? fields : JSON.stringify(fields) });
for (const [status, url, options] of [
  [200, "/planets"], [200, "/planets/"], [200, "/planets?kind=rocky&limit=8"], [400, "/planets?limit=0"], [400, "/planets?limit=x"], [400, "/planets?kind=ice"],
  [404, "/planets/pluto"], [404, "/planets/mars/moons"], [404, "/"], [404, "/stars"], [404, "/planets/constructor"],
  [401, "/planets", { ...planet({ name: "X" }), key: "" }], [401, "/planets/mars", { method: "DELETE", key: "no" }], [405, "/planets", { method: "PUT", body: "{}" }], [405, "/planets/mars", { method: "POST", body: "{}" }],
  [400, "/planets", planet("{")], [422, "/planets", planet("null")], [422, "/planets", planet("[]")], [422, "/planets", planet({})], [422, "/planets", planet({ name: 5 })], [422, "/planets", planet({ name: "x".repeat(41) })],
  [422, "/planets", planet({ name: "X", year: 1.5 })], [422, "/planets", planet({ name: "X", year: 0 })], [422, "/planets", planet({ name: " " })], [422, "/planets", planet({ name: "X", rings: "no" })], [422, "/planets", planet({ name: "X", kind: "ice" })], [409, "/planets", planet({ name: " MARS " })],
  [201, "/planets", planet({ name: "Ünï <b>" })], [413, "/planets", { ...planet({ name: "x".repeat(3000) }) }],
]) {
  const { status: got, body } = await ask(url, options);
  assert.equal(got, status, url + " " + JSON.stringify(options ?? {}));
  if (status >= 400) assert.equal(typeof body.error, "string");
}
const ids = async (query) => { const { planets, total } = (await ask("/planets" + query)).body; return [planets.map((one) => one.id).join(" "), total]; };
assert.deepEqual(await ids("?kind=giant&limit=3"), ["jupiter saturn uranus", 4]);
assert.deepEqual(await ids("?kind=rocky"), ["mercury venus earth mars", 4]);
assert.deepEqual(await ids("?limit=1"), ["mercury", 8]);
assert.deepEqual((await ask("/planets", planet({ name: "New One" }))).body, { id: "new-one", name: "New One", year: 365, rings: false, kind: "rocky" });
const head = await ask("/planets/mars", { method: "HEAD" });
assert.deepEqual([head.status, head.body, head.headers.get("Content-Type")], [200, "", "application/json"]);
// Nothing is kept.
assert.equal((await ask("/planets/mars", { method: "DELETE", key: "demo" })).status, 204);
assert.equal((await ask("/planets")).body.total, 8);
// No other address of the site runs it.
assert.deepEqual(JSON.parse(fs.readFileSync(path.join(built, "../../_routes.json"), "utf8")), { version: 1, include: ["/example-api/*"], exclude: [] });
console.log("example api ok");
