// The wide list of a large blog in the visual editor, in headless Chrome: its filters against what the files
// say, the way back to it, and changes to exactly the pages that are selected.
// Usage: node scripts/check-listing.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, failures, send, run, size, press, open, until, expect, click, button, settled, end } = await editorCheck("listing", 5);

// ---- A blog with 1,000 posts ---------------------------------------------------
const site = path.join(work, "blog");
execFileSync(redpen, ["new", site], { stdio: "ignore" });
fs.rmSync(path.join(site, "content/posts/hello-world.md"));
const tags = ["Taxes", "Payroll", "Hiring, firing", "none", "=any"], authors = ["Ana", "Ben", "Zoë"];
/** A small generator with a fixed start, so that every run has the same posts. */
let seed = 7;
const pick = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
const posts = [];
for (let i = 0; i < 1000; i++) {
  const post = { path: `content/posts/p${i}.md`, title: `Post ${i} about ${["cash", "forms", "loans"][pick(3)]}`, date: `${2014 + pick(13)}-0${1 + pick(9)}-1${pick(10)}`, tags: tags.filter(() => !pick(4)), author: authors[pick(4)] ?? null, draft: !pick(50) };
  posts.push(post);
  fs.writeFileSync(path.join(site, post.path), `---\ntitle: ${post.title}\ndate: ${post.date}\ntags: ${JSON.stringify(post.tags)}\n${post.author ? `author: ${post.author}\n` : ""}${post.draft ? "draft: true\n" : ""}---\n\nWords${i === 500 ? " with a wombat in them" : ""}${i % 9 ? "" : ", and a zebra"}.\n`);
}
const config = path.join(site, "site.yaml");
fs.writeFileSync(config, fs.readFileSync(config, "utf8").replace(/^author:.*\n/m, ""));
const link = (show, more = {}) => "#?" + new URLSearchParams({ show, ...more });
const files = () => Object.fromEntries(posts.map((post) => [post.path, fs.existsSync(path.join(site, post.path)) ? fs.readFileSync(path.join(site, post.path), "utf8") : null]));
const door = (show) => `document.querySelector('#tree .door[href="${link(show)}"]')`;
const says = () => run('return document.querySelector("#welcome [role=status]").innerText');
const rows = () => run('return [...document.querySelectorAll("#welcome tbody [title]")].map((a) => a.title)');
const go = async (hash) => { await run(`location.hash = ${JSON.stringify(hash)}`); await until("the list at " + hash, `return document.querySelector("#welcome tbody, #welcome .rest p") && location.hash === ${JSON.stringify(hash)}`); await sleep(120); };
const undo = async (before, what) => { await click(button("Undo", "#toasts")); await until("undo of " + what, 'return document.querySelector("#said").textContent === "Undone"'); expect("files after undoing " + what, JSON.stringify(files()) === before, true); };

try {
  await size(1440, 900);
  await open(site);
  // ---- The bar -------------------------------------------------------------------
  const drafts = posts.filter((post) => post.draft).length;
  expect("the ways to the lists", await run('return [...document.querySelectorAll("#tree .door")].map((a) => a.innerText.replace("\\n", " "))'), ["Posts 1000", "Pages 1", `Drafts ${drafts}`, "Docs 3"]);
  expect("rows in the bar", await run('return document.querySelectorAll("#tree a").length <= 20'), true);
  await click(door("Posts"));
  await until("the posts", 'return document.querySelector("#welcome h1")?.textContent === "Posts"');
  expect("what the list says", await says(), "1000 posts");
  expect("rows to start with", (await rows()).length, 100);
  expect("the newest is first", (await rows()).map((file) => posts.find((post) => post.path === file).date).every((date, i, all) => !i || date <= all[i - 1]), true);
  expect("the place is marked in the bar", await run(`return ${door("Posts")}.getAttribute("aria-current")`), "page");

  // ---- Filters: 60 random combinations against the files ------------------------------
  for (let i = 0; i < 60; i++) {
    const want = { tag: [null, "", ...tags][pick(7)], author: [null, "", ...authors][pick(5)], year: [null, String(2014 + pick(13))][pick(2)] };
    const more = Object.fromEntries(Object.entries({ ...want, sort: [null, "title", "-title", "date"][pick(4)] }).filter(([, value]) => value !== null));
    await go(link("Posts", more));
    const expected = posts.filter((post) => (want.tag === null || (want.tag ? post.tags.includes(want.tag) : !post.tags.length)) && (want.author === null || (post.author ?? "") === want.author) && (want.year === null || post.date.startsWith(want.year)));
    const listed = await rows();
    expect(`how many pages have ${JSON.stringify(more)}`, await says(), expected.length === 1000 ? "1000 posts" : `${expected.length} of 1000`);
    if (expected.length <= 100) expect(`the pages with ${JSON.stringify(more)}`, [...listed].sort(), expected.map((post) => post.path).sort());
    const values = listed.map((file) => posts.find((post) => post.path === file)).map((post) => more.sort?.endsWith("title") ? Number(post.title.split(" ")[1]) : post.date);
    const down = more.sort !== "title" && more.sort !== "date";
    expect(`the order with ${JSON.stringify(more)}`, values.every((value, n) => !n || (down ? value <= values[n - 1] : value >= values[n - 1])), true);
    // The numbers in a menu are what choosing there leaves.
    const offered = await run('return [...document.querySelectorAll("#welcome select[name=author] option")].map((o) => o.textContent)');
    const others = posts.filter((post) => (want.tag === null || (want.tag ? post.tags.includes(want.tag) : !post.tags.length)) && (want.year === null || post.date.startsWith(want.year)));
    for (const name of authors) { const count = others.filter((post) => post.author === name).length; if (count && offered.length) expect(`the number at ${name} with ${JSON.stringify(more)}`, offered.includes(`${name} (${count})`), true); }
  }
  // A tag may be called what the menu calls "none".
  await go(link("Posts"));
  await run('const s = document.querySelector("#welcome select[name=tag]"); s.value = "=none"; s.dispatchEvent(new Event("change", { bubbles: true }))');
  await until("the tag called none", `return location.hash === ${JSON.stringify(link("Posts", { tag: "none" }))} && document.querySelector("#welcome [role=status]").innerText === "${posts.filter((post) => post.tags.includes("none")).length} of 1000"`);

  // ---- Searching ------------------------------------------------------------------------
  await go(link("Posts"));
  await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 700, y: 600, deltaX: 0, deltaY: 900 });
  await until("the wheel scrolls the list", 'return document.querySelector("#welcome").scrollTop > 300');
  expect("what can be done with a selection stays in sight", await run('const r = document.querySelector("#welcome .choice").getBoundingClientRect(), w = document.querySelector("#welcome").getBoundingClientRect(); return r.top >= w.top - 1 && r.bottom < w.bottom'), true);
  await click('document.querySelector("#welcome input[type=search]")');
  for (const letter of "wombat") await send("Input.insertText", { text: letter });
  await until("a page is found by its text", 'return document.querySelector("#welcome tbody .found b")?.textContent === "wombat"');
  expect("the page with the word in its text", [await rows(), await run("return document.activeElement.value")], [["content/posts/p500.md"], "wombat"]);
  // Filters count what a search finds in the text too, however much that is.
  const zebras = posts.filter((post, i) => !(i % 9));
  for (const author of [null, ...authors]) {
    await go(link("Posts", { q: "zebra", ...author && { author } }));
    const some = author ? zebras.filter((post) => post.author === author) : zebras;
    await until("zebras of " + author, `return document.querySelector("#welcome [role=status]").innerText === "${some.length} of 1000"`);
    for (const name of authors) expect(`the number at ${name} in a search`, await run(`return [...document.querySelectorAll("#welcome select[name=author] option")].some((o) => o.textContent === "${name} (${zebras.filter((post) => post.author === name).length})")`), true);
  }
  await go(link("Posts", { q: "zebra", sort: "title" }));
  expect("a search in order of the titles", await rows(), zebras.map((post) => post.path).slice(0, 100));
  // A search that fails says so. It doesn't look like one that found nothing.
  await run('window.kept = fetch; window.fetch = (url, ...more) => String(url).includes("/text?") ? Promise.reject(new Error("gone")) : kept(url, ...more)');
  await go(link("Posts", { q: "wombats" }));
  await until("the list says that the search failed", 'return document.querySelector("#welcome .rest [role=alert]")?.textContent.includes("was not searched")');
  await click('document.querySelector("#filter")');
  await send("Input.insertText", { text: "wombats" });
  await until("the bar says so too", 'return document.querySelector("#tree [role=alert]")?.textContent.includes("was not searched")');
  expect("and nothing that sounds like a result", await run('return [document.querySelector("#found").textContent, document.querySelector("#tree").innerText.includes("No page matches"), document.querySelector("#welcome").innerText.includes("No page matches")]'), ["", false, false]);
  await run("window.fetch = kept");
  await run('document.querySelector("#welcome [name=again]").click(); document.querySelector("#tree [name=again]").click()');
  await until("Try again searches again", 'return !document.querySelector("#welcome [role=alert], #tree [role=alert]") && document.querySelector("#welcome").innerText.includes("No page matches")');
  await go("#?show=Posts&lang=xx");
  await until("a language that is not there is named", 'return document.querySelector("#toasts").textContent.includes("does not have the language xx")');
  await go("#?show=posts");
  await until("a list that is not there is named", 'return document.querySelector("#toasts").textContent.includes("show=posts")');
  await go(link("Posts"));
  await run('const f = document.querySelector("#filter"); f.value = ""; f.dispatchEvent(new Event("input"))');
  await click('document.querySelector("#filter")');
  await send("Input.insertText", { text: "Zoë" });
  const zoe = posts.filter((post) => post.author === "Zoë").length;
  await until("a search in the bar finds an author", `return document.querySelector("#found").textContent === "${zoe} found"`);
  expect("the texts under the search field stand side by side", await run('const [a, b] = [...document.querySelectorAll(".search .row > *")].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect()); return a.right <= b.left && b.right <= document.querySelector("#sidebar").getBoundingClientRect().right'), true);
  await click('document.querySelector("#as-list")');
  await until("the search as a list", `return document.querySelector("#welcome h1").textContent === "All pages" && document.querySelector("#welcome [role=status]").innerText.startsWith("${zoe} of")`);
  await press("Escape", "Escape", 27);
  await run('const f = document.querySelector("#filter"); f.value = ""; f.dispatchEvent(new Event("input"))');

  // ---- To a page and back -------------------------------------------------------------------
  await go(link("Posts", { author: "Ana" }));
  await click('[...document.querySelectorAll("#welcome .rest button")][0]');
  expect("rows after Show more", (await rows()).length > 100, true);
  await click('document.querySelectorAll("#welcome tbody input")[120]');
  const place = await run('return document.querySelector("#welcome").scrollTop');
  expect("the list is scrolled", place > 1000, true);
  const next = (await rows())[118];
  await click('document.querySelectorAll("#welcome tbody a")[118]');
  await settled(next);
  expect("the open page is in the bar", await run('return document.querySelector("#tree [aria-current]").title'), next);
  await run("history.back()");
  await until("the list again", 'return document.querySelector("#welcome .listing")?.checkVisibility()');
  await sleep(200);
  expect("the place in the list, and the selection, after going back", [Math.abs(await run('return document.querySelector("#welcome").scrollTop') - place) < 40, (await rows()).length > 100, (await says()).split("\n")[0]], [true, true, "1 selected"]);
  expect("the keyboard is on the page it came from", await run("return document.activeElement.title"), next);
  await click(door("Drafts"));
  await until("the drafts", 'return document.querySelector("#welcome h1")?.textContent === "Drafts"');
  expect("another list starts without a selection", await says(), `${drafts} pages`);
  await run("history.back()");
  await until("the posts of Ana again", 'return document.querySelector("#welcome h1")?.textContent === "Posts"');
  expect("the place after another list", Math.abs(await run('return document.querySelector("#welcome").scrollTop') - place) < 40, true);

  // A selected page that is only behind "Show more" is named before anything happens to it.
  await go(link("Posts", { sort: "title" }));
  await click('document.querySelectorAll("#welcome tbody input")[0]');
  await go(link("Posts", { sort: "-title" }));
  expect("a selected page further down is counted", (await says()).split("\n"), ["1 selected", "1 not shown in the list"]);
  const untouched = JSON.stringify(files());
  for (const action of ["Unpublish", "Move to trash"]) {
    await click(button(action, "#welcome .choice"));
    await until("it is named before " + action, 'return document.querySelector("#dialog").open && document.querySelectorAll("#dialog li").length === 1');
    await click(button("Cancel", "#dialog"));
  }
  expect("nothing happened to it", JSON.stringify(files()) === untouched, true);
  await click('document.querySelector("#welcome th input")');
  expect("all of them are no surprise", await says(), "1000 selected");
  // Only the drafts among them change, and some of those are out of sight.
  await click(button("Publish", "#welcome .choice"));
  await until("drafts further down are named", 'return document.querySelector("#dialog").open && document.querySelectorAll("#dialog li").length > 0');
  await click(button("Cancel", "#dialog"));
  // All but the rows in sight: nothing on the screen shows those that are left.
  await click('document.querySelectorAll("#welcome tbody input")[0]');
  expect("without one, the rest is counted", (await says()).split("\n"), ["999 selected", "900 not shown in the list"]);
  await click('document.querySelectorAll("#welcome tbody input")[99]', 8);
  expect("without those in sight", (await says()).split("\n"), ["900 selected", "900 not shown in the list"]);
  await click(button("Move to trash", "#welcome .choice"));
  await until("some are named, and the rest counted", 'return document.querySelector("#dialog").open && [...document.querySelectorAll("#dialog li")].at(-1)?.textContent === "and 892 more"');
  await click(button("Cancel", "#dialog"));
  await click(button("Select none", "#welcome .choice"));

  // Also when it was selected with all pages of a filter that is off now.
  const old = { tag: "Payroll", author: "Ben", year: "2014" }, taken = posts.filter((post) => post.tags.includes("Payroll") && post.author === "Ben" && post.date.startsWith("2014")).length;
  if (!taken) throw new Error("no post for this check");
  await go(link("Posts", old));
  await click('document.querySelector("#welcome th input")');
  await go(link("Posts"));
  expect("pages of a filter that is off are counted", (await says()).split("\n"), [`${taken} selected`, `${taken} not shown in the list`]);
  await click(button("Move to trash", "#welcome .choice"));
  await until("they are named", `return document.querySelector("#dialog").open && document.querySelectorAll("#dialog li").length === ${Math.min(taken, 9)}`);
  await click(button("Cancel", "#dialog"));
  await click(button("Select none", "#welcome .choice"));
  expect("the keyboard after Select none", await run("return document.activeElement.name"), "every");

  // The link in the bar leads to the top, also from the same list.
  await go(link("Posts"));
  await run('document.querySelector("#welcome").scrollTop = 1500');
  await click(door("Posts"));
  await until("the top of the list", 'return document.querySelector("#welcome").scrollTop === 0');

  // ---- Changes to exactly what is selected -------------------------------------------------------
  const few = { author: "Ben", year: "2020" };
  const chosen = posts.filter((post) => post.author === "Ben" && post.date.startsWith("2020"));
  if (chosen.length < 6) throw new Error("too few posts for this check: " + chosen.length);
  await go(link("Posts", few));
  const high = await run('return document.querySelector("#welcome tbody").getBoundingClientRect().top');
  expect("what the box above all rows does", await run('return document.querySelector("#welcome th input").title'), `Select these ${chosen.length}`);
  await click('document.querySelector("#welcome th input")');
  expect("all pages of a filter", (await says()).split("\n")[0], `${chosen.length} selected`);
  expect("no row moves when something is selected", await run('return document.querySelector("#welcome tbody").getBoundingClientRect().top'), high);
  const before = JSON.stringify(files());
  await click(button("Unpublish", "#welcome .choice"));
  await until("many pages ask before they are unpublished", `return document.querySelector("#dialog").open && /^Unpublish \\d+ pages\\?$/.test(document.querySelector("#dialog h2").textContent)`);
  await click(button(`Unpublish ${chosen.filter((post) => !post.draft).length} pages`, "#dialog"));
  await until("they are drafts", 'return document.querySelector("#toasts").textContent.includes("Made drafts of")');
  await until("the keyboard is still in the list", 'return document.activeElement?.name === "every"');
  await click('document.querySelector("#welcome th input")');
  await click(button("Publish", "#welcome .choice"));
  await until("many pages ask before they are published", `return document.querySelector("#dialog").open && document.querySelector("#dialog h2").textContent === "Publish ${chosen.length} pages?"`);
  await click(button("Cancel", "#dialog"));
  await undo(before, "the drafts");
  if (!await run('return document.querySelector("#welcome th input").checked')) await click('document.querySelector("#welcome th input")');
  await click(button("Move to trash", "#welcome .choice"));
  await until("many pages ask first", `return document.querySelector("#dialog").open && document.querySelector("#dialog h2").textContent.includes("Move ${chosen.length} pages to the trash?")`);
  expect("nothing changes before the answer", JSON.stringify(files()) === before, true);
  await click(button(`Move ${chosen.length} pages`, "#dialog"));
  await until("they are in the trash", 'return /Moved .* to the trash/.test(document.querySelector("#toasts").textContent)');
  const after = files();
  expect("the files that went", posts.filter((post) => after[post.path] === null).map((post) => post.path), chosen.map((post) => post.path));
  expect("the files that stayed", posts.every((post) => after[post.path] === null || after[post.path] === JSON.parse(before)[post.path]), true);
  await until("the list without them", 'return document.querySelector("#welcome .rest p")?.textContent === "No page matches."');
  await undo(before, "the trash");
  await until("the pages are back in the list", `return document.querySelectorAll("#welcome tbody tr").length === ${chosen.length}`);

  // Selected pages that another filter hides are named before anything happens to them.
  await click('document.querySelectorAll("#welcome tbody input")[0]');
  await click('document.querySelectorAll("#welcome tbody input")[2]', 8);
  expect("Shift selects up to the next box", (await says()).split("\n")[0], "3 selected");
  await run('const s = document.querySelector("#welcome select[name=author]"); s.value = "=Ana"; s.dispatchEvent(new Event("change", { bubbles: true }))');
  await until("the hidden ones are counted", 'return document.querySelector("#welcome [role=status]").innerText.includes("3 not shown in the list")');
  await click(button("Unpublish", "#welcome .choice"));
  await until("the window that names them", 'return document.querySelectorAll("#dialog li").length === 3');
  await click(button("Cancel", "#dialog"));
  expect("Cancel changes nothing", JSON.stringify(files()) === before, true);
  await press("Escape", "Escape", 27);
  await until("Escape ends the selection", 'return !document.querySelector("#welcome .choice button")');

  // ---- Changes from outside -----------------------------------------------------------------------------
  await go(link("Posts", { tag: "Taxes" }));
  await click('document.querySelectorAll("#welcome tbody input")[1]');
  const [first] = await rows();
  fs.writeFileSync(path.join(site, first), JSON.parse(before)[first].replace(/^title: .*$/m, "title: Changed outside"));
  await until("the list follows the file", 'return document.querySelector("#welcome tbody a span").textContent === "Changed outside"');
  expect("the selection and the keyboard stay", [(await says()).split("\n")[0], await run("return document.activeElement.type")], ["1 selected", "checkbox"]);
  await press("ArrowDown", "ArrowDown", 40);
  expect("the arrow keys go down the boxes", await run('return document.activeElement === document.querySelectorAll("#welcome tbody input")[2]'), true);
  fs.rmSync(path.join(site, (await rows())[1]));
  await until("a selected page that is gone is not selected", 'return !document.querySelector("#welcome .choice button")');
  // What another program writes comes up in the bar, and only that moves there.
  const recent = () => run('return [...document.querySelectorAll("#tree section")].find((s) => s.querySelector("h2")?.textContent === "Recent").innerText.split("\\n").slice(1)');
  const was = await recent();
  posts.push({ path: "content/posts/new.md" });
  fs.writeFileSync(path.join(site, "content/posts/new.md"), "---\ntitle: Written by an agent\ndate: 2020-01-01\n---\n\nText.\n");
  await until("a page from outside in the bar", 'return document.querySelector("#tree").innerText.includes("Written by an agent")');
  expect("the rest of Recent stays in its order", await recent(), ["Written by an agent", ...was.slice(0, 6)]);

  // Many at once, as from an agent or a pull.
  await sleep(50);
  for (let i = 0; i < 15; i++) { posts.push({ path: `content/posts/batch${i}.md` }); fs.writeFileSync(path.join(site, `content/posts/batch${i}.md`), `---\ntitle: Batch ${i}\ndate: 2020-01-01\n---\n\nText.\n`); }
  await until("all of Recent is new", 'const s = [...document.querySelectorAll("#tree section")].find((s) => s.querySelector("h2")?.textContent === "Recent"); return [...s.querySelectorAll("a")].every((a) => a.innerText.startsWith("Batch"))');
  // A box that is pressed while the list changes is still clicked.
  await go(link("Posts", { author: "Ben" }));
  const spot = await run('const r = document.querySelectorAll("#welcome tbody input")[3].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }');
  await send("Input.dispatchMouseEvent", { type: "mousePressed", ...spot, button: "left", buttons: 1, clickCount: 1 });
  fs.appendFileSync(path.join(site, "content/posts/new.md"), "More.\n");
  await sleep(800);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...spot, button: "left", clickCount: 1 });
  await until("the pressed box is selected", 'return document.querySelector("#welcome [role=status]").innerText.startsWith("1 selected")');
  await press("Escape", "Escape", 27);

  // An address from before a tag was renamed.
  await go(link("Posts", { tag: "Gone" }));
  await click(button("Show all of posts", "#welcome"));
  await until("all posts again", `return location.hash === ${JSON.stringify(link("Posts"))} && document.querySelectorAll("#welcome tbody tr").length === 100`);

  // Two sections with one title stay two.
  for (const dir of ["alpha", "beta"]) { fs.mkdirSync(path.join(site, "content/docs", dir, "setup"), { recursive: true }); fs.writeFileSync(path.join(site, "content/docs", dir, "setup/one.md"), "---\ntitle: One\n---\n\nText.\n"); }
  await go(link("Docs"));
  await until("both sections in the menu", 'const all = [...document.querySelectorAll("#welcome select[name=section] option")].map((o) => o.textContent); return all.some((o) => /alpha.setup \\(1\\)$/.test(o)) && all.some((o) => /beta.setup \\(1\\)$/.test(o))');
  await go(link("Docs", { section: "doc/beta/setup" }));
  await until("one of them", 'const all = document.querySelectorAll("#welcome tbody a"); return all.length === 1 && all[0].title === "content/docs/beta/setup/one.md"');

  // ---- A phone -------------------------------------------------------------------------------------------
  await size(390, 844);
  await click('document.querySelector("#toggle-sidebar")').catch(() => {});
  if (!await run('return document.querySelector("#sidebar").checkVisibility({ visibilityProperty: true })')) await click('document.querySelector("#toggle-sidebar")');
  await click(door("Drafts"));
  await until("the drafts, without the bar over them", 'return document.querySelector("#welcome h1").textContent === "Drafts" && document.body.classList.contains("no-sidebar")');
  await click('document.querySelectorAll("#welcome tbody input")[1]');
  expect("all actions are in sight", await run('const w = document.querySelector("#welcome").getBoundingClientRect(); const all = [...document.querySelectorAll("#welcome .choice button")].map((b) => b.getBoundingClientRect()); return [all.length, all.every((r) => r.left >= w.left && r.right <= w.right && r.top >= w.top && r.bottom <= w.bottom)]'), [6, true]);
  for (let i = 0, hidden = 0; i < 12; i++) {
    await press("ArrowDown", "ArrowDown", 40);
    if (await run('return document.activeElement.getBoundingClientRect().bottom > document.querySelector("#welcome .choice").getBoundingClientRect().top')) hidden++;
    if (i === 11) expect("rows with the keyboard under the actions", hidden, 0);
  }
  expect("the date can be sorted by", await run('return [...document.querySelectorAll("#welcome [data-sort=date]")].filter((b) => b.checkVisibility()).length'), 1);
  expect("nothing is wider than the phone", await run('const w = document.querySelector("#welcome"); return w.scrollWidth <= w.clientWidth'), true);
} catch (error) {
  failures.push(error.message);
}
await end("listing ok");
