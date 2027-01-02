// The editor for browsers (`web/`), from opening a repository to what Git has after Publish, in Chromium, Firefox, or
// WebKit (Safari). GitHub is played by a small server over a bare repository here. Ids are those of the plan.
// Usage: PLAYWRIGHT=path/to/node_modules/playwright node scripts/check-web-editor.mjs path/to/redpen path/to/web chromium|firefox|webkit
// `path/to/web` is what scripts/build-web-editor.sh made. SHOTS=folder keeps pictures.
// With SIGNIN=folder, what scripts/build-web-signin.sh made, and MINIFLARE=path/to/node_modules/miniflare, which is
// Cloudflare's own runtime, signing in is checked too.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import { Readable } from "node:stream";
import { git as throughGit } from "../web/signin/git.js";
import { Engine } from "../web/_web/engine.js";
import { createRequire } from "node:module";
import path from "node:path";
import { freePort, sleep, workspace } from "./browser.mjs";

const [redpen, app, engine = "chromium"] = [path.resolve(process.argv[2]), path.resolve(process.argv[3]), process.argv[4]];
let playwright;
try { playwright = createRequire(import.meta.url)(process.env.PLAYWRIGHT ? path.resolve(process.env.PLAYWRIGHT) : "playwright"); } catch { console.error("error: set PLAYWRIGHT to the folder of Playwright"); process.exit(1); }
const { work, start, finish } = workspace("web-editor-" + engine, 10), shots = process.env.SHOTS;
let failed = 0;
const expect = (what, is, wanted) => { const ok = JSON.stringify(is) === JSON.stringify(wanted); if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", what, ok ? "" : "\n     is     " + JSON.stringify(is) + "\n     wanted " + JSON.stringify(wanted)); };
const git = (dir, ...args) => execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@t.example", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8", stdio: ["pipe", "pipe", "ignore"] }).trim();
/** The same numbers every time. */
const dice = (seed) => (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 2 ** 32 * n); };

// ---- Git's rules for files, compared with Git -----------------------------------------------------------
{
  const { attributes, ignoring } = await import(path.join(app, "_web/rules.js"));
  const dir = path.join(work, "rules"), roll = dice(7), pick = (list) => list[roll(list.length)];
  git(work, "init", "-q", dir);
  const parts = ["a", "b", "ab", "a.md", "b.md", "x.png", "d"], folders = ["a", "b", "d", "ab"];
  const pattern = () => { let out = ""; for (let i = 0, n = 1 + roll(3); i < n; i++) out += (i ? "/" : pick(["", "", "/"])) + pick([...parts, "*", "**", "*.md", "a*", "?", "[ab]", "[!a]*", "\\a", "a**b"]); return out; };
  let wrong = [], asked = 0;
  for (let round = 0; round < 60; round++) {
    const files = new Map([["", ".gitignore"], ["a/", ".gitignore"], ["", ".gitattributes"], ["a/", ".gitattributes"]].map(([at, name]) => [at + name, Array.from({ length: 1 + roll(4) }, () => name === ".gitignore" ? pick(["", "", "!"]) + pattern() + pick(["", "", "/", "  "]) : pattern() + " " + pick(["filter=lfs", "-filter", "!filter", "filter"])).join("\n") + "\n"]));
    fs.mkdirSync(path.join(dir, "a"), { recursive: true });
    for (const [name, text] of files) fs.writeFileSync(path.join(dir, name), text);
    const paths = [...new Set(Array.from({ length: 40 }, () => [...Array.from({ length: roll(3) }, () => pick(folders)), pick(["a.md", "b.md", "x.png", "ab.md"])].join("/")))];
    const ignored = new Set(spawnSync("git", ["check-ignore", "--no-index", "-z", "--stdin"], { cwd: dir, input: paths.join("\0") }).stdout.toString().split("\0"));
    const said = spawnSync("git", ["check-attr", "-z", "--stdin", "filter"], { cwd: dir, input: paths.join("\0") }).stdout.toString().split("\0");
    const is = ignoring(files), has = attributes(files);
    paths.forEach((name, i) => {
      asked += 2;
      if (is(name) !== ignored.has(name)) wrong.push([name, "ignored", ignored.has(name), Object.fromEntries(files)]);
      const value = { unspecified: undefined, set: true, unset: false }[said[i * 3 + 2]] ?? (said[i * 3 + 2] === "lfs" ? "lfs" : undefined);
      if (has(name, "filter") !== value) wrong.push([name, "filter", said[i * 3 + 2], Object.fromEntries(files)]);
    });
  }
  expect(`what Git ignores and its attributes, in ${asked} questions`, wrong.slice(0, 2), []);
}

// ---- A4: the same requests to `redpen edit` and to redpen as WebAssembly give the same files ---------------
{
  const { Engine } = await import(path.join(app, "_web/engine.js"));
  const dir = path.join(work, "same"), all = (at, rel = "") => fs.readdirSync(path.join(at, rel), { withFileTypes: true }).flatMap((one) => one.isDirectory() ? all(at, path.join(rel, one.name)) : [path.join(rel, one.name)]);
  execFileSync(redpen, ["new", dir], { stdio: "ignore" });
  const port = await freePort(), base = "http://127.0.0.1:" + port, web = await Engine.start(await WebAssembly.compile(fs.readFileSync(path.join(app, "_web/redpen.wasm"))));
  for (const name of all(dir)) web.put(name, fs.readFileSync(path.join(dir, name)));
  web.open();
  start(redpen, ["edit", dir, "--no-open", "-p", String(port)]);
  for (let i = 0; i < 200; i++) { if (await fetch(base + "/").catch(() => null)) break; await sleep(50); }
  const roll = dice(11), pick = (list) => list[roll(list.length)], encoder = new TextEncoder(), decoder = new TextDecoder(), wrong = [];
  const ask = async (action, body) => {
    const headers = { "X-Redpen-Edit": "1" }, method = body ? "POST" : "GET", text = body ? JSON.stringify(body) : "";
    const one = await (await fetch(base + "/_redpen/api/" + action, { method, headers, body: body && text })).text(), two = decoder.decode(web.ask(method, "/_redpen/api/" + action, headers, encoder.encode(text)).body);
    // Only the program on a computer keeps earlier versions, can publish, and knows when a file was last written.
    // When a file changed is not the same in both, so these two lists have the same pages in another order.
    const plain = (text) => { const value = JSON.parse(text); for (const name of ["root", "history", "versions", "publish", "hooks", "time", "recent", "version"]) delete value[name]; for (const name of ["drafts", "edited"]) value[name]?.sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : 1); return JSON.stringify(value); };
    const [a, b] = [plain(one).replaceAll(dir, "/site"), plain(two)], from = [...a].findIndex((c, i) => c !== b[i]);
    if (a !== b) wrong.push([action, body, a.slice(Math.max(0, from - 60), from + 200), b.slice(Math.max(0, from - 60), from + 200)]);
    return JSON.parse(one);
  };
  const words = () => Array.from({ length: 1 + roll(5) }, () => pick(["Words with **bold** ones.", "- one\n- two", "## A title", "> quoted", "`code` and [a link](/about/)", "```js\nlet x = 1;\n```", "Ünï – “code”", "| a | b |\n| - | - |\n| 1 | 2 |"])).join("\n\n");
  for (let i = 0; i < 60; i++) {
    const { docs } = await ask("site"), doc = pick(docs), kind = roll(5);
    if (kind === 0) await ask("new", { kind: pick(["post", "page"]), title: pick(["A new one", "Ein Ärger", "Number " + i]) });
    else {
      const { source, hash } = await ask("doc?path=" + encodeURIComponent(doc.path));
      if (source === undefined) { wrong.push(["doc", doc.path]); break; }
      await ask("render", { markdown: words(), path: doc.path });
      await ask("save", { path: doc.path, base: hash, source: source.replace(/^(---\n[^]*?\n---\n)[^]*$/, (_, head) => head + "\n" + words() + "\n") });
    }
  }
  const files = all(dir).filter((name) => !name.startsWith("public")).sort();
  expect("redpen edit and the browser answer the same (A4)", wrong.slice(0, 2), []);
  expect("and have the same files (A4)", [web.list().sort(), files.filter((name) => !Buffer.from(web.read(name)).equals(fs.readFileSync(path.join(dir, name))))], [files, []]);
}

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
let trap = null, offline = false, down = false, packs = "", batches = "", server = true, served = "";
const calls = [];
/** Break the connection. In Playwright's WebKit for Linux its network process sometimes crashes from that, so there it is an answer that means the same. */
const cut = (req, res, begun) => { if (engine !== "webkit" || begun) return req.socket.destroy(); res.writeHead(502, { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Allow-Methods": "GET, POST, PATCH" }); res.end("{}"); };
/** GitHub's side of signing in: who may come in next, and the tokens that count now. */
const people = new Map(), letIn = { me: ["me/another", "me/only-read", "me/site"], you: [] };
let visitor = "me", instead = null, refusals = 0, renewals = 0, live = "", count = 0;
function login(req, send, body) {
  const url = new URL(req.url, "http://x"), form = new URLSearchParams(body);
  if (url.pathname === "/login/oauth/authorize") {
    const to = new URL(new URL(url.searchParams.get("redirect_uri")).pathname, home);
    to.searchParams.set("state", url.searchParams.get("state"));
    if (visitor) to.searchParams.set("code", visitor); else to.searchParams.set("error", "access_denied");
    return send.to(to.href);
  }
  if (refusals && refusals--) return send(429, "Too many requests");
  if (instead) return send(...instead);
  if (form.get("client_secret") !== "s3cr&t") return send(200, { error: "incorrect_client_credentials" });
  const old = form.get("grant_type") === "refresh_token";
  if (old && form.get("refresh_token") !== live) return send(200, { error: "bad_refresh_token" });
  if (old) renewals++;
  const who = old ? live.split("-")[1] : form.get("code"), token = "ghu_" + ++count;
  live = `r${count}-${who}`; people.set("Bearer " + token, who);
  send(200, { access_token: token, expires_in: 28800, refresh_token: live });
}
/** GitHub's side of Git's own language, which Git answers here too. `packs` says what goes wrong. */
function gitItself(req, res, body) {
  calls.push("git " + req.url);
  const token = Buffer.from(req.headers.authorization?.replace("Basic ", "") ?? "", "base64").toString().replace("x-access-token:", "Bearer "), type = { "Content-Type": "application/x-git-upload-pack-result" };
  seen = req.headers;
  if (packs === "old") { packs = ""; people.clear(); }
  if (packs === "ended" || token !== "Bearer good" && !people.has(token)) { res.writeHead(401, { "WWW-Authenticate": "Basic" }); return res.end("Bad credentials"); }
  if (packs === "down") { res.writeHead(502); return res.end(); }
  if (packs === "once") { packs = ""; res.writeHead(429); return res.end("Too many requests"); }
  if (packs === "busy") { res.writeHead(429, { "Retry-After": "600" }); return res.end("Too many requests"); }
  if (packs === "closed") { res.writeHead(403); return res.end("The organization closed this to apps."); }
  if (packs === "moved") { res.writeHead(301, { Location: "https://example.com/" }); return res.end(); }
  if (packs === "unknown") body = Buffer.from(body.toString().replace(/want \w{40}/, "want " + "1".repeat(40)));
  if (packs === "fewer") body = Buffer.from(body.toString().replace(/0032want \w{40}\n/, ""));
  const made = spawnSync("git", ["-c", "uploadpack.allowAnySHA1InWant=true", "upload-pack", "--stateless-rpc", bare], { env: { ...process.env, GIT_PROTOCOL: req.headers["git-protocol"] }, input: body, maxBuffer: 1e9 }).stdout;
  if (packs === "damaged") made[made.length >> 1] ^= 255;
  res.writeHead(200, type);
  if (packs === "cut") return res.write(made.subarray(0, made.length >> 1), () => cut(req, res, true));
  if (packs === "silent") return res.write(made.subarray(0, made.length >> 1));
  res.end(made);
}
let seen = null;
const github = http.createServer(async (req, res) => {
  const send = (status, body, type = "application/json", more = {}) => { if (send.lost) return cut(req, res); res.writeHead(status, { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Allow-Methods": "GET, POST, PATCH", "Access-Control-Expose-Headers": "Retry-After, X-RateLimit-Remaining, X-RateLimit-Reset", "Content-Type": type, ...more }); res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
  send.to = (address) => { res.writeHead(302, { Location: address }); res.end(); };
  if (req.method === "OPTIONS") return send(204, "");
  const parts = []; for await (const part of req) parts.push(part);
  if (offline) return cut(req, res);
  if (req.url.startsWith("/login/")) return login(req, send, Buffer.concat(parts).toString());
  if (req.url.endsWith("/git-upload-pack")) return gitItself(req, res, Buffer.concat(parts));
  const body = parts.length ? JSON.parse(Buffer.concat(parts)) : null;
  const url = new URL(req.url, "http://x"), at = url.pathname.replace("/repos/me/site", "");
  calls.push(req.method + " " + at);
  const mine = trap?.on.test(req.method + " " + at) ? trap : null;
  if (mine) { trap = null; await mine.before?.(); if (mine.drop) { mine.drop(body); return send(502, {}); } if (mine.refuse) return send(...mine.refuse); if (mine.lose) send.lost = true; }
  const who = req.headers.authorization === "Bearer good" ? "me" : people.get(req.headers.authorization);
  if (!who) return send(401, { message: "Bad credentials" });
  if (at === "/user") return send(200, { login: who, avatar_url: null });
  if (at === "/user/installations") return send(200, { installations: [{ id: 7, account: { login: "me" } }, { id: 8, account: { login: "closed" } }] });
  if (at.startsWith("/user/installations/8/")) return send(403, { message: "This installation has been suspended" });
  if (at.startsWith("/user/installations/")) return send(200, { repositories: (letIn[who] ?? []).map((full_name) => ({ full_name, private: full_name === "me/site", pushed_at: full_name === "me/site" ? "2026-12-01T00:00:00Z" : "2020-01-01T00:00:00Z", permissions: { push: full_name !== "me/only-read" } })) });
  if (at === "/graphql") {
    // As GitHub does it: no bytes, no long texts, and only a part of the answer when it is too much.
    const asked = [...body.query.matchAll(/(f\d+): object\(oid: "(\w+)"\)/g)];
    if (batches === "down" || batches === "less" && asked.length > 30) return send(502, {});
    if (batches === "none") return send(200, { data: { repository: null }, errors: [{ type: "FORBIDDEN", message: "Resource not accessible by integration" }] });
    if (batches === "full") return send(200, { data: { repository: Object.fromEntries(asked.map(([, name]) => [name, null])) }, errors: [{ type: "RESOURCE_LIMITS_EXCEEDED", message: "Resource limits for this query exceeded." }] });
    if (batches === "soon") return send(403, { message: "You have exceeded a secondary rate limit." });
    if (batches === "limit") return send(200, { data: null, errors: [{ type: "RATE_LIMITED", message: "API rate limit exceeded" }] });
    const all = spawnSync("git", ["cat-file", "--batch"], { cwd: bare, input: asked.map(([, , sha]) => sha + "\n").join(""), maxBuffer: 1e9 }).stdout, repository = {};
    let from = 0;
    for (const [, name] of asked) {
      const line = all.indexOf(10, from), size = Number(all.toString("utf8", from, line).split(" ")[2]), bytes = all.subarray(line + 1, line + 1 + size), isBinary = bytes.includes(0);
      from = line + 2 + size;
      repository[name] = Object.keys(repository).length < (batches === "few" ? 2 : 90) ? { isBinary, isTruncated: size > 512000, text: isBinary ? null : bytes.toString("utf8", 0, 512000).replace(/^\uFEFF/, "") } : batches === "part" ? { isBinary: null, isTruncated: false, text: null } : null;
    }
    return send(200, { data: { repository }, errors: asked.length > (batches === "few" ? 2 : 90) ? [{ type: "RESOURCE_LIMITS_EXCEEDED" }] : undefined });
  }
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
    if (at === "/git/refs") {
      if (spawnSync("git", ["show-ref", "--verify", "--quiet", body.ref], { cwd: bare }).status === 0) return send(422, { message: "Reference already exists" });
      try { run(["check-ref-format", body.ref]); run(["update-ref", body.ref, body.sha, "0".repeat(40)]); } catch { return send(422, { message: "Reference update failed" }); }
      return send(201, { ref: body.ref });
    }
    if (m = at.match(/^\/git\/refs\/heads\/(.+)$/)) {
      const old = line(["rev-parse", "refs/heads/" + m[1]]);
      try { if (!body.force) run(["merge-base", "--is-ancestor", old, body.sha]); } catch { return send(422, { message: "Update is not a fast forward" }); }
      run(["update-ref", "refs/heads/" + m[1], body.sha, old]);
      return send(200, {});
    }
  } catch { }
  send(404, { message: "Not Found" });
});
const TYPES = { ".html": "text/html", ".css": "text/css", ".svg": "image/svg+xml", ".js": "text/javascript", ".wasm": "application/wasm" };
/** The Worker with the sign-in and the editor's files, once it runs, and answers of it that are held back. */
let signin = null, options, holdBack = {};
/** What `_headers` says, and a script that somebody adds to the page on the way, as Cloudflare does with its statistics. */
const sure = Object.fromEntries([...fs.readFileSync(path.join(app, "_headers"), "utf8").matchAll(/^  ([\w-]+): (.*)$/gm)].map(([, name, value]) => [name.toLowerCase(), value]));
const added = (bytes, type) => type?.includes("html") ? Buffer.from(bytes + '<script src="data:text/javascript,document.documentElement.dataset.added=1"></script>') : bytes;
const host = http.createServer(async (req, res) => {
  if (down) return cut(req, res);
  if (signin) {
    // The browser is on http here, and Safari keeps no Secure cookies then.
    const plain = (text) => text.replaceAll("__Host-", "").replaceAll(" Secure;", "");
    const reply = await signin.dispatchFetch("https://" + req.headers.host + req.url, { method: req.method, redirect: "manual", ...req.method === "POST" && { body: Readable.toWeb(req), duplex: "half" }, headers: { ...req.headers, cookie: (req.headers.cookie ?? "").replace(/redpen-/g, "__Host-redpen-") } });
    const bytes = Buffer.from(await reply.arrayBuffer());
    await holdBack[req.url]?.();
    const { "content-length": _, ...given } = Object.fromEntries(reply.headers);
    res.writeHead(reply.status, { ...given, ...(req.url.startsWith("/auth/") ? {} : sure), "set-cookie": reply.headers.getSetCookie().map(plain) });
    return res.end(added(bytes, given["content-type"]));
  }
  if (packs === "full" && req.url.startsWith("/auth/git/")) { calls.push("git"); res.writeHead(429); return res.end("error code: 1027"); }
  if (!server && req.method === "POST") { res.writeHead(501); return res.end(); }
  if (server && req.url.startsWith("/auth/git/")) {
    const reply = await throughGit(new Request("https://edit.example" + req.url, { method: req.method, headers: Object.entries(req.headers).filter(([name]) => !/^(host|connection|content-length)$/.test(name)), body: req.method === "POST" ? Readable.toWeb(req) : undefined, duplex: "half" }), { GITHUB: api });
    res.writeHead(reply.status, Object.fromEntries(reply.headers));
    try { for await (const part of reply.body) res.write(part); res.end(); } catch { req.socket.destroy(); }
    return;
  }
  await holdBack[req.url]?.();
  // Cloudflare leaves `.html` out of an address.
  const name = path.join(app, new URL(req.url, "http://x").pathname.replace(/\/$/, "/index.html").replace(/\/newest$/, "$&.html"));
  if (!fs.existsSync(name)) { res.writeHead(404); return res.end(); }
  const type = TYPES[path.extname(name)] ?? "text/plain";
  res.writeHead(200, { ...sure, "Content-Type": type }); res.end(added(served === "mixed" && name.endsWith("/redpen.wasm") ? Buffer.concat([fs.readFileSync(name), Buffer.from([0])]) : name.endsWith("/sw.js") ? fs.readFileSync(name, "utf8").replace(/^const BUILD = .*/m, (line) => served ? `const BUILD = '${served}';` : line).replace(served === "kept" ? "await caches.delete(name)" : /$^/, "0") : fs.readFileSync(name), type));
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
/** The rules of docs/design.md, in a narrow window and in a wide one. */
const audit = fs.readFileSync(path.join(import.meta.dirname, "design-audit.js"), "utf8").replace(/^\/\/.*\n/, "");
const looks = async (name) => {
  const problems = [];
  for (const width of [320, 1280]) { await page.setViewportSize({ width, height: 860 }); problems.push(...await page.evaluate(`(${audit})({ editor: true })`)); await shot(`${name}-${width}`); }
  expect("the page follows the design rules: " + name, problems, []);
};
const shot = (name) => shots && page?.screenshot({ path: path.join(shots, name + ".png") });
const sign = async (token, dir = "site") => {
  await page.goto(`${home}/_web/?api=${encodeURIComponent(api)}`);
  await page.locator("#token").waitFor(); await page.evaluate(() => { document.querySelector("details").open = true; });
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
  await sign("bad");
  await page.getByText("GitHub does not accept the access token.").waitFor();
  await sign("good", "");
  await page.getByText("There is no site.yaml here").waitFor();
  let from = Date.now(); calls.length = 0;
  await sign("good");
  await page.waitForURL("**/_redpen/edit*"); await page.locator("#tree").getByText("Documentation").first().waitFor();
  console.log("     the first opening took", Date.now() - from, "ms and", calls.length, "requests");
  await page.locator("#branches select").waitFor();
  expect("the branch is shown (A3)", await page.locator("#branches select option:checked").textContent(), "main");
  {
    const lame = await context.newPage(), wrong = []; lame.on("pageerror", (error) => wrong.push(String(error)));
    await lame.addInitScript(() => { const real = fetch; if (!sessionStorage.again) globalThis.fetch = (...all) => String(all[0]).endsWith("/_web/api/place") ? Promise.resolve(new Response("{")) : real(...all); });
    await lame.goto(home + "/_redpen/edit"); await lame.locator("#toasts").getByText("The branch can’t be shown").waitFor({ timeout: 15000 });
    await lame.evaluate(() => { sessionStorage.again = "yes"; }); await lame.locator("#toasts button").click(); await lame.locator("#branches select").waitFor({ timeout: 15000 });
    expect("a question about the branch without an answer is said, and can be asked again", wrong, []); await lame.close();
  }
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 860 });
    if (width < 761 && !await page.locator("#branches").isVisible()) await page.click("#toggle-sidebar");
    await page.locator("#branches select").waitFor();
    const sizes = await page.evaluate(() => { const [branch, find, fresh] = ["#branches select", "#filter", "#new"].map((one) => document.querySelector(one).getBoundingClientRect()); return [branch.height === find.height && branch.width === find.width, branch.height >= (innerWidth < 761 ? 44 : 24), branch.top >= fresh.bottom && branch.bottom <= find.top]; });
    expect(`the list of branches is as large as the other fields, and covers nothing, at ${width} px`, sizes, [true, true, true]);
    await shot("branches-" + width);
  }
  await page.getByText("don’t run in a browser").waitFor();
  console.log("ok   the hooks that don't run are named (F4)");
  // New right after opening, and everything typed at once: the file gets its name while the editor looks at the site.
  await page.click("#new");
  await page.keyboard.type("Thought of it");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Before it is gone.");
  await page.waitForFunction(() => /thought-of-it\.md$/.test(document.querySelector("#where").title) && document.querySelector("#status").textContent === "Saved", null, { timeout: 15000 });
  const thought = await page.evaluate(async () => { const path = document.querySelector("#where").title, { source } = await (await fetch("/_redpen/api/doc?path=" + encodeURIComponent(path), { headers: { "X-Redpen-Edit": "1" } })).json(); return [path, source.split("---\n").at(-1).trim(), document.querySelector("#notice").hidden]; });
  expect("what New starts has its name and its text", thought.slice(1), ["Before it is gone.", true]);
  await ask("trash", { path: thought[0] });
  // The link that authors see on their site leads to the page in the editor.
  const fromSite = (page, more = "") => `${home}/_web/?api=${encodeURIComponent(api)}&repo=me%2Fsite&branch=main&dir=site&page=${encodeURIComponent(page)}${more}`, message = () => page.locator("#said p").textContent();
  await page.goto(fromSite("/docs/guides/components/")); await page.waitForURL(/_redpen.edit#/);
  await canvas().locator("main h1, article h1").first().waitFor();
  expect("the link on the site opens that page", decodeURIComponent(new URL(page.url()).hash), "#" + file);
  await page.goto(home + "/_web/start.css"); await page.goto(fromSite("/docs/guides/components/")); await page.waitForURL(/_redpen.edit#/);
  await page.goBack(); await sleep(500);
  expect("Back leads to where the link was", page.url(), home + "/_web/start.css");
  for (const wrong of ["/docs/gone/", "//evil.example/", "https://evil.example/docs/", "//", "/_redpen/edit", "/auth/start", "/style.css"]) {
    await page.goto(fromSite(wrong)); await page.getByText("has no file of its own in me/site (main)").waitFor();
    expect("a link to no page of the site says so: " + wrong, [(await message()).startsWith("The page " + wrong), new URL(page.url()).pathname, await page.locator("#old").isVisible()], [true, "/_web/", true]);
  }
  await openPage(file);
  await type(" Written in a browser.");
  await shot("editor");
  expect("nothing is online before Publish", log(), ["start"]);

  // A1: right after "Saved", the browser goes.
  const version = () => page.evaluate(async () => Number((await (await fetch("/_redpen/version")).text()).split("-")[1]));
  const was = await version();
  await context.close();
  // Nothing but this browser is there now (F1).
  down = offline = true;
  await launch();
  from = Date.now(); calls.length = 0;
  await openPage(file);
  down = offline = false;
  console.log("     opening it again took", Date.now() - from, "ms and", calls.length, "requests");
  expect("the text survives closing the browser (A1)", await canvas().getByText("Written in a browser.").count(), 1);
  expect("and the count of versions goes on", await version() > was, true);

  await go();
  expect("the list", await rows(), ["Your own components | " + file + " | Changed"]);
  await putOnline(); await online();
  expect("one commit with that file (A2)", [log(), git(bare, "show", "--name-only", "--format=", "main"), at(file).includes("Written in a browser.")], [["Update “Your own components”", "start"], "site/" + file, true]);

  // A5: another page, and another paragraph of the same page.
  theirs(index, (text) => text + "\nFrom somebody else.\n");
  theirs(file, (text) => text + "\nTheir last words.\n");
  await type(" Again.");
  await go(); await putOnline();
  await page.getByText("Somebody else put changes online meanwhile.").waitFor();
  await shot("joined");
  await putOnline(); await online();
  expect("both are online (A5)", [log().slice(0, 3), at(index).includes("From somebody else."), at(file).includes("Again."), at(file).includes("Their last words.")], [["Update “Your own components”", "theirs", "theirs"], true, true, true]);
  await openPage(index);
  expect("their text is in the editor", await canvas().getByText("From somebody else.").count(), 1);

  // F3: the same words.
  await openPage(file);
  await type(" Mine.");
  theirs(file, (text) => text.replace("Again.", "Again. Theirs."));
  let head = git(bare, "rev-parse", "main");
  await go(); await putOnline();
  await page.getByText("Somebody else changed the same text as you").waitFor();
  await shot("clash");
  const both = (await page.locator("#dialog .side pre").allInnerTexts()).map((one) => [one.includes("Again. Mine."), one.includes("Again. Theirs.")]);
  expect("both texts are shown, and nothing is online (F3)", [both, git(bare, "rev-parse", "main") === head], [[[true, false], [false, true]], true]);
  await page.getByLabel("Keep yours").check();
  await page.locator("#dialog button", { hasText: "Go on" }).click();
  await putOnline(); await online();
  expect("the chosen one is online, on top of theirs", [at(file).includes("Again. Mine."), at(file).includes("Again. Theirs."), git(bare, "rev-parse", "main~1") === head], [true, false, true]);

  // N1: somebody else is faster at every step.
  for (const on of [/^GET .git.ref/, /^POST .git.blobs/, /^POST .git.trees/, /^POST .git.commits/, /^PATCH/]) {
    await save(file, (text) => text + "\nStep " + on.source.length + on.source.slice(1, 4) + ".\n");
    trap = { on, before: () => theirs(index, (text) => text + "\nAt " + on.source.length + on.source.slice(1, 4) + ".\n") };
    const ends = [];
    for (let i = 0; i < 4 && ends.at(-1) !== "online"; i++) { const list = await publish(); ends.push((list.end === "listed" ? await publish({ token: list.token }) : list).end); }
    expect(`somebody else before ${on.source} (N1)`, [ends, at(index).includes("At " + on.source.length + on.source.slice(1, 4)), at(file).includes("Step " + on.source.length + on.source.slice(1, 4))], [on.source.startsWith("^GET") ? ["joined", "online"] : ["moved", "joined", "online"], true, true]);
  }
  expect("no commit of somebody else is lost (N1)", log().filter((one) => one === "theirs").length, pushed);

  // A2: what changes after the list was shown doesn't go along.
  await save(file, (text) => text + "\nListed.\n");
  const shown = await publish();
  await save(file, (text) => text + "\nNot listed.\n");
  expect("a change after the list stops the Publish (A2)", [(await publish({ token: shown.token })).end, at(file).includes("isted.")], ["moved", false]);

  // Two tabs, and things that happen while a Publish runs.
  const tab = async (job) => { const first = page; page = await context.newPage(); page.setDefaultTimeout(15000); try { return await job(); } finally { await page.close(); page = first; } };
  const held = (on) => { let go, came; const here = new Promise((done) => { came = done; }); trap = { on, before: () => { came(); return new Promise((done) => { go = done; }); } }; return { here, go: () => go() }; };
  const everything = async () => { const { token, files } = await publish(); return [files.map((one) => one.state + " " + one.path), (await publish({ token })).end]; };
  await everything();
  let hold = held(/^GET .git.trees/);
  await tab(async () => {
    await sign("good"); await hold.here;
    const first = context.pages().find((one) => one !== page && one.url().includes("/_redpen/edit")), mine = page;
    page = first; await save(file, (text) => text + "\nFrom the other tab.\n"); page = mine;
    hold.go();
    await page.getByText("Something was written meanwhile").waitFor();
  });
  expect("opening a site again leaves what another tab saves", (await publish()).files.map((one) => one.path), [file]);
  hold = held(/^PATCH/);
  let publishing = publish({ token: (await publish()).token });
  await hold.here;
  await ask("new", { kind: "page", title: "Late" });
  await tab(async () => { await sign("good"); await sleep(300); hold.go(); await page.waitForURL("**/_redpen/edit*").catch(() => {}); });
  expect("signing in during a Publish leaves later text", [(await publishing).end, (await publish()).files.map((one) => one.path)], ["online", ["content/pages/late.md"]]);
  hold = held(/^PATCH/);
  publishing = publish({ token: (await publish()).token });
  await hold.here;
  await ask("trash", { path: "content/pages/late.md" });
  hold.go();
  expect("a page deleted during its Publish goes with the next", [(await publishing).end, await everything(), git(bare, "ls-tree", "--name-only", "main", "site/content/pages/late.md")], ["online", [["gone content/pages/late.md"], "online"], ""]);
  const before = at(file);
  await save(file, (text) => text + "\nOops, secret.\n");
  await ask("new", { kind: "page", title: "Early" });
  const last = await publish();
  trap = { on: /^PATCH/, lose: true, before: () => { offline = true; } };
  const unsure = (await publish({ token: last.token })).end;
  await save(file, () => before + "\n");
  await ask("trash", { path: "content/pages/early.md" });
  const meanwhile = (await publish()).end;
  offline = false;
  expect("what is undone after a lost answer goes too", [unsure, meanwhile, await everything(), at(file).includes("Oops"), (await publish()).files], ["unsure", "unsure", [["changed " + file, "gone content/pages/early.md"], "online"], false, []]);

  // The same, but GitHub carries it out only after it said that the branch is as before.
  let late;
  await save(file, () => before + "\nToo soon.\n");
  await ask("new", { kind: "page", title: "Slow" });
  trap = { on: /^PATCH/, drop: (body) => { late = body.sha; } };
  const slow = (await publish({ token: (await publish()).token })).end;
  await save(file, () => before + "\n");
  await ask("trash", { path: "content/pages/slow.md" });
  await publish();
  git(bare, "update-ref", "refs/heads/main", late);
  expect("what is undone before a late Publish arrives goes too", [slow, await everything(), at(file).includes("Too soon."), (await publish()).files], ["failed", [["changed " + file, "gone content/pages/slow.md"], "online"], false, []]);

  // A site.yaml that this editor can't use doesn't come in.
  await save(file, (text) => text + "\nKept.\n");
  const config = at("site.yaml") + "\n";
  theirs("site.yaml", (text) => text + "\nredpen: 0.999.0\n");
  const stopped = await publish({ token: (await publish()).token });
  expect("a site.yaml for a newer redpen stays out (F5)", [stopped.end, stopped.why.includes("made for redpen 0.999.0"), (await publish()).files.map((one) => one.path)], ["failed", true, [file]]);
  theirs("site.yaml", () => config);
  expect("and when it is right again, all goes on", [(await publish({ token: (await publish()).token })).end, (await everything())[1]], [ "joined", "online"]);

  // The count on the page for opening a site is old.
  await tab(async () => {
    await page.goto(home + "/_web/"); await page.getByText("Everything is published.").waitFor();
    const mine = page; page = context.pages().find((one) => one !== page && one.url().includes("/_redpen/edit")); await save(file, (text) => text + "\nNot seen.\n"); page = mine;
    await page.click("#old button"); await page.getByText("Something was written meanwhile").waitFor();
  });
  expect("closing a site leaves what nobody was told about", (await publish()).files.length, 1);

  // The connection to the worker breaks, as it does when a part of the browser crashes.
  await everything();
  await context.addInitScript(() => { const plain = globalThis.fetch; globalThis.fetch = async (...all) => { const reply = await plain(...all); if (globalThis.breakNext && (all[0] + " " + all[1]?.body).includes(globalThis.breakNext)) { globalThis.breakNext = ""; throw new TypeError("Load failed"); } return reply; }; });
  await openPage(file);
  await save(file, (text) => text + "\nBroken off.\n");
  const broken = (await publish()).token, many = log().length;
  const lose = (what) => page.evaluate((one) => { globalThis.breakNext = one; }, what);
  await lose("api/site"); const reopened = await ask("site");
  await lose("token"); const said = (await publish({ token: broken })).end;
  expect("a question whose answer is lost is asked again, and a Publish says that it is not sure", [reopened.status, said, (await publish()).files, log().length - many, at(file).split("Broken off.").length], [200, "unsure", [], 1, 2]);
  await openPage(file);
  await save(file, (text) => text + "\nOnce more.\n");
  await canvas().getByText("Once more.").waitFor();
  await lose("api/publish"); await go(); await lose("token"); await putOnline();
  await page.locator("#dialog").getByText("so it may be online or not").waitFor();
  await page.keyboard.press("Escape");

  // The same, with the window closed.
  await everything(); await save(file, (text) => text + "\nWindow closed.\n");
  await canvas().getByText("Window closed.").waitFor();
  await go(); await lose("token"); const gate = held(/^PATCH/);
  await putOnline(); await gate.here; await page.keyboard.press("Escape"); gate.go();
  await page.locator(".toast", { hasText: "so it may be online or not" }).waitFor();
  await page.evaluate(() => document.querySelectorAll(".toast").forEach((one) => one.remove()));
  await everything();

  // A choice for an older state of the branch doesn't count any more.
  await save(file, (text) => text.replace("Window closed.", "Window closed. Choose one."));
  theirs(file, (text) => text.replace("Window closed.", "Window closed. Choose another."));
  const asked = await publish({ token: (await publish()).token }), choice = { bring: asked.head, sides: { [file]: "mine" } };
  const chosen = [(await publish(choice)).end, (await everything())[1], (await publish(choice)).end];
  expect("an old choice takes nothing back", [asked.end, chosen, at(file).includes("Choose one."), (await ask("doc?path=" + encodeURIComponent(file))).source.includes("Choose one.")], ["clash", ["joined", "online", "joined"], true, true]);

  // The branch goes back to before a Publish. The same text has to go online again.
  await everything();
  const back = git(bare, "rev-parse", "main"), plain = at(file);
  await save(file, (text) => text + "\nTaken back.\n");
  await everything();
  git(bare, "update-ref", "refs/heads/main", back);
  await save(file, (text) => text + "\nBring it.\n");
  await publish({ token: (await publish()).token });
  await save(file, () => plain + "\n\nTaken back.\n");
  const repeated = (await everything())[1];
  expect("what was taken back at GitHub goes online again", [repeated, at(file).includes("Taken back.")], ["online", true]);

  // Storage that fails. Only Chromium lets a test into the worker.
  if (engine === "chromium") {
    const worker = context.serviceWorkers()[0];
    await worker.evaluate(() => { self.old = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = () => { throw new Error("full"); }; });
    const status = [(await save(file, (text) => text + "\nNowhere.\n")).status, ...await Promise.all([1, 2, 3].map(async () => (await ask("doc?path=" + encodeURIComponent(file))).status))];
    await worker.evaluate(() => { IDBObjectStore.prototype.put = self.old; });
    // A question that came just before may still fail.
    let after; do after = await ask("doc?path=" + encodeURIComponent(file)); while (after.status === 500);
    expect("what can't be stored is never shown as saved (A1)", [status, after.source.includes("Nowhere.")], [[500, 500, 500, 500], true]);

    // A write that fails while a Publish with a lost answer is brought together with what somebody else did.
    await everything();
    await save(file, (text) => text + "\nLost one.\n");
    const { token } = await publish();
    trap = { on: /^PATCH/, lose: true, before: () => { offline = true; } };
    await publish({ token });
    offline = false;
    theirs(index, (text) => text + "\nBeside it.\n");
    hold = held(/^GET .git.trees/);
    const bringing = publish();
    await hold.here;
    await worker.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new Error("full"); }; });
    await save(file, (text) => text + "\nWhile full.\n");
    await worker.evaluate(() => { IDBObjectStore.prototype.put = self.old; });
    hold.go();
    const brought = (await bringing).end, { source } = await ask("doc?path=" + encodeURIComponent(file));
    expect("and it is not lost when changes are brought together", [brought, source.includes("Lost one."), source.includes("While full."), source.includes("\0")], ["joined", true, true, false]);

    // The browser stops the worker in the middle of a Publish, at each step, and GitHub may have done the step or not.
    // Chromium then asks the next worker the same, so this must be right twice as well.
    await everything(); await openPage(file);
    const stopper = await context.newCDPSession(page), stop = () => stopper.send("ServiceWorker.stopAllWorkers");
    await stopper.send("ServiceWorker.enable");
    for (const on of [/^GET .git.ref/, /^POST .git.blobs/, /^POST .git.trees/, /^POST .git.commits/, /^PATCH/]) for (const done of [true, false]) {
      const word = "Stopped at " + on.source.replace(/\W/g, "") + done;
      await save(file, (text) => text + "\n" + word + ".\n\nTo take back " + word + ".\n");
      const { token } = await publish(), commits = log().length;
      trap = { on, before: stop, ...done ? {} : { drop: () => {} } };
      const { end } = await publish({ token });
      await save(file, (text) => text.replace("\n\nTo take back " + word + ".", "") + "\nAfter.\n");
      const [listed, then] = await everything();
      expect(`stopped at ${on.source}, ${done ? "done" : "not done"} at GitHub: nothing is lost or put online twice`, [end, listed, then, at(file).includes(word), at(file).includes("To take back " + word), at(file).split(word).length, log().length - commits], ["online", ["changed " + file], "online", true, false, 2, 2]);
    }
    await stopper.detach();

    // The browser stops the worker. An open page hears of a change by another tab all the same.
    await everything(); await openPage(file);
    const cdp = await context.newCDPSession(page);
    await cdp.send("ServiceWorker.enable"); await cdp.send("ServiceWorker.stopAllWorkers");
    await tab(async () => { await page.goto(home + "/_redpen/edit"); await save(file, (text) => text + "\nHeard of it.\n"); });
    await canvas().getByText("Heard of it.").waitFor();
    console.log("ok   an open page hears of changes after the worker was stopped");

    // The draft that was written in last is first on the start page, also after the worker starts anew with files that have no time.
    await everything();
    const made = [];
    for (const title of ["Zulu", "Alpha", "Middle"]) { const { path } = await ask("new", { kind: "post", title }); made.push(path); await save(path, (text) => text + "\nBegins as " + title + ".\n"); }
    const begun = async () => (await ask("site")).drafts.slice(0, 3).map((one) => one.path + ": " + one.start), last = [2, 1, 0].map((i) => `${made[i]}: Begins as ${["Zulu", "Alpha", "Middle"][i]}.`);
    expect("the draft that was written in last is first", await begun(), last);
    await cdp.send("ServiceWorker.stopAllWorkers");
    expect("also after the browser stopped the editor", await begun(), last);
    await everything(); expect("and after a Publish", await begun(), last);
    await cdp.send("ServiceWorker.stopAllWorkers");
    expect("and when it is stopped then", await begun(), last);
    // Somebody else writes in one of them, which comes in with the next Publish.
    theirs(made[0], (text) => text + "\nAnd theirs.\n"); await save(file, (text) => text + "\nBrings it in.\n"); await everything(); await everything();
    const joined = [0, 2, 1].map((i) => `${made[i]}: Begins as ${["Zulu", "Alpha", "Middle"][i]}.`);
    expect("what somebody else wrote last is first", await begun(), joined);
    await cdp.send("ServiceWorker.stopAllWorkers");
    expect("and stays so", await begun(), joined);
    for (const path of made) await ask("trash", { path });
  }
  await everything();

  // F1: the connection goes.
  offline = true;
  await openPage(file);
  await type(" Offline.");
  await go(); await putOnline();
  await page.locator("#dialog", { hasText: "Nothing went online" }).getByText("GitHub does not answer.").waitFor();
  offline = false;
  await page.keyboard.press("Escape");
  await go(); await putOnline(); await online();
  expect("writing goes on without a connection (F1)", at(file).includes("Offline."), true);
  for (const [what, lost] of [["the last answer is lost", false], ["GitHub is away after the last step", true]]) {
    await save(file, (text) => text + "\nLost " + lost + ".\n");
    const before = log().length, { token } = await publish();
    trap = { on: /^PATCH/, lose: true, before: () => { if (lost) offline = true; } };
    const ends = [(await publish({ token })).end];
    offline = false;
    if (lost) { await save(file, (text) => text + "\nAnd more.\n"); ends.push((await publish({ token: (await publish()).token })).end); }
    expect(what + " (F1)", [ends, log().length - before, (await publish()).files], [lost ? ["unsure", "online"] : ["online"], lost ? 2 : 1, []]);
  }
  await save(file, (text) => text + "\nProtected.\n");
  trap = { on: /^PATCH/, refuse: [422, { message: "Changes must be made through a pull request." }] };
  const refused = await publish({ token: (await publish()).token });
  expect("a protected branch says so", [refused.end, refused.why], ["failed", "GitHub refused this: Changes must be made through a pull request."]);

  // GitHub's limits. The one for an hour says when it ends, and the one for a short time may say how long to wait.
  const clock = (time) => page.evaluate((time) => new Date(Math.ceil(time / 60000) * 60000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }), time), ends = Math.ceil(Date.now() / 1000) + 1500, limits = [];
  for (const refuse of [[403, { message: "API rate limit exceeded" }, undefined, { "X-RateLimit-Remaining": "0", "X-RateLimit-Reset": ends }], [403, { message: "You have exceeded a secondary rate limit." }, undefined, { "X-RateLimit-Remaining": "4000", "X-RateLimit-Reset": ends }],
    [429, { message: "Slow down" }, undefined, { "Retry-After": "600" }]]) { trap = { on: /./, refuse }; const { token } = await publish(); limits.push([(await publish({ token })).why, await clock(Date.now() + 600000)]); }
  expect("each of GitHub's limits is named, with when it ends", [limits[0][0], limits[1][0], limits[2][0].replace(limits[2][1], "TIME")], ["GitHub’s limit for one hour is reached. Try again after " + await clock(ends * 1000) + ".", "GitHub got too many requests within a short time. Try again in a few minutes.", "GitHub got too many requests within a short time. Try again after TIME."]);

  trap = { on: /^PATCH/, refuse: [403, { message: "Changes must be made through a pull request." }, undefined, { "X-RateLimit-Remaining": "0", "X-RateLimit-Reset": ends }] };
  expect("and is not blamed for what GitHub refuses for another reason", (await publish({ token: (await publish()).token })).why, "GitHub refused this: Changes must be made through a pull request.");

  // F2: the sign-in ends.
  trap = { on: /./, refuse: [401, { message: "Bad credentials" }] };
  expect("an ended token says so (F2)", (await publish({ token: (await publish()).token })).why.startsWith("GitHub does not accept the access token."), true);
  await sign("good");
  await page.waitForURL("**/_redpen/edit*");
  expect("the text is still there after signing in again (F2)", (await publish()).files.map((one) => one.path), [file]);

  // A picture, a file that Git ignores, and one that is a link.
  const added = await page.evaluate(async () => {
    const all = Object.assign(document.createElement("canvas"), { width: 2400, height: 1600 }), draw = all.getContext("2d"), data = draw.createImageData(2400, 1600);
    for (let i = 0; i < data.data.length; i += 4) { const x = i / 4 % 2400, y = i / 9600 | 0, noise = Math.random() * 24; data.data.set([x / 10 + noise, y / 8 + noise, 120 + 80 * Math.sin(x / 90) + noise, 255], i); }
    draw.putImageData(data, 0, 0);
    const blob = await new Promise((done) => all.toBlob(done, "image/jpeg", .95));
    const answer = await (await fetch("/_redpen/api/upload?name=Big%20one.jpg", { method: "POST", body: blob, headers: { "X-Redpen-Edit": "1" } })).json();
    return { ...answer, width: (await createImageBitmap(await (await fetch(answer.url)).blob())).width };
  });
  expect("a picture becomes smaller", [added.width, added.after < added.before], [1600, true]);
  await ask("new", { kind: "page", title: "Secret plan" });
  const list = await publish();
  expect("a file that Git ignores stays here", [list.ignored, list.files.map((one) => one.path)], [["content/pages/secret-plan.md"], [file, "static" + added.url]]);
  expect("and the rest goes (A2)", [(await publish({ token: list.token })).end, git(bare, "show", "--name-only", "--format=", "main").split("\n")], ["online", ["site/" + file, "site/static" + added.url]]);
  await save("content/docs/linked.md", (text) => text + "\nThrough a link.\n");
  const linked = await publish({ token: (await publish()).token });
  expect("a link is never written to", [linked.end, linked.why.includes("is a link")], ["failed", true]);
  expect("a picture of the site is fetched when redpen needs it", await page.evaluate(async () => { const src = [...new DOMParser().parseFromString(await (await fetch("/")).text(), "text/html").images].map((one) => one.getAttribute("src")).find((one) => /\.(png|jpe?g|webp)$/.test(one)); const info = await (await fetch("/_redpen/api/image?url=" + encodeURIComponent(src), { headers: { "X-Redpen-Edit": "1" } })).json(); const shown = await (await fetch(src)).blob(); return info.bytes === shown.size && (await createImageBitmap(shown)).width > 0; }), true);

  // A3: another branch, which has to wait for what is not published.
  await page.reload();
  await page.locator("#branches select option", { hasText: "new-look" }).waitFor({ state: "attached" });
  await page.selectOption("#branches select", "new-look");
  await page.getByText("that are not published yet").waitFor();
  await page.goto(home + "/_web/");
  await page.getByText("2 files are not published yet.").waitFor();
  // Who clicks twice has not read the question.
  await page.dblclick("#close"); await sleep(1000);
  expect("a double click gives nothing up", [await page.locator("#old .state").textContent(), (await ask("publish", {})).result.files.length], ["2 files are not published yet.", 1]);
  if (await page.locator("#close").isVisible()) await page.click("#close");
  await page.click("#keep"); await page.click("#close"); await page.click("#really");
  await page.locator("#old").waitFor({ state: "hidden" });
  await sign("good"); await page.waitForURL("**/_redpen/edit*");
  await page.locator("#branches select option", { hasText: "new-look" }).waitFor({ state: "attached" });
  await page.selectOption("#branches select", "new-look");
  await page.waitForFunction(() => document.querySelector("#branches select")?.selectedOptions[0].textContent === "new-look" && !document.querySelector("#branches select").disabled);
  head = git(bare, "rev-parse", "main");
  await openPage(index);
  await type(" On a branch.");
  await go(); await putOnline(); await online();
  expect("the branch that is shown gets the commit (A3)", [log("new-look").length, at(index, "new-look").includes("On a branch."), git(bare, "rev-parse", "main") === head], [2, true, true]);

  // A page of the other branch is still open.
  await openPage(index);
  await tab(async () => {
    await page.goto(home + "/_redpen/edit"); await page.locator("#branches select option", { hasText: "main" }).waitFor({ state: "attached" });
    await page.selectOption("#branches select", "main");
    await page.waitForFunction(() => document.querySelector("#branches select")?.selectedOptions[0].textContent === "main" && !document.querySelector("#branches select").disabled);
  });
  const p = canvas().locator("[contenteditable] p, p[contenteditable]").first(); await p.click(); await page.keyboard.type("Wrong place. ");
  await page.getByText("Another site or branch, or a newer editor, was opened in this browser").first().waitFor();
  expect("a page of another branch says so, and writes nothing", [(await page.locator("button", { hasText: "Keep mine" }).count()), await tab(async () => { await page.goto(home + "/_redpen/edit"); return (await publish()).files; })], [0, []]);
  await sign(""); await page.waitForURL("**/_redpen/edit*");
  expect("opening a site again keeps its token", (await publish()).end, "listed");

  // A new branch. What is not published goes along, and nothing is lost on the way.
  const mainHead = () => git(bare, "rev-parse", "main"), shownBranch = () => page.locator("#branches option:checked").textContent();
  const ownNew = async (name) => { await page.selectOption("#branches select", { label: "New branch…" }); await page.locator("#dialog input").fill(name); await page.locator("#dialog button.primary").click(); };
  await openPage(file); await type(" For a draft."); head = mainHead();
  await ownNew("new look");
  await page.getByText("There is already a branch “new-look”.").waitFor();
  await page.locator("#dialog input").fill("a..b"); await page.locator("#dialog button.primary").click();
  await page.getByText("can’t be the name of a branch").waitFor();
  await page.locator("#dialog input").fill("main"); await page.locator("#dialog button.primary").click();
  await page.getByText("There is already a branch “main”.").waitFor();
  expect("a branch that is there stays as it is, and a wrong name makes none", [git(bare, "branch", "--list", "a*"), await shownBranch()], ["", "main"]);
  await shot("new-branch");
  await tab(async () => {
    await openPage(index);
    const later = page; page = context.pages().find((one) => one !== later && one.url().includes("#" + encodeURIComponent(file)));
    // Its answer is lost, and it is there all the same.
    hold = held(/^POST .git.refs$/); trap.lose = true;
    await Promise.all([page.waitForNavigation(), (async () => { await page.locator("#dialog input").fill("drafts/one"); await page.locator("#dialog button.primary").click();
      await hold.here; await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); await sleep(100);
      expect("the window stays while a branch is made, and takes no second click", [await page.locator("#dialog").evaluate((one) => one.open), await page.locator("#dialog form").evaluate((one) => one.inert)], [true, true]);
      hold.go();
    })()]);
    await page.waitForFunction(() => document.querySelector("#branches select")?.selectedOptions[0].textContent === "drafts/one");
    page = later;
    const q = canvas().locator("[contenteditable] p, p[contenteditable]").first(); await q.click(); await page.keyboard.type("Too late. ");
    await page.getByText("Another site or branch, or a newer editor, was opened in this browser").first().waitFor();
  });
  expect("a new branch begins where the old one was", [git(bare, "rev-parse", "drafts/one") === head, (await publish()).files.map((one) => one.path)], [true, [file]]);
  await everything();
  expect("and gets what was not published, while the old one stays", [at(file, "drafts/one").includes("For a draft."), at(index, "drafts/one").includes("Too late."), mainHead() === head], [true, false, true]);
  const own = (action, body) => page.evaluate(async ([action, body]) => { const reply = await fetch("/_web/api/" + action, { method: "POST", body: JSON.stringify(body), headers: { "X-Redpen-Edit": "1" } }); return { status: reply.status, ...await reply.json() }; }, [action, body]);
  const siteId = () => page.evaluate(async () => (await (await fetch("/_redpen/edit/app.js")).text()).match(/const SITE = '(.*)'/)[1]);
  // A Publish that waits while another tab makes a branch.
  await save(file, (text) => text + "\nWaits.\n");
  const ticket = (await publish()).token, oldId = await siteId(), tip = git(bare, "rev-parse", "drafts/one");
  hold = held(/^POST .git.refs$/);
  const making = own("branch", { make: "drafts/three", id: oldId }); await hold.here;
  const waiting = publish({ token: ticket }), twice = own("branch", { make: "drafts/three", id: oldId }); await sleep(200); hold.go();
  expect("a new branch that is asked for twice is made once", [(await making).status, (await twice).status], [200, 200]);
  expect("a Publish that waited goes to no branch", [(await waiting).end, git(bare, "rev-parse", "drafts/one") === tip, git(bare, "rev-parse", "drafts/three") === tip], ["failed", true, true]);
  expect("an old page makes no branch of what is open now", [(await own("branch", { make: "drafts/four", id: oldId })).error?.includes("Another site or branch"), git(bare, "branch", "--list", "drafts/four")], [true, ""]);
  await openPage(file);
  expect("what it had is still there to publish", (await everything())[0], ["changed " + file]);
  trap = { on: /^PATCH/, drop: () => {} };
  await save(file, (text) => text + "\nMaybe.\n"); await publish({ token: (await publish()).token });
  expect("no new branch while it is not known how a Publish ended", [(await own("branch", { make: "drafts/two", id: await siteId() })).error?.includes("Press Publish again first"), git(bare, "branch", "--list", "drafts/two")], [true, ""]);
  await everything();
  await save(file, (text) => text + "\nStays.\n");

  // On the page with the sites.
  await page.goto(`${home}/_web/?api=${encodeURIComponent(api)}`); await page.locator("#token").waitFor();
  await page.fill("[name=repo]", "me/site"); await page.fill("[name=token]", "good"); await page.click("summary"); await page.fill("[name=dir]", "site");
  await page.locator("[name=branch] option", { hasText: "new-look" }).waitFor({ state: "attached" });
  expect("the branches are a list, the default one first", await page.locator("[name=branch] option").allTextContents(), ["main (default)", "drafts/one", "drafts/three", "new-look", "New branch…"]);
  // The default one is meant, and not the one that is open.
  await page.selectOption("[name=branch]", { label: "main (default)" }); await page.getByRole("button", { name: "Open", exact: true }).click();
  await page.getByText("There are changes to me/site (drafts/three)").waitFor();
  trap = { on: /^GET .branches/, refuse: [500, {}] };
  await page.reload(); await page.locator("#token").waitFor(); await page.fill("[name=repo]", "me/site"); await page.fill("[name=token]", "good"); await page.click("summary"); await page.fill("[name=dir]", "site");
  await page.locator("#unlisted").waitFor();
  await page.selectOption("[name=branch]", { label: "Default branch" }); await page.getByRole("button", { name: "Open", exact: true }).click();
  await page.getByText("There are changes to me/site (drafts/three)").waitFor();
  console.log("ok   the default branch is meant even when the list did not come");
  await page.fill("[name=token]", "bad"); await page.press("[name=token]", "Tab"); await page.locator("#unlisted").waitFor();
  await page.fill("[name=token]", "good"); await page.press("[name=token]", "Tab"); await page.locator("#unlisted").waitFor({ state: "hidden" });
  await page.click("summary"); await page.click("summary");
  await page.selectOption("[name=branch]", { label: "New branch…" }); await page.fill("[name=make]", "new-look");
  expect("the name of a branch that is there is not taken", await page.locator("[name=make]").evaluate((one) => [one.checkValidity(), one.validationMessage.includes("already")]), [false, true]);
  await page.click("#close"); await page.locator("#really:enabled").click(); await page.locator("#old").waitFor({ state: "hidden" });
  await page.selectOption("[name=branch]", { label: "New branch…" }); await page.fill("[name=make]", ""); await page.locator("[name=make]").pressSequentially("from main");
  await shot("new-branch-start");
  trap = { on: /^GET .git.trees/, refuse: [500, {}] };
  await page.getByRole("button", { name: "Create and open" }).click(); await page.getByText("GitHub does not answer").waitFor();
  expect("a site that does not open gets no branch", git(bare, "branch", "--list", "from-main"), "");
  await page.getByRole("button", { name: "Create and open" }).click(); await page.waitForURL("**/_redpen/edit*");
  await page.waitForFunction(() => document.querySelector("#branches select")?.selectedOptions[0].textContent === "from-main");
  expect("a new branch on the page with the sites is a copy of the default one", git(bare, "rev-parse", "from-main") === mainHead(), true);

  // N3 and N4.
  const view = await context.newPage();
  for (const where of ["/thief.html", "/thief.svg"]) {
    await view.goto(home + where);
    expect("no script of the site runs: " + where + " (N3)", [(await view.content()).includes("dataset.stolen"), await view.evaluate(() => document.documentElement.dataset.stolen ?? null)], [true, null]);
  }
  for (const where of ["/_web/", "/_web/?again"]) {
    await view.goto(home + where);
    expect("no script runs that was added on the way: " + where + " (N3)", [(await view.content()).includes("dataset.added"), await view.evaluate(() => document.documentElement.dataset.added ?? null)], [true, null]);
  }
  // The plain address is that of the editor, and its own pages still lead to the home page of the site.
  await view.goto("about:blank"); await view.goto(home + "/"); await view.locator("#site-title").waitFor();
  const [front] = await Promise.all([context.waitForEvent("page"), view.click("#welcome a[target=_blank]")]);
  await front.waitForLoadState("domcontentloaded"); const landed = new URL(front.url()).pathname; await front.reload({ waitUntil: "domcontentloaded" });
  expect("the plain address opens the editor, and “View the site” its home page", [new URL(view.url()).pathname, landed, new URL(front.url()).pathname], ["/_redpen/edit", "/", "/"]);
  await front.close();
  const rules = Object.fromEntries(fs.readFileSync(path.join(app, "_headers"), "utf8").split(/^(?=\/)/m).slice(1).map((rule) => [rule.split("\n")[0], rule.includes("no-transform")]));
  expect("Cloudflare is told to add none to pages, and may compress the rest", rules, { "/*": false, "/": true, "/_web/": true, "/_web/newest": true });
  expect("nothing answers without the header (N4)", await page.evaluate(async () => [(await fetch("/_web/api/place")).status, (await fetch("/_redpen/api/publish", { method: "POST", body: "{}" })).status]), [403, 403]);

  // Many files in one answer of Git, and one by one where the editor has no server of its own.
  const posts = Number(process.env.POSTS ?? 300), odd = { "latin.txt": Buffer.from("caf\xe9", "latin1"), "mark.txt": Buffer.from("\uFEFFmark"), "lines.txt": Buffer.from("a\r\nb\r\n"), "empty.txt": Buffer.alloc(0), "bytes.txt": Buffer.from([1, 0, 2]), "long.txt": Buffer.from("0123456789".repeat(60000)) };
  git(other, "checkout", "-q", "-B", "large", "origin/main");
  fs.mkdirSync(inSite("content/posts"), { recursive: true });
  for (let i = 0; i < posts; i++) fs.writeFileSync(inSite(`content/posts/many-${i}.md`), `---\ntitle: Post ${i}\ndescription: Number ${i}.\ndate: 2026-01-0${1 + i % 9}\n---\n\n` + `Words of post ${i} with **bold** ones. `.repeat(40) + "\n");
  for (const [name, bytes] of Object.entries(odd)) fs.writeFileSync(inSite("static/" + name), bytes);
  const texts = Object.fromEntries(Array.from({ length: posts }, (_, i) => [`content/posts/many-${i}.md`, fs.readFileSync(inSite(`content/posts/many-${i}.md`), "utf8")]));
  git(other, "add", "-A"); git(other, "commit", "-qm", "many"); git(other, "push", "-q", "-f", "origin", "large"); git(other, "checkout", "-q", "main");
  const change = async (branch) => page.evaluate(async (branch) => { const from = performance.now(), reply = await fetch("/_web/api/branch", { method: "POST", headers: { "X-Redpen-Edit": "1" }, body: JSON.stringify({ branch }) }); return [reply.status, performance.now() - from, (await reply.json()).error]; }, branch);
  const forget = () => page.evaluate(() => new Promise((done) => { const ask = indexedDB.open("redpen-editor"); ask.onsuccess = () => { const change = ask.result.transaction("kept", "readwrite"); change.objectStore("kept").delete(IDBKeyRange.bound("blob:", "blob;")); change.oncomplete = () => { ask.result.close(); done(); }; }; }));
  const counted = () => [calls.filter((one) => one.startsWith("git")).length, calls.filter((one) => one.startsWith("GET /git/blobs/")).length, calls.filter((one) => one.endsWith("/graphql")).length];
  await page.goto(home + "/_web/"); await everything();
  // The person reads what went wrong, what is open stays, and no flood of single requests follows. A few files, such as
  // `.gitignore`, are asked for by themselves.
  for (const [mode, words] of [["down", "GitHub does not answer"], ["cut", "GitHub does not answer"], ["silent", "GitHub does not answer"], ["moved", "another name or owner now"], ["ended", "does not accept the access token"],
    ["closed", "GitHub refused this: The organization closed this to apps."], ["unknown", "GitHub refused this: upload-pack: not our ref"], ["fewer", "did not send the files as it has them"], ["damaged", "did not send the files as it has them"]]) {
    await forget(); calls.length = 0; packs = mode;
    const [status, , why] = await change("large");
    packs = "";
    expect("many files at once, " + mode, [status, why.includes(words) || why, counted()[0], counted()[1] < 4, (await publish()).files], [409, true, 1, true, []]);
  }
  for (const mode of ["", "busy", "full", "less", "part", "few", "down", "no server"]) {
    await change("main"); await forget();
    calls.length = 0; server = mode !== "no server"; packs = { busy: "busy", full: "full", less: "busy", part: "busy", few: "busy", down: "busy" }[mode] ?? ""; batches = ["less", "part", "few", "down"].includes(mode) ? mode : "";
    // Where GitHub gives nothing or too little at once, a few hundred files still come one by one.
    const oneByOne = ["few", "down"].includes(mode);
    const [status, took] = await change("large"), [many, single, straight] = counted();
    server = true; packs = batches = "";
    const wrong = await page.evaluate(async ([odd, posts]) => {
      const wrong = [];
      for (const [name, bytes] of Object.entries(odd)) if (String(new Uint8Array(await (await fetch("/" + name)).arrayBuffer())) !== String(bytes)) wrong.push(name);
      for (const [path, text] of Object.entries(posts)) if ((await (await fetch("/_redpen/api/doc?path=" + path, { headers: { "X-Redpen-Edit": "1" } })).json()).source !== text) wrong.push(path);
      return wrong;
    }, [Object.fromEntries(Object.entries(odd).map(([name, bytes]) => [name, [...bytes]])), texts]);
    console.log(`     opening ${posts} posts more took ${Math.round(took)} ms, ${many} requests for Git, ${straight} straight to GitHub, and ${single} for one file`);
    expect("many files are the ones at GitHub" + (mode && ", also straight from there: " + mode), [status, wrong, (await publish()).files, oneByOne ? single > 200 : single < 12, mode ? straight > 0 && straight < 60 && many < 2 : many === 1 && !straight], [200, [], [], true, true]);
  }
  git(other, "checkout", "-q", "-B", "larger", "origin/main"); for (let i = 0; i < 650; i++) fs.writeFileSync(inSite(`static/many-${i}.txt`), Buffer.from([0, i >> 8, i & 255]));
  git(other, "add", "-A"); git(other, "commit", "-qm", "x"); git(other, "push", "-q", "-f", "origin", "larger"); git(other, "checkout", "-q", "main");
  await forget(); calls.length = 0; server = false;
  const [tooMany, , reason] = await change("larger");
  server = true;
  expect("GitHub is not asked for very many files one by one", [tooMany, reason.includes("only one by one"), counted()[1] < 4], [409, true, true]);
  // GitHub refuses the address of the editor's server: the files come straight from GitHub, or the person reads why not.
  for (const [mode, words] of [["down", "GitHub does not answer"], ["soon", "Try again in a few minutes"], ["limit", "limit for one hour"], ["none", "GitHub refused this: Resource not accessible"], ["full", "Resource limits"]]) {
    await forget(); calls.length = 0; packs = "busy"; batches = mode;
    const [status, , why] = await change("larger");
    packs = batches = "";
    expect("nor straight from GitHub, " + mode, [status, why.includes(words) || why, counted()[1] < 4, counted()[2] < 50, (await publish()).files], [409, true, true, true, []]);
  }
  // When GitHub asks for fewer requests, a few hundred files are no reason for more of them.
  await forget(); calls.length = 0; packs = "busy"; batches = "soon";
  const [fewer] = await change("large");
  packs = batches = "";
  expect("nor one by one when GitHub asks for fewer requests", [fewer, counted()[1] < 12], [409, true]);
  git(other, "checkout", "-q", "-B", "like-a-mark", "origin/large"); fs.writeFileSync(inSite("static/x.txt"), "redpen: this file is at GitHub, as " + "a".repeat(40));
  git(other, "add", "-A"); git(other, "commit", "-qm", "x"); git(other, "push", "-q", "-f", "origin", "like-a-mark"); git(other, "checkout", "-q", "main");
  await forget();
  expect("a file that looks like what stands for a picture here keeps no site from opening", (await change("like-a-mark"))[0], 200);
  expect("GitHub gets nothing that it does not need", [Object.keys(seen).filter((name) => /cookie|redpen|origin|referer/.test(name)), seen["git-protocol"]], [[], "version=2"]);
  await change("main");

  const crash = (wasm) => { const engine = new Engine(); engine.wasm = { memory: {}, ...wasm }; try { engine.call("rp_list"); } catch (error) { return [engine.dead, error.message]; } };
  expect("a crash says its cause", [crash({ rp_list() { throw new Error("unreachable"); } }), crash({})].map(([dead, why]) => [dead, why.split("The cause: ")[1]]), [[true, "unreachable (rp_list)."], [true, "parts of two versions (rp_list)."]]);

  // A newer editor. The browser would show the older one until all tabs are closed, and then once more.
  // A browser counts a closed tab a little longer.
  await view.close(); await sleep(1000);
  const inUse = () => page.evaluate(() => caches.keys()), waits = () => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()).waiting), until = async (name) => { for (let i = 0; i < 100 && String(await inUse().catch(() => "")) !== "redpen-" + name; i++) await sleep(100); for (;;) try { return await inUse(); } catch { await sleep(200); } };
  await openPage(file); await save(file, (text) => text + "\nWritten in the older editor.\n");
  await page.goto("about:blank"); served = "newer";
  await page.goto(home + "/_web/");
  expect("one visit brings a newer editor", await until("newer"), ["redpen-newer"]);
  await page.locator("#old, form").first().waitFor({ state: "attached" });
  await openPage(file);
  expect("with what was written in the older one", (await publish()).files.map((one) => one.path), [file]);
  const coming = async (name) => { served = name; await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update().catch(() => {}); }); for (let i = 0; i < 100 && !await waits().catch(() => false); i++) await sleep(100); };
  const drawn = (one) => one.frameLocator("#page").locator("main h1, article h1").first().waitFor();
  await openPage(file); await page.evaluate(() => { globalThis.changed = 0; navigator.serviceWorker.addEventListener("controllerchange", () => { changed++; }); });
  served = "mixed"; await page.evaluate(async () => { const all = await navigator.serviceWorker.getRegistration(), end = new Promise((done) => all.addEventListener("updatefound", () => { const one = all.installing; one.addEventListener("statechange", () => done()); })); await all.update().catch(() => {}); await end; });
  expect("a version whose files are not all its own is not used", await waits(), false);
  await coming("newest");
  const second = await context.newPage(); second.setDefaultTimeout(15000); await second.goto(`${home}/_redpen/edit#${encodeURIComponent(index)}`); await drawn(second); await sleep(1500);
  expect("but not while another tab has the older one", [await page.evaluate(() => changed), (await inUse()).includes("redpen-newer"), await waits()], [0, true, true]);
  await save(file, (text) => text + "\nAlso in the older editor.\n"); await page.reload(); await drawn(page); await second.reload(); await drawn(second);
  await page.goto(home + "/_web/"); await page.locator("#version").filter({ hasText: "Version newer" }).waitFor(); await sleep(1000);
  expect("also when the other one shows the page for opening a site", [(await inUse()).includes("redpen-newer"), await waits()], [true, true]);
  await drawn(second);
  await second.close(); await sleep(3000);
  await page.goto(`${home}/_redpen/edit#${encodeURIComponent(file)}`);
  expect("then the next page that is loaded brings it", await until("newest"), ["redpen-newest"]);
  await canvas().getByText("Also in the older editor.").waitFor();
  expect("and it is the page that was asked for", new URL(page.url()).hash, "#" + encodeURIComponent(file));
  await page.goto(home + "/_web/");
  expect("the page says which version it is", await page.locator("#version").filter({ hasText: /./ }).textContent(), "Version newest");
  // The newer one can't begin while the older one still answers, and then nobody asks it about the tabs again.
  await openPage(file); await save(file, (text) => text + "\nPublished during an update.\n"); await coming("late");
  {
    const slow = held(/^PATCH/), before = mainHead(), token = (await publish()).token;
    publish({ token }).catch(() => {}); await slow.here;
    await page.reload(); await drawn(page); await page.evaluate(() => { globalThis.changed = 0; navigator.serviceWorker.addEventListener("controllerchange", () => { changed++; }); });
    slow.go(); for (let i = 0; i < 50 && mainHead() === before; i++) await sleep(100); await sleep(1500);
    const third = await context.newPage(); third.setDefaultTimeout(15000); await third.goto(`${home}/_redpen/edit#${encodeURIComponent(index)}`); await drawn(third);
    const quiet = await page.evaluate(() => changed); await page.reload(); await drawn(page);
    expect("nor while a Publish runs", [quiet, mainHead() !== before, (await inUse()).includes("redpen-newest"), await waits()], [0, true, true, true]);
    await third.close();
  }
  await sleep(3000); await openPage(file);
  expect("and it comes afterwards", await until("late"), ["redpen-late"]);
  // The page that replaces an older version, also one that can't give way: this one here never asks for the newer.
  {
    const title = () => page.locator("#version").filter({ hasText: "Version" }).textContent();
    await page.goto(home + "/_web/newest"); await page.waitForURL("**/_web/");
    expect("where nothing is newer, the page for the newest editor opens the start page", await title(), "Version late");
    served = "stuck"; await page.goto(home + "/_web/newest"); await page.waitForURL("**/_web/"); expect("it brings a newer one", [await title(), await until("stuck")], ["Version stuck", ["redpen-stuck"]]);
    await openPage(file); await save(file, (text) => text + "\nWritten while stuck.\n");
    await page.goto(home + "/_web/"); const beside = await context.newPage(); beside.setDefaultTimeout(15000); await beside.goto(`${home}/_redpen/edit#${encodeURIComponent(file)}`); await drawn(beside);
    // Without its script, and when nothing comes, the page still says what to do.
    for (const lost of ["/_web/newest.js", "/sw.js"]) { let free; const held = new Promise((done) => { free = done; }); holdBack[lost] = () => held; await page.goto(home + "/_web/newest", { waitUntil: "commit" }); await page.getByText(lost === "/sw.js" ? "This takes longer than usual." : "load the page again").waitFor({ timeout: 30000 }); delete holdBack[lost]; free(); await sleep(1000); await page.goto("about:blank"); }
    served = "free"; await page.goto(home + "/_web/newest"); await page.getByText("The editor is open in another tab.").waitFor();
    for (const colorScheme of ["dark", "light"]) { await page.emulateMedia({ colorScheme }); await looks("newest-" + colorScheme); }
    expect("but not under an open editor", (await inUse()).includes("redpen-stuck"), true);
    await beside.close(); await sleep(3000);
    // Firefox goes on by itself when the other tab is closed.
    if (!page.url().endsWith("/_web/")) await page.getByRole("button", { name: "Try again" }).click({ timeout: 3000 }).catch(() => {});
    await page.waitForURL("**/_web/");
    expect("and when that is closed, it does", [await title(), await until("free")], ["Version free", ["redpen-free"]]);
    await openPage(file); await canvas().getByText("Written while stuck.").waitFor();
  }
  // As on a telephone that stopped the worker while it was removing the files of an older version.
  await openPage(file); await everything(); served = "kept";
  await page.evaluate(async () => { const old = await caches.open("redpen-a"), now = await caches.open("redpen-free"); for (const name of ["/_web/redpen.wasm", "/_web/start.css"]) await old.put(name, new Response("old")); const all = await Promise.all((await now.keys()).map(async (one) => [one, await now.match(one)])); await caches.delete("redpen-free"); for (const [name, one] of all) await (await caches.open("redpen-free")).put(name, one); await (await navigator.serviceWorker.getRegistration()).update(); });
  for (let i = 0; i < 100 && !await waits().catch(() => false); i++) await sleep(100);
  await openPage(file);
  await forget();
  expect("files of an older version that were left are not used", [(await change("new-look"))[0], (await change("main"))[0], await page.evaluate(async () => (await (await fetch("/_web/start.css")).text()) !== "old"), (await inUse()).sort()], [200, 200, true, ["redpen-a", "redpen-free", "redpen-kept"]]);
  served = "last"; await page.goto(home + "/_web/");
  expect("and go with the next version", await until("last"), ["redpen-last"]);
  // The page loads itself again for it, which must be over before it is sent elsewhere.
  await page.locator("#version").filter({ hasText: "Version last" }).waitFor(); await page.waitForLoadState();
  served = "";

  // Signing in, with the Worker as Cloudflare runs it, in a browser that knows nothing yet.
  if (process.env.SIGNIN) {
    const { Miniflare } = createRequire(import.meta.url)(path.resolve(process.env.MINIFLARE)), from = path.resolve(process.env.SIGNIN), part = (type, name) => ({ type, path: name, contents: fs.readFileSync(path.join(from, name), type === "ESModule" ? "utf8" : null) });
    options = { modules: [part("ESModule", "worker.js"), part("ESModule", "git.js"), part("ESModule", "blood-worker.min.js"), part("CompiledWasm", "signin.wasm")], compatibilityDate: "2026-06-01", bindings: { CLIENT_ID: "Iv1", CLIENT_SECRET: "s3cr&t", APP: "redpen-test", GITHUB: api },
      // As wrangler.toml says.
      assets: { directory: app, binding: "ASSETS", routerConfig: { has_user_worker: true, static_routing: { user_worker: ["/auth/*"] } }, assetConfig: {} } };
    signin = new Miniflare(options);
    expect("wrangler.toml sends the sign-in to the Worker", /^run_worker_first = \["\/auth\/\*"\]$/m.test(fs.readFileSync(path.join(from, "wrangler.toml"), "utf8")), true);
    const server = async (where, options = {}) => { const reply = await signin.dispatchFetch("https://edit.example/auth/" + where, { redirect: "manual", ...options }); return [reply.status, reply.headers.get("location") ?? await reply.text(), reply.headers.getSetCookie()]; };
    const begun = await server("start"), way = begun[2][0], state = new URL(begun[1]).searchParams.get("state"), other = new URL((await server("start"))[1]).searchParams.get("state");
    expect("each sign-in has a state of its own, in a cookie that no script and no other website gets", [state !== other, /^__Host-redpen-way=.*; Path=\/; Secure; HttpOnly; SameSite=Lax/.test(way)], [true, true]);
    const cookie = way.split(";")[0];
    expect("a sign-in that began elsewhere is refused", [(await server("callback?code=me&state=" + other, { headers: { cookie } }))[1], (await server("callback?code=me&state=" + state))[1], count], ["/_web/?signin=old", "/_web/?signin=old", 0]);
    // GitHub refuses two addresses of the server, and takes the third.
    refusals = 2;
    const ended = await server("callback?code=me&state=" + state, { headers: { cookie } }), kept = ended[2].find((one) => one.startsWith("__Host-redpen-in="));
    expect("the long-lived part is only in a cookie", [ended[1], /Secure; HttpOnly; SameSite=Strict/.test(kept)], ["/_web/?signin=done", true]);
    expect("a sign-in goes on from another address when GitHub refuses one", [refusals, count], [0, 1]);
    const mine = { cookie: kept.split(";")[0] };
    expect("another website gets no token, and signs nobody out", [(await server("token", { method: "POST", headers: mine }))[0], (await server("out", { method: "POST", headers: mine })).filter((_, i) => i !== 1)], [403, [403, []]]);
    expect("and no method but POST", (await server("token", { headers: { ...mine, "x-redpen-edit": "1" } }))[0], 404);
    const given = await server("token", { method: "POST", headers: { ...mine, "x-redpen-edit": "1" } });
    const passed = async (where, method = "POST", headers = { "x-redpen-edit": "1", authorization: "Bearer ghu_old" }) => { calls.length = 0; return [(await server("git/" + where, { method, headers: { ...mine, ...headers }, ...method === "POST" && { body: "0000" } }))[0], calls.length]; };
    expect("another website gets no files through the Worker, and nobody anything but reading (N4)", [await passed("me/site", "POST", {}), await passed("me/site", "GET"), await passed("me/site.git/git-receive-pack"), await passed("me/..%2f..%2flogin"), await passed("me"), await passed("me/site", "POST", { "x-redpen-edit": "1", authorization: "" })], [[403, 0], [403, 0], [404, 0], [404, 0], [404, 0], [401, 0]]);
    packs = "once"; expect("files come from another address when GitHub refuses one", await passed("me/site", "POST", { "x-redpen-edit": "1", authorization: "Bearer good" }), [200, 2]);
    expect("and GitHub gets no cookie of the sign-in (N2)", [await passed("me/site"), "cookie" in seen], [[401, 1], false]);
    expect("the editor does, and the cookie moves on", [JSON.parse(given[1]).token, given[2][0].startsWith(mine.cookie)], ["ghu_2", false]);
    offline = true;
    const away = await server("token", { method: "POST", headers: { cookie: given[2][0].split(";")[0], "x-redpen-edit": "1" } });
    offline = false;
    expect("when GitHub is away, the cookie stays", [away[0], away[2]], [502, []]);
    const over = await server("token", { method: "POST", headers: { ...mine, "x-redpen-edit": "1" } });
    expect("an old cookie is taken away", [over[0], /redpen-in=;.*Max-Age=0/.test(over[2][0])], [401, true]);
    // The access token may be in one answer. The cookies that no script can read have the long-lived one.
    const out = await server("out", { method: "POST", headers: { ...mine, "x-redpen-edit": "1" } }), what = await server("app", { headers: { ...mine, "x-redpen-edit": "1" } });
    const all = { begun, ended, given, away, over, out, what }, holding = (what, part) => Object.keys(all).filter((name) => JSON.stringify(part(all[name])).includes(what));
    expect("no answer has the secret, a long-lived token that a script can read, or the access token where it is not asked for (N2)",
      [holding("s3cr", (one) => one), holding("-me", (one) => one.slice(0, 2)), holding("ghu_", (one) => one), holding("-me", (one) => one[2])], [[], [], ["given"], ["ended", "given"]]);

    const answers = [];
    for (instead of [[429, "Too many requests"], [503, "A page with an error. ".repeat(9000)], [200, "<html>"]]) answers.push((await server("callback?code=me&state=" + state, { headers: { cookie } }))[1]);
    instead = null; offline = true; answers.push((await server("callback?code=me&state=" + state, { headers: { cookie } }))[1]); offline = false;
    expect("a sign-in that GitHub does not finish says what it answered", answers, [429, 503, 200, engine === "webkit" ? 502 : 0].map((why) => "/_web/?signin=lost&why=" + why));
    await context.close(); fs.rmSync(profile, { recursive: true, force: true }); await launch();
    const enter = async () => { await page.getByRole("button", { name: "Sign in with GitHub" }).click(); await page.waitForURL("**/_web/**"); };
    const visible = (what) => page.locator(what).isVisible(), listed = () => page.locator("#list [name=repo]").evaluateAll((all) => all.map((one) => one.value));
    const NONE = "None yet. Choose at GitHub which repositories redpen can open, and come back.";
    await page.goto(`${home}/_web/?api=${encodeURIComponent(api)}&repo=me%2Fsite&dir=site`);
    await page.getByRole("button", { name: "Sign in with GitHub" }).waitFor();
    for (const colorScheme of ["dark", "light"]) { await page.emulateMedia({ colorScheme, reducedMotion: "reduce" }); await looks("signin-" + colorScheme); }
    expect("without a sign-in there is only its button", [await visible("form"), await visible("#token"), await visible("#out")], [false, false, false]);
    visitor = ""; await enter();
    await page.getByText("You did not let redpen in at GitHub").waitFor();
    const renewed = [], asks = { method: "POST", headers: { cookie: given[2][0].split(";")[0], "x-redpen-edit": "1" } };
    for (instead of [[429, "Too many requests"], [503, "A page with an error. ".repeat(9000)], [200, "<html>"]]) { const [status, body, cookies] = await server("token", asks); renewed.push([status, JSON.parse(body).error, cookies.length]); }
    instead = null;
    expect("nor does a renewal hide it, and the cookie stays", renewed, [[502, "GitHub refuses the editor's server for a moment. Try again in a minute.", 0], [502, "GitHub answered with error 503.", 0], [502, "GitHub gave an answer that redpen does not understand.", 0]]);
    visitor = "me"; for (const [answer, words] of [[[429, "Too many requests"], "GitHub refuses the editor’s server for a moment."], [[500, "Oops"], "GitHub answered with error 500."]]) { instead = answer; await enter(); await page.getByText("You are not signed in: " + words).waitFor(); }
    instead = null; await enter();
    await page.locator("#list").waitFor();
    await shot("signed-in");
    expect("an organization that closed itself to redpen is named, and hides nothing else", await page.locator("#said p").textContent(), "GitHub does not show what closed has: This installation has been suspended.");
    expect("then a list of what may be changed, with what the address asked for", [await listed(), await page.inputValue("#list [name=repo]:checked"), await page.inputValue("[name=dir]"), await visible("#token"), await page.locator("#more").getAttribute("href"), new URL(page.url()).search.includes("signin")], [["me/site", "me/another"], "me/site", "site", false, "https://github.com/apps/redpen-test/installations/new", false]);
    expect("who is signed in is shown", await page.locator("#who").textContent(), "me");
    trap = { on: /^GET .user.installations.\d+.repositories/, refuse: [403, { message: "API rate limit exceeded for user ID 1." }, undefined, { "X-RateLimit-Remaining": "0", "X-RateLimit-Reset": Math.ceil(Date.now() / 1000) + 600 }] };
    await page.reload(); await page.getByText("GitHub’s limit for one hour is reached.").waitFor();
    await page.reload(); await page.locator("#list").waitFor();

    // Choosing one in a long list, as on a phone and with the keyboard.
    letIn.me.push(...Array.from({ length: 8 }, (_, i) => "team-with-a-long-name/website-number-" + i));
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await page.locator("#find").waitFor();
    expect("what was chosen stays while the list grows", [(await listed()).length, await page.inputValue("#list [name=repo]:checked"), await page.inputValue("[name=dir]")], [10, "me/site", "site"]);
    const shown = () => page.locator("#list li:visible b").allTextContents();
    // Somebody pushes, or adds a repository, while this person writes.
    await page.evaluate(() => { document.querySelector("details").open = true; }); await page.locator("[name=branch] option", { hasText: "New branch" }).waitFor({ state: "attached" });
    await page.selectOption("[name=branch]", { label: "New branch…" }); await page.fill("[name=make]", "new-");
    letIn.me.push("me/more"); await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await page.locator("#list [value='me/more']").waitFor(); await page.keyboard.type("look");
    expect("who writes goes on while the list changes", await page.inputValue("[name=make]"), "new-look");
    await page.fill("#find", "me/site"); await page.press("#find", "Enter");
    expect("Enter keeps the chosen one when it fits", [await page.inputValue("#list [name=repo]:checked"), await page.inputValue("[name=make]")], ["me/site", "new-look"]);
    await page.fill("#find", "team 5");
    expect("the words of a search may be anywhere, and the chosen one stays", await shown(), ["site", "website-number-5"]);
    await page.press("#find", "Enter");
    expect("Enter chooses what was found, and opens nothing", [await page.inputValue("#list [name=repo]:checked"), await page.inputValue("[name=dir]"), new URL(page.url()).pathname], ["team-with-a-long-name/website-number-5", "", "/_web/"]);
    await page.fill("#find", "nowhere");
    await page.getByText("No repository has “nowhere” in its name.").waitFor();
    await page.fill("#find", "");
    for (const colorScheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme });
      await looks("list-" + colorScheme);
    }
    await page.emulateMedia({ colorScheme: null }); await page.setViewportSize({ width: 1280, height: 860 });
    letIn.me.length = 3;
    await page.locator("#list [value='me/site']").check();
    await page.evaluate(() => { document.querySelector("details").open = true; }); await page.fill("[name=dir]", "site");
    await page.click("form button"); await page.waitForURL("**/_redpen/edit*");
    await openPage(file); await type(" Signed in.");
    await go(); await putOnline(); await online();
    expect("Publish works with the sign-in", at(file).includes("Signed in."), true);

    const again = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    // The link on the site, when nothing is open in this browser: the site opens by itself.
    await own("close", { seen: [] });
    await page.goto(fromSite("/docs/guides/components/")); await page.waitForURL(/_redpen.edit#/);
    expect("the link on the site opens the site and the page", decodeURIComponent(new URL(page.url()).hash), "#" + file);
    // With something that is not published, another site doesn't take its place.
    await save(file, (text) => text + "\nNot yet.\n");
    await page.goto(fromSite("/docs/").replace("me%2Fsite", "me%2Fanother")); await page.getByText("Press Open to edit /docs/.").waitFor();
    await again(); await sleep(300);
    expect("another site that is open stays until somebody presses Open", [new URL(page.url()).pathname, (await message()).startsWith("Press Open to edit /docs/. That closes me/site (main), which is open now.")], ["/_web/", true]);
    await page.locator("#open button.primary").click(); await page.getByText("that are not published yet. Publish them").waitFor();
    await sleep(300);
    expect("a link gives nothing up", [await page.locator("#old h2").textContent(), await page.locator("#old .state").textContent()], ["me/site", "1 file is not published yet."]);
    // A page that isn't there is said also where the account has something to say.
    await page.goto(fromSite("/docs/gone/")); await page.locator("#list").waitFor();
    await page.getByText(/has no file of its own in me.site .main.*This installation has been suspended/).waitFor();
    // What the address asked for can't be opened. Coming back to the tab then does nothing by itself.
    await openPage(file); await everything(); await own("close", { seen: [] });
    const branches = () => git(bare, "branch", "--list"), had = branches();
    await page.goto(fromSite("/docs/").replace("branch=main", "branch=gone")); await page.getByText("GitHub has no such repository or branch").waitFor();
    // Nobody touched the page so far.
    await page.evaluate(() => { window.sent = 0; document.querySelector("form").addEventListener("submit", () => window.sent++); });
    await again(); await sleep(700);
    expect("what could not be opened is not tried again by itself", await page.evaluate(() => window.sent), 0);
    await page.evaluate(() => { document.querySelector("details").open = true; }); await page.locator("[name=branch] option", { hasText: "New branch" }).waitFor({ state: "attached" });
    await page.selectOption("[name=branch]", { label: "New branch…" }); await page.locator("[name=make]").evaluate((one) => { one.value = "half-typ"; });
    await again(); await sleep(1000);
    expect("nothing opens or is made when one comes back to the tab", [new URL(page.url()).pathname, branches() === had], ["/_web/", true]);
    await page.goto(fromSite("/docs/guides/components/")); await page.waitForURL(/_redpen.edit#/);
    // And the other way: once the page is on the site, the editor leads there and says from where.
    let copy = "before";
    // In the page itself, because WebKit asks the real site when a page has a worker.
    await page.exposeFunction("copyThere", () => copy);
    const publishIt = async () => {
      await save(file, (text) => text + "\nLive soon.\n"); await openPage(file);
      await page.evaluate(() => { const real = fetch; window.fetch = async (url, more) => String(url).startsWith("https://use-redpen.dev/") ? new Response(await copyThere()) : real(url, more); });
      await go(); await putOnline();
    };
    await publishIt(); await page.getByText("The editor tells you when").waitFor();
    copy = "another"; await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 16 * 60000; });
    await page.getByText("is on the site with another text than here.").waitFor();
    expect("a page that isn't live as it is here brings no way back", await page.locator("#toasts a").getAttribute("href"), "https://use-redpen.dev/docs/guides/components/");
    await publishIt();
    await page.getByText("The editor tells you when “Your own components” is on the site.").waitFor();
    copy = await page.evaluate(() => fetch("/docs/guides/components/index.md").then((one) => one.text()));
    await page.getByText("“Your own components” is live.").waitFor();
    expect("the link to the live page brings the way back", await page.locator("#toasts a").getAttribute("href"), "https://use-redpen.dev/docs/guides/components/#redpen-edit:repo=me%2Fsite&branch=main&dir=site");

    // Each renewal works once, so many at once must share it.
    await ask("publish"); people.clear(); renewals = 0;
    const five = await page.evaluate(() => Promise.all(Array.from({ length: 5 }, () => fetch("/_web/api/branches", { headers: { "X-Redpen-Edit": "1" } }).then((one) => one.status))));
    expect("a token that ended is renewed once, for all who wait", [five, renewals], [[200, 200, 200, 200, 200], 1]);

    // Eight hours later, in the middle of everything.
    people.clear(); renewals = 0;
    await save(file, (text) => text + "\nNext day.\n");
    await openPage(file); await ask("publish");
    expect("and a Publish goes on with a new one", [(await everything())[1], at(file).includes("Next day."), renewals], ["online", true, 1]);
    await forget(); renewals = 0; calls.length = 0; packs = "old";
    expect("and so does loading many files", [(await change("large"))[0], renewals, counted()[0]], [200, 1, 2]);
    await change("main"); await openPage(file);
    people.clear();
    trap = { on: /^PATCH/, before: () => { people.clear(); } };
    const commits = log().length;
    await save(file, (text) => text + "\nAt the last step.\n");
    expect("also at the last step of a Publish", [(await everything())[1], at(file).includes("At the last step."), log().length - commits], ["online", true, 1]);

    // GitHub took the app away from this person.
    people.clear(); live = "gone";
    await save(file, (text) => text + "\nNobody.\n");
    const gone = await publish({ token: (await publish()).token });
    expect("a sign-in that is over says so, and the text stays", [gone.end, gone.why.includes("Sign in again"), (await publish()).files.map((one) => one.path)], ["failed", true, [file]]);
    await page.goto(`${home}/_web/?api=${encodeURIComponent(api)}`);
    await enter(); await page.locator("#list").waitFor();
    expect("after signing in again it goes online", (await everything())[1], "online");

    // The first page, when GitHub or the sign-in is away, and when the sign-in is over.
    const first = async () => { await page.goto(`${home}/_web/?api=${encodeURIComponent(api)}`); }, buttons = async () => { await sleep(100); return (await page.locator("button:visible").allTextContents()).filter((one) => one !== "Close it"); };
    offline = true; await first();
    await page.getByText("GitHub does not answer").waitFor();
    expect("when GitHub is away, one can try again or sign out (F1)", await buttons(), ["Sign out", "Try again"]);
    offline = false; await page.getByRole("button", { name: "Try again" }).click();
    await page.locator("#list").waitFor();
    people.clear(); live = "gone"; await first();
    await page.getByText("Your sign-in with GitHub has ended").waitFor();
    expect("when the sign-in is over, its button is there (F2)", await buttons(), ["Sign in with GitHub"]);
    await enter(); await page.locator("#list").waitFor();

    down = true; await first();
    await page.getByText(engine === "webkit" ? "The sign-in does not work now: error 502" : "The sign-in does not answer").waitFor();
    down = false; await page.getByRole("button", { name: "Try again" }).click();
    await page.locator("#list").waitFor();
    console.log("ok   when the sign-in is away, one can try again (F1)");

    // Somebody else at the same computer, who signs out while the token is renewed.
    for (const slow of ["/auth/token", "/auth/out"]) {
      await first(); await page.locator("#list").waitFor();
      people.clear();
      let release; const came = new Promise((done) => { holdBack[slow] = () => { done(); return new Promise((go) => { release = go; }); }; });
      const renew = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))), out = () => page.getByRole("button", { name: "Sign out" }).click({ noWaitAfter: true });
      if (slow === "/auth/token") { await renew(); await came; await out(); } else { await out(); await came; await renew(); }
      await sleep(200); delete holdBack[slow]; release();
      await page.getByRole("button", { name: "Sign in with GitHub" }).waitFor(); await sleep(200);
      expect("signing out while the token is renewed: " + slow + " is slow", (await context.cookies()).filter((one) => one.value).length, 0);
      await first(); await enter(); await page.locator("#list").waitFor();
    }
    // Who signs out and in again during a Publish does not finish it as somebody else, also when its last answer is lost.
    for (const lost of [false, true]) {
      const mine = `Mine ${lost}.`, before = log().length;
      await save(file, (text) => text + `\n${mine}\n`);
      const { token } = await publish(), going = held(/^PATCH/), { before: wait } = trap;
      if (lost) Object.assign(trap, { lose: true, before: async () => { await wait(); offline = true; } });
      const ends = publish({ token });
      await going.here;
      let late;
      const still = await tab(async () => {
        await first(); await page.locator("#list").waitFor();
        await page.getByRole("button", { name: "Sign out" }).click({ noWaitAfter: true });
        await page.getByText("What is going online now comes first").waitFor(); await sleep(300);
        const cookies = (await context.cookies()).filter((one) => one.value).length;
        let asked; const waits = new Promise((done) => { asked = done; });
        late = tab(async () => { await page.goto(home + "/_web/"); asked(); return publish({ token: "late" }); });
        await waits; await sleep(300);
        going.go(); late = await late;
        await page.getByRole("button", { name: "Sign in with GitHub" }).waitFor();
        return cookies;
      });
      offline = false;
      expect("signing out waits for a Publish" + (lost ? " with a lost answer" : ""), [still, (await ends).end, at(file).includes(mine)], [1, lost ? "unsure" : "online", true]);
      expect("and one that waited for that does not begin, and claims nothing wrong", [late.end, (late.why ?? "").includes("You are not signed in"), (late.why ?? "").includes("may be online or not")], [lost ? "unsure" : "failed", true, lost]);
      await first(); await enter(); await page.locator("#list").waitFor();
      expect("after signing in again it is there once", [(await publish()).files, log().length - before], [[], 1]);
    }
    // The cookie is gone, but the other token still counts.
    await first(); await page.locator("#list").waitFor();
    await context.clearCookies(); await first();
    visitor = "you"; await enter();
    await page.locator("#none").waitFor();
    expect("whoever signs in gets nothing of the person before", [await listed(), await page.locator("#none").textContent()], [[], NONE]);
    await first();
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.getByRole("button", { name: "Sign in with GitHub" }).waitFor();
    // The link on the site, for who has to sign in first.
    await own("close", { seen: await page.evaluate(() => fetch("/_web/api/place", { headers: { "X-Redpen-Edit": "1" } }).then((one) => one.json()).then((one) => one.seen ?? [])) });
    visitor = "me"; await page.goto(home + "/_web/start.css"); await page.goto(fromSite("/docs/guides/components/"));
    await page.getByRole("button", { name: "Sign in with GitHub" }).click(); await page.waitForURL(/_redpen.edit#/);
    await page.goBack(); await sleep(700);
    expect("after the sign-in too, Back leads to where the link was", page.url(), home + "/_web/start.css");
    await page.goto(`${home}/_web/?api=${encodeURIComponent(api)}`); await page.getByRole("button", { name: "Sign out" }).click();
    await page.getByRole("button", { name: "Sign in with GitHub" }).waitFor();
    await page.goto(`${home}/_web/?api=${encodeURIComponent(api)}`);
    await page.getByRole("button", { name: "Sign in with GitHub" }).waitFor();
    expect("signing out leaves nothing that opens GitHub", [(await ask("publish", {})).status, (await context.cookies()).filter((one) => one.value).length], [409, 0]);
    visitor = "you"; await enter();
    await page.locator("#none").waitFor();
    expect("the next person sees only their own", [await listed(), await page.locator("#none").textContent()], [[], NONE]);
    expect("and no folder of a site that is not theirs", await page.inputValue("[name=dir]"), "");
    letIn.you = ["you/first"];
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await page.locator("#list li").waitFor();
    expect("and a repository that they add on GitHub", await listed(), ["you/first"]);
    await page.goto(`${home}/_web/?api=${encodeURIComponent(api)}&repo=you%2Fsecond&dir=docs`);
    const cannot = page.getByText("redpen can’t open you/second.");
    await cannot.waitFor();
    expect("another one is not chosen in its place", await page.locator("#list [name=repo]:checked").count(), 0);
    await again(); await sleep(300);
    expect("what the address asked for is still missing after coming back", await cannot.count(), 1);
    letIn.you.push("you/second"); await again(); await page.locator("#list [value='you/second']").waitFor();
    expect("and chosen once it is there, with its folder", [await page.inputValue("#list [name=repo]:checked"), await page.inputValue("[name=dir]"), await cannot.count()], ["you/second", "docs", 0]);
    expect("the name is that of this person", await page.locator("#who").textContent(), "you");
    trap = { on: /^GET .user$/, refuse: [403, { message: "Not now" }] };
    await again(); await page.getByText("This installation has been suspended. GitHub does not say who you are: Not now.").waitFor();
    expect("and nobody's when GitHub doesn't say it", [await page.locator("#who").textContent(), (await listed()).length], ["", 2]);
  }
  if (process.env.SIGNIN) {
    for (const name of ["CLIENT_SECRET", "CLIENT_ID"]) {
      await signin.setOptions({ ...options, bindings: { ...options.bindings, [name]: "" } });
      await page.goto("about:blank"); await page.goto(`${home}/_web/`);
      await page.getByText("The sign-in does not work now: CLIENT_ID or CLIENT_SECRET is not set.").waitFor();
      console.log("ok   it says so without the " + name + " (F4)");
    }
  }
  // ---- On the site itself: the page script shows the link, and only to who came from the editor ----------
  {
    const there = "https://blog.example", editor = "https://edit.use-redpen.dev";
    const make = (name, at, more = "", german) => {
      const dir = path.join(work, name);
      execFileSync(redpen, ["new", dir], { stdio: "ignore" });
      fs.writeFileSync(path.join(dir, "site.yaml"), fs.readFileSync(path.join(dir, "site.yaml"), "utf8").replace("page_script: false", "page_script: true").replace("https://example.com", there + at) + more);
      if (german) { fs.mkdirSync(path.join(dir, "content/translations/de/pages"), { recursive: true }); fs.writeFileSync(path.join(dir, "content/translations/de/pages/about.md"), german); }
      execFileSync(redpen, ["build", dir, "-o", path.join(work, "there", at)], { stdio: "ignore" });
    };
    make("first", "/", "\nedit_url: https://git.example/edit/main/\nlanguages: [en, de]\n", "---\ntitle: Über\n---\n\nHallo.\n"); make("second", "/de2"); make("third", "/en");
    await context.route(there + "/**", (route) => { const name = path.join(work, "there", new URL(route.request().url()).pathname.replace(/\/$/, "/index.html")); return fs.existsSync(name) ? route.fulfill({ path: name, contentType: TYPES[path.extname(name)] }) : route.fulfill({ status: 404 }); });
    const leads = (origin) => context.route(origin + "/**", (route) => route.fulfill({ contentType: "text/html", body: `<a href="${there}/blog/hello-world/#redpen-edit:repo=me%2Fsite&branch=main">See it</a>` }));
    await leads(editor); await leads("https://other.example");
    const link = page.locator(`a[href^="${editor}"]`), kept = () => page.evaluate(() => Object.keys(localStorage)), look = async (at) => { await page.goto(there + at); await page.waitForLoadState(); };
    await look("/blog/hello-world/");
    expect("readers see no link, and nothing is stored", [await link.count(), await kept()], [0, []]);
    await page.goto("https://other.example/"); await page.getByText("See it").click(); await page.waitForURL(there + "/**"); await page.waitForLoadState();
    expect("another website can't switch it on", [await link.count(), await kept()], [0, []]);
    await page.goto(editor + "/"); await page.getByText("See it").click(); await link.waitFor();
    expect("who comes from the editor gets it, with a clean address", [await link.textContent(), await link.getAttribute("href"), page.url()], ["Edit this page", `${editor}/_web/?repo=me%2Fsite&branch=main&page=%2Fblog%2Fhello-world%2F`, there + "/blog/hello-world/"]);
    for (const width of [390, 1280]) { await page.setViewportSize({ width, height: 860 }); await shot("edit-link-" + width); }
    await look("/about/");
    expect("and on the other pages from then on", (await link.getAttribute("href")).endsWith("&page=%2Fabout%2F"), true);
    await look("/de/about/");
    expect("also in another language, in its words", await link.textContent(), "Diese Seite bearbeiten");
    await look("/blog/");
    expect("but not on a list, which has no file", await link.count(), 0);
    for (const other of ["/de2/", "/en/"]) {
      await look(other + "about/");
      expect("and not on another site at the same address: " + other, [await page.locator("h1").count(), await link.count()], [1, 0]);
    }
    await look("/docs/");
    expect("one link where the theme has one for readers", [await link.count(), await page.getByText("Edit this page").count()], [1, 1]);
    // In the address of the page that is open, as somebody does it on a computer that isn't theirs.
    await page.evaluate(() => { location.hash = "redpen-edit:"; }); await link.waitFor({ state: "detached" });
    await look("/blog/hello-world/");
    expect("it can be taken away again", await link.count(), 0);
  }
  expect("no error in the page", errors, []);
} catch (error) { failed++; console.log("FAIL", String(error.stack).slice(0, 900), errors, await page?.evaluate(() => document.querySelector("#said p, #status")?.textContent).catch(() => "")); await shot("failed");
  // What is in the frame of the page, for failures that only happen on a busy computer.
  for (const one of context?.pages() ?? []) console.log("     ", await one.evaluate(() => { const frame = document.querySelector("#page"), there = frame?.contentDocument; return JSON.stringify({ address: location.href, hidden: frame?.hidden, size: [frame?.clientWidth, frame?.clientHeight], page: there?.URL, state: there?.readyState, heading: there?.querySelector("h1")?.outerHTML.slice(0, 200), long: there?.documentElement?.outerHTML.length, notice: document.querySelector("#notice")?.textContent }); }).catch((why) => String(why))); }
await context?.close(); await signin?.dispose(); github.closeAllConnections(); host.closeAllConnections();
console.log(failed ? failed + " failed" : "all ok");
finish(failed ? 1 : 0);
