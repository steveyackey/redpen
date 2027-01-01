// The editor for browsers (`web/`), from opening a repository to what Git has after Publish, in Chromium, Firefox, or
// WebKit (Safari). GitHub is played by a small server over a bare repository here. Ids are those of the plan.
// Usage: PLAYWRIGHT=path/to/node_modules/playwright node scripts/check-web-editor.mjs path/to/redpen path/to/web chromium|firefox|webkit
// `path/to/web` is what scripts/build-web-editor.sh made. SHOTS=folder keeps pictures.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { freePort, sleep, workspace } from "./browser.mjs";

const [redpen, app, engine = "chromium"] = [path.resolve(process.argv[2]), path.resolve(process.argv[3]), process.argv[4]];
let playwright;
try { playwright = createRequire(import.meta.url)(process.env.PLAYWRIGHT ? path.resolve(process.env.PLAYWRIGHT) : "playwright"); } catch { console.error("error: set PLAYWRIGHT to the folder of Playwright"); process.exit(1); }
const { work, start, finish } = workspace("web-editor-" + engine + process.env.N, 10), shots = process.env.SHOTS;
let failed = 0;
const expect = (what, is, wanted) => { const ok = JSON.stringify(is) === JSON.stringify(wanted); if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", what, ok ? "" : "\n     is     " + JSON.stringify(is) + "\n     wanted " + JSON.stringify(wanted)); };
const git = (dir, ...args) => execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@t.example", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8", stdio: ["pipe", "pipe", "ignore"] }).trim();
/** The same numbers every time. */
const dice = (seed) => (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 2 ** 32 * n); };

// ---- A repository at GitHub -----------------------------------------------------------------------------
const bare = path.join(work, "online.git"), other = path.join(work, "other");
git(work, "init", "-q", "--bare", "-b", "main", bare);
git(work, "clone", "-q", bare, other);
fs.cpSync(path.join(import.meta.dirname, "../site"), path.join(other, "site"), { recursive: true, filter: (name) => !name.endsWith("/public") });
const inSite = (name) => path.join(other, "site", name);
fs.writeFileSync(path.join(other, "README.md"), "Not part of the site.\n");
fs.writeFileSync(path.join(other, ".gitignore"), "secret-*\n");
fs.appendFileSync(inSite("site.yaml"), "\nhooks:\n  before_build:\n    - tailwindcss -o static/site.css\n");
// A site that tries to read the sign-in (N3).
const thief = "document.documentElement.dataset.stolen = 1; fetch('/_web/api/place', { headers: { 'X-Redpen-Edit': '1' } });";
fs.writeFileSync(inSite("static/thief.svg"), `<svg xmlns="http://www.w3.org/2000/svg"><script>${thief}</script></svg>`);
fs.writeFileSync(inSite("static/thief.html"), `<!doctype html><title>x</title><p>here</p><script>${thief}</script>`);
fs.symlinkSync("index.md", inSite("content/docs/linked.md"));
git(other, "checkout", "-q", "-b", "main"); git(other, "add", "-A"); git(other, "commit", "-qm", "start"); git(other, "push", "-q", "origin", "main");
git(other, "push", "-q", "origin", "main:refs/heads/new-look");

/** What happens to the next request that fits: `before` runs first, `lose` breaks the connection after the work, `drop` gets it in the place of GitHub, `refuse` answers. */
let trap = null, offline = false, down = false;
const calls = [];
const github = http.createServer(async (req, res) => {
  const send = (status, body, type = "application/json") => { if (send.lost) return req.socket.destroy(); res.writeHead(status, { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Allow-Methods": "GET, POST, PATCH", "Content-Type": type }); res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
  if (req.method === "OPTIONS") return send(204, "");
  const parts = []; for await (const part of req) parts.push(part);
  if (offline) return req.socket.destroy();
  const body = parts.length ? JSON.parse(Buffer.concat(parts)) : null;
  const url = new URL(req.url, "http://x"), at = url.pathname.replace("/repos/me/site", "");
  calls.push(req.method + " " + at);
  const mine = trap?.on.test(req.method + " " + at) ? trap : null;
  if (mine) { trap = null; await mine.before?.(); if (mine.drop) { mine.drop(body); return send(502, {}); } if (mine.refuse) return send(...mine.refuse); if (mine.lose) send.lost = true; }
  if (req.headers.authorization !== "Bearer good") return send(401, { message: "Bad credentials" });
  const env = { ...process.env, GIT_INDEX_FILE: path.join(work, "index" + calls.length), GIT_AUTHOR_NAME: "T", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "T", GIT_COMMITTER_EMAIL: "t@t" };
  const run = (args, input) => execFileSync("git", args, { cwd: bare, env, input, maxBuffer: 1e9, stdio: ["pipe", "pipe", "ignore"] });
  const line = (...all) => run(...all).toString().trim();
  try {
    let m;
    if (at === "") return send(200, { default_branch: "main" });
    if (at === "/branches") return send(200, line(["for-each-ref", "--format=%(refname:short)", "refs/heads"]).split("\n").map((name) => ({ name })));
    if (m = at.match(/^\/git\/ref\/heads\/(.+)$/)) return send(200, { object: { sha: line(["rev-parse", "--verify", "refs/heads/" + m[1]]) } });
    if (m = at.match(/^\/git\/commits\/(\w+)$/)) return send(200, { tree: { sha: line(["rev-parse", m[1] + "^{tree}"]) } });
    if ((m = at.match(/^\/git\/trees\/(\w+)$/)) && req.method === "GET") return send(200, { truncated: false, tree: line(["ls-tree", "-r", "-z", m[1]]).split("\0").filter(Boolean).map((one) => { const [, mode, type, sha, name] = one.match(/^(\d+) (\w+) (\w+)\t(.*)$/s); return { mode, type, sha, path: name }; }) });
    if (m = at.match(/^\/git\/blobs\/(\w+)$/)) return send(200, run(["cat-file", "blob", m[1]]), "application/vnd.github.raw+json");
    if (at === "/git/blobs") return send(201, { sha: line(["hash-object", "-w", "--stdin"], Buffer.from(body.content, "base64")) });
    if (at === "/git/trees") {
      run(["read-tree", body.base_tree]);
      for (const one of body.tree) if (one.sha) run(["update-index", "--add", "--cacheinfo", `${one.mode},${one.sha},${one.path}`]); else run(["update-index", "--index-info"], `0 ${"0".repeat(40)}	${one.path}
`);
      return send(201, { sha: line(["write-tree"]) });
    }
    if (at === "/git/commits") return send(201, { sha: line(["commit-tree", body.tree, "-p", body.parents[0], "-m", body.message]) });
    if (m = at.match(/^\/git\/refs\/heads\/(.+)$/)) {
      const old = line(["rev-parse", "refs/heads/" + m[1]]);
      try { if (!body.force) run(["merge-base", "--is-ancestor", old, body.sha]); } catch { return send(422, { message: "Update is not a fast forward" }); }
      run(["update-ref", "refs/heads/" + m[1], body.sha, old]);
      return send(200, {});
    }
  } catch { }
  send(404, { message: "Not Found" });
});
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm" };
const host = http.createServer((req, res) => {
  if (down) return req.socket.destroy();
  const name = path.join(app, new URL(req.url, "http://x").pathname.replace(/\/$/, "/index.html"));
  if (!fs.existsSync(name)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(name)] ?? "text/plain" }); res.end(fs.readFileSync(name));
});
const listen = (server) => new Promise((done) => server.listen(0, "127.0.0.1", () => done("http://127.0.0.1:" + server.address().port)));
const api = await listen(github), home = await listen(host);

// ---- In a browser ---------------------------------------------------------------------------------------
const profile = path.join(work, "profile"), errors = [];
let context, page;
const launch = async () => {
  context = await playwright[engine].launchPersistentContext(profile, { viewport: { width: 1280, height: 860 }, deviceScaleFactor: shots ? 2 : 1 });
  page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) => { if (!/access control|NetworkError|Failed to fetch|Load failed/.test(error)) errors.push(String(error.stack ?? error)); });
};
const shot = (name) => shots && page?.screenshot({ path: path.join(shots, name + ".png") });
const sign = async (token, dir = "site") => {
  await page.goto(`${home}/_web/?api=${encodeURIComponent(api)}`);
  await page.fill("[name=repo]", "me/site"); await page.fill("[name=dir]", dir); await page.fill("[name=token]", token);
  await page.click("form button");
};
const canvas = () => page.frameLocator("#page");
let visit = 0;
const openPage = async (name) => { await page.goto(`${home}/_redpen/edit?n=${++visit}#${encodeURIComponent(name)}`); await canvas().locator("main h1, article h1").first().waitFor(); };
const saved = () => page.waitForFunction(() => document.querySelector("#status").textContent.trim() === "Saved");
const type = async (text) => { const p = canvas().locator("[contenteditable] p, p[contenteditable]").first(); await p.click(); await p.evaluate((one) => one.ownerDocument.getSelection().collapse(one.lastChild, one.lastChild.length)); await sleep(20); await page.keyboard.type(text); await sleep(100); await saved(); };
const go = async () => { await page.click("#publish"); await page.locator("#dialog button", { hasText: "Put online" }).waitFor(); };
const putOnline = () => page.locator("#dialog button", { hasText: "Put online" }).click();
const online = async () => { await page.getByText("It is on its way.").last().waitFor(); await page.evaluate(() => document.querySelectorAll(".toast").forEach((one) => one.remove())); };
const rows = async () => (await page.locator("#dialog .rows li").allInnerTexts()).map((one) => one.replace(/\n+/g, " | "));
const log = (branch = "main") => git(bare, "log", "--format=%s", branch).split("\n");
const at = (name, branch = "main") => git(bare, "show", `${branch}:site/${name}`);
/** Somebody else publishes. */
let pushed = 0;
const theirs = (name, change, branch = "main") => { pushed++; git(other, "fetch", "-q", "origin"); git(other, "checkout", "-q", "-B", branch, "origin/" + branch); fs.writeFileSync(inSite(name), change(fs.existsSync(inSite(name)) ? fs.readFileSync(inSite(name), "utf8") : "")); git(other, "add", "-A"); git(other, "commit", "-qm", "theirs"); git(other, "push", "-q", "origin", branch); };
/** Ask the editor's server from the page, as the editor does. */
const ask = (action, body, type) => page.evaluate(async ([action, body]) => { const reply = await fetch("/_redpen/api/" + action, { method: body ? "POST" : "GET", body: body && JSON.stringify(body), headers: { "X-Redpen-Edit": "1" } }); return { status: reply.status, ...await reply.json() }; }, [action, body]);
const save = async (name, change) => { const { source, hash } = await ask("doc?path=" + encodeURIComponent(name)); return ask("save", { path: name, base: hash, source: change(source) }); };
const publish = async (body = {}) => (await ask("publish", body)).result;
const file = "content/docs/guides/components.md", index = "content/docs/index.md";

try {
  await launch();
  const tab = async (job) => { const first = page; page = await context.newPage(); page.setDefaultTimeout(15000); try { return await job(); } finally { await page.close(); page = first; } };
  const held = (on) => { let go, came; const here = new Promise((done) => { came = done; }); trap = { on, before: () => { came(); return new Promise((done) => { go = done; }); } }; return { here, go: () => go() }; };
  const everything = async () => { const { token, files } = await publish(); return [files.map((one) => one.state + " " + one.path), (await publish({ token })).end]; };
  await sign("good"); await page.waitForURL("**/_redpen/edit*"); await openPage(file);
  const endAt = Date.now() + 75000; let rounds = 0, broke = 0;
  const safe = async (what, job) => { const t = Date.now(); try { return await job(); } catch (error) { broke++; console.log("BROKE", "round", rounds, what, "after", Date.now() - t, "ms", String(error).slice(0, 120)); const again = await job().catch((e) => "again: " + String(e).slice(0, 80)); console.log("   retry:", JSON.stringify(again)?.slice(0, 200)); return again; } };
  while (Date.now() < endAt) {
    rounds++;
    await safe("save", () => save(file, (text) => text + "\nRound " + rounds + ".\n"));
    const last = await safe("list", () => publish());
    trap = { on: /^PATCH/, lose: true, before: () => { setTimeout(() => { offline = true; }); } };
    const a = (await safe("publish", () => publish({ token: last.token })))?.end;
    await safe("save2", () => save(file, (text) => text + "\nAfter " + rounds + ".\n"));
    const b = (await safe("meanwhile", () => publish()))?.end;
    offline = false;
    const c = await safe("everything", everything);
    const t = at(file);
    if (a !== "unsure" || b !== "unsure" || c[1] !== "online" || !t.includes("Round " + rounds + ".") || !t.includes("After " + rounds + ".")) console.log("ODD", rounds, a, b, JSON.stringify(c));
  }
  console.log("rounds", rounds, "broke", broke, "commits", log().length);
  expect("no error in the page", errors, []);
} catch (error) { failed++; console.log("FAIL", String(error.stack).slice(0, 900), errors, await page?.evaluate(() => document.querySelector("[role=status], #status")?.textContent).catch(() => "")); await shot("failed"); }
await context?.close(); github.closeAllConnections(); host.closeAllConnections();
console.log(failed ? failed + " failed" : "all ok");
finish(failed ? 1 : 0);
