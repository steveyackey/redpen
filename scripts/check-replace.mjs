// Replacing words in all pages in headless Chrome, with real clicks and keys: the places changed are the places shown.
// Usage: node scripts/check-replace.mjs path/to/redpen   (CHROME=path/to/chrome for another browser, SHOTS=folder for pictures)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, send, run, size, press, open, until, expect, click, button, settled, end } = await editorCheck("replace", 2);
const site = path.join(work, "site");
const file = (page) => path.join(site, "content", page);
const read = (page) => fs.readFileSync(file(page), "utf8");
const soon = async (what, test) => { for (let i = 0; i < 100; i++) { if (test()) return; await sleep(50); } throw new Error(`this never happened: ${what}`); };
const type = (text) => send("Input.insertText", { text });
const fill = async (n, text) => { await click(`document.querySelectorAll("#dialog input[type=text]")[${n}]`); await run(`document.querySelectorAll("#dialog input[type=text]")[${n}].select()`); if (text) await type(text); else await press("Backspace", "Backspace", 8); };
const action = 'document.querySelector("#dialog .actions .primary")';
const ready = (label) => until(label, `return ${action}?.textContent === ${JSON.stringify(label)} && !${action}.disabled`);
const rows = () => run('return [...document.querySelectorAll("#dialog .places label:not(.whole)")].map((one) => one.textContent)');
const shot = async (name) => { if (process.env.SHOTS) { const { data } = await send("Page.captureScreenshot", {}); fs.writeFileSync(path.join(process.env.SHOTS, name + ".png"), Buffer.from(data, "base64")); } };

const PAGES = {
  "docs/acme.md": "---\ntitle: Acme basics\n---\n\nAcme is a tool, and **Acme** is fast.\n\n## Install Acme\n\n```sh\nAcme run\n```\n",
  "docs/more.md": "---\ntitle: More\n---\n\nSee [how to install](acme.md#install-acme) and `Acme`.\n",
  "pages/shop.md": "---\ntitle: Shop\n---\n\nAcme sells things. acme is another word.\n",
};

try {
  await size(1440, 1000);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  for (const [name, text] of Object.entries(PAGES)) fs.writeFileSync(file(name), text);
  await open(site, "content/pages/shop.md");
  await settled("content/pages/shop.md");
  const now = () => Object.fromEntries(Object.keys(PAGES).map((name) => [name, read(name)]));

  // ---- Text that was typed right before counts, and every place is shown ------------------------
  await run('const f = document.querySelector("#page"), p = f.contentDocument.querySelector("[data-rp-root] p"); f.contentWindow.focus(); const s = f.contentWindow.getSelection(); s.selectAllChildren(p); s.collapseToEnd();');
  await type(" Buy Acme!");
  await click('document.querySelector("#filter")');
  await type("Acme");
  await click(button("Replace", ".search"));
  await until("the window", `return document.querySelector("#dialog").open && document.querySelectorAll("#dialog .places section").length === 2`);
  expect("without new words nothing can be replaced", await run(`return ${action}.disabled`), true);
  expect("the caret is where the new words go", await run('return document.activeElement === document.querySelectorAll("#dialog input[type=text]")[1]'), true);
  await type("Zoom*");
  await ready("Replace 6 places");
  const before = now();
  expect("the places", await rows(), ["AcmeZoom* sells things. acme is another word. Buy Acme!", "Acme sells things. acme is another word. Buy AcmeZoom*!", "Title: AcmeZoom* basics", "AcmeZoom* is a tool, and Acme is fast.", "Acme is a tool, and AcmeZoom* is fast.", "Install AcmeZoom*"]);
  expect("the rest is named", await run('return document.querySelector("#dialog [role=status]").textContent'), "6 places on 2 pages. 2 other places stay as written, such as code, addresses, and settings.");
  await shot("replace");
  for (const width of [320, 1440]) {
    await size(width, 1000);
    expect("nothing is wider than the window at " + width, await run("return document.documentElement.scrollWidth <= innerWidth && document.querySelector('#dialog').scrollWidth <= document.querySelector('#dialog').clientWidth"), true);
    if (width === 320) await shot("replace-small");
  }

  // ---- Nothing can be replaced with an old list, and what was left out stays out -------------------
  const box = 'document.querySelectorAll("#dialog .places label:not(.whole) input")[1]';
  await click(box);
  await ready("Replace 5 places");
  for (const [n, wrong, right] of [[0, "cme", "Acme"], [1, "Zoom", "Zoom*"]]) {
    const set = (text) => `const field = document.querySelectorAll("#dialog input[type=text]")[${n}]; field.value = ${JSON.stringify(text)}; field.dispatchEvent(new Event("input"));`;
    expect("while a list is on its way, a click on a place changes nothing", await run(`${set(wrong)} ${box}.click(); ${box}.click(); return ${action}.disabled`), true);
    await sleep(400);
    await run(set(right));
    await ready("Replace 5 places");
    expect("the place is still left out", await run(`return ${box}.checked`), false);
  }
  await click(box);
  await ready("Replace 6 places");

  // ---- Leaving places out, then one step to undo ---------------------------------------------------
  await click('document.querySelectorAll("#dialog .places label:not(.whole) input")[1]');
  await ready("Replace 5 places");
  await click('document.querySelectorAll("#dialog .places .whole input")[0]');
  await ready("Replace 6 places");
  await click('document.querySelectorAll("#dialog .places .whole input")[0]');
  await ready("Replace 4 places");
  await press("Enter", "Enter", 13);
  await soon("the words are replaced", () => read("docs/acme.md").includes("Install Zoom") && !read("docs/more.md").includes("#install-acme"));
  expect("the files", now(), {
    "docs/acme.md": PAGES["docs/acme.md"].replace("title: Acme", "title: Zoom*").replace("\nAcme is", "\nZoom* is").replace("**Acme**", "**Zoom\\***").replace("Install Acme", "Install Zoom*"),
    "docs/more.md": PAGES["docs/more.md"].replace("#install-acme", "#install-zoom"),
    "pages/shop.md": before["pages/shop.md"],
  });
  await until("a message", 'return document.querySelector("#toasts").textContent.includes("Replaced 4 places on 1 page. 1 link updated.")');
  await click(button("Undo", "#toasts"));
  await soon("Undo", () => JSON.stringify(now()) === JSON.stringify(before));

  // ---- The open page changes with the others -------------------------------------------------------------
  await sleep(300);
  await click(button("Replace", ".search"));
  await until("the window again", 'return document.querySelectorAll("#dialog .places section").length === 2');
  await type("Zoom");
  await ready("Replace 6 places");
  // Another program is faster: nothing changes, and the list is made again.
  fs.appendFileSync(file("docs/acme.md"), "\nMore of Acme.\n");
  const other = now();
  await click(action);
  await until("it says so", 'return document.querySelector("#dialog").open && document.querySelector("#dialog .problem").textContent.includes("Nothing was replaced")');
  expect("no file changed", now(), other);
  await ready("Replace 7 places");
  await click(action);
  await until("the open page shows the new words", 'return document.querySelector("#page").contentDocument?.querySelector("[data-rp-root]")?.textContent.includes("Buy Zoom!")');
  expect("no place is left", Object.values(now()).join("").match(/Acme/g).length, 2);

  // ---- Words that are nowhere, and none ------------------------------------------------------------------------
  await run('const f = document.querySelector("#filter"); f.value = "zooms"; f.dispatchEvent(new Event("input"));');
  await click(button("Replace", ".search"));
  await until("nothing is found", 'return document.querySelector("#dialog [role=status]")?.textContent === "“zooms” is on none of the pages in the list. Upper and lower case count."');
  await fill(0, "");
  await sleep(400);
  expect("nothing to look for", [await rows(), await run(`return ${action}.disabled`)], [[], true]);
  await press("Escape", "Escape", 27);
  await run('const f = document.querySelector("#filter"); f.value = ""; f.dispatchEvent(new Event("input"));');
  expect("the button goes with the search", await run('return document.querySelector("#replace").checkVisibility()'), false);
} catch (error) {
  expect("the check", error.message, "no error");
}
await end("replacing ok");
