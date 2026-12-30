// What the visual editor says about hooks, in headless Chrome with real clicks and keys: one that fails, its output,
// running it again, a page that a hook writes, a slow hook while someone types, and a click while the list changes.
// Usage: node scripts/check-hooks.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, send, run, size, press, open, until, expect, click, row, button, settled, end } = await editorCheck("hooks", 2);
const site = path.join(work, "site");
const file = (name) => path.join(site, name);
const wrong = 'document.querySelector("#hooks .wrong span")?.textContent';

try {
  await size(1440, 900);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  // The hook writes a page, and then does what the file `mode` says.
  fs.writeFileSync(file("hook.mjs"), `import fs from "node:fs";
fs.mkdirSync("content/docs", { recursive: true });
fs.writeFileSync("content/docs/made.md", "---\\ntitle: Made\\n---\\n\\nBy a hook.\\n");
const mode = fs.readFileSync("mode", "utf8");
fs.appendFileSync("runs", "x");
if (mode.startsWith("slow")) await new Promise((done) => setTimeout(done, 3000));
if (mode.endsWith("fail") || mode === "fail other") { console.log("secret <b>words</b>"); console.error(mode === "fail other" ? "The disk is full" : "No such color: blurple " + Date.now()); process.exit(3); }
`);
  fs.writeFileSync(file("mode"), "fail");
  fs.mkdirSync(file("content/docs"), { recursive: true });
  fs.writeFileSync(file("content/docs/own.md"), "---\ntitle: Own\n---\n\nWords.\n");
  fs.appendFileSync(file("site.yaml"), "\nhooks:\n  before_build:\n    - node hook.mjs\n");
  const runs = () => fs.readFileSync(file("runs"), "utf8").length;
  const port = await open(site, "content/docs/own.md", ["--hooks"]);
  await settled("content/docs/own.md");

  // ---- One that fails -------------------------------------------------------------
  expect("the line about the failure", await until("the failure is told", "return " + wrong), "The command “node hook.mjs” failed, so the site may be out of date.");
  await click(button("Show why", "#hooks"));
  const output = await until("its output is shown", 'return document.querySelector("#dialog .output")?.textContent');
  expect("the output says why", output.includes("No such color: blurple") && output.includes("secret <b>words</b>"), true);
  for (const address of ["/", "/docs/own/", "/_redpen/edit/page?path=content/docs/own.md"]) expect("the output in " + address, (await (await fetch(`http://127.0.0.1:${port}${address}`)).text()).includes("blurple"), false);

  await click(button("Run again", "#dialog"));
  await until("it fails again", 'return document.querySelector("#toasts").textContent.includes("The command failed again.")');
  await click(button("Hide", "#hooks"));
  await until("the line is hidden", 'return document.querySelector("#hooks").hidden');
  expect("focus after Hide", await run("return document.activeElement.id"), "status");
  const again = async () => { const before = runs(); fs.appendFileSync(file("site.yaml"), "\n"); for (let i = 0; i < 100 && runs() === before; i++) await sleep(50); };
  await again();
  await sleep(1000);
  expect("the same failure stays hidden", await run('return document.querySelector("#hooks").hidden'), true);
  fs.writeFileSync(file("mode"), "fail other");
  await again();
  await until("another failure is told", "return " + wrong);
  await click(button("Hide", "#hooks"));

  // ---- It works again -------------------------------------------------------------
  // Hidden words come back for the next failure, not for the same one.
  fs.writeFileSync(file("mode"), "");
  fs.appendFileSync(file("site.yaml"), "\n");
  await until("the good run is noticed", "return fetch('/_redpen/api/hooks', { headers: { 'X-Redpen-Edit': '1' } }).then((r) => r.json()).then((r) => !r.running && !r.hooks[0].failed)");
  await sleep(300);
  fs.writeFileSync(file("mode"), "fail");
  fs.appendFileSync(file("site.yaml"), "\n");
  await until("the next failure is told", "return " + wrong);
  fs.writeFileSync(file("mode"), "");
  await click(button("Show why", "#hooks"));
  await click(button("Run again", "#dialog"));
  await until("it worked", 'return document.querySelector("#toasts").textContent.includes("The command worked.") && document.querySelector("#hooks").hidden');

  // ---- Asked for during another run --------------------------------------------------
  fs.writeFileSync(file("mode"), "fail");
  await again();
  await until("a failure to start from", "return " + wrong);
  fs.writeFileSync(file("mode"), "slow fail");
  await again();
  fs.writeFileSync(file("mode"), "");
  await run("window.said = []; new MutationObserver((all) => said.push(...all.flatMap((one) => [...one.addedNodes].map((node) => node.textContent)))).observe(document.querySelector('#toasts'), { childList: true, subtree: true }); return 1");
  await click(button("Show why", "#hooks"));
  await click(button("Run again", "#dialog"));
  await until("the run that was asked for worked", 'return said.some((one) => one.includes("The command worked."))', 9000);
  expect("the end of the earlier run is not told", await run('return said.some((one) => one.includes("failed again"))'), false);

  // ---- A page that a hook writes -------------------------------------------------
  await click(row("Made"));
  await settled("content/docs/made.md");
  await until("the page says who writes it", 'return document.querySelector("#hooks").checkVisibility() && document.querySelector("#hooks").textContent.startsWith("The command “node hook.mjs” wrote this page.")');
  await click(row("Own"));
  await settled("content/docs/own.md");
  expect("a page of one's own says nothing", await run('return document.querySelector("#hooks").hidden'), true);

  // ---- Typing while a slow hook runs ----------------------------------------------
  fs.writeFileSync(file("mode"), "slow");
  fs.appendFileSync(file("site.yaml"), "\n");
  const before = runs();
  for (let i = 0; i < 100 && runs() === before; i++) await sleep(50);
  const at = await run('const f = document.querySelector("#page"), p = f.contentDocument.querySelector("[data-rp-root] p"), a = f.getBoundingClientRect(), r = p.getBoundingClientRect(); return { x: a.x + r.x + 10, y: a.y + r.y + r.height / 2 }');
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
  await press("End", "End", 35);
  for (const letter of " typed on") { await send("Input.insertText", { text: letter }); await sleep(60); }
  await until("the text is saved while the hook runs", "return fetch('/_redpen/api/hooks', { headers: { 'X-Redpen-Edit': '1' } }).then((r) => r.json()).then((r) => r.running) && document.querySelector('#status').textContent.includes('Saved')", 2500);
  expect("the file", fs.readFileSync(file("content/docs/own.md"), "utf8").endsWith("\nWords. typed on\n"), true);
  await sleep(4500);
  expect("the text after the hook", await run('return document.querySelector("#page").contentDocument.querySelector("[data-rp-root] p").textContent'), "Words. typed on");

  // ---- The list changes while the mouse button is down on it --------------------------
  fs.writeFileSync(file("mode"), "");
  const place = await run(`const r = ${row("Made")}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", ...place, button: "left", clickCount: 1 });
  fs.writeFileSync(file("content/docs/zebra.md"), "---\ntitle: Zebra\n---\n\nNew.\n");
  await sleep(1500);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...place, button: "left", clickCount: 1 });
  await settled("content/docs/made.md");
  await until("the new page is listed", `return !!${row("Zebra")}`);

  // ---- A press on the list that ends over the page -------------------------------------
  const from = await run(`const r = ${row("Own")}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", ...from, button: "left", clickCount: 1 });
  for (const x of [40, 400, 700]) { await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: from.x + x, y: from.y, button: "left", buttons: 1 }); await sleep(50); }
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: from.x + 700, y: from.y, button: "left", clickCount: 1 });
  fs.writeFileSync(file("content/docs/yak.md"), "---\ntitle: Yak\n---\n\nNew.\n");
  await until("the list goes on after it", `return !!${row("Yak")}`);
  expect("the page takes the mouse again", await run('return document.body.className.includes("pressing")'), false);

  // ---- Other hooks in site.yaml --------------------------------------------------------
  fs.writeFileSync(file("site.yaml"), fs.readFileSync(file("site.yaml"), "utf8").replace("node hook.mjs", "node other.mjs"));
  await until("the editor says that they wait", `return ${wrong}?.startsWith("“hooks” in site.yaml changed")`);
} catch (error) {
  const state = await run('return { where: document.querySelector("#where").title, status: document.querySelector("#status").textContent, hooks: document.querySelector("#hooks").textContent, toasts: document.querySelector("#toasts").textContent, dialog: document.querySelector("#dialog").textContent }').catch(() => null);
  expect(error.message, state, "");
}
await end("Hooks and the list work in the editor.");
