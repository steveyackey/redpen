// The visual editor at every window width, in headless Chrome: the page must keep its room and
// every control must stay in reach, with the page list and the details open and closed.
// Usage: node scripts/check-editor.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const redpen = path.resolve(process.argv[2] ?? "result/bin/redpen");
const chrome = process.env.CHROME ?? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((file) => fs.existsSync(file));
if (!chrome) { console.error("error: set CHROME to the path of Chrome"); process.exit(1); }
const WIDTHS = [559, 560, 759, 760, 761, 1099, 1101, 1280];
for (let width = 320; width <= 1100; width += 20) if (!WIDTHS.includes(width)) WIDTHS.push(width);
const PAGE = "content/pages/about.md";

const work = fs.mkdtempSync(path.join(os.tmpdir(), "redpen-check-editor-"));
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const children = [];
const finish = async (code) => {
  await Promise.all(children.map((child) => new Promise((done) => { if (child.exitCode !== null) return done(); child.on("exit", done); child.kill(); })));
  fs.rmSync(work, { recursive: true, force: true, maxRetries: 5 });
  process.exit(code);
};
setTimeout(() => { console.error("error: took longer than three minutes"); finish(1); }, 180000).unref();

const failures = [];
try {
  const site = path.join(work, "site");
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  const port = await new Promise((done) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => done(port)); }); });
  children.push(spawn(redpen, ["edit", site, "--no-open", "-p", String(port)], { stdio: "ignore" }));
  const browser = spawn(chrome, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + path.join(work, "chrome"), "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  children.push(browser);
  const debug = await new Promise((done) => { let said = ""; browser.stderr.on("data", (data) => { said += data; const at = /ws:\/\/([^/]+)/.exec(said); if (at) done(at[1]); }); });
  const target = (await (await fetch(`http://${debug}/json`)).json()).find((t) => t.type === "page");
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done) => { socket.onopen = done; });
  let id = 0, loads = 0;
  const waiting = new Map();
  socket.onmessage = (event) => { const m = JSON.parse(event.data); waiting.get(m.id)?.(m.result ?? m); waiting.delete(m.id); };
  // Chrome can lose the answer of a page that is just being replaced.
  const send = (method, params = {}) => new Promise((done) => {
    const mine = ++id, late = setTimeout(() => { waiting.delete(mine); done({ exceptionDetails: { text: "no answer to " + method } }); }, 1000);
    waiting.set(mine, (reply) => { clearTimeout(late); done(reply); });
    socket.send(JSON.stringify({ id: mine, method, params }));
  });
  const run = async (body) => {
    const reply = await send("Runtime.evaluate", { expression: `(async () => { ${body} })()`, awaitPromise: true, returnByValue: true });
    if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text);
    return reply.result.value;
  };
  const size = (width) => send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: false });
  const load = async () => {
    const nth = ++loads;
    await send("Page.navigate", { url: `http://127.0.0.1:${port}/_redpen/edit?load=${nth}#${PAGE}` });
    for (let i = 0; i < 200; i++) {
      await sleep(50);
      if (await run(`return location.search === "?load=${nth}" && !!document.querySelector("#page")?.contentDocument?.querySelector("[contenteditable]")`).catch(() => false)) return;
    }
    throw new Error("the page did not open");
  };

  const measure = () => run(`
    const box = (id) => document.getElementById(id).getBoundingClientRect();
    const shown = (id) => getComputedStyle(document.getElementById(id)).visibility !== "hidden";
    const list = shown("sidebar"), details = shown("details"), page = box("page"), problems = [];
    const over = (id) => getComputedStyle(document.getElementById(id)).position === "fixed";
    const want = innerWidth - (list && !over("sidebar") ? box("sidebar").width : 0) - (details && !over("details") ? box("details").width : 0);
    if (Math.abs(page.width - want) > 4) problems.push("the page is " + Math.round(page.width) + " px wide, not " + Math.round(want));
    if (page.width < 300 || page.height < 500) problems.push("the page is only " + Math.round(page.width) + " x " + Math.round(page.height));
    if (list && box("sidebar").width < 200) problems.push("the page list is " + Math.round(box("sidebar").width) + " px wide");
    if (details && box("details").width < 200) problems.push("the details are " + Math.round(box("details").width) + " px wide");
    if (document.documentElement.scrollWidth > innerWidth) problems.push("the window scrolls sideways");
    for (const control of document.querySelectorAll("#bar button, #bar a")) {
      if (!control.checkVisibility()) continue;
      const r = control.getBoundingClientRect();
      if (!control.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) problems.push("#" + control.id + " cannot be clicked");
    }
    return { list, details, problems };`);
  const set = (list, details) => run(`
    const shown = (id) => getComputedStyle(document.getElementById(id)).visibility !== "hidden";
    if (shown("sidebar") !== ${list}) document.getElementById("toggle-sidebar").click();
    if (shown("details") !== ${details}) document.getElementById("toggle-details").click();`);
  const note = (width, how, { list, details, problems }) => {
    for (const problem of problems) failures.push(`${width} px, ${how}, list ${list ? "open" : "closed"}, details ${details ? "open" : "closed"}: ${problem}`);
  };

  for (const width of WIDTHS.sort((a, b) => a - b)) {
    await size(width);
    await load();
    const first = await measure();
    note(width, "as opened", first);
    if (width <= 760 && (first.list || first.details)) failures.push(`${width} px: a panel covers the page as it opens`);
    for (const list of [false, true]) for (const details of [false, true]) {
      await set(list, details);
      const seen = await measure();
      if (seen.list !== list || seen.details !== details) failures.push(`${width} px: a panel button does nothing`);
      note(width, "after the buttons", seen);
    }
    // The fullest bar: a draft with unsaved text.
    await set(false, false);
    await run('document.getElementById("publish").hidden = false; document.getElementById("status").textContent = "Not saved"');
    note(width, "a draft", await measure());
  }
  // A window that was wide and becomes narrow keeps its panels.
  await size(1280);
  await load();
  await set(true, true);
  for (const width of WIDTHS) { await size(width); await sleep(30); note(width, "made narrower", await measure()); }
} catch (error) {
  failures.push(error.message);
}
if (failures.length) console.error(failures.join("\n") + `\n${failures.length} problems`);
else console.log(`editor ok at ${WIDTHS.length} widths from ${WIDTHS[0]} to ${WIDTHS.at(-1)} px`);
await finish(failures.length ? 1 : 0);
