// Older versions of the docs in the visual editor in headless Chrome, with real clicks and keys: choosing a version,
// changing, making, moving, and deleting pages in an old one, and that no file of another version changes.
// Usage: node scripts/check-versions.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, failures, send, run, size, press, open, until, expect, click, row, button, settled, end } = await editorCheck("versions", 1);
const site = path.join(work, "site");
const now = "content/docs", old = "content/docs-versions/1.0";
const read = (name) => fs.readFileSync(path.join(site, name), "utf8");
const has = (name) => fs.existsSync(path.join(site, name));
const put = (name, title, body, more = "") => { fs.mkdirSync(path.dirname(path.join(site, name)), { recursive: true }); fs.writeFileSync(path.join(site, name), `---\ntitle: ${title}\n${more}---\n\n${body}\n`); };
const soon = async (what, test) => { for (let i = 0; i < 100; i++) { if (test()) return; await sleep(50); } throw new Error("this never happened: " + what); };
const files = (dir) => Object.fromEntries(fs.readdirSync(path.join(site, dir), { recursive: true, withFileTypes: true }).filter((one) => one.isFile()).map((one) => { const at = path.join(one.parentPath, one.name); return [path.relative(site, at), fs.readFileSync(at, "utf8")]; }));
const choose = async (name) => { await click('document.querySelector("#docs-version")'); await click(`[...document.querySelectorAll("#menu button")].find((one) => one.firstChild.textContent === ${JSON.stringify(name)})`); };
const shown = 'document.querySelector("#docs-version").innerText.replace(/\\s+/g, " ").trim()';
const body = 'document.querySelector("#page").contentDocument?.querySelector("[data-rp-root]")?.textContent';
const type = async (text) => {
  const at = await run('const f = document.querySelector("#page"), p = f.contentDocument.querySelector("[data-rp-root] p"); const a = f.getBoundingClientRect(), r = p.getBoundingClientRect(); return { x: a.x + r.x + 10, y: a.y + r.y + r.height / 2 }');
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
  await press("End", "End", 35);
  await send("Input.insertText", { text });
};

try {
  await size(1440, 900);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  put(now + "/start/install.md", "Install", "Install it.", "order: 1\n");
  put(now + "/start/setup.md", "Setup", "See [install](install.md) and [again](/docs/start/install/).", "order: 2\n");
  put(now + "/start/gone.md", "Only before", "Words.", "order: 3\n");

  // ---- A site without versions has no menu ---------------------------------------
  await open(site, now + "/start/install.md");
  await settled(now + "/start/install.md");
  expect("the menu without versions", await run('return document.querySelector("#docs-version").checkVisibility() || document.querySelector("#older").checkVisibility()'), false);

  // ---- They appear while the editor is open ------------------------------------------
  execFileSync(redpen, ["new", "version", "2.0", "--from", "1.0"], { cwd: site, stdio: "ignore" });
  fs.rmSync(path.join(site, now, "start/gone.md"));
  put(now + "/start/install.md", "Install", "Install the new one.", "order: 1\n");
  await until("the menu names the current version", `return ${shown} === "Docs 2.0 Current"`);
  const current = files(now);

  // ---- The same page in the other version -------------------------------------------
  await choose("1.0");
  await settled(old + "/start/install.md");
  await until("the menu names the old version", `return ${shown} === "Docs 1.0 Older"`);
  expect("the text of the old page", await run(`return ${body}.trim()`), "Install it.");
  expect("what stands above it", await run('return document.querySelector("#older span").textContent'), "This page is in the docs of version 1.0.");
  expect("the address of View", await run('return new URL(document.querySelector("#view").href).pathname'), "/docs/1.0/start/install/");
  if (process.env.SHOT) { const { data } = await send("Page.captureScreenshot", {}); fs.writeFileSync(process.env.SHOT, Buffer.from(data, "base64")); }

  // ---- Writing -------------------------------------------------------------------------
  await type(" Then restart.");
  await soon("the old page is saved", () => read(old + "/start/install.md").includes("Install it. Then restart."));
  await settled(old + "/start/install.md");

  // ---- Another address: links in this version follow, and those in the other stay --------
  await run('const field = [...document.querySelectorAll("#details label")].find((one) => one.textContent.startsWith("Address")).querySelector("input"); field.value = "get-it"; field.dispatchEvent(new Event("change"));');
  await soon("the old address leads to the new one", () => /aliases:.*\/docs\/1\.0\/start\/install\//.test(read(old + "/start/install.md")));
  await soon("links in the old version follow", () => read(old + "/start/setup.md").includes("/docs/1.0/start/get-it/"));
  expect("the current docs after that", files(now), current);
  await settled(old + "/start/install.md");

  // ---- A new page goes into the version that is open -----------------------------------
  await click('document.querySelector("#new")');
  await click('[...document.querySelectorAll("#dialog .segments button")].find((one) => one.value === "doc")');
  await until("the window says where the page goes", 'return document.querySelector("#dialog").innerText.includes("It goes into the docs of version 1.0.")');
  await run('document.querySelector("#dialog input").value = "Extra"');
  await click(button("Create", "#dialog"));
  await soon("the new page is in the old version", () => has(old + "/start/extra.md"));
  await settled(old + "/start/extra.md");

  // ---- A page that the other version does not have ----------------------------------------
  await click(row("Only before"));
  await settled(old + "/start/gone.md");
  await click(button("Go to 2.0", "#older"));
  await until("the start page of the current docs", `return ${shown} === "Docs 2.0 Current" && !document.querySelector("#welcome").hidden && document.querySelector("#toasts").textContent.includes("“Only before” is not in the docs of version 2.0.")`);
  expect("a page of the old version in the list", await run('return [...document.querySelectorAll("#tree a")].some((one) => one.textContent.includes("Only before"))'), false);

  // ---- The Back button goes to the page and to its version ----------------------------------
  await run("history.back()");
  await settled(old + "/start/gone.md");
  await until("the list is of its version", `return ${shown} === "Docs 1.0 Older"`);

  // ---- The trash, and Undo after another version was chosen -----------------------------------
  await click(button("Move to trash", "#details"));
  await soon("the page is in the trash", () => !has(old + "/start/gone.md") && has(".redpen-trash/" + old + "/start/gone.md"));
  await choose("2.0");
  await until("the current docs are listed", `return ${shown} === "Docs 2.0 Current"`);
  await click(button("Undo", "#toasts"));
  await soon("Undo brings it back to its version", () => has(old + "/start/gone.md"));
  await until("it is open in its version", `return ${shown} === "Docs 1.0 Older" && !document.querySelector("#older").hidden`);
  expect("the current docs at the end", files(now), current);

  // ---- A link straight to an old page, and small windows ---------------------------------------
  await open(site, old + "/start/setup.md");
  await settled(old + "/start/setup.md");
  expect("the menu after a direct link", await run(`return ${shown}`), "Docs 1.0 Older");
  for (const width of [320, 760, 1440]) {
    await size(width, 900);
    expect("nothing is wider than the window at " + width, await run("return document.documentElement.scrollWidth <= innerWidth"), true);
  }

  // ---- A version that is taken away while it is listed -------------------------------------------
  fs.writeFileSync(path.join(site, "site.yaml"), read("site.yaml").replace(/^docs_versions:.*\n/m, ""));
  await until("the menu goes away with the versions", 'return document.querySelector("#docs-version").hidden');
  expect("the old page is still a file", has(old + "/start/setup.md"), true);
} catch (error) {
  failures.push(error.message);
}
await end("versions ok");
