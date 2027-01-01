// Sites published under a path, as https://example.com/docs-site/: every address in them, search, the preview,
// and the editor, in headless Chrome. The server has the site at /docs-site/ and answers 404 for the rest.
// Usage: node scripts/check-subfolder.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { freePort, openBrowser, sleep, workspace } from "./browser.mjs";

const redpen = path.resolve(process.argv[2]), repo = path.resolve(import.meta.dirname, "..");
const { work, start, finish } = workspace("subfolder", 9);
const AT = "/docs-site", PUBLIC = "https://example.com" + AT + "/";
const failures = [];
const fail = (text) => { if (!failures.includes(text)) { failures.push(text); console.error("error: " + text); } };

/** A copy of a site with the path in `base_url`, built below the folder that the server has as its top. */
function build(name, from, change = () => {}) {
  const root = path.join(work, name), top = path.join(work, name + "-top");
  fs.cpSync(from, root, { recursive: true, filter: (file) => path.basename(file) !== "public" });
  const config = path.join(root, "site.yaml");
  fs.writeFileSync(config, fs.readFileSync(config, "utf8").replace(/^base_url:.*$/m, "base_url: " + PUBLIC));
  change(root);
  const out = path.join(top, AT);
  execFileSync(redpen, ["build", root, "-o", out], { stdio: "pipe" });
  return { name, root, top, out };
}

function audit({ name, root, out }) {
  try { execFileSync(redpen, ["audit", root, "-o", out], { encoding: "utf8", stdio: "pipe" }); } catch (error) { fail(name + ": " + (error.stdout || error.message).slice(0, 1500)); }
}

const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".xml": "application/xml" };
let top = "";
const missed = [];
// The live components of the docs site are made ahead of time, by scripts/sync-blood.sh, for the top of a domain.
const LIVE = /^\/(blood-ui|islands)\//;
const server = http.createServer((request, response) => {
  const asked = decodeURIComponent(new URL(request.url, "http://x").pathname);
  let file = path.join(top, asked);
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    if (!asked.endsWith("/")) { response.writeHead(301, { Location: asked + "/" }); return response.end(); }
    file = path.join(file, "index.html");
  }
  if (!asked.startsWith(AT + "/") || !fs.existsSync(file)) { if (!LIVE.test(asked)) missed.push(asked); response.writeHead(404); return response.end("Not here"); }
  response.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
  response.end(fs.readFileSync(file));
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;
const { send, run, press } = await openBrowser({ work, start });
await send("Page.enable");

async function visit(url) {
  await run("window.before = true");
  await send("Page.navigate", { url });
  for (let i = 0; i < 100; i++) { try { if (await run('return !window.before && document.readyState === "complete" && location.href !== "about:blank"')) return true; } catch {} await sleep(30); }
  fail("did not open " + url);
  return false;
}

/** Every address on the page as the browser reads it. */
const ADDRESSES = `
  const out = new Set(), add = (value) => { if (value) out.add(new URL(value, document.baseURI).href); };
  const walk = (root) => {
    for (const e of root.querySelectorAll("*")) {
      for (const name of ["href", "src", "poster", "action", "xlink:href", "data-search", "data-index"]) if (e.hasAttribute(name)) add(e.getAttribute(name));
      if (e.localName === "object") add(e.getAttribute("data"));
      for (const set of [e.getAttribute("srcset"), e.getAttribute("imagesrcset")]) for (const one of (set ?? "").split(/,\\s+/)) add(one.trim().split(/\\s+/)[0]);
      if (e.localName === "meta" && /image$|url$/.test(e.getAttribute("property") ?? e.name)) add(e.content);
      if (e.localName === "template") walk(e.content);
    }
  };
  walk(document);
  return [...out];`;

const seen = new Map();
async function leads(url) {
  const { origin: host, pathname } = new URL(url);
  // The top of the domain is another site, which a page may name in full.
  if (host !== origin && !url.startsWith(PUBLIC)) return true;
  const key = top + pathname;
  if (!seen.has(key)) seen.set(key, (await fetch(origin + pathname)).status === 200);
  return seen.get(key);
}

async function crawl(site) {
  top = site.top;
  missed.length = 0;
  const files = fs.readdirSync(site.out, { recursive: true }).map((file) => file.replaceAll("\\", "/"));
  let count = 0;
  for (const file of files.filter((file) => file.endsWith(".html"))) {
    const at = origin + AT + "/" + file.replace(/(^|\/)index\.html$/, "$1");
    if (!await visit(at)) continue;
    for (const url of await run(ADDRESSES)) {
      count += 1;
      if (!await leads(url)) fail(`${site.name}: ${file}: ${url.replace(origin, "")} leads nowhere`);
    }
  }
  // Feeds, the sitemap, and the search index.
  for (const file of files.filter((file) => /\.xml$|^search-index\.json$/.test(file))) {
    const text = fs.readFileSync(path.join(site.out, file), "utf8");
    const urls = file.endsWith(".json") ? JSON.parse(text).flatMap((page) => [AT + page.url, page.permalink]) : [...text.matchAll(/<(?:loc|link|guid[^>]*)>([^<]+)<|(?:href|src)="([^"]+)"/g)].map((m) => m[1] ?? m[2]);
    for (const url of urls) { count += 1; if (!url.startsWith("#") && !await leads(new URL(url, PUBLIC).href)) fail(`${site.name}: ${file}: ${url} leads nowhere`); }
  }
  if (missed.length) fail(`${site.name}: the browser asked for ${[...new Set(missed)].slice(0, 5).join(", ")}`);
  try { execFileSync(process.execPath, [path.join(repo, "scripts/check-copies.mjs"), site.top], { encoding: "utf8", stdio: "pipe" }); } catch (error) { fail(site.name + ": " + (error.stderr || error.message).slice(0, 1500)); }
  console.log(`${site.name}: ${count} addresses on ${files.filter((file) => file.endsWith(".html")).length} pages lead somewhere`);
}

const until = async (what, code) => { for (let i = 0; i < 100; i++) { try { const value = await run(code); if (value) return value; } catch {} await sleep(50); } fail("no " + what); };

try {
  const sites = ["examples/blog", "examples/docs", "site"].map((from) => build(path.basename(from), path.join(repo, from)));
  for (const site of sites) { audit(site); await crawl(site); }

  // ---- Search ----------------------------------------------------------------
  for (const site of sites) {
    top = site.top;
    missed.length = 0;
    const word = JSON.parse(fs.readFileSync(path.join(site.out, "search-index.json"), "utf8")).at(-1).title;
    if (fs.existsSync(path.join(site.out, "search/index.html"))) {
      await visit(origin + AT + "/search/");
      await run('document.querySelector("main input[type=search], main input").focus()');
      await send("Input.insertText", { text: word });
      const found = await until(site.name + " result on the search page", 'return / for “/.test(document.querySelector("#search-status").textContent) && [...document.querySelectorAll("#search-results a")].find((a) => a.textContent.includes(' + JSON.stringify(word) + '))?.href');
      if (found && !await leads(found)) fail(`${site.name}: the search page leads to ${found}`);
    }
    await visit(origin + AT + "/");
    if (await run('return !!document.querySelector("#search-panel")')) {
      await run('document.querySelector("[popovertarget=search-panel]").click()');
      await until(site.name + " search field", 'return document.activeElement?.matches("#search-panel input")');
      await send("Input.insertText", { text: word });
      await until(site.name + " result in the search panel", 'return [...document.querySelectorAll("#search-panel a")].some((a) => a.textContent.includes(' + JSON.stringify(word) + '))');
      await press("Enter", "Enter", 13);
      const there = await until(site.name + " page from the search panel", 'return location.pathname !== ' + JSON.stringify(AT + "/") + ' && document.readyState === "complete" && location.href');
      if (there && !await leads(there)) fail(`${site.name}: the search panel leads to ${there}`);
      console.log(site.name + ": the search panel works");
    }
    if (missed.length) fail(`${site.name}: search asked for ${missed.slice(0, 5).join(", ")}`);
  }

  // ---- Older themes ----------------------------------------------------------
  const tags = execFileSync("git", ["tag", "--sort=-v:refname"], { cwd: repo, encoding: "utf8" }).split("\n").filter((tag) => /^v\d/.test(tag));
  const picked = tags.filter((_, i) => i % Math.ceil(tags.length / 6) === 0);
  for (const tag of picked) {
    const theme = path.join(work, "theme-" + tag);
    fs.mkdirSync(theme);
    try { execFileSync("tar", ["-x", "-C", theme], { input: execFileSync("git", ["archive", tag, "theme"], { cwd: repo, stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 }) }); } catch { continue; }
    const site = build("blog-" + tag, path.join(repo, "examples/blog"), (root) => {
      fs.rmSync(path.join(root, "templates"), { recursive: true });
      fs.cpSync(path.join(theme, "theme/templates"), path.join(root, "templates"), { recursive: true });
    });
    await crawl(site);
  }

  // A search page of 0.3.0, whose script asks for the index at the top of the domain. The audit says so, and
  // with the path typed by hand it works: `url` in the index is an address from the top of the site.
  for (const typed of [false, true]) {
    const site = build("search-0.3.0-" + typed, path.join(repo, "examples/blog"), (root) => {
      const old = execFileSync("git", ["show", "v0.3.0:theme/templates/search.html"], { cwd: repo, encoding: "utf8" });
      const mine = old.replace('fetch("/search-index.json")', `fetch("${AT}/search-index.json")`).replace('a.href = item.url || "/"', `a.href = "${AT}" + item.url`);
      if (mine.split(AT).length !== 3) fail("the search page of 0.3.0 is not what this check knows");
      fs.writeFileSync(path.join(root, "templates/search.html"), typed ? mine : old);
    });
    const said = execFileSync(redpen, ["audit", site.root, "-o", site.out], { encoding: "utf8" });
    if (said.includes("asks for /search-index.json") === typed) fail("the audit of a search page of 0.3.0 " + (typed ? "with" : "without") + " the path says: " + said.slice(0, 600));
    if (!typed) continue;
    top = site.top;
    await visit(origin + AT + "/search/");
    await until("index for the search page of 0.3.0", 'return /entries as you type/.test(document.querySelector("#search-status").textContent)');
    await run('document.querySelector("#search-input").focus()');
    await send("Input.insertText", { text: "kitchen" });
    const found = await until("result on the search page of 0.3.0", 'return /result/.test(document.querySelector("#search-status").textContent) && document.querySelector("#search-results a")?.href');
    if (found && !await leads(found)) fail("the search page of 0.3.0 leads to " + found);
    console.log("the search page of 0.3.0, with the path typed by hand, works");
  }

  // ---- The same reading as the browser -----------------------------------------
  // Pages of random pieces: only addresses may differ from what was written, and only by the path.
  const pieces = ["<a ", "<img ", "<area ", "<base ", "<svg>", "</svg>", "<foreignObject>", "</foreignObject>", "<title>", "</title>", "<script>", "</script>", "<!--", "-->", "--!>", "<style>", "</style>", "<template>", "</template>", "<noscript>", "</noscript>", "<textarea>", "</textarea>", "<p ", "<use ", "<object ", ">", "/>", "href=", "HREF = ", "src=", "xlink:href=", "data=", "action=", "title=", "'", '"', "'/x/'", '"/x/"', "/x/", "/i.png", "&#47;x/", "&sol;x/", "//x/", "/\\x/", " ", "\n", "\f", "=", "/", "<", "</", "</a>", "<!", "<?", "&", ";", "é", "<![CDATA[", "]]>", "<a href='/x/'>", "<img src=/i.png>", "<a id=1 href=\"/x/?a&amp;b#c\">", "<svg><use xlink:href='/i.png'/>", "<a\nhref=/../x/>"];
  let state = 7;
  const next = (n) => { state = state * 48271 % 2147483647; return state % n; };
  const texts = Array.from({ length: 3000 }, () => Array.from({ length: 2 + next(14) }, () => pieces[next(pieces.length)]).join(""));
  const fuzz = build("fuzz", path.join(repo, "examples/blog"), (root) => {
    fs.mkdirSync(path.join(root, "static/x"), { recursive: true });
    fs.writeFileSync(path.join(root, "static/x/index.html"), "x");
    fs.writeFileSync(path.join(root, "static/i.png"), "x");
    fs.mkdirSync(path.join(root, "static/fuzz"));
    texts.forEach((text, i) => fs.writeFileSync(path.join(root, "static/fuzz", i + ".html"), text));
  });
  top = fuzz.top;
  await visit(origin + AT + "/x/");
  const COMPARE = `
    const AT = ${JSON.stringify(AT)}, NAMES = ["href", "src", "poster", "action", "formaction", "cite", "xlink:href"];
    const known = (path) => ["/", "/x/", "/x", "/x/index.html", "/i.png"].includes(path);
    const read = (html) => new DOMParser().parseFromString(html, "text/html");
    const compare = (a, b, foreign) => {
      if (a.nodeName !== b.nodeName) return "another node: " + a.nodeName + " " + b.nodeName;
      if (a.nodeType !== 1 && a.nodeType !== 9 && a.nodeType !== 11 && a.nodeValue !== b.nodeValue) return "other text: " + b.nodeValue;
      if (a.nodeType === 1) {
        if (a.attributes.length !== b.attributes.length) return "other attributes";
        for (const one of a.attributes) {
          const was = one.value, now = b.getAttribute(one.name);
          if (NAMES.includes(one.name) || one.name === "data" && a.localName === "object") {
            const url = URL.canParse(was, "https://example.com/deep/") && new URL(was, "https://example.com/deep/");
            if (!foreign && was.trim().startsWith("/") && url && url.host === "example.com" && known(url.pathname)) {
              if (new URL(now, "https://example.com/deep/").pathname !== AT + url.pathname) return one.name + " " + JSON.stringify(was) + " became " + JSON.stringify(now);
              continue;
            }
          }
          if (now !== was) return one.name + " " + JSON.stringify(was) + " became " + JSON.stringify(now);
        }
        if (a.content && b.content) { const why = compare(a.content, b.content, foreign); if (why) return why; }
      }
      if (a.childNodes.length !== b.childNodes.length) return "other children";
      for (let i = 0; i < a.childNodes.length; i++) { const why = compare(a.childNodes[i], b.childNodes[i], foreign); if (why) return why; }
      return "";
    };
    const bad = [];
    for (const [text, made] of pairs) {
      const page = read(text), base = page.querySelector("base[href]")?.getAttribute("href");
      const foreign = !!base && URL.canParse(base, "https://example.com/") && new URL(base, "https://example.com/").host !== "example.com";
      const why = compare(page, read(made), foreign);
      if (why) bad.push([text, made, why]);
    }
    return bad;`;
  let changed = 0;
  for (let from = 0; from < texts.length; from += 100) {
    const pairs = texts.slice(from, from + 100).map((text, i) => [text, fs.readFileSync(path.join(fuzz.out, "fuzz", from + i + ".html"), "utf8")]);
    changed += pairs.filter(([a, b]) => a !== b).length;
    for (const [text, , why] of await run("const pairs = " + JSON.stringify(pairs) + ";" + COMPARE)) if (failures.length < 12) fail(`the browser reads ${JSON.stringify(text)} otherwise: ${why}`);
  }
  if (changed < 200) fail("too few random pages with an address: " + changed);
  console.log(`${texts.length} random pages read as the browser does, ${changed} with an address`);

  // ---- Preview and editor ----------------------------------------------------
  const docs = sites[1];
  for (const command of ["serve", "edit"]) {
    const port = await freePort();
    let said = "";
    start(redpen, [command, docs.root, "-p", String(port), ...(command === "edit" ? ["--no-open"] : [])], { stdio: ["ignore", "pipe", "pipe"] }).stdout.on("data", (data) => { said += data; });
    for (let i = 0; i < 100 && !/http:\S+/.test(said); i++) await sleep(50);
    const url = /http:\S+/.exec(said)?.[0];
    if (!url) { fail(command + " printed no address"); continue; }
    if ((await fetch(url)).status !== 200) fail(`${command} printed ${url}, which does not open`);
    const host = new URL(url).origin;
    if (new URL((await fetch(host + "/")).url).pathname !== AT + "/") fail(command + " does not lead from the top to the site");
    await visit(host + AT + "/");
    for (const link of (await run(ADDRESSES)).filter((link) => link.startsWith(host) && !link.includes("/_redpen/"))) if ((await fetch(link)).status !== 200) fail(`${command}: ${link} leads nowhere`);
    if (command !== "edit") continue;
    const file = fs.readdirSync(path.join(docs.root, "content/docs"), { recursive: true }).find((name) => name.endsWith(".md") && !name.endsWith("index.md")).replaceAll("\\", "/");
    await visit(host + "/_redpen/edit#content/docs/" + file);
    const page = await until("Open page in the editor", 'const a = document.querySelector("#view"); return !a.hidden && a.href');
    if (page && (!page.startsWith(host + AT + "/") || (await fetch(page)).status !== 200)) fail("Open page leads to " + page);
    await until("the styles of the page in the editor", 'const d = document.querySelector("#page").contentDocument; return d.querySelector("[data-rp-root]") && [...d.images].every((i) => i.complete && i.naturalWidth) && d.styleSheets.length');
  }
} catch (error) { fail(error.stack ?? String(error)); }
server.close();
if (!failures.length) console.log("subfolder ok");
await finish(failures.length ? 1 : 0);
