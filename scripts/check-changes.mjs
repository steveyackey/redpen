// Two sides that change one page, in the visual editor in headless Chrome with real clicks and keys: an agent that
// writes to the file while someone types, the same paragraph on both sides, and the view of what changed.
// Usage: node scripts/check-changes.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, send, run, size, press, reach, open, until, expect, click, button, settled, end } = await editorCheck("changes", 3);
const site = path.join(work, "site");
const file = path.join(site, "content/docs/page.md");
const read = () => fs.readFileSync(file, "utf8");
const write = (text) => fs.writeFileSync(file, text);
const inPage = 'const doc = document.querySelector("#page").contentDocument, root = doc.querySelector("[data-rp-root]"), view = doc.querySelector("[data-rp-view]");';
const text = (at) => run(`${inPage} return root.children[${at}].textContent`);
const soon = async (what, test) => { for (let i = 0; i < 120; i++) { if (test()) return; await sleep(50); } throw new Error(`this never happened: ${what}: ${JSON.stringify(read())}`); };
const clickBlock = async (at) => {
  const place = await run(`${inPage} const b = root.children[${at}]; b.scrollIntoView({ block: "center", behavior: "instant" }); const a = document.querySelector("#page").getBoundingClientRect(), r = b.getBoundingClientRect(); return { x: a.x + r.x + 15, y: a.y + r.y + r.height / 2 }`);
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...place, button: "left", clickCount: 1 });
  await press("End", "End", 35);
};
const type = async (words, pause = 30) => { for (const letter of words) { await send("Input.insertText", { text: letter }); await sleep(pause); } };
const backs = () => run(`${inPage} return view ? [...view.querySelectorAll("button")].length : -1`);
const clickIn = async (nth) => {
  const place = await run(`${inPage} const b = view.querySelectorAll("button")[${nth}]; b.scrollIntoView({ block: "center", behavior: "instant" }); const a = document.querySelector("#page").getBoundingClientRect(), r = b.getBoundingClientRect(); return { x: a.x + r.x + r.width / 2, y: a.y + r.y + r.height / 2 }`);
  for (const kind of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type: kind, ...place, button: "left", clickCount: 1 });
};
const start = `---\ntitle: Page\n---\n\nFirst paragraph.\n\nSecond paragraph with some more words in it.\n\n- one\n- two\n\nLast paragraph.\n`;

try {
  await size(1440, 900);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  write(start);
  await reach(["request", "app", "stopListening", "listenOutside"]);
  // What the server tells on its own comes a little later than its answers, as it can on a slow connection.
  await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "const listen = EventSource.prototype.addEventListener; EventSource.prototype.addEventListener = function (type, does) { return listen.call(this, type, (event) => setTimeout(does, window.late ?? 60, event)); };" });
  await open(site, "content/docs/page.md");
  await settled("content/docs/page.md");
  expect("events come later than answers", await run('return EventSource.prototype.addEventListener.toString().includes("setTimeout")'), true);

  // ---- An agent writes while nobody does: the caret and the elements stay (CA4) ---------------
  await clickBlock(1);
  await run(`${inPage} window.kept = root.children[1]; return 1`);
  write(read().replace("First paragraph.", "An agent was here.\n\nFirst paragraph, better."));
  await until("the agent's text is on the page", `${inPage} return root.children[0].textContent === "An agent was here."`);
  expect("the paragraph with the caret stayed", await run(`${inPage} return root.children[2] === window.kept`), true);
  await type(" Mine.");
  await soon("what is typed next goes where the caret was", () => read().includes("Second paragraph with some more words in it. Mine.") && read().includes("An agent was here."));

  // ---- And in the very moment in which the editor changes something itself -----------------------
  for (let i = 1; i <= 8; i++) {
    write(read().replace(/An agent was here[^\n]*/, `An agent was here, ${i} times.`));
    await run('return inside.request("stash", { method: "POST", body: JSON.stringify({ path: "content/docs/index.md", source: null }) }).then(() => 1)');
    await until(`what it wrote for the ${i}. time is on the page`, `${inPage} return root.children[0].textContent === "An agent was here, ${i} times."`);
  }

  const agentSays = (words) => write(read().replace(/An agent was here[^\n]*/, `An agent was here, ${words}.`));
  const shows = (words) => until(`"${words}" is on the page`, `${inPage} return root.children[0].textContent === "An agent was here, ${words}."`);

  // ---- While a slow request of the editor runs -------------------------------------------------------
  await sleep(300);
  await run(`window.real = window.fetch; window.fetch = async (...all) => String(all[0]).includes("/optimize") ? new Response("{}", { headers: { "X-Redpen-Before": String(inside.app.version), "X-Redpen-Version": String(inside.app.version + 1) } }) : real(...all); return 1`);
  agentSays("during a slow request");
  await run('return inside.request("optimize", { method: "POST", body: "{}" }).then(() => 1)');
  await shows("during a slow request");

  // ---- While the connection is gone for longer than the editor asks again -----------------------------
  await sleep(300);
  await run('window.tries = 0; window.fetch = (...all) => { window.tries++; return Promise.reject(new TypeError("no connection")); }; return 1');
  agentSays("without a connection");
  await sleep(7000);
  expect("the editor asked several times", await run("return window.tries") > 5, true);
  await run("window.fetch = window.real; inside.stopListening(); inside.listenOutside(); return 1");
  await shows("without a connection");

  // ---- Its own changes alone cause no second look, whichever of the answer and the event is first -----
  await sleep(500);
  for (const late of [0, 60]) {
    const [looks, versions] = await run(`window.late = ${late}; let looks = 0; const was = inside.app.version;
      window.fetch = (...all) => { if (/\\/api\\/site/.test(String(all[0]))) looks++; return real(...all); };
      for (let i = 0; i < 4; i++) { await inside.request("stash", { method: "POST", body: JSON.stringify({ path: "content/docs/page.md", source: i % 2 ? null : inside.app.doc.source + "More." }) }); await new Promise((done) => setTimeout(done, 250)); }
      window.fetch = real; window.late = 60; return [looks, inside.app.version - was]`);
    expect(`looks after its own changes, with events ${late} ms late`, looks, 0);
    expect(`its own changes were counted, with events ${late} ms late`, versions >= 4, true);
  }

  // ---- A style sheet changes right after the page ------------------------------------------------------
  const inList = (title) => `return [...document.querySelectorAll("#tree a")].some((one) => one.textContent.includes("${title}"))`;
  const css = path.join(site, "static/own.css");
  fs.writeFileSync(css, "a{}");
  await sleep(700);
  for (const title of ["Styled 1", "Styled 2", "Styled 3", "Page"]) {
    write(read().replace(/title: .*/, `title: ${title}`));
    await sleep(55);
    fs.writeFileSync(css, `a{}/* ${title} */`);
    await until(`${title} is in the list`, inList(title));
    await sleep(400);
  }

  // ---- A page whose file was deleted is in the list again once it is kept -----------------------------
  const was = read();
  fs.rmSync(file);
  await until("the editor says that the file is gone", 'return document.querySelector("#notice").textContent.includes("deleted")');
  await until("the list has it no more", `return ![...document.querySelectorAll("#tree a")].some((one) => one.textContent.includes("page.md") || one.textContent.trim() === "Page")`);
  await click(button("Keep my version", "#notice"));
  await until("the list has it again", `return [...document.querySelectorAll("#tree a")].some((one) => one.textContent.includes("page.md") || one.textContent.trim() === "Page")`);
  await soon("the file is there as it was", () => fs.existsSync(file) && read() === was);
  await sleep(300);

  // ---- An agent writes to other paragraphs while someone types without a pause (CA2) -----------
  await clickBlock(2);
  let turns = 0;
  const agent = setInterval(() => { turns++; const now = read(); write(now.replace(/Last paragraph[^\n]*/, `Last paragraph ${turns}.`)); }, 330);
  const typed = " And the words go on and on, while someone else writes below, with a pause here and there.";
  for (const part of typed.match(/.{1,12}/g)) { await type(part, 25); await sleep(turns % 3 ? 150 : 950); }
  clearInterval(agent);
  await soon("every letter and the agent's last words are in the file", () => read().includes("in it. Mine." + typed) && read().includes(`Last paragraph ${turns}.`));
  await until("the page shows both", `${inPage} return root.textContent.includes(${JSON.stringify(typed.trim())}) && root.textContent.includes("Last paragraph ${turns}.")`);
  expect("the agent wrote often enough", turns > 8, true);
  expect("nothing had to be asked", await run('return document.querySelector("#notice").hidden'), true);

  // ---- The same paragraph on both sides (CN1) ---------------------------------------------------
  await sleep(1000);
  await clickBlock(1);
  await type(" MY END");
  write(read().replace("First paragraph, better.", "First paragraph, theirs.").replace(/Last paragraph[^\n]*/, "Last paragraph, also theirs."));
  await until("it asks", 'return !document.querySelector("#notice").hidden && document.querySelector("#notice").textContent.startsWith("Someone else changed the same text.")');
  expect("nothing is written before the answer", read().includes("MY END"), false);
  await click(button("Show their changes", "#notice"));
  await until("their changes are shown", `${inPage} return view && view.textContent.includes("also theirs")`);
  expect("nothing can be put back meanwhile", await backs(), 0);
  await click(button("Done", "#compare"));
  expect("the text is still there", await text(1), "First paragraph, better. MY END");
  await click(button("Keep mine", "#notice"));
  await soon("mine there, theirs elsewhere", () => read().includes("First paragraph, better. MY END\n") && read().includes("also theirs"));
  await until("the page shows that", `${inPage} return root.textContent.includes("MY END") && root.textContent.includes("also theirs")`);

  // ---- What changed, and putting it back (CA1) ----------------------------------------------------
  const before = read();
  await click('document.querySelector("#status")');
  await click(button("Earlier versions…", "#menu"));
  await until("the versions are listed", 'return [...document.querySelectorAll("#menu button")].some((one) => one.textContent.startsWith("Today, "))');
  expect("one for each side and turn, and not one for each letter", await run('const n = document.querySelectorAll("#menu button").length; return n > 1 && n < 12'), true);
  await click('[...document.querySelectorAll("#menu button")].at(-1)');
  await until("the changes are shown", `${inPage} return !!view`);
  const shown = await run(`${inPage} return { gone: [...view.querySelectorAll(".rp-gone")].map((e) => e.textContent), come: [...view.querySelectorAll(".rp-come")].length, buttons: view.querySelectorAll("button").length, root: getComputedStyle(root).display }`);
  // Words were only added, so there is no second copy of the old text.
  expect("what changed since the page was opened", shown, { gone: [], come: 4, buttons: 4, root: "none" });
  expect("looking writes nothing", read(), before);
  await clickIn(3);
  await soon("one change is back", () => read() === before.replace("Last paragraph, also theirs.", "Last paragraph."));
  await until("one change less", `${inPage} return view && view.querySelectorAll("button").length === 3`);
  await press("Escape", "Escape", 27);
  await until("Escape closes it", `${inPage} return !view && getComputedStyle(root).display !== "none"`);
  await click(button("Undo", "#toasts"));
  await soon("Undo brings the change again", () => read() === before);
  await sleep(600);

  // ---- The whole page as it was, and its Undo (H3) -------------------------------------------------
  await click('document.querySelector("#status")');
  await click(button("Earlier versions…", "#menu"));
  await until("the versions are listed", 'return [...document.querySelectorAll("#menu button")].some((one) => one.textContent.startsWith("Today, "))');
  await press("ArrowDown", "ArrowDown", 40);
  await press("ArrowUp", "ArrowUp", 38);
  await click('[...document.querySelectorAll("#menu button")].at(-1)');
  await until("the changes are shown", `${inPage} return !!view`);
  expect("it says since when", await run('return /^Changes since today, .+$/.test(document.querySelector("#compare strong").textContent)'), true);
  await click(button("Put the whole page back", "#compare"));
  await soon("the page is as it was opened", () => read() === start);
  await until("it is on the page, and the view is closed", `${inPage} return !view && root.children.length === 4 && root.textContent.includes("First paragraph.")`);
  await click(button("Undo", "#toasts"));
  await soon("Undo brings all of it back", () => read() === before);
  await sleep(600);
  // Where versions can't be kept, saving goes on, and the editor says so once.
  const state = path.join(work, "state", "redpen", "history");
  const kept = fs.readdirSync(state);
  expect("one folder for the site, and none in it", [kept.length, fs.existsSync(path.join(site, "state"))], [1, false]);
  fs.renameSync(path.join(state, kept[0]), path.join(state, "away"));
  fs.writeFileSync(path.join(state, kept[0]), "in the way");
  await clickBlock(0);
  await type(" Still saved.");
  await soon("it is saved", () => read().includes("Still saved."));
  await until("it says that no version is kept", 'return document.querySelector("#toasts").textContent.includes("can’t keep earlier versions")');
  fs.rmSync(path.join(state, kept[0]));
  fs.renameSync(path.join(state, "away"), path.join(state, kept[0]));

  // ---- Undo takes back its own step only ---------------------------------------------------------
  const fresh = async (body, title = "Page") => { write(`---\ntitle: ${title}\n---\n\n${body}\n`); await until("the page is loaded anew", `${inPage} return root?.textContent.replace(/\\s+/g, "") === ${JSON.stringify(body.replace(/\s+/g, ""))}`); await sleep(300); };
  await fresh("Alpha one.\n\nBeta two.\n\nGamma three.");
  write(read().replace("Gamma three.", "Gamma three, by an agent."));
  await until("the message comes", `${inPage} return root.textContent.includes("by an agent")`);
  await click(button("Show changes", "#toasts"));
  await until("the change is shown", `${inPage} return view && view.querySelectorAll("button").length === 1`);
  await clickIn(0);
  await soon("it is put back", () => read().endsWith("Gamma three.\n"));
  await until("nothing is left to show", `${inPage} return !view`);
  await clickBlock(0);
  await type(" Written after.");
  await soon("that is saved", () => read().includes("Written after."));
  await click(button("Undo", "#toasts"));
  await soon("the agent's text is there again, and the newer words stay", () => read().includes("Alpha one. Written after.") && read().includes("by an agent"));

  // ---- Words typed while something is being put back ---------------------------------------------
  await fresh("Alpha one.\n\nBeta two.\n\nGamma three.");
  write(read().replace("Gamma three.", "Gamma three, again."));
  await until("the message comes", `${inPage} return root.textContent.includes("again.")`);
  await click(button("Show changes", "#toasts"));
  await until("the change is shown", `${inPage} return view && view.querySelectorAll("button").length === 1`);
  await run("window.real = window.fetch; window.fetch = async (...a) => { const r = await real(...a); if (/putback|api.site/.test(a[0])) await new Promise((d) => setTimeout(d, 700)); return r; }; return 1");
  await clickIn(0);
  await click(button("Done", "#compare"));
  await clickBlock(0);
  await type(" WHILE WAITING");
  await soon("they are saved", () => read().includes("Alpha one. WHILE WAITING") && read().endsWith("Gamma three.\n"));
  await run("window.fetch = real; return 1");
  expect("one's own step is not told as someone else's", await run('return document.querySelector("#toasts").textContent.includes("Put back.")'), true);
  expect("and on the page", (await text(0)), "Alpha one. WHILE WAITING");

  // ---- A message that is still there on another page -----------------------------------------------
  await sleep(2000);
  write(read().replace("Beta two.", "Beta two, new."));
  await until("the message comes", `${inPage} return root.textContent.includes("Beta two, new.")`);
  await click('[...document.querySelectorAll("#tree a")].find((a) => a.textContent.includes("Getting Started"))');
  await until("another page is open", 'return document.querySelector("#where").title !== "content/docs/page.md"');
  await sleep(500);
  await click(button("Show changes", "#toasts"));
  await until("its own page opens with the change", `${inPage} return view && view.textContent.includes("Beta two, new.") && document.querySelector("#where").title === "content/docs/page.md"`);
  await press("Escape", "Escape", 27);
  await until("the view is closed", `${inPage} return !view`);

  // ---- The title changes while someone is in its field -----------------------------------------------
  const field = '[...document.querySelectorAll("#details label")].find((one) => one.textContent.startsWith("Title")).querySelector("input")';
  await click(field);
  write(read().replace("title: Page", "title: Renamed"));
  await until("the field has the new title", `return ${field}.value === "Renamed" && document.activeElement === ${field}`);
  await press("End", "End", 35);
  await type("!");
  await soon("one letter does not bring the old title back", () => /title: "?Renamed!"?\n/.test(read()));

  // ---- The file goes away and comes back ---------------------------------------------------------------
  await sleep(500);
  await clickBlock(0);
  const whole = read();
  fs.rmSync(file);
  await until("it says so", 'return document.querySelector("#notice").textContent.startsWith("This file was deleted")');
  await type(" STILL HERE");
  write(whole.replace("Gamma three.", "Gamma three.\n\nLast by the agent."));
  await sleep(500);
  await click(button("Keep my version", "#notice"));
  await soon("both are in the file, once", () => read().includes("STILL HERE") && read().split("Last by the agent.").length === 2 && read().split("Gamma three.").length === 2);

  // ---- Taking one's own words out again instead of choosing ------------------------------------------------
  await sleep(500);
  await clickBlock(0);
  await type("XY");
  write(read().replace("STILL HERE", "STILL THERE"));
  await until("it asks", 'return !document.querySelector("#notice").hidden && document.querySelector("#notice").textContent.startsWith("Someone else changed the same text.")');
  await press("Backspace", "Backspace", 8);
  await press("Backspace", "Backspace", 8);
  await click(button("Use theirs", "#notice"));
  await until("their text is on the page and the question is gone", `${inPage} return root.children[0].textContent.includes("STILL THERE") && document.querySelector("#notice").hidden`);

  // ---- The same with nothing typed: the notice goes ---------------------------------------------------------
  await fresh("Alpha one.\n\nBeta two.\n\nGamma three.");
  const all = read();
  fs.rmSync(file);
  await until("it says so", 'return document.querySelector("#notice").textContent.startsWith("This file was deleted")');
  write(all.replace("Gamma three.", "Gamma, new."));
  await sleep(500);
  await click(button("Keep my version", "#notice"));
  await until("the page is as the file, and nothing is left to answer", `${inPage} return root.textContent.includes("Gamma, new.") && document.querySelector("#notice").hidden && document.querySelector("#status").textContent === "Saved"`);

  // ---- Undo of an answer leaves what was written elsewhere while it asked -------------------------------------
  for (const [answer, first, undone] of [["Keep mine", "Alpha one.XY", "Alpha, theirs."], ["Use theirs", "Alpha, theirs.", "Alpha one.XY"]]) {
    await fresh("Alpha one.\n\nBeta two.\n\nGamma three.");
    await clickBlock(0);
    await type("XY");
    write(read().replace(/Alpha one\.[XY]*/, "Alpha, theirs."));
    await until("it asks", 'return !document.querySelector("#notice").hidden && document.querySelector("#notice").textContent.startsWith("Someone else changed the same text.")');
    await clickBlock(2);
    await type(" Written while it asked.");
    await click(button(answer, "#notice"));
    await soon(`${answer} is saved`, () => read().includes(`\n${first}\n`) && read().includes("Gamma three. Written while it asked."));
    await click(button("Undo", "#toasts"));
    await soon("the other answer, and the newer words", () => read().includes(`\n${undone}\n`) && read().includes("Gamma three. Written while it asked."));
    await sleep(600);
  }

  // ---- A field that is stored on leaving it keeps its half-typed text and the caret ------------------------------
  await fresh("Alpha one.\n\nBeta two.\n\nGamma three.");
  const named = (label) => `[...document.querySelectorAll("#details label")].find((one) => one.textContent.startsWith("${label}")).querySelector("input, textarea")`;
  await click(named("Sidebar name"));
  await type("Half typed na");
  write(read().replace("title: Page", "title: Page\ndescription: By an agent"));
  await sleep(900);
  expect("the field still has its text", await run(`const one = ${named("Sidebar name")}; return [one.value, document.activeElement === one]`), ["Half typed na", true]);
  expect("which is in no file yet", read().includes("Half typed"), false);
  await type("me");
  await press("Tab", "Tab", 9);
  await soon("all of it is saved, and what the agent wrote", () => /sidebar_label: "?Half typed name"?\n/.test(read()) && read().includes("By an agent"));
  await until("the new description is there", `return ${named("Description")}.value === "By an agent"`);
  await sleep(800);
  await run(`const one = ${named("Description")}; one.focus(); one.setSelectionRange(2, 2); return 1`);
  write(read().replace("title: Page", "title: Other"));
  await until("the new title is there", `return ${named("Title")}.value === "Other"`);
  await type("XY");
  await soon("the caret stayed in the middle", () => read().includes("ByXY an agent"));

  // ---- The same field on both sides asks, like the same paragraph -------------------------------------------------
  await sleep(800);
  await click(named("Sidebar name"));
  await press("End", "End", 35);
  await type(" mine");
  write(read().replace(/sidebar_label: .*/, "sidebar_label: By the agent"));
  await sleep(900);
  await press("Tab", "Tab", 9);
  await until("it asks", 'return !document.querySelector("#notice").hidden && document.querySelector("#notice").textContent.startsWith("Someone else changed the same text.")');
  expect("the agent's name is still in the file", read().includes("sidebar_label: By the agent"), true);
  await click(button("Use theirs", "#notice"));
  await until("theirs is in the field", `return ${named("Sidebar name")}.value === "By the agent" && document.querySelector("#notice").hidden`);

  // ---- Text for a code block never lands in another field with the same name ---------------------------------------
  const codeField = '[...document.querySelectorAll("#details .block-settings label")].find((one) => one.textContent.startsWith("Title"))?.querySelector("input")';
  for (const wait of [true, false]) {
    write(`---\ntitle: Page\n---\n\nAlpha one.\n\n\`\`\`js\nold();\n\`\`\`\n`);
    await until("the code is on the page", `${inPage} return !!root.children[1]?.textContent.includes("old();")`);
    await sleep(1200);
    const place = await run(`${inPage} const a = document.querySelector("#page").getBoundingClientRect(), r = root.querySelector("pre .tok").getBoundingClientRect(); return { x: a.x + r.x + 8, y: a.y + r.y + r.height / 2 }`);
    for (const kind of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type: kind, ...place, button: "left", clickCount: 1 });
    await until("its settings are there", `return !!${codeField}`);
    await click(codeField);
    if (wait) await type("main");
    write(read().replace("old();", "agent();").replace("title: Page", "title: Page\ndescription: More"));
    await sleep(900);
    await type(".js");
    await press("Tab", "Tab", 9);
    if (wait) {
      await until("it asks about the code", 'return !document.querySelector("#notice").hidden && document.querySelector("#notice").textContent.startsWith("Someone else changed the same text.")');
      await click(button("Keep mine", "#notice"));
      await soon("the title is at the code", () => read().includes('title="main.js"') && read().includes("description: More"));
    } else {
      await until("the agent's code is on the page", `${inPage} return root.children[1].textContent.includes("agent();")`);
      expect("the form of the block that is gone is closed", await run(`return !!${codeField}`), false);
    }
    await sleep(900);
    expect("the page keeps its title", /^title: Page$/m.test(read()), true);
  }

  // ---- A half-typed address is no address --------------------------------------------------------------------------
  await click(named("Address"));
  await press("End", "End", 35);
  await type("-ne");
  write(read().replace("description: More", "description: Even more"));
  await sleep(1000);
  expect("nothing is moved while it is typed", read().includes("slug"), false);
  await type("w");
  await press("Tab", "Tab", 9);
  await soon("the whole address is stored, and the agent's words stay", () => /slug: "?[^\n]*-new"?\n/.test(read()) && read().includes("Even more"));

  // ---- Leaving a half-typed tag for the text while a change waits: the words go where the caret is --------------------
  await fresh("Alpha one.\n\nBeta two.\n\nGamma three.");
  await sleep(900);
  await run(`document.querySelector("#details [aria-label='Add to tags']").focus(); return 1`);
  await type("half");
  write(read().replace("title: Page", "title: Page\ndescription: By an agent"));
  await sleep(900);
  await clickBlock(0);
  await type(" Body words that I write here.");
  await soon("the tag, the agent's words, and mine are saved", () => /- "?half"?\n|\[half\]/.test(read()) && read().includes("By an agent") && read().includes("Alpha one. Body words that I write here.\n"));

  // ---- Typing in the form of a component without a pause ----------------------------------------------------------------
  write('---\ntitle: Page\n---\n\nAlpha one.\n\n{{< callout type="tip" title="Old" >}}\nInside.\n{{< /callout >}}\n');
  await until("the component is on the page", `${inPage} return root.textContent.includes("Inside.")`);
  await sleep(1200);
  await clickBlock(1);
  const old = '[...document.querySelectorAll("#details .block-settings label")].find((one) => one.textContent.startsWith("Title"))?.querySelector("input")';
  await until("its form is there", `return ${old}?.value === "Old"`);
  await click(old);
  await press("End", "End", 35);
  const typing = type(" and a much longer title that goes on", 70);
  await sleep(700);
  write(read().replace("title: Page", "title: Page\ndescription: More"));
  await typing;
  await soon("the title is whole", () => read().includes('title="Old and a much longer title that goes on"') && read().includes("description: More"));
  expect("in its field too", await run(`return ${old}?.value`), "Old and a much longer title that goes on");

  // ---- Back while a field is half typed: it belongs to the page that was open ----------------------------------------------
  const other = path.join(site, "content/docs/other.md");
  const third = path.join(site, "content/docs/third.md");
  for (const one of [other, third]) fs.writeFileSync(one, `---\ntitle: ${path.basename(one)}\n---\n\nText.\n`);
  const go = async (name) => {
    await until(`${name} is in the list`, `return [...document.querySelectorAll("#tree a")].some((a) => a.textContent.includes("${name}"))`);
    await click(`[...document.querySelectorAll("#tree a")].find((a) => a.textContent.includes("${name}"))`);
    await until(`${name} is open`, `return document.querySelector("#where").title.endsWith("${name}") && [...document.querySelectorAll("#details input")].some((one) => one.value === "${name}")`);
    await sleep(600);
  };
  await go("other.md");
  const untouched = fs.readFileSync(other, "utf8");
  await go("third.md");
  await click(named("Sidebar name"));
  await type("Name for third");
  await run("history.back(); return 1");
  await until("the other page is open", 'return document.querySelector("#where").title.endsWith("other.md")');
  await soon("the name is at its own page", () => fs.readFileSync(third, "utf8").includes("Name for third"));
  await sleep(900);
  expect("and not at the other", fs.readFileSync(other, "utf8"), untouched);
  await go("third.md");
  await click(named("Address"));
  await press("End", "End", 35);
  await type("-x");
  await run("history.back(); return 1");
  await sleep(2000);
  expect("the address is not given to the other page", fs.readFileSync(other, "utf8"), untouched);

  // ---- Details in Markdown mode are saved with the text ----------------------------------------------------------------------
  await go("third.md");
  await click('document.querySelector("#markdown")');
  await until("the Markdown is there", 'return !document.querySelector("#source").hidden && document.querySelector("#source").value.includes("Text.")');
  await click(named("Description"));
  await type("Written beside it");
  await soon("the description is saved", () => fs.readFileSync(third, "utf8").includes('description: "Written beside it"'));
  await until("and is in the Markdown", 'return document.querySelector("#source").value.includes("Written beside it")');
  await run('const one = document.querySelector("#source"); one.focus(); one.setSelectionRange(one.value.length, one.value.length); return 1');
  await type("More text.");
  await soon("both are there", () => fs.readFileSync(third, "utf8").includes("More text.") && fs.readFileSync(third, "utf8").includes("Written beside it"));
  // The details know what was written in the text, before it is saved and after.
  const tags = () => run('return [...document.querySelectorAll("#details .chip")].slice(0, 2).map((one) => one.textContent)');
  for (const [nth, pause] of [["y", 0], ["z", 1800]]) {
    await run('const one = document.querySelector("#source"); one.focus(); const at = one.value.indexOf("\\n---", 4); one.setSelectionRange(at, at); return 1');
    if (nth === "y") await send("Input.insertText", { text: "\ntags: [x, y]" });
    else {
      await run('const one = document.querySelector("#source"); const at = /tags:[^]*?(?=\\n[a-z-]|\\n---)/.exec(one.value); one.setSelectionRange(at.index, at.index + at[0].length); return 1');
      await send("Input.insertText", { text: "tags: [x, z]" });
    }
    await sleep(pause);
    await click('document.querySelector("#details [aria-label=\'Add to tags\']")');
    await sleep(300);
    expect("the details have the tags of the text", await tags(), ["x", nth]);
    await type(nth + "2");
    await press("Tab", "Tab", 9);
    await soon("the tags of both are saved", () => new RegExp(`x[^]*\\b${nth}\\b[^]*${nth}2`).test(fs.readFileSync(third, "utf8").split("---")[1]));
    await sleep(600);
  }
  // A file with other line ends that is only looked at, and one that is written in.
  await click('document.querySelector("#visual")');
  await sleep(600);
  const ends = "---\r\ntitle: other.md\r\n---\r\n\r\nText.\r\n";
  fs.writeFileSync(other, ends);
  await sleep(600);
  await go("other.md");
  await click('document.querySelector("#markdown")');
  await until("the Markdown is there", 'return !document.querySelector("#source").hidden && document.querySelector("#source").value.includes("Text.")');
  await go("third.md");
  await sleep(600);
  expect("looking changes no line end", fs.readFileSync(other, "utf8"), ends);
  await go("other.md");
  await run('const one = document.querySelector("#source"); one.focus(); one.setSelectionRange(one.value.length, one.value.length); return 1');
  await type("More.");
  await soon("writing keeps them", () => fs.readFileSync(other, "utf8") === ends + "More.");
  await go("third.md");
  await click('document.querySelector("#visual")');
  await until("the page is back", `${inPage} return !!root && root.textContent.includes("More text.")`);
  await click('[...document.querySelectorAll("#tree a")].find((a) => a.dataset.page === "content/docs/page.md" || a.textContent.trim() === "Page")');
  await settled("content/docs/page.md");
  await sleep(600);

  // ---- The view hides no picture, address or formatting that changed along with words ------------------------------
  for (const [old, now, gone, come] of [
    ["Some words with ![A dot](/images/dot.png) in them.", "Some words with in them, thanks.", 'img[src*="dot.png"]', ""],
    ["Read [this page](https://old.example/) now.", "Read [this page](https://new.example/) now today.", 'a[href*="old.example"]', 'a[href*="new.example"]'],
    ["These words are plain here.", "These **words** are plain here too.", "", "strong"],
  ]) {
    await write(`---\ntitle: Page\n---\n\n${old}\n`);
    await until("the older text is on the page", `${inPage} return root.children.length === 1 && root.textContent.trim().startsWith(${JSON.stringify(old.slice(0, 5))})`);
    await sleep(1500);
    await write(`---\ntitle: Page\n---\n\n${now}\n`);
    await until("the message comes", 'return document.querySelector("#toasts").textContent.includes("Show changes")');
    await sleep(500);
    await run('[...document.querySelectorAll("#toasts button")].filter((one) => one.textContent === "Show changes").at(-1).click(); return 1');
    await until("the view opens", `${inPage} return !!view`);
    expect(`both versions are shown of: ${now}`, await run(`${inPage} const has = (kind, what) => { const one = view.querySelector(kind); return !!one && (!what || !!one.querySelector(what)); }; return [has(".rp-gone", ${JSON.stringify(gone)}), has(".rp-come", ${JSON.stringify(come)})]`), [true, true]);
    await press("Escape", "Escape", 27);
    await until("the view is closed", `${inPage} return !view`);
  }

  // ---- Earlier versions: who wrote them, and a page that nobody can read any more (H3, H5) -------------------------------------
  const versions = async () => {
    await click('document.querySelector("#status")');
    await click(button("Earlier versions…", "#menu"));
    await until("the versions are listed", 'return [...document.querySelectorAll("#menu button")].some((one) => one.textContent.startsWith("Today, "))');
    return run('return [...document.querySelectorAll("#menu button")].map((one) => one.textContent.replace(/^.*(AM|PM|\\d\\d)(?=you|someone|$)/, ""))');
  };
  const good = "---\ntitle: Page\n---\n\nGOOD DRAFT by the agent.\n";
  await sleep(11000);
  write(good);
  await until("the agent's text is on the page", `${inPage} return root.textContent.includes("GOOD DRAFT")`);
  await sleep(11000);
  await clickBlock(0);
  await type(" Mine.");
  await soon("that is saved", () => read().includes("agent. Mine."));
  await sleep(500);
  write("---\ntitle: [broken\n---\n\nRuined.\n");
  await until("the page can only be read as Markdown", 'return !document.querySelector("#source").hidden && document.querySelector("#source").value.includes("Ruined.")');
  expect("the last two, and who wrote them", (await versions()).slice(0, 2), ["you", "someone else"]);
  expect("it says what a click does", await run('return document.querySelector("#menu .group").textContent'), "Put the page back as it was");
  await click('document.querySelectorAll("#menu button")[1]');
  await soon("the page is as it was", () => read() === good);
  await until("in the field too, without the error", 'return document.querySelector("#source").value.includes("GOOD DRAFT by the agent.\\n") && document.querySelector("#notice").hidden');
  expect("no Undo to a page that can't be read", await run('return [...document.querySelectorAll("#toasts button")].length'), 0);
  // Now it can be shown, and going back has its Undo.
  await sleep(500);
  const list = await versions();
  expect("what was ruined is in the list too", list.slice(0, 2), ["someone else", "you"]);
  await click('document.querySelectorAll("#menu button")[1]');
  await soon("the person's own text", () => read().includes("agent. Mine."));
  await click(button("Undo", "#toasts"));
  await soon("and back", () => read() === good);
  // Who types into a page with an error first gets it back all the same, and the typed text is kept.
  await sleep(500);
  const ruined = "---\ntitle: [broken again\n---\n\nRuined.\n";
  write(ruined);
  await until("the page has an error again", 'return document.querySelector("#source").value.includes("broken again")');
  await run('const one = document.querySelector("#source"); one.focus(); one.setSelectionRange(one.value.length, one.value.length); return 1');
  await type("HELP");
  await sleep(1500);
  expect("it can't be saved", read(), ruined);
  await versions();
  await click('[...document.querySelectorAll("#menu button")][1]');
  await soon("a page without an error is back", () => !read().includes("broken") && read().includes("GOOD DRAFT"));
  await until("in the field too", 'return document.querySelector("#source").value.includes("GOOD DRAFT") && document.querySelector("#notice").hidden');
  const kept2 = read();
  await sleep(1000);
  await versions();
  await click('document.querySelector("#menu button")');
  await until("a version with an error can be opened, with what was typed", 'return document.querySelector("#source").value.includes("broken again") && document.querySelector("#source").value.includes("HELP")');
  await sleep(1500);
  expect("and it is not written", read(), kept2);
  // From one such version to the next: nothing is lost, and nothing is in the list twice.
  const count = (await versions()).length;
  await click('document.querySelector("#menu button")');
  await sleep(1500);
  expect("opening it again adds no version", (await versions()).length, count);
  await click('[...document.querySelectorAll("#menu button")].find((one) => one.textContent.endsWith("you") && one !== document.querySelector("#menu button"))');
  await until("the way back clears the error", 'return !document.querySelector("#source").value.includes("broken again") && document.querySelector("#notice").hidden');
  await sleep(800);
  // When the page can't be put back, the editor says why.
  await run('window.real = window.fetch; window.fetch = async (...a) => /putback/.test(a[0]) ? new Response(JSON.stringify({ error: "Not this time." }), { status: 409, headers: { "content-type": "application/json" } }) : real(...a); return 1');
  await versions();
  await click('document.querySelector("#menu button")');
  await until("it says why", 'return document.querySelector("#toasts").textContent.includes("Not this time.")');
  // An answer that comes when another page is open is not for that page.
  await run('window.fetch = async (...a) => { const r = await real(...a); if (/putback/.test(a[0])) { await new Promise((d) => setTimeout(d, 2000)); window.answered = r.status; } return r; }; return 1');
  await versions();
  await click('[...document.querySelectorAll("#menu button")].find((one) => one.textContent.endsWith("you"))');
  await go("third.md");
  await until("the answer is there", "return !!window.answered");
  await sleep(500);
  expect("it was a version with an error", await run("return window.answered"), 422);
  expect("the other page has its own text", await run('return document.querySelector("#source").value'), fs.readFileSync(third, "utf8"));
  await run("window.fetch = real; return 1");
} catch (error) {
  const state = await run('return { status: document.querySelector("#status").textContent, notice: document.querySelector("#notice").textContent, toasts: document.querySelector("#toasts").textContent, text: document.querySelector("#page").contentDocument.querySelector("[data-rp-root]")?.innerText }').catch(() => null);
  expect(error.message, state, "");
}
await end("Changes from two sides come together.");
