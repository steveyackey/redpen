// What browsers do differently in the visual editor, in Firefox, WebKit (Safari), or Chromium, with real keys and
// clicks. The saved file is compared, and Undo has to bring the page back.
// Usage: PLAYWRIGHT=path/to/node_modules/playwright node scripts/check-browsers.mjs path/to/redpen firefox|webkit|chromium
// Playwright and its browsers are not part of this repository. ONLY=words runs the cases with these words in their name.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { freePort, sleep, workspace } from "./browser.mjs";

const redpen = path.resolve(process.argv[2] ?? "result/bin/redpen"), engine = process.argv[3] ?? "firefox";
let playwright;
try { playwright = createRequire(import.meta.url)(process.env.PLAYWRIGHT ? path.resolve(process.env.PLAYWRIGHT) : "playwright"); } catch { console.error("error: set PLAYWRIGHT to the folder of Playwright"); process.exit(1); }
const { work, start, finish } = workspace("browsers-" + engine, 15);
const browser = await playwright[engine].launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const errors = [], failures = [];
page.on("pageerror", (error) => { if (!/access control|NetworkError|Failed to fetch|Load failed/.test(error)) errors.push(String(error.stack ?? error)); });

const site = path.join(work, "site"), sheet = path.join(site, "content/pages/sheet.md"), HEAD = "---\ntitle: Sheet\n---\n\n";
execFileSync(redpen, ["new", site], { stdio: "ignore" });
fs.mkdirSync(path.join(site, "templates/components"), { recursive: true });
fs.writeFileSync(path.join(site, "templates/components/dot.html"), '<span class="dot"></span>');
fs.writeFileSync(sheet, HEAD + "Start.\n");
const port = await freePort(), base = "http://127.0.0.1:" + port;
start(redpen, ["edit", site, "--no-open", "-p", String(port)]);
for (let i = 0; i < 200; i++) { if (await fetch(base + "/").catch(() => null)) break; await sleep(50); }

const run = (body) => page.evaluate("(async () => { " + body + " })()");
const F = 'const f = document.querySelector("#page"), d = f.contentDocument, R = d.querySelector("[data-rp-root]"); ';
const until = async (what, body, ms = 8000) => { for (let waited = 0; waited < ms; waited += 25) { const value = await run(body).catch(() => null); if (value) return value; await sleep(25); } throw new Error("this never happened: " + what); };
// The editor is a module, so its names are handed out here, to wait for a save.
const code = await (await fetch(base + "/_redpen/edit/app.js")).text() + "\nwindow.app = app;\n";
await context.route("**/_redpen/edit/app.js", (route) => route.fulfill({ contentType: "text/javascript", body: code }));
let visit = 0;
const open = async (text) => {
  fs.writeFileSync(sheet, HEAD + text + "\n");
  await page.goto(base + "/_redpen/edit?n=" + ++visit + "#content/pages/sheet.md", { waitUntil: "commit" }).catch(() => {});
  await until("the page opens", 'return location.search === "?n=' + visit + '" && window.app?.doc?.path === "content/pages/sheet.md" && !app.opening && document.querySelector("#page").contentDocument?.querySelector("[data-rp-root]") && !document.querySelector("#canvas").inert');
};
const saved = async () => { await sleep(20); await run("await app.save()"); return fs.readFileSync(sheet, "utf8").replace(HEAD, "").trimEnd(); };
/** The middle of some words in the window, or a place next to them. */
const spot = (words, where = "mid", dx = 0) => until("the words " + words, F + `const w = d.createTreeWalker(d.body, 4); let t; while ((t = w.nextNode())) { const i = t.data.indexOf(${JSON.stringify(words)}); if (i < 0) continue; const r = d.createRange(); r.setStart(t, i); r.setEnd(t, i + ${words.length}); t.parentElement.scrollIntoView({ block: "center", behavior: "instant" }); const b = r.getBoundingClientRect(), a = f.getBoundingClientRect(); return { x: a.x + b.x + ${{ start: "1", mid: "b.width / 2", end: "b.width" }[where]} + ${dx}, y: a.y + b.y + b.height / 2 }; }`);
const click = async (words, count = 1, where = "mid", dx = 0) => { const at = await spot(words, where, dx); await page.mouse.click(at.x, at.y, { clickCount: count }); await sleep(60); };
const drag = async (from, to) => { const a = await spot(from), b = await spot(to); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 6 }); await page.mouse.up(); await sleep(60); };
const FIND = 'const find = (s) => { const w = d.createTreeWalker(R, 4); let t; while ((t = w.nextNode())) { const i = t.data.indexOf(s); if (i >= 0) return [t, i]; } }; ';
const caret = async (words, offset = words.length) => { await click(words); await run(F + FIND + `const [t, i] = find(${JSON.stringify(words)}); d.getSelection().collapse(t, i + ${offset});`); await sleep(20); };
const select = async (from, to = from) => { await caret(from); await run(F + FIND + `const a = find(${JSON.stringify(from)}), b = find(${JSON.stringify(to)}); d.getSelection().setBaseAndExtent(a[0], a[1], b[0], b[1] + ${to.length});`); await sleep(20); };
/** Press keys one after the other. Words after "=" are typed. */
const keys = async (...list) => { for (const key of list) { if (key.startsWith("=")) await page.keyboard.type(key.slice(1)); else await page.keyboard.press(key); await sleep(20); } };

const TABLE = "| Alpha | Golf |\n| --- | --- |\n| Bravo | Hotel |", LIST = "- Alpha\n- Bravo\n- Chuck", QUOTE = "> Golf\n\n```\nHotel\nIndia\n```", LINKED = '{{< link-card title="Read on" href="/docs/" description="Start here" >}}', CARD = '{{< card title="One" >}}\nCard words\n{{< /card >}}';
const cases = [
  ["Delete at the end of a cell", TABLE, async () => { await caret("Bravo"); await keys("Delete", "=X"); }, TABLE.replace("Bravo", "BravoX")],
  ["Ctrl+Delete at the end of a cell", TABLE, async () => { await caret("Bravo"); await keys("Control+Delete", "=X"); }, TABLE.replace("Bravo", "BravoX")],
  ["Delete between two items with links", "- [Bravo](/b/)\n- [Chuck](/c/)", async () => { await caret("Bravo"); await keys("Delete"); }, "- [Bravo](/b/)[Chuck](/c/)"],
  ["Delete between two paragraphs with links", "See [Bravo](/b/)\n\n[Chuck](/c/) more", async () => { await caret("Bravo"); await keys("Delete"); }, "See [Bravo](/b/)[Chuck](/c/) more"],
  ["a click after a dialog", "Alpha Bravo", async () => { await run('document.querySelector("#new").focus(); const d = document.querySelector("#dialog"); d.replaceChildren(Object.assign(document.createElement("button"), { id: "shut", textContent: "Shut", onclick: () => d.close() })); d.showModal();'); await page.click("#shut"); await sleep(50); await click("Bravo", 1, "end", 1); await keys("End", "=X"); }, "Alpha BravoX"],
  ["the space after a new bold word", "one two three", async () => { await click("two", 2); await keys("Control+b", "=X"); }, "one **X** three"],
  ["the space after a new code word", "one two three", async () => { await click("two", 2); await keys("Control+e", "=X"); }, "one `X` three"],
  ["the space after a link that is typed over", "one [two](/x/) three", async () => { await select("two"); await keys("=X"); }, "one [X](/x/) three"],
  ["typing next to a component at the end of a line", "{{< dot >}}Bravo{{< dot >}}", async () => { await caret("Bravo"); await keys("End", "=X"); }, (text) => ["BravoX{{< dot >}}", "{{< dot >}}X"].some((end) => text.endsWith(end))],
  ["typing next to a component at the start of a line", "{{< dot >}}Bravo{{< dot >}}", async () => { await caret("Bravo", 2); await keys("Home", "=X"); }, (text) => ["X{{< dot >}}Bravo", "{{< dot >}}XBravo"].some((begin) => text.startsWith(begin))],
  ["down into an empty item", "- First\n-\n- Last", async () => { await caret("First"); await keys("ArrowDown", "=New"); }, "- First\n- New\n- Last"],
  ["up into an empty item", "- First\n-\n- Last", async () => { await caret("Last", 0); await keys("ArrowUp", "=New"); }, "- First\n- New\n- Last"],
  ["a list from the slash menu", "Bravo", async () => { await caret("Bravo"); await keys("Enter", "=/bullet"); await sleep(150); await keys("Enter"); await sleep(400); await keys("=New"); }, "Bravo\n\n- New"],
  ["typing over several cells", TABLE, async () => { await drag("Bravo", "Hotel"); await keys("=X"); }, (text) => text.includes("| Alpha | Golf |") && /X/.test(text) && text.split("\n").length === 3],
  ["Backspace over the rest of the page", "## Bravo\n\n- Chuck\n- Delta\n- Foxtrot", async () => { await caret("Delta", 0); await keys("Control+Shift+End", "Backspace", "=X"); }, "## Bravo\n\n- Chuck\n- X"],
  ["Delete at the end of the deepest item", "- Alpha\n  - Echo\n    - Bravo\n- Chuck", async () => { await caret("Bravo"); await keys("Delete", "=X"); }, "- Alpha\n  - Echo\n    - BravoXChuck"],
  ["typing over a selection from a quote into code", QUOTE, async () => { await caret("Golf", 0); await run(F + FIND + 'const a = find("Golf"), b = find("Hotel"); d.getSelection().setBaseAndExtent(a[0], 2, b[0], b[1] + 2);'); await keys("=X"); }, "> GoX\n\n```\ntel\nIndia\n```"],
  ["Enter and Backspace before a component", "{{< dot >}}Bravo{{< dot >}}", async () => { await caret("Bravo"); await keys("Enter", "Backspace"); }, "{{< dot >}}Bravo{{< dot >}}"],
  ["typing over the title of a component", CARD + "\n\nEnd", async () => { await click("One", 3); await keys("=New"); }, CARD.replace("One", "New") + "\n\nEnd"],
  ["Backspace at the start of code", "Alpha\n\n```\nHotel\n```", async () => { await caret("Hotel", 0); await keys("Backspace"); }, "Alpha\n\n```\nHotel\n```"],
  ["Delete at the end of code", "```\nHotel\n```\n\nAlpha", async () => { await caret("Hotel"); await keys("Delete"); }, "```\nHotel\n```\n\nAlpha"],
  ["Backspace in a new task", "- [ ] Alpha\n- [x] Bravo two", async () => { await caret("Bravo two", 5); await keys("Enter", "Backspace", "=X"); }, "- [ ] Alpha\n- [x] Bravo\n- X two"],
  ["Ctrl+Backspace at the start of a paragraph", "Alpha one\n\nBravo", async () => { await caret("Bravo", 0); await keys("Control+Backspace", "=X"); }, "Alpha oneXBravo"],
  ["Ctrl+Backspace below a picture", "![Pic](/favicon.svg)\n\nBravo", async () => { await caret("Bravo", 0); await keys("Control+Backspace"); }, "![Pic](/favicon.svg)Bravo"],
  ["typing after a click beside a title", CARD + "\n\nEnd", async () => { await click("One", 1, "end", 40); await keys("=X"); }, CARD.replace("One", "OneX") + "\n\nEnd"],
  ["copy items and paste them", LIST + "\n\nEnd", async () => { await select("Alpha", "Bravo"); await keys("Control+c"); await caret("End"); await keys("Control+v"); await sleep(300); }, LIST + "\n\nEnd\n\n- Alpha\n- Bravo"],
  ["copy cells and paste them", TABLE + "\n\nEnd", async () => { await select("Bravo", "Hotel"); await keys("Control+c"); await caret("End"); await keys("Control+v"); await sleep(300); }, (text) => !/<|\\/.test(text) && text.split("Bravo").length === 3],
  ["select all in code, and type", QUOTE, async () => { await caret("India"); await keys("Control+a", "=X"); }, "> Golf\n\n```\nX\n```"],
  ["select all twice in code, and type", QUOTE, async () => { await caret("India"); await keys("Control+a", "Control+a", "=X"); }, (text) => /^(> )?X$/.test(text)],
  ["Enter twice in bold", "**Alpha**", async () => { await caret("Alpha", 2); await keys("Enter", "Enter"); }, (text) => /^\*\*Al\*\*\n\n\*\*pha\*\*$/.test(text)],
  ["Enter twice after bold", "**Alpha**", async () => { await caret("Alpha"); await keys("Enter", "Enter", "=X"); }, (text) => /^\*\*Alpha\*\*\n\n(\*\*X\*\*|X)$/.test(text)],
  ["Shift+Enter after a link", "one [two](/x/) three", async () => { await caret("two"); await keys("Shift+Enter", "=X"); }, "one [two](/x/)\\\nX three"],
  ["Enter and Backspace after bold", "**Alpha**", async () => { await caret("Alpha"); await keys("Enter", "Backspace", "=X"); }, "**AlphaX**"],
  ["Enter and Backspace after a line break", "Alpha\\\nBravo", async () => { await caret("Bravo", 0); await keys("Enter", "Backspace", "=X"); }, "Alpha\\\nXBravo"],
  ["Shift+Enter after bold", "one **two** three", async () => { await caret("two"); await keys("Shift+Enter", "=X"); }, "one **two**\\\nX three"],
  ["Backspace at the end of a link keeps a plain space", "one [two](/x/) three", async () => { await caret("two"); await keys("Backspace"); }, "one [tw](/x/) three"],
  ["Delete before a component", "Alpha{{< dot >}}\n\nBravo", async () => { await caret("Alpha"); await keys("Delete", "=X"); }, "AlphaX\n\nBravo"],
  ["Ctrl+Backspace after a component", "Alpha\n\n{{< dot >}}Bravo", async () => { await caret("Bravo"); await keys("Control+Backspace", "=X"); }, "Alpha\n\n{{< dot >}}X"],
  ["Enter and Backspace at the start of code", "```\nHotel\n```", async () => { await caret("Hotel", 0); await keys("Enter", "Backspace", "=X"); }, "```\nXHotel\n```"],
  ["Backspace after code leaves its text alone", "```\nHotel\n```\n\nAlpha", async () => { await caret("Alpha", 0); await keys("Backspace"); }, "```\nHotel\n```\n\nAlpha"],
  ["words and a space before bold", "one **two**", async () => { await caret("one ", 4); await keys("=X y "); }, (text) => /^one (X y \*\*two|\*\*X y two)\*\*$/.test(text)],
  ["a click beside the title of a link card", LINKED, async () => { await click("Read on", 1, "end", 6); await keys("=X"); }, LINKED.replace("Read on", "Read onX")],
  ["a click in the title of a link card", LINKED, async () => { await click("Read on", 1, "end", -1); await keys("=X"); }, LINKED.replace("Read on", "Read onX")],
  ["three clicks on the title of a link card", LINKED, async () => { await click("Read on", 3); await keys("=New"); }, LINKED.replace("Read on", "New")],
  ["typing from the start of a bold item into a paragraph below", "- one\n- **boldly**\n\nMid\n\nAfter seis words\n\nEnd", async () => { await select("boldly", "After se"); await keys("=Zy"); }, "- one\n- **Zy**is words\n\nEnd"],
  ["typing from the start of a bold paragraph into a list below", "**boldly**\n\nMid\n\n- one two\n- three", async () => { await select("boldly", "one"); await keys("=Zy"); }, (text) => /^\*\*Zy\*\* two\n\n- three$/.test(text)],
  ["Backspace on a bold word, Enter, and typing", "**Alpha** one more", async () => { await select("Alpha"); await keys("Backspace", "Enter", "=X"); }, "X one more"],
  ["typing over a word in code after a double click", "```\nHotel eight\nIndia nine\nEnd\n```", async () => { await click("Hotel", 2); await keys("=X"); }, "```\nX eight\nIndia nine\nEnd\n```"],
  ["typing over the first word of a line of code after a double click", "```\nHotel eight\nIndia nine\nEnd\n```", async () => { await click("India", 2); await keys("=X"); }, "```\nHotel eight\nX nine\nEnd\n```"],
  ["Backspace on a word in code after a double click", "```\nHotel eight\nIndia nine\nEnd\n```", async () => { await click("India", 2); await keys("Backspace", "=X"); }, "```\nHotel eight\nX nine\nEnd\n```"],
  ["typing over all of a link", "one [two](/x/) three", async () => { await select("two"); await keys("=Xy"); }, "one [Xy](/x/) three"],
  ["a word after a link that is typed over", "one [two](/x/) three", async () => { await select("two"); await keys("=Xy"); await caret("three"); await keys("=Z"); }, "one [Xy](/x/) threeZ"],
  ["Backspace over all of a link, and typing", "one [two](/x/) three", async () => { await select("two"); await keys("Backspace", "=Xy"); }, "one Xy three"],
  ["a new link without words", "one two", async () => { await caret("two"); await keys("Control+k", "=/new/", "Enter"); await sleep(80); await keys("=Xy"); }, "one two[Xy](/new/)"],
  ["Enter in a cell with its text selected", TABLE, async () => { await select("Alpha"); await keys("Enter", "=X"); }, TABLE.replace("Bravo", "BravoX")],
  ...[["a paragraph", "", "First\\\nAlpha", ""], ["an item", "- One\n", "- First\\\n  Alpha", "\n- Two"], ["an item with a list below", "", "- First\\\n  Alpha", "\n  - Two"], ["a quote", "", "> First\\\n> Alpha", ""]].flatMap(([where, above, text, below]) => {
    const [before, wanted] = [text, text.replace("Alpha", "Zy")].map((words) => above + words + below + "\n\nEnd");
    return [
      ["the last line after a break in " + where + ", typed over after a double click", before, async () => { await click("Alpha", 2); await keys("=Zy"); }, wanted],
      ["the last line after a break in " + where + ", typed over from its end", before, async () => { await caret("Alpha"); await keys("Shift+Home", "=Zy"); }, wanted],
      ...["Backspace", "Delete", "Control+x"].map((key) => ["the last line after a break in " + where + ", " + key + " and typing", before, async () => { await select("Alpha"); await keys(key, "=Zy"); }, wanted]),
    ];
  }),
  ["a new last line, typed over", "End", async () => { await caret("End"); await keys("Enter", "=First", "Shift+Enter", "=Alpha"); await click("Alpha", 2); await keys("=Zy"); }, "End\n\nFirst\\\nZy"],
  ["a bold last line after a break, typed over", "First\\\n**Alpha**\n\nEnd", async () => { await select("Alpha"); await keys("=Zy"); }, "First\\\n**Zy**\n\nEnd"],
  ["a last line after a break, only deleted", "First\\\nAlpha\n\nEnd", async () => { await select("Alpha"); await keys("Backspace"); }, "First\n\nEnd"],
  ["a last line after a break, deleted with the break", "First\\\nAlpha\n\nEnd", async () => { await select("Alpha"); await keys("Backspace", "Backspace", "=Zy"); }, "FirstZy\n\nEnd"],
  ...[["a link", "[two one](/x/)"], ["bold", "**two one**"], ["italic", "*two one*"], ["code", "`two one`"]].flatMap(([what, text]) =>
    [["a paragraph", "", " end"], ["a heading", "## ", " end"], ["an item", "- ", " end"], ["a quote", "> ", " end"], ["a cell", "| ", " end |\n| --- |"], ["a callout", '{{< callout type="note" >}}\n', " end\n{{< /callout >}}"]].flatMap(([where, open, close]) => {
      const before = open + "see " + text + close;
      return [
        ["the first word of " + what + " in " + where + ", typed over after a double click", before, async () => { await click("two", 2); await keys("=Zy q"); }, before.replace("two", "Zy q")],
        ["the first word of " + what + " in " + where + ", typed over", before, async () => { await select("two"); await keys("=Zy q"); }, before.replace("two", "Zy q")],
      ];
    })),
  ["Enter over all of an item, and typing", "- Alpha\n- Chuck\n- Delta", async () => { await select("Chuck"); await keys("Enter", "=X"); }, "- Alpha\n-\n- X\n- Delta"],
  ["Enter over all of a quote, and typing", "Top\n\n> Chuck\n\nEnd", async () => { await select("Chuck"); await keys("Enter", "=X"); }, "Top\n\n> X\n\nEnd"],
  ["typing below a paragraph of a hard space", "Top\n\n&nbsp;\n\nTail", async () => { await caret("Tail"); await keys("=X"); }, "Top\n\n&nbsp;\n\nTailX"],
  ["Enter over a selection that begins with code", "one `two` three four", async () => { await select("two", "three"); await keys("Enter", "=Xyz"); }, "one\n\nXyz four"],
  ["typing over a selection that begins with code, and Undo", "`two` three four", async () => { await select("two", "three"); await keys("=Xyz"); await run('document.querySelector("#undo").click()'); await sleep(50); }, "`two` three four"],
  ["Backspace joins two bold paragraphs", "**Alpha**\n\n**Bravo**", async () => { await caret("Bravo", 0); await keys("Backspace", "=X"); }, "**AlphaXBravo**"],
];

for (const [name, text, does, wanted] of cases) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) continue;
  errors.length = 0;
  try {
    await open(text);
    await does();
    const seen = await saved();
    if (typeof wanted === "string" ? seen !== wanted : !wanted(seen)) failures.push(name + ":\n" + seen + (typeof wanted === "string" ? "\n--- wanted\n" + wanted : ""));
    for (let i = 0; i < 30 && !await run('return document.querySelector("#undo").disabled'); i++) { await run('document.querySelector("#undo").click()'); await sleep(20); }
    const back = await saved();
    if (back !== text && back !== text.replace("-\n", "- \n")) failures.push("undo of " + name + ":\n" + back);
  } catch (error) { failures.push(name + ": " + error.message.split("\n")[0]); }
  if (errors.length) failures.push(name + ": " + errors[0]);
}
if (failures.length) console.error(failures.join("\n\n") + `\n${failures.length} problems in ${engine}`); else console.log(`${cases.length} cases, ${engine} ok`);
await browser.close();
await finish(failures.length ? 1 : 0);
