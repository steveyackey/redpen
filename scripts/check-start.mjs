// New in the visual editor: a page starts at once, what is typed right after the click is in it, its file is called
// after the title, and nothing stays of a page that was left empty. In headless Chrome with real clicks and keys.
// Usage: node scripts/check-start.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, failures, send, run, size, press, open, until, expect, click, row, button, settled, end } = await editorCheck("start", 3);

const site = path.join(work, "site");
const read = (file) => fs.readFileSync(path.join(site, "content", file), "utf8");
const files = () => fs.readdirSync(path.join(site, "content"), { recursive: true }).map((file) => file.replaceAll("\\", "/")).filter((file) => file.endsWith(".md")).sort();
const type = (text) => send("Input.insertText", { text });
const enter = () => press("Enter", "Enter", 13);
const fresh = 'document.querySelector("#new")';
const start = (kind) => kind ? click('document.querySelector("#new-kind")').then(() => click(button(kind, "#menu"))) : click(fresh);
const inFrame = (body) => `const page = document.querySelector("#page").contentDocument; ${body}`;
const inTitle = inFrame('return page?.activeElement?.dataset.rpField === "title"');
const soon = async (what, test) => { for (let i = 0; i < 100; i++) { try { if (test()) return; } catch { /* not yet */ } await sleep(50); } throw new Error("this never happened: " + what + "\n" + files().join("\n")); };
const body = (file) => read(file).replace(/^---\n[^]*?\n---\n/, "").trim();
const title = (file) => /^title: "?(.*?)"?$/m.exec(read(file))?.[1];

try {
  await size(1280, 800);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  await open(site);
  const before = files();

  // ---- Title, Enter, text --------------------------------------------------------
  await click(button("Write something new"));
  await until("the caret is in the title", inTitle);
  expect("no window asks for anything", await run('return document.querySelector("#dialog").open'), false);
  expect("what the empty title says", await run(inFrame('const t = page.activeElement; return [t.textContent, page.defaultView.getComputedStyle(t, "::before").content]')), ["", '"Untitled"']);
  await type("On slow mornings");
  await enter();
  await until("the caret is in the text", inFrame('return page.activeElement?.dataset.rpRoot !== undefined'));
  await type("The kettle takes its time.");
  // The file gets its name while somebody writes, and the caret stays.
  await soon("the file is called after the title", () => files().includes("posts/on-slow-mornings.md"));
  await type(" So do I.");
  await soon("the text is in the file", () => body("posts/on-slow-mornings.md") === "The kettle takes its time. So do I.");
  await settled("content/posts/on-slow-mornings.md");
  expect("the title in the file", title("posts/on-slow-mornings.md"), "On slow mornings");
  expect("it is a draft", /^draft: true$/m.test(read("posts/on-slow-mornings.md")), true);
  expect("the files", files(), [...before, "posts/on-slow-mornings.md"].sort());
  expect("the address bar", await run('return decodeURIComponent(location.hash)'), "#content/posts/on-slow-mornings.md");

  // ---- Another title before anybody saw it ---------------------------------------
  await run(inFrame('const t = page.querySelector("[data-rp-field=title]"); document.querySelector("#page").contentWindow.focus(); t.focus(); page.getSelection().selectAllChildren(t); page.getSelection().collapseToEnd()'));
  await type(" in May");
  await enter();
  await soon("the file follows the title", () => files().includes("posts/on-slow-mornings-in-may.md") && !files().includes("posts/on-slow-mornings.md"));

  // ---- Typed before the page is there --------------------------------------------
  await run('window.realFetch = window.fetch; window.fetch = async (url, options) => { if (/api\\/new/.test(url)) await new Promise((done) => setTimeout(done, 700)); return realFetch(url, options); }');
  await start();
  await sleep(50);
  await type("Quick idea");
  await enter();
  await type("with a thought");
  await enter();
  await type("and one more");
  await soon("all that was typed while the page was made", () => body("posts/quick-idea.md") === "with a thought\n\nand one more");
  await run("window.fetch = realFetch");
  await settled("content/posts/quick-idea.md");

  // ---- The same title twice --------------------------------------------------------
  await start();
  await until("the next empty title", inTitle);
  await type("Quick idea");
  await enter();
  await soon("a name that is taken gets a number", () => files().includes("posts/quick-idea-2.md"));
  expect("the first one stays", body("posts/quick-idea.md"), "with a thought\n\nand one more");

  // ---- Left empty ------------------------------------------------------------------
  const there = files();
  await start();
  await until("the empty page", inTitle);
  await soon("its file", () => files().includes("posts/untitled.md"));
  await click(fresh);
  await sleep(300);
  expect("New on an empty page stays there", files(), [...there, "posts/untitled.md"].sort());
  await click(row("Quick idea"));
  await soon("the empty page is gone", () => JSON.stringify(files()) === JSON.stringify(there));
  await run("history.back()");
  await until("Back to an empty page that is gone leads to the start page", 'return !document.querySelector("#welcome").hidden && !document.querySelector("#toasts").textContent.includes("not")');
  expect("nothing went to the trash", await run('return document.querySelector("#trash").hidden'), true);

  // ---- Something in it, and no title -------------------------------------------------
  await start("Page");
  await until("the empty page", inTitle);
  await enter();
  await type("Only a thought");
  await soon("a text without a title is kept", () => body("pages/untitled.md") === "Only a thought");
  await click('document.querySelector("#publish")');
  await until("Publish asks for the title", 'return document.querySelector("#toasts").textContent.includes("Give it a title first")');
  await until("and goes there", inTitle);
  expect("it is still a draft", /^draft: true$/m.test(read("pages/untitled.md")), true);
  // Publish comes right after the title, so the name has to be there first.
  await type("About tea");
  await click('document.querySelector("#publish")');
  await soon("it is published under its title", () => /^draft:/m.test(read("pages/about-tea.md")) === false || /^draft: false$/m.test(read("pages/about-tea.md")));
  expect("no other address leads there", /aliases/.test(read("pages/about-tea.md")), false);
  await run(inFrame('const t = page.querySelector("[data-rp-field=title]"); document.querySelector("#page").contentWindow.focus(); t.focus(); page.getSelection().selectAllChildren(t); page.getSelection().collapseToEnd()'));
  await type(" and milk");
  await enter();
  await soon("the new title is saved", () => title("pages/about-tea.md") === "About tea and milk");
  await sleep(1200);
  expect("the address of a published page stays", files().includes("pages/about-tea.md"), true);

  // ---- In the docs, beside the page that is open, and in Markdown ---------------------
  const doc = files().find((file) => /^docs\/[^/]+\/(?!index)/.test(file));
  await click(`document.querySelector('#tree a[href="#content/${doc}"]') ?? document.querySelector('#tree a[href="#${encodeURIComponent("content/" + doc)}"]')`);
  await settled("content/" + doc);
  expect("what New starts there", await run(`return ${fresh}.title`), "New doc");
  await click('document.querySelector("#markdown")');
  await until("the Markdown", 'return !document.querySelector("#source").hidden');
  await start();
  await until("the caret is in the title of the Markdown", 'const s = document.querySelector("#source"); return document.activeElement === s && /title: "?$/.test(s.value.slice(0, s.selectionStart))');
  await type("Brewing");
  await sleep(1200);
  await click('document.querySelector("#visual")');
  const made = doc.replace(/[^/]+$/, "brewing.md");
  await soon("the doc is in the same section", () => files().includes(made));
  await settled("content/" + made);

  // ---- On a phone ----------------------------------------------------------------------
  await size(390, 844);
  await run('document.body.classList.remove("no-sidebar"); document.body.classList.add("no-details")');
  await start("Post");
  await until("the caret is in the title on a phone", inTitle);
  expect("the page list is out of the way", await run('return document.body.classList.contains("no-sidebar")'), true);
  await type("From the train");
  await enter();
  await soon("a page from a phone", () => files().includes("posts/from-the-train.md"));
} catch (error) {
  failures.push(String(error.stack ?? error));
  failures.push("toasts: " + await run('return document.querySelector("#toasts").textContent').catch(() => ""));
}
await end("New starts a page at once, keeps what is typed, and leaves nothing behind.");
