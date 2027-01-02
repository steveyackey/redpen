// New in the visual editor: a page starts at once, what is typed right after the click is in it, its file is called
// after the title, and nothing stays of a page that was left empty. In headless Chrome with real clicks and keys.
// Usage: node scripts/check-start.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, failures, send, run, size, press, reach, open, until, expect, click, row, button, settled, end } = await editorCheck("start", 3);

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
  await reach(["app", "drawBar", "drawDetails"]);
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
  // The list takes its time, and Back is quicker.
  await run('window.realFetch = window.fetch; window.fetch = async (url, options) => { const answer = await realFetch(url, options); if (/api\\/site/.test(url)) await new Promise((done) => setTimeout(done, 400)); return answer; }');
  await click(row("Quick idea"));
  await soon("the empty page is gone", () => JSON.stringify(files()) === JSON.stringify(there));
  await run("history.back()");
  await until("Back to an empty page that is gone leads to the start page", 'return !document.querySelector("#welcome").hidden && !document.querySelector("#toasts").textContent.includes("not")');
  await run("window.fetch = realFetch");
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

  // ---- A second click, before the page is there ---------------------------------------
  const slow = (action, ms, after = 0) => run(`window.realFetch ??= window.fetch; window.fetch = async (url, options) => { const held = new RegExp("api/${action}").test(url); if (held) await new Promise((done) => setTimeout(done, ${ms})); const answer = await realFetch(url, options); if (held) await new Promise((done) => setTimeout(done, ${after})); return answer; }`);
  const broken = (action) => run(`window.realFetch ??= window.fetch; window.fetch = (url, options) => new RegExp("api/${action}").test(url) ? Promise.resolve(new Response(JSON.stringify({ error: "The disk is full." }), { status: 500 })) : realFetch(url, options)`);
  const works = () => run("window.fetch = realFetch");
  const titleEnd = () => run(inFrame('const t = page.querySelector("[data-rp-field=title]"); document.querySelector("#page").contentWindow.focus(); t.focus(); page.getSelection().selectAllChildren(t); page.getSelection().collapseToEnd()'));
  const home = async () => { await run('location.hash = ""'); await until("the start page", 'return !document.querySelector("#welcome").hidden'); };
  const publish = () => click('document.querySelector("#publish")');
  await slow("new", 600);
  await start("Post");
  await click(fresh);
  await type("Clicked twice");
  await enter();
  await soon("what is typed after a second click", () => files().includes("posts/clicked-twice.md"));
  await works();

  // ---- Back to the start page ---------------------------------------------------------------
  const atStart = 'return !document.querySelector("#welcome").hidden && document.querySelector("#page").hidden && !inside.app.doc';
  await click('document.querySelector("#site-title")');
  await until("the name of the site leads to the start page", atStart);
  expect("from there to the site", await run('const link = document.querySelector("#welcome a[target=_blank]"); return [link.textContent, link.getAttribute("href")]'), ["View the site", "/"]);
  await size(390, 800, true);
  for (const from of ["#content/posts/clicked-twice.md", ""]) {
    await run(`location.hash = ${JSON.stringify(from)}; return 1`);
    await until("where it starts on a phone", from ? 'return inside.app.doc?.path.endsWith("clicked-twice.md") && !inside.app.opening' : atStart);
    await run('document.body.classList.remove("no-sidebar"); return 1');
    await click('document.querySelector("#site-title")');
    await until("the start page on a phone", atStart);
    await until("nothing lies over it", 'return document.body.classList.contains("no-sidebar")');
  }
  await size(1280, 800);
  await run('document.body.classList.remove("no-sidebar"); return 1');

  // ---- Published in the details, while the file gets its name -----------------------------
  await run('document.body.classList.remove("no-details"); return 1');
  await slow("name", 500);
  await start("Post");
  await until("an empty page", inTitle);
  await type("Two words");
  await soon("the title of two words", () => title("posts/untitled.md") === "Two words");
  const online = await run('const r = [...document.querySelectorAll("#details .segments button")].find((one) => one.textContent === "Published").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }');
  await send("Input.dispatchMouseEvent", { type: "mousePressed", ...online, button: "left", clickCount: 1 });
  // In Safari a button that is pressed has no focus.
  await run("document.activeElement.blur(); return 1");
  await soon("the file has its name during the press", () => files().includes("posts/two-words.md"));
  await sleep(400);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...online, button: "left", clickCount: 1 });
  await soon("the press publishes the new page", () => !/^draft: true$/m.test(read("posts/two-words.md")));
  await works();

  // ---- A thought now, and its title later ----------------------------------------------
  await home();
  await start("Post");
  await until("an empty page", inTitle);
  await home();
  await soon("it is gone", () => !files().some((file) => file.includes("untitled")));
  await start("Post");
  await until("the same name again", inTitle);
  await enter();
  await type("Later more");
  await soon("the thought", () => body("posts/untitled.md") === "Later more");
  await home();
  // The frame still has the page from before, which had the same name.
  await run('document.querySelector("#page").contentWindow.before = true');
  await click(row("Untitled"));
  await until("the page again", 'return !document.querySelector("#page").contentWindow.before');
  await settled("content/posts/untitled.md");
  await broken("name");
  await titleEnd();
  await type("Named later");
  await enter();
  await until("why it has no name yet", 'return document.querySelector("#toasts").textContent.includes("The disk is full.")');
  await publish();
  await sleep(500);
  expect("it does not go online as “untitled”", [files().includes("posts/untitled.md"), /^draft: true$/m.test(read("posts/untitled.md"))], [true, true]);
  await works();
  await publish();
  await soon("it goes online under its title", () => /^draft: false$/m.test(read("posts/named-later.md")) || !/^draft:/m.test(read("posts/named-later.md")));

  // ---- No title any more ---------------------------------------------------------------
  await start("Post");
  await until("an empty page", inTitle);
  await type("Tea");
  await enter();
  await type("Green");
  await soon("its name", () => files().includes("posts/tea.md") && body("posts/tea.md") === "Green");
  await run(inFrame('const t = page.querySelector("[data-rp-field=title]"); document.querySelector("#page").contentWindow.focus(); t.focus(); page.getSelection().selectAllChildren(t)'));
  await press("Backspace", "Backspace", 8);
  await soon("the title is gone", () => !title("posts/tea.md"));
  // A save that ends during the press writes the bar again. Safari's engine dropped the click then.
  const at = await run('const r = document.querySelector("#publish").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }');
  await send("Input.dispatchMouseEvent", { type: "mousePressed", ...at, button: "left", clickCount: 1 });
  await run("inside.drawBar(); inside.app.status(); return 1");
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...at, button: "left", clickCount: 1 });
  await until("Publish asks for it", inTitle);
  expect("it is still a draft", /^draft: true$/m.test(read("posts/tea.md")), true);
  await type("Tea");
  await enter();
  await soon("the title is back", () => title("posts/tea.md") === "Tea");

  // ---- Written and deleted ---------------------------------------------------------------
  await start("Post");
  await until("an empty page", inTitle);
  await type("ab");
  await soon("the title", () => title("posts/untitled.md") === "ab");
  for (let i = 0; i < 2; i++) await press("Backspace", "Backspace", 8);
  await soon("no title", () => !title("posts/untitled.md"));
  await home();
  await soon("an emptied page goes too", () => !files().includes("posts/untitled.md"));

  // ---- The title in the details ------------------------------------------------------------
  await start("Post");
  await until("an empty page", inTitle);
  await run('document.body.classList.remove("no-details")');
  await click('document.querySelector("#details [data-field=title] input")');
  await type("From the side");
  await soon("the title", () => title("posts/untitled.md") === "From the side");
  await press("Tab", "Tab", 9);
  await soon("the name", () => files().includes("posts/from-the-side.md"));

  // ---- Somebody else writes in the file --------------------------------------------------
  for (const [name, wait] of [["Race", 0], ["Mid", 300]]) {
    await start("Post");
    await until("an empty page", inTitle);
    await type(name);
    await soon("the title", () => title("posts/untitled.md") === name);
    await until("it is saved", 'return document.querySelector("#status").textContent === "Saved"');
    if (wait) await slow("name", wait);
    if (wait) { await enter(); await sleep(50); }
    fs.appendFileSync(path.join(site, "content/posts/untitled.md"), "\nFrom an agent.\n");
    if (!wait) await enter();
    const file = `posts/${name.toLowerCase()}.md`;
    await soon("its name", () => files().includes(file));
    await until("the text of the other one is on the page", inFrame('return page.querySelector("[data-rp-root]")?.innerText.includes("From an agent.")'));
    if (wait) await works();
    await run(inFrame('const p = [...page.querySelectorAll("[data-rp-root] p")].at(-1); document.querySelector("#page").contentWindow.focus(); page.querySelector("[data-rp-root]").focus(); page.getSelection().selectAllChildren(p); page.getSelection().collapseToEnd()'));
    await type(" And me.");
    await soon("both texts", () => /^From an agent\.\s+And me\.$/.test(body(file)));
  }

  // ---- Another file changes while the name is on its way ------------------------------------
  await start("Post");
  await until("an empty page", inTitle);
  await type("Slow answer");
  await soon("the title", () => title("posts/untitled.md") === "Slow answer");
  await until("it is saved", 'return document.querySelector("#status").textContent === "Saved"');
  await sleep(500);
  // The editor looks at the list first and then at the page. In between, the file gets its name.
  await run('window.realFetch ??= window.fetch; window.asked = false; window.fetch = async (url, options) => { const answer = await realFetch(url, options); if (/api\\/site/.test(url)) { asked = true; await new Promise((done) => setTimeout(done, 600)); } if (/api\\/name/.test(url)) await new Promise((done) => setTimeout(done, 1500)); return answer; }');
  fs.appendFileSync(path.join(site, "content/posts/hello-world.md"), "\nMore.\n");
  await until("the editor looks at the list", "return window.asked");
  await enter();
  await soon("its name", () => files().includes("posts/slow-answer.md"));
  await type("Goes on");
  await soon("the text after it", () => body("posts/slow-answer.md") === "Goes on");
  expect("nothing says that the file is gone", await run('return document.querySelector("#notice").hidden'), true);
  await works();

  // ---- Two titles ------------------------------------------------------------------------------
  await start("Post");
  await until("an empty page", inTitle);
  await type("Mine");
  await soon("the title", () => title("posts/untitled.md") === "Mine");
  await until("it is saved", 'return document.querySelector("#status").textContent === "Saved"');
  await slow("save", 400);
  await type(" too");
  await sleep(50);
  fs.writeFileSync(path.join(site, "content/posts/untitled.md"), read("posts/untitled.md").replace("Mine", "Theirs"));
  await until("the question which one counts", 'return !document.querySelector("#notice").hidden');
  await publish();
  await sleep(600);
  expect("it does not go online before the answer", [/^draft: true$/m.test(read("posts/untitled.md")), await run('return document.querySelector("#publish").textContent')], [true, "Publish"]);
  await works();
  await click('document.querySelector("#notice button")');
  await soon("the name after the answer", () => files().includes("posts/mine-too.md") || files().includes("posts/theirs.md"));
  await settled("content/posts/" + files().map((file) => path.basename(file)).find((file) => /^(mine-too|theirs)/.test(file)));
  await run(inFrame('const p = page.querySelector("[data-rp-root]"); document.querySelector("#page").contentWindow.focus(); p.focus()'));

  // ---- The page before can't be saved --------------------------------------------------------
  await broken("save");
  await type(" and on");
  await start("Post");
  await type("My great");
  await sleep(400);
  await type(" idea");
  await until("what was typed is not lost", 'return document.querySelector("#toasts").textContent.includes("You typed: My great idea")');
  await soon("no page was made", () => !files().some((file) => /untitled|great/.test(file)));
  await works();

  // ---- On a phone ----------------------------------------------------------------------
  await size(390, 844);
  await run('document.body.classList.remove("no-sidebar"); document.body.classList.add("no-details")');
  await start("Post");
  await until("the caret is in the title on a phone", inTitle);
  expect("the page list is out of the way", await run('return document.body.classList.contains("no-sidebar")'), true);
  await type("From the train");
  await enter();
  await soon("a page from a phone", () => files().includes("posts/from-the-train.md"));

  // ---- No letter is lost while the caret goes into the page ------------------------
  await size(1280, 800);
  await run('document.body.classList.remove("no-sidebar")');
  for (const name of ["one", "two", "three", "four", "five", "six"]) {
    await start("Post");
    for (const letter of `Typed without a pause ${name}`) await type(letter);
    await enter();
    for (const letter of "Every letter of it.") await type(letter);
    await soon(`all letters of page ${name}`, () => title(`posts/typed-without-a-pause-${name}.md`) === `Typed without a pause ${name}` && body(`posts/typed-without-a-pause-${name}.md`) === "Every letter of it.");
  }

  // ---- The start page: the draft that was written in last is first, and shows how it begins -------------
  for (const [name, date, text] of [["older", "2026-12-01", "Why do <b>all</b> my tomatoes *split*?"], ["newer", "2026-01-01", "Ferry times."]]) {
    fs.writeFileSync(path.join(site, "content/posts", name + ".md"), `---\ndraft: true\ndate: ${date}\n---\n\n${text}\n`);
    await sleep(30);
  }
  await run('location.hash = ""; return 1');
  const rows = '[...[...document.querySelectorAll("#welcome h2")].find((one) => one.textContent === "Drafts").parentElement.querySelectorAll("a:not(.button)")]';
  await until("the newest drafts are first", `return ${rows}[0].href.includes("newer.md") && ${rows}[1].href.includes("older.md")`);
  expect("with how they begin, as text", await run(`return ${rows}.slice(0, 2).map((one) => [one.querySelector(".start").textContent, one.querySelectorAll("b").length])`), [["Ferry times.", 0], ["Why do <b>all</b> my tomatoes split?", 0]]);
  // The lists are drawn again while the button is down, as when what was just written arrives.
  const during = async (place, file, text) => {
    const spot = await run(`const r = ${place}.getBoundingClientRect(); return { x: r.x + 20, y: r.y + 10 }`);
    const version = await run("return inside.app.site.version");
    await send("Input.dispatchMouseEvent", { type: "mousePressed", ...spot, button: "left", clickCount: 1 });
    fs.appendFileSync(path.join(site, "content/posts", file), text);
    await until("the editor has the change", "return inside.app.site.version > " + version);
    await sleep(150);
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...spot, button: "left", clickCount: 1 });
  };
  await during('document.querySelector("#tree .group")', "newer.md", "More of it.\n");
  await until("a press on the left doesn't keep the start page old", `return ${rows}[0].querySelector(".start").textContent === "Ferry times. More of it."`);
  await during(rows + "[1]", "newer.md", "\nAnd more.\n");
  await until("a press opens the draft", 'return document.querySelector("#where").title.endsWith("older.md")');

  // ---- Below an empty description: what search results show in its place --------------------------------
  await settled("content/posts/older.md");
  const field = '[...document.querySelectorAll("#details label")].find((one) => one.textContent.startsWith("Description"))';
  const note = `return ${field}.querySelector("small").textContent`;
  const shows = (text) => until("the details say: " + text, `return ${field}?.querySelector("small").textContent === ${JSON.stringify(text)}`);
  await shows("Without one, search results show: “Why do <b>all</b> my tomatoes split?”");
  await run('document.body.classList.remove("no-details"); return 1');
  await click(field + '.querySelector("textarea")');
  await run("window.field = document.activeElement; return 1");
  fs.writeFileSync(path.join(site, "content/posts/older.md"), read("posts/older.md").replace("Why do", "How can"));
  await shows("Without one, search results show: “How can <b>all</b> my tomatoes split?”");
  expect("whoever is in the field stays there", await run("return document.activeElement === window.field && window.field.isConnected && window.field.value"), "");
  await type("Too much rain");
  await until("what is typed counts", note + '.startsWith("13 characters")');
  await soon("the description is in the file", () => /^description: "?Too much rain"?$/m.test(read("posts/older.md")));
  await run('window.field.value = ""; window.field.dispatchEvent(new Event("input", { bubbles: true })); return 1');
  await shows("Without one, search results show: “How can <b>all</b> my tomatoes split?”");
  // Whoever types on in the title while the page is fetched sees it on the page too.
  await run('window.realFetch = window.fetch; window.fetched = 0; window.fetch = async (url, options) => { const answer = await realFetch(url, options); if (/edit\\/page/.test(url)) { window.fetched++; await new Promise((done) => setTimeout(done, 600)); } return answer; }; return 1');
  const named = (text) => run(`const field = [...document.querySelectorAll("#details label")].find((one) => one.textContent.startsWith("Title")).querySelector("input"); field.value = ${JSON.stringify(text)}; field.dispatchEvent(new Event("input", { bubbles: true })); return 1`);
  await named("On");
  await sleep(200);
  await named("One");
  await until("the page is fetched", "return window.fetched > 0");
  await named("One two");
  await sleep(700);
  await named("One two three");
  expect("the title on the page", await run('const title = document.querySelector("#page").contentDocument.querySelector("[data-rp-field=title]"); return [title?.textContent, title?.isContentEditable]'), ["One two three", true]);
  // And a title that was taken away meanwhile doesn't come back with it.
  await soon("the whole title is saved", () => title("posts/older.md") === "One two three");
  await run("window.fetched = 0; return 1");
  await named("One two");
  await until("the page is fetched again", "return window.fetched > 0");
  await named("");
  await sleep(700);
  expect("no title on the page", await run('return document.querySelector("#page").contentDocument.querySelector("[data-rp-field=title]")?.textContent'), "");
  await named("One two three");
  await run("window.fetch = realFetch; return 1");
  await soon("the title is saved", () => title("posts/older.md") === "One two three");

  // A press on a button of the details outlasts their being drawn again, as when a save gives the page another address.
  const status = '[...document.querySelectorAll("#details .segments button")].find((one) => one.textContent === "Published")';
  const over = await run(`const r = ${status}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", ...over, button: "left", clickCount: 1 });
  await run(`window.button = ${status}; inside.drawDetails(); return 1`);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...over, button: "left", clickCount: 1 });
  await soon("the press publishes", () => !/^draft: true$/m.test(read("posts/older.md")));
  await until("the details are drawn again after it", `return !window.button.isConnected && ${status}.getAttribute("aria-pressed") === "true"`);
  await run('[...document.querySelectorAll("#details .segments button")].find((one) => one.textContent === "Draft").click(); return 1');
  await soon("a draft again", () => /^draft: true$/m.test(read("posts/older.md")));

  // In Markdown too, and with a template that says something else, as those of sites from before 0.41 do.
  await click(button("Markdown"));
  await until("the Markdown is there", 'return !document.querySelector("#source").hidden');
  fs.writeFileSync(path.join(site, "content/posts/older.md"), read("posts/older.md").replace("How can", "When do"));
  await shows("Without one, search results show: “When do <b>all</b> my tomatoes split?”");
  // A description that only the text on the screen lacks is not called what stands in for it.
  fs.writeFileSync(path.join(site, "content/posts/older.md"), read("posts/older.md").replace(/^description:.*\n/m, "").replace("draft: true", "draft: true\ndescription: Old one"));
  await until("the description is in the field", `return ${field}.querySelector("textarea").value === "Old one"`);
  await sleep(300);
  await run('inside.app.autosave = false; const source = document.querySelector("#source"); source.value = source.value.replace("description: Old one\\n", ""); for (const type of ["input", "change"]) source.dispatchEvent(new Event(type, { bubbles: true })); return 1');
  await shows("Missing");
  await sleep(500);
  await shows("Missing");
  await run("inside.app.autosave = true; return inside.app.save()");
  await shows("Without one, search results show: “When do <b>all</b> my tomatoes split?”");
  const base = path.join(site, "templates/base.html"), now = fs.readFileSync(base, "utf8");
  // Nor is one that the template shortens.
  fs.writeFileSync(base, now.replace('<meta name="description" content="{{ about }}">', '<meta name="description" content="{{ about | truncate(20) }}">'));
  const long = "All about tomatoes, rain, and what to do in August";
  fs.writeFileSync(path.join(site, "content/posts/older.md"), read("posts/older.md").replace("draft: true", "draft: true\ndescription: " + long));
  await until("the long description is in the field", `return ${field}.querySelector("textarea").value === ${JSON.stringify(long)}`);
  await sleep(300);
  await run(`inside.app.autosave = false; const area = ${field}.querySelector("textarea"); area.value = ""; area.dispatchEvent(new Event("input", { bubbles: true })); return 1`);
  await shows("Missing");
  await sleep(500);
  await shows("Missing");
  await run("inside.app.autosave = true; return inside.app.save()");
  await until("the shortened beginning", note + '.startsWith("Without one, search results show: “When do")');
  const old = now.replaceAll("page.meta_description | default(page.description)", "page.description");
  expect("the template reads the beginning of the text", old !== now, true);
  fs.writeFileSync(base, old);
  await shows("Without one, search results show: “A fast, accessible static site built with redpen.”");
} catch (error) {
  failures.push(String(error.stack ?? error));
  failures.push("toasts: " + await run('return document.querySelector("#toasts").textContent').catch(() => ""));
  failures.push("where it was: " + await run('const button = document.querySelector("#publish"), page = document.querySelector("#page").contentDocument; return JSON.stringify([document.querySelector("#where").title, button.textContent, button.className, document.activeElement.id, page?.activeElement?.dataset.rpField, page?.querySelector("[data-rp-field=title]")?.textContent])').catch(() => ""));
}
await end("New starts a page at once, keeps what is typed, and leaves nothing behind.");
