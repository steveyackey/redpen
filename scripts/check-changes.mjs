// Two sides that change one page, in the visual editor in headless Chrome with real clicks and keys: an agent that
// writes to the file while someone types, the same paragraph on both sides, and the view of what changed.
// Usage: node scripts/check-changes.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, send, run, size, press, open, until, expect, click, button, settled, end } = await editorCheck("changes", 2);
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
  await open(site, "content/docs/page.md");
  await settled("content/docs/page.md");

  // ---- An agent writes while nobody does: the caret and the elements stay (CA4) ---------------
  await clickBlock(1);
  await run(`${inPage} window.kept = root.children[1]; return 1`);
  write(read().replace("First paragraph.", "An agent was here.\n\nFirst paragraph, better."));
  await until("the agent's text is on the page", `${inPage} return root.children[0].textContent === "An agent was here."`);
  expect("the paragraph with the caret stayed", await run(`${inPage} return root.children[2] === window.kept`), true);
  await type(" Mine.");
  await soon("what is typed next goes where the caret was", () => read().includes("Second paragraph with some more words in it. Mine.") && read().includes("An agent was here."));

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
  await click(button("Show what changed", "#menu"));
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
} catch (error) {
  const state = await run('return { status: document.querySelector("#status").textContent, notice: document.querySelector("#notice").textContent, toasts: document.querySelector("#toasts").textContent, text: document.querySelector("#page").contentDocument.querySelector("[data-rp-root]")?.innerText }').catch(() => null);
  expect(error.message, state, "");
}
await end("Changes from two sides come together.");
