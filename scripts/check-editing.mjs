// Working on a site in the visual editor, in headless Chrome with real clicks and keys: the browser's
// Back button, the page list, search, moving pages and undoing it, for a small and a larger site.
// Usage: node scripts/check-editing.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, failures, send, run, size, press, open, until, expect, click, row, button, shown, settled, end } = await editorCheck("editing", 4);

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

/** Each chapter has a link from another one, so the editor asks first. */
const trash = async () => { await click(button("Move to trash", "#details")); await click(button("Move to trash", "#dialog")); };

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
    expect(`the text after going ${move}`, await run('return document.querySelector("#page").contentDocument.querySelector("[data-rp-root]")?.textContent.trim()'), "See the next one.");
  }
  // A browser may load the frame again on its own. The page comes back, with what was just typed.
  await until("a place to write", 'const f = document.querySelector("#page"), r = f.contentDocument.querySelector("[data-rp-root]"); if (!r) return false; f.contentWindow.focus(); r.focus(); f.contentDocument.getSelection().selectAllChildren(r); f.contentDocument.getSelection().collapseToEnd(); return true');
  await send("Input.insertText", { text: " KEPT" });
  await run('document.querySelector("#page").contentWindow.location.reload()');
  await sleep(700);
  await until("the text is back after the frame loads again", 'return document.querySelector("#page").contentDocument?.querySelector("[data-rp-root]")?.textContent.includes("KEPT")');
  expect("the file has what was typed before the frame loaded again", fs.readFileSync(path.join(site, "content/docs/part-1/page-2.md"), "utf8").includes("KEPT"), true);

  // Back right after typing saves the text and goes there.
  await click(row("Chapter 1.3"));
  await settled("content/docs/part-1/page-3.md");
  await until("a place to write in the next page", 'const f = document.querySelector("#page"), r = f.contentDocument.querySelector("[data-rp-root]"); if (!r) return false; f.contentWindow.focus(); r.focus(); f.contentDocument.getSelection().selectAllChildren(r); f.contentDocument.getSelection().collapseToEnd(); return true');
  await send("Input.insertText", { text: " LEAVING" });
  await run("history.back()");
  await sleep(1200);
  // Firefox has a step for the frame that was loaded again while there was a page to go forward to.
  if (process.env.ENGINE === "firefox" && (await shown()).address === chapter(3).address) { await run("history.back()"); await sleep(1200); }
  expect("after typing and going back", await shown(), chapter(2));
  expect("the text that was typed right before going back", fs.readFileSync(path.join(site, "content/docs/part-1/page-3.md"), "utf8").includes("LEAVING"), true);

  // What is thrown away is the page on the screen.
  const before = await shown();
  await trash();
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
  // Part 2 has a page of that name, so this one gets another.
  await settled("content/docs/part-2/page-1-2.md");
  await click(button("Undo", "#toasts"));
  await settled("content/docs/part-1/page-1.md");
  expect("the page after undoing a move with a new name", fs.readFileSync(path.join(site, "content/docs/part-1/page-1.md"), "utf8"), original);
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
  await settled("content/docs/part-1/untitled.md");
  await click(row("Chapter 1.1"));
  await settled("content/docs/part-1/page-1.md");
  await until("the empty page is gone", 'return ![...document.querySelectorAll("#tree a")].some((a) => a.textContent.includes("Untitled"))');
  // ---- Arranging docs ------------------------------------------------------
  const drag = async (from, to, below = true) => {
    const box = async (find) => until(find, `const e = ${find}; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + 40, y: r.y, h: r.height };`);
    await run(`${from}.scrollIntoView({ block: "nearest" })`);
    const a = await box(from), b = await box(to);
    const mouse = (type, x, y) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
    await mouse("mousePressed", a.x, a.y + a.h / 2);
    const y = b.y + (below ? b.h - 3 : 3);
    for (let i = 1; i <= 8; i++) { await mouse("mouseMoved", a.x + 4, a.y + a.h / 2 + (y - a.y - a.h / 2) * i / 8); await sleep(15); }
    await mouse("mouseReleased", a.x + 4, y);
  };
  const group = (slug) => `document.querySelector('[data-key="doc/${slug}"]')`;
  const order = (slug) => run(`return [...${group(slug)}.closest("section").querySelectorAll("a span")].map((s) => s.firstChild.data.replace("Chapter ", ""))`);
  const becomes = (what, body, wanted) => until(what + " becomes " + JSON.stringify(wanted), `const seen = await (async () => { ${body} })(); return JSON.stringify(seen) === ${JSON.stringify(JSON.stringify(wanted))}`);
  const orderBody = (slug) => `return [...${group(slug)}.closest("section").querySelectorAll("a span")].map((s) => s.firstChild.data.replace("Chapter ", ""))`;
  const snapshot = () => Object.fromEntries(fs.readdirSync(path.join(site, "content"), { recursive: true }).filter((f) => f.endsWith(".md")).sort().map((f) => [f, fs.readFileSync(path.join(site, "content", f), "utf8")]));
  const start0 = snapshot();
  const undone = async (what) => { await click(button("Undo", "#toasts")); await until("undo of " + what, 'return document.querySelector("#said").textContent === "Undone"'); await sleep(150); expect("files after undoing " + what, snapshot(), start0); };

  await drag(row("Chapter 1.5"), row("Chapter 1.2"));
  await becomes("part 1", orderBody("part-1"), ["Part 1", "1.1", "1.2", "1.5", "1.3", "1.4", "1.6"]);
  expect("files changed by one drag", Object.entries(snapshot()).filter(([f, text]) => start0[f] !== text).map(([f]) => f), ["docs/part-1/page-5.md"]);
  expect("the open page after a drag", (await shown()).address, "content/docs/part-1/page-1.md");
  await undone("a drag");
  await becomes("part 1", orderBody("part-1"), ["Part 1", "1.1", "1.2", "1.3", "1.4", "1.5", "1.6"]);

  await drag(row("Chapter 1.4"), row("Chapter 2.1"), false);
  await becomes("part 2", orderBody("part-2"), ["Part 2", "1.4", "2.1", "2.2", "2.3", "2.4", "2.5", "2.6"]);
  await undone("a drag to another section");

  await run(`${row("Chapter 1.2")}.focus()`);
  await press("ArrowDown", "ArrowDown", 40, 1 + 8);
  await becomes("part 1 by keys", orderBody("part-1"), ["Part 1", "1.1", "1.3", "1.2", "1.4", "1.5", "1.6"]);
  await until("the row keeps the focus", 'return document.activeElement.textContent.includes("Chapter 1.2")');
  await undone("a move by keys");

  await drag(group("part-2"), group("part-1"), false);
  await becomes("the sections", 'return [...document.querySelectorAll("[data-key^=doc] span")].map((s) => s.textContent).filter((s) => /^Part/.test(s))', ["Part 2", "Part 1"]);
  await undone("a drag of a section");

  const option = async (slug, label) => { await run(`${group(slug)}.focus()`); await click(`${group(slug)}.parentElement.querySelector(".options")`); await click(button(label, "#menu")); };
  await option("part-1", "Rename");
  await until("the dialog", 'return document.querySelector("#dialog").open');
  await send("Input.insertText", { text: "First steps" });
  await click(button("Rename", "#dialog"));
  await until("the new name", `return ${group("part-1")}.textContent.startsWith("First steps")`);
  await undone("a new name");

  await option("part-1", "Delete section");
  // Nothing is chosen for them: the pages go where someone says.
  await click(button("Delete section", "#dialog"));
  expect("a section is not deleted before there is a place for its pages", await run('return document.querySelector("#dialog").open'), true);
  await run('const s = document.querySelector("#dialog select"); s.value = ""; s.dispatchEvent(new Event("change"))');
  await click(button("Delete section", "#dialog"));
  await until("the section is gone", `return !${group("part-1")}`);
  expect("pages are kept when a section is deleted", Object.keys(snapshot()).length, Object.keys(start0).length);
  await undone("deleting a section");
  await settled("content/docs/part-1/page-1.md");

  // ---- Writing while a change is on its way ----------------------------------
  const slow = (action) => run(`window.realFetch ??= window.fetch; window.fetch = async (...a) => { const r = await realFetch(...a); if (a[0].endsWith("/api/${action}")) await new Promise((done) => setTimeout(done, 900)); return r; }`);
  const write = async (text) => { await run(`const f = document.querySelector("#page"), d = f.contentDocument, p = [...d.querySelectorAll("[data-rp-root] p")].at(-1); f.contentWindow.focus(); d.querySelector("[data-rp-root]").focus(); d.getSelection().selectAllChildren(p); d.getSelection().collapseToEnd()`); await send("Input.insertText", { text }); };
  const notice = () => run('const n = document.querySelector("#notice"); return n.hidden ? "" : n.textContent');
  const placed = path.join(site, "content/docs/part-2/page-1-2.md");
  // A save that is still on its way must not be left behind.
  await slow("save");
  await write(" SAVED-LATE");
  await sleep(1000);
  await drag(row("Chapter 1.1"), row("Chapter 2.3"), false);
  await settled("content/docs/part-2/page-1-2.md");
  expect("words typed before a move", fs.readFileSync(placed, "utf8").includes("SAVED-LATE"), true);
  expect("no message after a move", await notice(), "");
  await slow("revert");
  await click(button("Undo", "#toasts"));
  await sleep(600);
  await send("Input.insertText", { text: "LOST" });
  await settled("content/docs/part-1/page-1.md");
  expect("no message after a slow undo", await notice(), "");
  await slow("place");
  await write(" BEFORE");
  await drag(row("Chapter 1.1"), row("Chapter 2.3"), false);
  await sleep(500);
  await send("Input.insertText", { text: " DURING" });
  await settled("content/docs/part-2/page-1-2.md");
  await sleep(1200);
  expect("no message after a slow move", await notice(), "");
  expect("the file at the old place after a slow move", fs.existsSync(path.join(site, "content/docs/part-1/page-1.md")), false);
  expect("words typed right before a slow move", fs.readFileSync(placed, "utf8").includes("BEFORE"), true);
  const inPage = () => run('return document.querySelector("#page").contentDocument.querySelector("[data-rp-root]").textContent');
  expect("the page shows what its file has", (await inPage()).includes("DURING"), fs.readFileSync(placed, "utf8").includes("DURING"));
  await slow("save");
  await write(" LAST-WORDS");
  await sleep(1000);
  await trash();
  await until("the page is in the trash", `return document.querySelector("#where").textContent === "" || !document.querySelector("#welcome").hidden`);
  expect("words typed right before the trash", fs.readFileSync(path.join(site, ".redpen-trash/content/docs/part-2/page-1-2.md"), "utf8").includes("LAST-WORDS"), true);
  expect("no message after the trash", await notice(), "");

  // ---- A request that fails right after a change -----------------------------
  await open(site, "content/docs/part-1/page-3.md");
  await settled("content/docs/part-1/page-3.md");
  const third = path.join(site, "content/docs/part-1/page-3.md"), moved = path.join(site, "content/docs/part-2/page-3-2.md");
  /** Fail (or never answer) the requests to `target` that come after one to `action`, until `window.healed`. */
  const failAfter = (action, target, hang = false) => run(`window.realFetch ??= window.fetch; let armed = false; window.healed = false; window.fetch = async (...a) => {
    if (armed && !healed && a[0].includes("/api/${target}")) { if (!${hang}) throw new TypeError("failed"); return new Promise((_, no) => a[1].signal.addEventListener("abort", () => no(a[1].signal.reason))); }
    if (a[0].endsWith("/api/${action}")) armed = true;
    return realFetch(...a); }`);
  const everything = () => JSON.stringify([third, moved].map((f) => fs.existsSync(f) ? fs.readFileSync(f, "utf8") : null));
  const tryAgain = button("Try again", "#notice");
  /** Words typed while the page is not back yet are not taken, and nothing says that they are saved. */
  const closed = async (what) => {
    await until(what + ": a way to try again", `return ${tryAgain}`);
    const then = everything();
    await run('const f = document.querySelector("#page"); f.contentWindow.focus(); f.contentDocument.querySelector("[data-rp-root]")?.focus()');
    await send("Input.insertText", { text: "TYPED" });
    await sleep(1100);
    expect(what + ": no typing before the page is back", await run('return !!document.querySelector("#page").contentDocument.querySelector("[data-rp-root]")?.textContent.includes("TYPED")'), false);
    expect(what + ": files", everything(), then);
    await run("window.healed = true");
    await click(tryAgain);
  };
  for (const [place, target, hang] of [["place", "site"], ["place", "doc?", true], ["place", "place"]]) {
    const what = "no " + target + " after a move";
    await run("const real = AbortSignal.timeout.bind(AbortSignal); AbortSignal.timeout = (ms) => real(Math.min(ms, 700))");
    if (target === "place") await run('window.realFetch ??= window.fetch; let lost = false; window.fetch = async (...a) => { const r = await realFetch(...a); if (!lost && a[0].endsWith("/api/place")) { lost = true; throw new TypeError("lost"); } return r; }');
    else await failAfter(place, target, hang);
    await drag(row("Chapter 1.3"), row("Chapter 2.3"), false);
    if (target !== "place") await closed(what); else {
      // The answer was lost, so the app asks what became of the change, and does not send it again.
      await settled("content/docs/part-2/page-3-2.md");
      await until(what + ": Undo", `return ${button("Undo", "#toasts")}`);
      expect(what + ": moved once", [fs.existsSync(third), fs.existsSync(moved)], [false, true]);
      break;
    }
    await settled("content/docs/part-2/page-3-2.md");
    await write(" AFTER");
    await until(what + ": typing works again", `return document.querySelector("#status").textContent === "Editing"`);
    await sleep(1200);
    expect(what + ": words are saved again", fs.readFileSync(moved, "utf8").includes("AFTER"), true);
    await run("window.fetch = realFetch");
    await click(row("Chapter 1.4"));
    await settled("content/docs/part-1/page-4.md");
    await click(row("Chapter 1.3"));
    await settled("content/docs/part-2/page-3-2.md");
    await drag(row("Chapter 1.3"), row("Chapter 1.5"), false);
    await settled("content/docs/part-1/page-3.md");
    await failAfter("revert", "site");
    await click(button("Undo", "#toasts"));
    await closed("an undo");
    await settled("content/docs/part-2/page-3-2.md");
    await run("window.fetch = realFetch");
    await drag(row("Chapter 1.3"), row("Chapter 1.5"), false);
    await settled("content/docs/part-1/page-3.md");
  }
  await run("window.fetch = realFetch");
  await click(row("Chapter 1.4"));
  await settled("content/docs/part-1/page-4.md");
  await failAfter("trash", "site");
  await trash();
  await closed("the trash");
  await until("the start page after the trash", 'return !document.querySelector("#welcome").hidden && document.querySelector("#notice").hidden');
  await run("window.fetch = realFetch");

  // ---- New, and the one Undo ---------------------------------------------------
  await click('document.querySelector("#new-kind")');
  await click(button("Doc", "#menu"));
  await send("Input.insertText", { text: "Fresh page" });
  await press("Enter", "Enter", 13);
  await until("the new page", 'return /fresh-page/.test(document.querySelector("#where").title)');
  await send("Input.insertText", { text: "First words" });
  await sleep(1300);
  const fresh = fs.readdirSync(path.join(site, "content"), { recursive: true }).find((f) => f.endsWith("fresh-page.md"));
  expect("words typed right after New", fs.readFileSync(path.join(site, "content", fresh), "utf8").includes("First words"), true);

  const undoLabel = () => run('const u = document.querySelector("#undo"); return u.hidden || u.disabled ? null : u.title');
  await click(row("Chapter 2.4"));
  await settled("content/docs/part-2/page-4.md");
  const order4 = () => /order: (\d+)/.exec(fs.readFileSync(path.join(site, "content/docs/part-2/page-4.md"), "utf8"))[1];
  const was = order4();
  await drag(row("Chapter 2.2"), row("Chapter 2.5"));
  await until("the message of the move", 'return /is now/.test(document.querySelector("#toasts").textContent)');
  await run('document.querySelector("#toasts").replaceChildren()');
  expect("Undo says what it undoes", /^Undo: “Chapter 2.2” is now/.test(await undoLabel()), true);
  await click('document.querySelector("#undo")');
  await until("the move is undone", 'return document.querySelector("#said").textContent === "Undone"');
  expect("Undo goes on with the change before that", /^Undo: Moved “Chapter 1.4” to the trash/.test(await undoLabel()), true);

  // Holding the keys for Undo goes back through the text, and not into a change to other pages.
  await click(row("Chapter 2.1"));
  await settled("content/docs/part-2/page-1.md");
  await drag(row("Chapter 2.4"), row("Chapter 2.2"), false);
  await until("a change to undo", 'return /is now/.test(document.querySelector("#toasts").textContent)');
  const held = order4();
  await run('document.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true, metaKey: true, repeat: true, bubbles: true, cancelable: true }))');
  await sleep(500);
  expect("a held key does not undo a change to several files", order4(), held);
  await click('document.querySelector("#undo")');
  await until("the change is undone by the button", 'return document.querySelector("#said").textContent === "Undone"');

  // The page is opened after the change, in Markdown. Undo has to bring its old text to the screen.
  await click(row("Chapter 2.1"));
  await settled("content/docs/part-2/page-1.md");
  await drag(row("Chapter 2.4"), row("Chapter 2.2"), false);
  await until("another order", 'return /is now/.test(document.querySelector("#toasts").textContent)');
  expect("the order is in the file", order4() === was, false);
  await click(row("Chapter 2.4"));
  await settled("content/docs/part-2/page-4.md");
  await click(button("Markdown", "#bar"));
  await until("the source", 'return !document.querySelector("#source").hidden');
  await click('document.querySelector("#undo")');
  await until("undone from another page", 'return document.querySelector("#said").textContent === "Undone"');
  await click('document.querySelector("#source")');
  await send("Input.insertText", { text: " " });
  await sleep(1300);
  expect("typing after Undo does not bring the change back", order4(), was);
  await click(button("Visual", "#bar"));
  await settled("content/docs/part-2/page-4.md");

  expect("a small site has all its pages in the bar, and no way to a list", await run('return document.querySelectorAll("#tree .door").length'), 0);

  // ---- A larger site -------------------------------------------------------
  const large = makeSite("large", 180, 14);
  const last = "content/posts/post-1.md";
  await open(large, last);
  const inList = () => run('const r = document.querySelector("#tree a[aria-current]")?.getBoundingClientRect(), t = document.querySelector("#tree").getBoundingClientRect(); return !!r && r.top >= t.top && r.bottom <= t.bottom');
  expect("the bar shows the open post, however old it is", await inList(), true);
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

  expect("no way to a list without pages", await run('return [...document.querySelectorAll("#tree .door")].map((a) => a.textContent)'), ["Posts181", "Pages1", "Drafts18", "Docs101"]);

  // ---- The text of pages, and several pages at once -------------------------
  await run('location.hash = "content/docs/part-1/page-1.md"');
  await settled("content/docs/part-1/page-1.md");
  await click('document.querySelector("#filter")');
  await run('document.querySelector("#filter").select()');
  await send("Input.insertText", { text: "text of post 150" });
  await until("a page is found by its text", 'return /post 150/.test(document.querySelector(".in-text a small")?.textContent)');
  await press("Escape", "Escape", 27);

  const files = (dir) => Object.fromEntries(fs.readdirSync(path.join(large, dir)).filter((f) => f.endsWith(".md")).sort().map((f) => [f, fs.readFileSync(path.join(large, dir, f), "utf8")]));
  const pages = () => files("content/docs/part-1");
  const untouched = pages();
  const box = (n) => `[...document.querySelectorAll("#tree label input")].find((b) => b.value === "content/docs/part-1/page-${n}.md")`;
  const count = () => run('return document.querySelector("#selection strong").textContent');
  const changed = () => Object.entries(pages()).filter(([f, text]) => untouched[f] !== text).map(([f]) => f);
  const undoAll = async (what) => { await click(button("Undo", "#toasts")); await until("undo of " + what, 'return document.querySelector("#said").textContent === "Undone"'); expect("files after undoing " + what, pages(), untouched); };
  const four = async () => {
    await click(row("Chapter 1.2"), 8);
    await until("Shift selects a page", `return ${box(2)}?.checked`);
    await click(box(5), 8);
    expect("Shift selects up to the next page", await count(), "4 selected");
  };
  const ended = () => run('return document.querySelector("#selection").hidden');
  await four();
  expect("the open page while selecting", (await shown()).address, "content/docs/part-1/page-1.md");
  await click(button("Add tags", "#selection"));
  await until("the tags dialog", 'return document.querySelector("#dialog").open');
  await send("Input.insertText", { text: "fresh" });
  await press("Enter", "Enter", 13);
  await click(button("Add tags", "#dialog"));
  await until("the tags are changed", 'return /Changed the tags of 4 pages/.test(document.querySelector("#toasts").textContent)');
  expect("files with new tags", changed(), ["page-2.md", "page-3.md", "page-4.md", "page-5.md"]);
  expect("the selection ends with the change", await ended(), true);
  // The same tag once more changes no file, so there is nothing to undo.
  await four();
  await click(button("Add tags", "#selection"));
  await send("Input.insertText", { text: "fresh" });
  await press("Enter", "Enter", 13);
  await click(button("Add tags", "#dialog"));
  await until("nothing to change", 'return /Nothing to change/.test(document.querySelector("#toasts").lastElementChild.textContent)');
  expect("no Undo for a change of nothing", await run('return !!document.querySelector("#toasts").lastElementChild.querySelector("button")'), false);
  await press("Escape", "Escape", 27);
  if (!await ended()) await click(button("Done", "#selection"));
  await four();
  await click(button("Remove tags", "#selection"));
  await click('document.querySelector("#dialog input[value=fresh]")');
  await run('document.querySelector("#toasts").replaceChildren()');
  await click(button("Remove tags", "#dialog"));
  await until("the tag is gone again", 'return /Changed the tags of 4 pages/.test(document.querySelector("#toasts").textContent)');
  expect("no page has the tag", Object.values(pages()).some((text) => text.includes("fresh")), false);
  await click(button("Undo", "#toasts"));
  await until("undo of removing tags", 'return document.querySelector("#said").textContent === "Undone"');
  expect("the tag is back", Object.values(pages()).filter((text) => text.includes("fresh")).length, 4);
  for (const [name, text] of Object.entries(untouched)) fs.writeFileSync(path.join(large, "content/docs/part-1", name), text);
  await sleep(800);
  await four();
  await click(button("Unpublish", "#selection"));
  await until("drafts", 'return /Made drafts of 4 pages/.test(document.querySelector("#toasts").textContent)');
  await undoAll("unpublishing");

  // Pages that have left the list are never changed unseen.
  await four();
  await find("garden");
  expect("selected pages that are out of sight are counted", await run('return document.querySelector("#selection small").textContent'), "4 not shown in the list");
  await click(button("Move to trash", "#selection"));
  await until("the window that asks", 'return document.querySelector("#dialog").open');
  expect("the window names them", await run('return [...document.querySelectorAll("#dialog li")].map((l) => l.textContent)'), ["Chapter 1.2", "Chapter 1.3", "Chapter 1.4", "Chapter 1.5"]);
  await click(button("Cancel", "#dialog"));
  expect("Cancel changes nothing", pages(), untouched);
  await run('const f = document.querySelector("#filter"); f.value = ""; f.dispatchEvent(new Event("input"))');
  await click(button("Move to trash", "#selection"));
  await until("the window names the pages that link to them", 'return document.querySelector("#dialog").textContent.includes("Chapter 1.1")');
  await click(button("Move 4 pages", "#dialog"));
  await until("the pages are gone", 'return /Moved 4 pages to the trash/.test(document.querySelector("#toasts").textContent) && document.querySelector("#selection").hidden');
  expect("pages left", Object.keys(pages()).length, 3);
  await undoAll("the trash");

  // Those in a closed group are out of sight too.
  await four();
  await click(group("part-1"));
  expect("selected pages in a closed group are counted", await until("the count", 'return document.querySelector("#selection small")?.textContent'), "4 not shown in the list");
  await click(button("Move to trash", "#selection"));
  await until("the window that asks about a closed group", 'return document.querySelector("#dialog").open');
  expect("the window names pages in a closed group", await run('return [...document.querySelectorAll("#dialog li")].map((l) => l.textContent)'), ["Chapter 1.2", "Chapter 1.3", "Chapter 1.4", "Chapter 1.5"]);
  await click(button("Cancel", "#dialog"));
  await click(group("part-1"));

  // A long change says so until it is done. Without an answer, and without a word from the server, nobody claims to know what came of it.
  await run('document.querySelector("#toasts").replaceChildren(); const real = window.fetch; window.fetch = async (url, options) => { if (!String(url).endsWith("/many")) return real(url, options); await new Promise((done) => setTimeout(done, 5200)); window.fetch = real; throw new TypeError("lost"); }');
  await click(button("Move to trash", "#selection"));
  await click(button("Move 4 pages", "#dialog"));
  await sleep(4800);
  expect("the message during a long change", await run('return document.querySelector("#toasts").textContent'), "Changing 4 pages…");
  await until("what is said about a change without an answer", 'const said = document.querySelector("#toasts").textContent; return said.startsWith("There was no answer to the last change.") && !said.includes("Changing")');
  await press("Escape", "Escape", 27);

  await find("part 13 chapter");
  await click(row("Chapter 13.2"), 8);
  await click(button("Select these", "#selection"));
  expect("all pages of a search", await count(), "6 selected");
  await run('document.querySelector("#tree input").focus()');
  await press("Escape", "Escape", 27);
  expect("Escape ends the selection", await run('return document.querySelector("#selection").hidden && !document.querySelector("#tree label")'), true);

  // ---- Finding -------------------------------------------------------------
  await click('document.querySelector("#filter")');
  await run('document.querySelector("#filter").select()');
  await send("Input.insertText", { text: "chaptr 3.2" });
  await until("a title close to a typing mistake", 'return /Chapter 3.2/.test(document.querySelector("#tree .page:not([hidden])")?.textContent)').catch((error) => failures.push(error.message));
  await run('document.querySelector("#filter").select()');
  await send("Input.insertText", { text: "text of post 150" });
  await until("the words that were found stand out", 'return document.querySelector(".in-text b")?.textContent.toLowerCase() === "text"');
  expect("the bar says how much was found", /^\d+\+? in text$/.test(await run('return document.querySelector("#found").textContent')), true);
  await press("Escape", "Escape", 27);

  // ---- Keys in the list ------------------------------------------------------
  expect("the Tab key stops once in the list", await run('return [...document.querySelectorAll("#tree :is(a, button, input)")].filter((one) => one.tabIndex === 0).length'), 1);
  const focused = () => run('const a = document.activeElement; return a.dataset.page ?? a.dataset.key ?? (a.className + " " + a.getAttribute("aria-label"))');
  await run('document.querySelector("[data-key=\\"doc/part-1\\"]").focus()');
  await press("ArrowRight", "ArrowRight", 39);
  expect("the arrow key goes to the menu of a section", await focused(), "icon options Change section Part 1");
  await run('document.activeElement.click()');
  await click(button("Rename", "#menu"));
  await run('document.querySelector("#dialog input").value = "First part"');
  await click(button("Rename", "#dialog"));
  await until("the new name", 'return /to “First part”/.test(document.querySelector("#toasts").textContent)');
  expect("the focus after renaming a section", await focused(), "icon options Change section First part");

  // ---- What stands beside the page ---------------------------------------------
  await click(row("Chapter 1.2"));
  await settled("content/docs/part-1/page-2.md");
  const orderField = () => run('return document.querySelector(\'#details [aria-label="Order number"]\').value');
  await click(button("Move up", "#details"));
  await until("the page moved", 'return /“Chapter 1.2” is now/.test(document.querySelector("#toasts").textContent)');
  expect("the details after a move", [await orderField(), await run(`return ${button("Move up", "#details")}.disabled`)], [/^order: (\d+)/m.exec(fs.readFileSync(path.join(large, "content/docs/part-1/page-2.md"), "utf8"))[1], true]);

  // Another page takes the first place. The open file stays the same, but not what can be done with it.
  await run(`${row("Chapter 1.1")}.focus()`);
  await press("ArrowUp", "ArrowUp", 38, 9);
  await until("the other page moved", 'return /“Chapter 1.1” is now/.test(document.querySelector("#toasts").textContent)');
  expect("Move up after another page came first", await run(`return ${button("Move up", "#details")}.disabled`), false);
  // The open page is one of those that go to the trash.
  await click(row("Chapter 1.2"), 8);
  await click(button("Move to trash", "#selection"));
  await click(button("Move ", "#dialog"));
  await until("the start page after the open page is gone", 'return !document.querySelector("#welcome").hidden && !document.querySelector("#details").textContent');

  // ---- Publishing ------------------------------------------------------------
  const draft = fs.readdirSync(path.join(large, "content/posts")).find((f) => fs.readFileSync(path.join(large, "content/posts", f), "utf8").includes("draft: true"));
  await run(`location.hash = "content/posts/${draft}"`);
  await settled("content/posts/" + draft);
  const spot = (id) => run(`const r = document.querySelector("#${id}").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]`);
  const [x, y] = await spot("publish");
  await click('document.querySelector("#publish")');
  await sleep(200);
  expect("what is under the mouse after Publish", await run(`return document.elementFromPoint(${x}, ${y}).textContent`), "Published");
  await until("the post is published", 'return /goes online the next time you build and deploy/.test(document.querySelector("#toasts").textContent)');

  // ---- The start page --------------------------------------------------------
  await sleep(1200);
  await run('location.hash = ""');
  await until("the start page", 'return !document.querySelector("#welcome").hidden');
  const first = await run('return document.querySelector("#welcome h2 + a span").firstChild.textContent');
  await click(`document.querySelector('#tree .door[href="#?show=Drafts"]')`);
  await click(`[...document.querySelectorAll("#welcome tbody a")].find((a) => a.querySelector("span").textContent === ${JSON.stringify(first)})`, 8);
  await click(button("Publish", "#welcome .choice"));
  await until("a draft is published from the list", 'return /Published 1 page/.test(document.querySelector("#toasts").textContent)');
  await run('location.hash = ""');
  await until("the start page again", 'return !document.querySelector("#welcome .listing")');
  expect("the start page no longer lists it as a draft", await run('return document.querySelector("#welcome h2 + a span").firstChild.textContent') === first, false);

  // ---- A page made of components: the home page of use-redpen.dev ------------
  const home = path.join(work, "home"), words = path.join(home, "content/pages/index.md");
  fs.cpSync(new URL("../site", import.meta.url), home, { recursive: true, filter: (from) => !/\/public$/.test(from) });
  const written = fs.readFileSync(words, "utf8");
  await size(1440, 900);
  await open(home, "content/pages/index.md");
  await settled("content/pages/index.md");
  const inHome = (code) => run(`const f = document.querySelector("#page"), d = f.contentDocument; ${code}`);
  await inHome(`const p = [...d.querySelectorAll("article p")].find((p) => p.textContent.startsWith("Build once")); p.scrollIntoView({ block: "center" }); f.contentWindow.focus(); (p.closest("[contenteditable=true]") ?? p).focus(); d.getSelection().selectAllChildren(p); d.getSelection().collapseToEnd()`);
  await send("Input.insertText", { text: " FEATURE" });
  // Saving puts today in `updated`, whatever day this runs.
  const undated = (text) => text.replace(/^updated: .*$/m, "updated: today");
  const saved = async (word) => { for (let i = 0; i < 100 && !fs.readFileSync(words, "utf8").includes(word); i++) await sleep(50); return undated(fs.readFileSync(words, "utf8")); };
  expect("the home page after typing in a feature", await saved("FEATURE"), undated(written).replace("series, drafts, and RSS.", "series, drafts, and RSS. FEATURE"));
  await inHome('const h = d.querySelector("h1"); h.scrollIntoView({ block: "center", behavior: "instant" })');
  const h1 = await inHome('const a = f.getBoundingClientRect(), r = d.querySelector("h1").getBoundingClientRect(); return { x: a.x + r.x + 40, y: a.y + r.y + r.height / 4 }');
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...h1, button: "left", clickCount: 1 });
  await until("the form of the headline", 'const l = [...document.querySelectorAll("#details label")].find((l) => l.textContent.startsWith("First line")); const i = l?.querySelector("input") ?? document.getElementById(l?.htmlFor); if (!i) return false; i.focus(); i.select(); return true');
  await send("Input.insertText", { text: "HEADLINE in." });
  expect("the home page after a new headline", await saved("HEADLINE"), undated(written).replace("series, drafts, and RSS.", "series, drafts, and RSS. FEATURE").replace('title="markdown in."', 'title="HEADLINE in."'));
} catch (error) {
  failures.push(error.message);
}
await end("editing ok");
