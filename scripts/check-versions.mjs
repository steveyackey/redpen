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
  expect("the menu without versions", await run('return document.querySelector("#docs-version").checkVisibility() || document.querySelector("#above").checkVisibility()'), false);

  // ---- They appear while the editor is open ------------------------------------------
  execFileSync(redpen, ["new", "version", "1.0", "--from", "1.0.1"], { cwd: site, stdio: "ignore" });
  execFileSync(redpen, ["new", "version", "2.0"], { cwd: site, stdio: "ignore" });
  fs.rmSync(path.join(site, now, "start/gone.md"));
  put(now + "/start/install.md", "Install", "Install the new one.", "order: 1\n");
  await until("the menu names the current version", `return ${shown} === "Docs 2.0 Current"`);
  const current = files(now);

  // ---- The same page in the other version -------------------------------------------
  await choose("1.0");
  await settled(old + "/start/install.md");
  await until("the menu names the old version", `return ${shown} === "Docs 1.0 Older"`);
  expect("the text of the old page", await run(`return ${body}.trim()`), "Install it.");
  expect("what stands above it", await run('return document.querySelector("#above span").textContent'), "This page is in the docs of version 1.0.");
  expect("the address of View", await run('return new URL(document.querySelector("#view").href).pathname'), "/docs/1.0/start/install/");
  if (process.env.SHOT) { const { data } = await send("Page.captureScreenshot", {}); fs.writeFileSync(process.env.SHOT, Buffer.from(data, "base64")); }

  // ---- Two choices one after the other: the last one counts, and nothing false is said ---------
  await run('window.said = []; new MutationObserver(() => said.push(document.querySelector("#toasts").textContent)).observe(document.querySelector("#toasts"), { childList: true, subtree: true })');
  for (const [first, second, pause] of [["2.0", "1.0", 0], ["2.0", "1.0.1", 0], ["1.0", "1.0.1", 5], ["2.0", "1.0.1", 40], ["1.0.1", "1.0", 40]]) {
    await run(`const pick = (name) => { document.querySelector("#docs-version").click(); [...document.querySelectorAll("#menu button")].find((one) => one.firstChild.textContent === name).click(); }; pick(${JSON.stringify(first)}); await new Promise((done) => setTimeout(done, ${pause})); pick(${JSON.stringify(second)});`);
    await settled((second === "2.0" ? now : "content/docs-versions/" + second) + "/start/install.md");
    await until(`${first}, then ${second}: the menu agrees`, `return ${shown} === "Docs ${second} Older"`);
    // One name can start like another.
    await until(`${first}, then ${second}: the line above the page agrees`, `return document.querySelector("#above span").textContent === "This page is in the docs of version ${second}."`);
  }
  // A choice ends the opening of a page, and the address names the page that is there.
  await click(row("Hello, World!"));
  await settled("content/posts/hello-world.md");
  await run('location.hash = "content/docs/start/setup.md"; await new Promise((done) => setTimeout(done)); document.querySelector("#docs-version").click(); [...document.querySelectorAll("#menu button")].find((one) => one.firstChild.textContent === "1.0.1").click();');
  await until("the chosen version", `return ${shown} === "Docs 1.0.1 Older"`);
  await sleep(300);
  expect("the address and the page", await run('return decodeURIComponent(location.hash.slice(1)) === document.querySelector("#where").title'), true);
  await run('location.hash = "content/docs-versions/1.0/start/install.md"');
  await settled(old + "/start/install.md");
  // A page that is opened right after a choice wins too.
  await run('document.querySelector("#docs-version").click(); [...document.querySelectorAll("#menu button")].find((one) => one.firstChild.textContent === "1.0.1").click(); location.hash = "content/docs-versions/1.0/start/setup.md";');
  await settled(old + "/start/setup.md");
  await sleep(300);
  expect("the version of the page that was opened last", await run(`return ${shown}`), "Docs 1.0 Older");
  expect("messages about versions that are there", await run('return said.filter((text) => /not in the docs|no version/.test(text))'), []);
  await click(row("Install"));
  await settled(old + "/start/install.md");

  // ---- A page that can't be saved stays, and so does the version ------------------------------
  const before = read(old + "/start/install.md");
  await click('document.querySelector("#status")');
  await click(button("Turn autosave off", "#menu"));
  await type(" Mine.");
  put(old + "/start/install.md", "Install", "Install it. Theirs.", "order: 1\n");
  await sleep(300);
  await choose("2.0");
  await until("the clash is named", 'return document.querySelector("#notice").textContent.includes("Someone else changed the same text")');
  expect("the version while a page can't be saved", await run(`return ${shown}`), "Docs 1.0 Older");
  expect("the text that can't be saved", (await run(`return ${body}`)).includes("Mine."), true);
  await click(button("Use theirs", "#notice"));
  await until("the clash is over", 'return document.querySelector("#notice").hidden && document.querySelector("#status").textContent === "Saved"');
  await click('document.querySelector("#status")');
  await click(button("Turn autosave on", "#menu"));
  fs.writeFileSync(path.join(site, old, "start/install.md"), before);
  await until("the text is as before", `return ${body}.trim() === "Install it."`);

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
  await until("the line that says which version it is in", 'return document.querySelector("#where").title.includes("untitled") && document.querySelector("#above").innerText.includes("This page is in the docs of version 1.0.")');
  await until("the caret is in the title", 'return document.querySelector("#page").contentDocument.activeElement?.dataset.rpField === "title"');
  await send("Input.insertText", { text: "Extra" });
  await press("Enter", "Enter", 13);
  await soon("the new page is in the old version", () => has(old + "/start/extra.md"));
  await settled(old + "/start/extra.md");

  // ---- A page that the other version does not have ----------------------------------------
  await click(row("Only before"));
  await settled(old + "/start/gone.md");
  await click(button("Go to 2.0", "#above"));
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
  await until("it is open in its version", `return ${shown} === "Docs 1.0 Older" && !document.querySelector("#above").hidden`);
  expect("the current docs at the end", files(now), current);

  // ---- A link straight to an old page, and small windows ---------------------------------------
  await open(site, old + "/start/setup.md");
  await settled(old + "/start/setup.md");
  expect("the menu after a direct link", await run(`return ${shown}`), "Docs 1.0 Older");
  for (const width of [320, 760, 1440]) {
    await size(width, 900);
    expect("nothing is wider than the window at " + width, await run("return document.documentElement.scrollWidth <= innerWidth"), true);
  }

  // ---- A post in a folder of the docs is no page of the current docs --------------------------------
  const settings = read("site.yaml");
  put(now + "/news/item.md", "Item", "A post in a folder of the docs.", "date: 2026-01-01\n");
  fs.writeFileSync(path.join(site, "site.yaml"), settings.replace(/^posts_dir:.*/m, "posts_dir: content/docs/news"));
  await until("the post is listed", `return !!${row("Item")}`);
  await click(row("Item"));
  await settled(now + "/news/item.md");
  expect("the version after opening a post", await run(`return ${shown}`), "Docs 1.0 Older");
  fs.writeFileSync(path.join(site, "site.yaml"), settings);
  await open(site, old + "/start/setup.md");
  await settled(old + "/start/setup.md");

  // ---- A version that is taken away while it is listed: with text that is not saved, and without ------
  const without = settings.replace(/^docs_versions:.*\n/m, "");
  await click('document.querySelector("#status")');
  await click(button("Turn autosave off", "#menu"));
  await type(" Unsaved.");
  fs.writeFileSync(path.join(site, "site.yaml"), without);
  await until("the menu goes away with the versions", 'return document.querySelector("#docs-version").hidden && document.querySelector("#above").hidden');
  await until("the editor says that the page can't be saved", 'return document.querySelector("#notice").textContent.includes("no longer part of the site")');
  expect("what was written is still on the screen", (await run(`return ${body}`)).includes("Unsaved."), true);
  fs.writeFileSync(path.join(site, "site.yaml"), settings);
  await until("the page can be saved again when the version is back", `return document.querySelector("#notice").hidden && ${shown} === "Docs 1.0 Older" && document.querySelector("#above").checkVisibility()`);
  await click('document.querySelector("#status")');
  await click(button("Save now", "#menu"));
  await soon("the text is saved", () => read(old + "/start/setup.md").includes("Unsaved."));
  // With autosave, what was written while the version was gone is saved once it is back.
  await click('document.querySelector("#status")');
  await click(button("Turn autosave on", "#menu"));
  fs.writeFileSync(path.join(site, "site.yaml"), without);
  await until("the page closes", 'return !document.querySelector("#welcome").hidden');
  fs.writeFileSync(path.join(site, "site.yaml"), settings);
  await until("the versions are back", 'return !document.querySelector("#docs-version").hidden');
  await run(`location.hash = ${JSON.stringify(old + "/start/setup.md")}`);
  await until("the page is open again", 'return document.querySelector("#welcome").hidden');
  await settled(old + "/start/setup.md");
  await sleep(300);
  await type(" Again.");
  fs.writeFileSync(path.join(site, "site.yaml"), without);
  await until("the editor says that the page can't be saved", 'return document.querySelector("#notice").checkVisibility() && document.querySelector("#notice button")?.textContent === "Leave without saving"');
  fs.writeFileSync(path.join(site, "site.yaml"), settings);
  await soon("autosave goes on", () => read(old + "/start/setup.md").includes("Again."));
  await settled(old + "/start/setup.md");
  await click('document.querySelector("#status")');
  await click(button("Turn autosave off", "#menu"));
  await type(" Lost.");
  fs.writeFileSync(path.join(site, "site.yaml"), without);
  await click(button("Leave without saving", "#notice"));
  await until("the start page", 'return !document.querySelector("#welcome").hidden');
  fs.writeFileSync(path.join(site, "site.yaml"), settings);
  await until("the versions are back", 'return !document.querySelector("#docs-version").hidden');
  expect("the message after leaving", await run('return document.querySelector("#notice").hidden'), true);
  await choose("1.0");
  await until("the old version is listed", `return ${shown} === "Docs 1.0 Older"`);
  await click(row("Setup"));
  await until("the page is open again", 'return document.querySelector("#welcome").hidden');
  await settled(old + "/start/setup.md");
  await sleep(300);
  fs.writeFileSync(path.join(site, "site.yaml"), without);
  await until("a page without changes closes", 'return !document.querySelector("#welcome").hidden && document.querySelector("#toasts").textContent.includes("no longer part of the site")');
  expect("the old page is still a file, without what was left", [has(old + "/start/setup.md"), read(old + "/start/setup.md").includes("Lost.")], [true, false]);
} catch (error) {
  failures.push(error.message);
}
await end("versions ok");
