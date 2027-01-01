// Links that cannot break unnoticed, in the visual editor in headless Chrome with real clicks and keys: renaming a
// heading, undoing it, the list of problems, and moving a page to the trash that others link to.
// Usage: node scripts/check-links.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, failures, send, run, size, press, open, until, expect, click, row, button, settled, end } = await editorCheck("links", 1);
const site = path.join(work, "site");
const file = (name) => path.join(site, "content/docs", name);
const read = (name) => fs.readFileSync(file(name), "utf8");
const put = (name, title, body) => fs.writeFileSync(file(name), `---\ntitle: ${title}\n---\n\n${body}\n`);
const soon = async (what, test) => { for (let i = 0; i < 100; i++) { if (test()) return; await sleep(50); } throw new Error("this never happened: " + what); };

const caretAfter = async (text) => {
  const at = await run(`const f = document.querySelector("#page"), h = [...f.contentDocument.querySelectorAll("[data-rp-root] h2")].find((h) => h.textContent.includes(${JSON.stringify(text)})); h.scrollIntoView({ block: "center", behavior: "instant" }); const a = f.getBoundingClientRect(), r = h.getBoundingClientRect(); return { x: a.x + r.x + 20, y: a.y + r.y + r.height / 2 }`);
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
  await press("End", "End", 35);
};

try {
  await size(1440, 900);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  put("target.md", "Target", "Words.\n\n## Set up\n\nMore words.");
  put("source.md", "Source", "See [the steps](target.md#set-up).\n\n`[code](target.md#set-up)`");
  put("own.md", "Own", "See [below](#set-up).\n\n## Set up\n\n## Next\n\nWords.");
  put("broken.md", "Broken", "See [nothing](gone.md).");
  const target = read("target.md"), source = read("source.md");
  await open(site, "content/docs/target.md");
  await settled("content/docs/target.md");

  // ---- Renaming a heading (LA1, LN1, LN2) -------------------------------------
  await run('window.asked = 0; const plain = window.fetch; window.fetch = (url, more) => { if (String(url).endsWith("/api/headings") && !JSON.parse(more.body).dry) asked += 1; return plain(url, more); };');
  await caretAfter("Set up");
  for (const letter of " it") { await send("Input.insertText", { text: letter }); await sleep(20); }
  await soon("the heading is saved", () => read("target.md").includes("## Set up it"));
  await sleep(300);
  expect("the other page while the heading is typed", read("source.md"), source);
  expect("requests while the heading is typed", await run("return asked"), 0);
  await press("ArrowDown", "ArrowDown", 40);
  await soon("the link follows", () => read("source.md") !== source);
  expect("the other page after the caret left", read("source.md"), source.replace("(target.md#set-up).", "(target.md#set-up-it)."));
  await sleep(300);
  expect("changes for one heading", await run("return asked"), 1);
  await click(button("Undo", "#toasts"));
  await soon("one Undo takes back the links and the heading", () => read("source.md") === source && read("target.md") === target);

  await until("the undo is done", 'return !document.querySelector("#redo").disabled');

  // ---- A link on the page of the heading itself: the caret stays where it went ----------
  await click(row("Own"));
  await settled("content/docs/own.md");
  await caretAfter("Set up");
  await send("Input.insertText", { text: " it" });
  await press("ArrowDown", "ArrowDown", 40);
  await soon("the link on the same page follows", () => read("own.md").includes("[below](#set-up-it)"));
  await settled("content/docs/own.md");
  await sleep(500);
  await press("End", "End", 35);
  await send("Input.insertText", { text: " one" });
  await soon("writing goes on in the next heading", () => read("own.md").includes("## Next one\n"));

  // ---- Problems -------------------------------------------------------------------
  await click('document.querySelector("#broken")');
  await click('[...document.querySelectorAll("#dialog button, #dialog a")].find((a) => a.getAttribute("aria-label")?.includes("gone.md"))');
  await settled("content/docs/broken.md");
  await until("the broken link is marked on the page", 'const page = document.querySelector("#page"), link = page.contentDocument.querySelector("[data-rp-root] a[href]"); return !!link && page.contentWindow.getComputedStyle(link).textDecorationStyle === "wavy"');
  await until("the link says what is wrong with it", 'return document.querySelector("#tools .broken")?.textContent === "No such page"');
  put("broken.md", "Broken", "All fine.");
  await until("without problems there is no button for them", 'return document.querySelector("#broken").hidden');

  // ---- The trash says who links to a page ---------------------------------------------
  await click(row("Target"));
  await settled("content/docs/target.md");
  await click(button("Move to trash", "#details"));
  await until("the pages that link here are named first", 'return document.querySelector("#dialog").open && document.querySelector("#dialog").textContent.includes("Source")');
  expect("the page is still there while it asks", fs.existsSync(file("target.md")), true);
  for (const width of [320, 1440]) {
    await size(width, 900);
    expect("nothing is wider than the window at " + width, await run("return document.documentElement.scrollWidth <= innerWidth"), true);
  }
  await click(button("Cancel", "#dialog"));

  // ---- The page gets another address while the caret is still in the heading -------------
  await caretAfter("Set up");
  await send("Input.insertText", { text: " now" });
  await run('const field = [...document.querySelectorAll("#details label")].find((one) => one.textContent.startsWith("Address")).querySelector("input"); field.value = "goal"; field.dispatchEvent(new Event("change"));');
  await soon("the links follow the page and its heading", () => read("source.md").includes("(target.md#set-up-now)"));

  // ---- Another program renames a heading: its links are its own business -----------------
  // Each of the two changes has a message, and the later one takes the place of the other, in any order.
  await soon("the page has its new address", () => read("target.md").includes('slug: "goal"'));
  await until("both changes are done", 'return /The address is now|Updated 1 link/.test(document.querySelector("#toasts").textContent) && document.querySelector("#status").textContent === "Saved"');
  await sleep(300);
  const linked = read("source.md");
  fs.writeFileSync(file("target.md"), read("target.md").replace("## Set up now", "## Elsewhere"));
  await until("the page shows the new heading", 'return document.querySelector("#page").contentDocument?.querySelector("[data-rp-root]")?.textContent.includes("Elsewhere")');
  await sleep(1500);
  expect("the other page after a change from outside", read("source.md"), linked);
} catch (error) {
  failures.push(error.message);
}
await end("links ok");
