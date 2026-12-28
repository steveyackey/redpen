// Working on a site in the visual editor, in headless Chrome with real clicks and keys: the browser's
// Back button, the page list, search, moving pages and undoing it, for a small and a larger site.
// Usage: node scripts/check-editing.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { freePort, openBrowser, sleep, workspace } from "./browser.mjs";

const redpen = path.resolve(process.argv[2] ?? "result/bin/redpen");
const space = workspace("check-editing", 4);
const { work, start, finish } = space;
const failures = [];

/** A site with posts and docs sections on top of what `redpen new` makes. */
function makeSite(name, posts, sections) {
  const site = path.join(work, name);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  const put = (file, text) => { fs.mkdirSync(path.dirname(path.join(site, "content", file)), { recursive: true }); fs.writeFileSync(path.join(site, "content", file), text); };
  for (let i = 1; i <= posts; i++) {
    const year = 2025 - (i % 3), month = String(1 + (i % 12)).padStart(2, "0");
    put(`posts/post-${i}.md`, `---\ntitle: ${i === posts ? "Über Crème brûlée" : "Notes about kubernetes " + i}\ndate: ${year}-${month}-10\ntags: [${i % 2 ? "cooking" : "garden"}]\n${i % 10 === 0 ? "draft: true\n" : ""}---\n\nText of post ${i}.\n`);
  }
  for (let s = 1; s <= sections; s++) {
    put(`docs/part-${s}/index.md`, `---\ntitle: Part ${s}\nsection_title: Part ${s}\nsection_order: ${s * 10}\n---\n\nAbout this part.\n`);
    for (let i = 1; i <= 6; i++) put(`docs/part-${s}/page-${i}.md`, `---\ntitle: Chapter ${s}.${i}\norder: ${i * 10}\n---\n\nSee [the next one](page-${i % 6 + 1}.md).\n`);
  }
  return site;
}

const { send, run, size, press } = await openBrowser(space);

async function open(site, hash = "") {
  const port = await freePort();
  start(redpen, ["edit", site, "--no-open", "-p", String(port)]);
  for (let i = 0; i < 100; i++) { if (await fetch(`http://127.0.0.1:${port}/`).catch(() => null)) break; await sleep(50); }
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/_redpen/edit${hash ? "#" + hash : ""}` });
  await until("the editor opens", 'return document.querySelector("#tree a, #tree p") && (!document.querySelector("#welcome").hidden || document.querySelector("#page").contentDocument?.querySelector("[data-rp-root]"))');
  return port;
}

/** Wait until code in the page returns something true. */
async function until(what, body, ms = 5000) {
  for (let waited = 0; waited < ms; waited += 50) {
    const value = await run(body).catch(() => null);
    if (value) return value;
    await sleep(50);
  }
  throw new Error("this never happened: " + what);
}

const expect = (what, seen, wanted) => { if (JSON.stringify(seen) !== JSON.stringify(wanted)) failures.push(`${what}: ${JSON.stringify(seen)}, not ${JSON.stringify(wanted)}`); };

/** Click the middle of an element with the mouse. */
async function click(find, modifiers = 0) {
  const at = await until(find, `const e = ${find}; if (!e) return null; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };`);
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1, modifiers });
}
const row = (title) => `[...document.querySelectorAll("#tree a")].find((a) => a.textContent.includes(${JSON.stringify(title)}))`;
const button = (text, inside = "body") => `[...document.querySelectorAll("${inside} button")].find((b) => b.checkVisibility() && b.textContent.trim().startsWith(${JSON.stringify(text)}))`;

/** The page that each part of the window shows. All of them have to agree. */
const shown = () => run(`
  const inFrame = document.querySelector("#page").contentWindow.location.search;
  return { address: decodeURIComponent(location.hash.slice(1)), view: new URLSearchParams(inFrame).get("path"), title: document.querySelector("#details label input")?.value, list: document.querySelector("#tree a[aria-current]")?.getAttribute("title")?.split(" · ")[0] ?? null };`);
const settled = (file) => until(file + " is open", `return document.querySelector("#where").title === ${JSON.stringify(file)} && document.querySelector("#page").contentDocument?.querySelector("[data-rp-root]")`);

try {
  // ---- Back and Forward --------------------------------------------------
  await size(1440, 900);
  const site = makeSite("small", 3, 2);
  await open(site, "content/docs/part-1/page-1.md");
  const chapter = (n) => ({ address: `content/docs/part-1/page-${n}.md`, view: `content/docs/part-1/page-${n}.md`, title: "Chapter 1." + n, list: `content/docs/part-1/page-${n}.md` });
  for (const n of [2, 3]) { await click(row("Chapter 1." + n)); await settled(`content/docs/part-1/page-${n}.md`); }
  for (const [move, n] of [["back", 2], ["back", 1], ["forward", 2]]) {
    await run(`history.${move}()`);
    await sleep(500);
    expect(`after going ${move}`, await shown(), chapter(n));
  }
  // What is thrown away is the page on the screen.
  const before = await shown();
  await click(button("Move to trash", "#details"));
  await sleep(500);
  expect("the page that was on the screen is gone", fs.existsSync(path.join(site, before.view ?? "")), false);
  expect("the other pages are still there", [1, 3].map((n) => fs.existsSync(path.join(site, `content/docs/part-1/page-${n}.md`))), [true, true]);

  // ---- Trash ---------------------------------------------------------------
  await click('document.querySelector("#trash")');
  await click(button("Restore", "#dialog"));
  await until("the page is back", `return ${row("Chapter 1.2")} && document.querySelector("#trash").hidden`);
  expect("the restored file", fs.existsSync(path.join(site, before.view ?? "")), true);
  await press("Escape", "Escape", 27);

  // ---- Moving --------------------------------------------------------------
  await click(row("Chapter 1.1"));
  await settled("content/docs/part-1/page-1.md");
  const original = fs.readFileSync(path.join(site, "content/docs/part-1/page-1.md"), "utf8");
  await run('const s = document.querySelector("#details select"); s.value = "part-2"; s.dispatchEvent(new Event("change"))');
  // Part 2 has a page of that name, so nothing moves and the page says so.
  await until("a message about the name", 'return /already a file/.test(document.querySelector("#toasts").textContent)');
  expect("the page after a refused move", fs.readFileSync(path.join(site, "content/docs/part-1/page-1.md"), "utf8"), original);
  await run('const s = document.querySelector("#details select"); s.value = ""; s.dispatchEvent(new Event("change"))');
  await settled("content/docs/page-1.md");
  expect("the link in the moved page", /\]\((.*?)\)/.exec(fs.readFileSync(path.join(site, "content/docs/page-1.md"), "utf8"))[1], "part-1/page-2.md");
  expect("the link to the moved page", /\]\((.*?)\)/.exec(fs.readFileSync(path.join(site, "content/docs/part-1/page-6.md"), "utf8"))[1], "../page-1.md");
  await click(button("Undo", "#toasts"));
  await settled("content/docs/part-1/page-1.md");
  expect("the page after undoing the move", fs.readFileSync(path.join(site, "content/docs/part-1/page-1.md"), "utf8"), original);
  expect("the link after undoing the move", /\]\((.*?)\)/.exec(fs.readFileSync(path.join(site, "content/docs/part-1/page-6.md"), "utf8"))[1], "page-1.md");

  // ---- New pages start where you are ---------------------------------------
  await click('document.querySelector("#new")');
  expect("the section of a new page", await until("the dialog", 'return document.querySelector("#dialog select")?.value'), "part-1");
  await press("Escape", "Escape", 27);
  expect("filters on a small site", await run('return document.querySelector("#show").hidden'), true);

  // ---- A larger site -------------------------------------------------------
  const large = makeSite("large", 180, 14);
  const last = "content/posts/post-1.md";
  await open(large, last);
  const inList = () => run('const r = document.querySelector("#tree a[aria-current]")?.getBoundingClientRect(), t = document.querySelector("#tree").getBoundingClientRect(); return !!r && r.top >= t.top && r.bottom <= t.bottom');
  expect("the list shows the open post, far down the posts", await inList(), true);
  expect("rows in the list", await run('return document.querySelectorAll("#tree a").length < 40'), true);
  await run('location.hash = "content/docs/part-13/page-4.md"');
  await settled("content/docs/part-13/page-4.md");
  expect("the list shows the open doc", await inList(), true);

  const find = async (text) => {
    await click('document.querySelector("#filter")');
    await run('document.querySelector("#filter").select()');
    await send("Input.insertText", { text });
    await sleep(60);
    return run('return [...document.querySelectorAll("#tree a")].map((a) => a.querySelector("span").firstChild.data)');
  };
  expect("a word without its accents, before the middle of other words", (await find("uber"))[0], "Über Crème brûlée");
  expect("words in another order", await find("brulee creme"), ["Über Crème brûlée"]);
  expect("the middle of a tag is no match", (await find("ooking")).length, 0);
  expect("a tag, a month, and a year", (await find("garden march 2023")).length > 0, true);
  expect("drafts by word", (await find("draft")).length, 18);
  expect("a result says when it is from", await run('return /\\d{4}/.test(document.querySelector("#tree a small").textContent)'), true);
  expect("a section and a page in it", (await find("part 13 chapter 13.2"))[0], "Chapter 13.2");
  await press("Escape", "Escape", 27);
  expect("the list shows the open page after a search", await inList(), true);

  await click('document.querySelector("#show")');
  await click(button("Drafts", "#menu"));
  expect("drafts only", await run('return document.querySelectorAll("#tree a").length'), 18);
  await click('document.querySelector("#show")');
  expect("no filter without pages", await run('return [...document.querySelectorAll("#menu small")].some((s) => s.textContent === "0")'), false);
  await press("Escape", "Escape", 27);
} catch (error) {
  failures.push(error.message);
}
if (failures.length) console.error(failures.join("\n") + `\n${failures.length} problems`);
else console.log("editing ok");
await finish(failures.length ? 1 : 0);
