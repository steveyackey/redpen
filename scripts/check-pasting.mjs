// Copy, cut, and paste in the visual editor, in headless Chrome with real keys and the real clipboard: between all
// kinds of blocks, from the page, from another page, and from what other programs put on the clipboard.
// Usage: node scripts/check-pasting.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const window = {};
const { redpen, work, failures, send, run, size, press, open, reach, settled, expect, end } = await editorCheck("pasting", 15);

const PAGE = `---
title: Sheet
---

Plain alpha words with **bold beta marks** and more

## Heading gamma words

- Item delta one
- Item epsilon two
  - Nested zeta item
- Item eta three

3. Number theta three
4. Number iota four

- [ ] Task kappa open
- [x] Task lambda done

> Quote mu words
>
> Quote nu words

| Left xi | Right pi |
| --- | --- |
| Low rho | Last sigma |

Under tau words

{{< callout type="note" title="Note" >}}
Inner upsilon words

Inner phi words
{{< /callout >}}

End omega words
`;
const BODY = PAGE.split("---\n\n")[1].trim();
const MOD = process.platform === "darwin" ? 4 : 2;
const FRAME = "const d = document.querySelector('#page').contentDocument, root = d.querySelector('[data-rp-root]'), at = (words, by) => { const w = d.createTreeWalker(root, 4); for (let t = w.nextNode(); t; t = w.nextNode()) { const i = t.data.indexOf(words); if (i >= 0 && !t.parentElement.closest('[data-rp-chrome]')) return [t, i + by]; } throw new Error('no ' + words); }; ";
const chord = async (letter, command) => { for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: letter, code: "Key" + letter.toUpperCase(), windowsVirtualKeyCode: letter.toUpperCase().charCodeAt(0), modifiers: MOD, commands: type === "keyDown" ? [command] : [] }); };
const text = () => run("return inside.text()");
/** Select from one place to another. A place is ["words", offset in them]. */
const select = async (from, to = from) => { await run(FRAME + `const a = at(...${JSON.stringify(from)}), b = at(...${JSON.stringify(to)}); a[0].parentElement.closest('[contenteditable="true"]').focus({ preventScroll: true }); d.getSelection().setBaseAndExtent(a[0], a[1], b[0], b[1]);`); };
const reset = async () => { await run("inside.reset();"); };
const cut = () => chord("x", "cut"), copy = () => chord("c", "copy");
const paste = async () => {
  await chord("v", "paste");
  await sleep(15);
  for (let i = 0; i < 100 && await run("return window.rendering > 0"); i++) await sleep(10);
  await sleep(15);
};
const type = async (words) => { for (const c of words) await send("Input.dispatchKeyEvent", { type: "keyDown", key: c, text: c, code: c === " " ? "Space" : "Key" + c.toUpperCase() }); };
/** Copy with the types that another program would write. */
const other = async (types) => {
  await run(`const box = document.createElement("textarea"); box.id = "other"; box.value = "x"; document.body.append(box); box.focus(); box.select();
    box.addEventListener("copy", (event) => { event.preventDefault(); event.stopPropagation(); for (const [type, data] of Object.entries(${JSON.stringify(types)})) event.clipboardData.setData(type, data); });`);
  await copy();
  await run('document.querySelector("#other").remove()');
};
/** The letters of a text, whatever they are in now. */
const letters = (markdown) => (markdown.replace(/\{\{<.*?>\}\}/g, "").replace(/\[x\]/g, "").match(/[a-zäöü]/gi) ?? []).sort().join("");
const litter = (markdown) => /\\<|<\/?(li|ul|ol|p|span|div|table|td|tr|br)\b|\*{3,}|\*\* \*\*|^#+ *$/m.exec(markdown)?.[0] ?? null;
let count = 0;
const same = (what, seen, wanted) => { count++; if (seen !== wanted) failures.push(`--- ${what}\n${seen}\n--- wanted\n${wanted}\n`); };

// Places in the middle of a text, in the order of the page.
const spots = [["alpha", 2], ["beta", 2], ["gamma", 2], ["delta", 2], ["epsilon", 2], ["zeta", 2], ["eta three", 2], ["theta", 2], ["iota", 2], ["kappa", 2], ["lambda", 2], ["Quote mu", 7], ["Quote nu", 7], ["Left xi", 2], ["Right pi", 2], ["Last sigma", 7], ["tau", 2], ["upsilon", 2], ["Inner phi", 7], ["omega", 2]];
const inTable = (i) => i >= 13 && i <= 15, inNote = (i) => i === 17 || i === 18;

try {
  await size(1440, 900);
  const site = path.join(work, "site"), sheet = path.join(site, "content/pages/sheet.md");
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  fs.writeFileSync(sheet, PAGE);
  await reach(["text: () => regionMarkdown(root, region.first, region.tail).trim()", "reset: () => { while (past.length > 1) undo(); }"]);
  await open(site, "content/pages/sheet.md");
  await settled("content/pages/sheet.md");
  await run('window.rendering = 0; const was = window.fetch; window.fetch = (...all) => { if (!String(all[0]?.url ?? all[0]).includes("render")) return was(...all); window.rendering++; return was(...all).finally(() => setTimeout(() => window.rendering--, 5)); };');
  same("the page as it is", await text(), BODY);
  const only = process.env.ONLY ?? "";
  const part = (name) => !only || only.split(",").includes(name);

  // ---- Every selection, over itself and back again ---------------------------
  if (part("pairs")) for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) {
    const what = `from ${spots[i][0]} to ${spots[j][0]}`;
    // Cells and components keep their shape when a part of them is deleted, so what is pasted cannot be put back as it was.
    const whole = !inTable(i) && !inTable(j) && inNote(i) === inNote(j);
    await select(spots[i], spots[j]);
    await copy(); await paste();
    let seen = await text();
    if (whole) same("copy and paste " + what, seen, BODY); else { same("letters after paste " + what, letters(seen), letters(BODY)); same("litter after paste " + what, litter(seen), null); }
    await reset();
    await select(spots[i], spots[j]);
    await cut(); await paste();
    seen = await text();
    if (whole) same("cut and paste " + what, seen, BODY); else { same("letters after cut " + what, letters(seen), letters(BODY)); same("litter after cut " + what, litter(seen), null); }
    await reset();
  }

  // ---- Every kind of content in every kind of place ----------------------------
  if (part("places")) for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [3, 6], [7, 8], [9, 10], [11, 12], [13, 15], [14, 16], [16, 17], [17, 18], [0, 19]]) {
    await select(spots[i], spots[j]);
    await copy();
    for (const spot of spots) {
      await select(spot);
      await paste();
      const what = `${spots[i][0]} to ${spots[j][0]} pasted at ${spot[0]}`;
      const seen = await text();
      same("litter after " + what, litter(seen), null);
      // Every letter is still there: the ones of the page and the ones that were pasted.
      if (!window[i + "-" + j]) window[i + "-" + j] = letters(seen);
      same("letters after " + what, letters(seen).length, window[i + "-" + j].length);
      if (seen === BODY) failures.push("--- nothing pasted: " + what);
      await type("Zz");
      const typed = await text();
      if (typed.split("Zz").length !== 2) failures.push("--- typing goes nowhere after " + what + "\n" + typed);
      await reset();
    }
  }
  same("the page after all of that", await text(), BODY);
  for (let i = 0; i < 100 && fs.readFileSync(sheet, "utf8") !== PAGE; i++) await sleep(50);
  await sleep(1000);

  // ---- One thing at a time ------------------------------------------------------
  /** Do something on a page of its own, and compare what is saved. In the wanted text, | is where typing goes on. */
  const trying = async (what, page, does, wanted) => {
    const whole = "---\ntitle: Sheet\n---\n\n" + page + "\n";
    fs.writeFileSync(sheet, whole);
    for (let i = 0; i < 100 && await text().catch(() => null) !== page; i++) await sleep(50);
    if (await text() !== page) { failures.push("--- not open: " + what); return; }
    await sleep(150);
    try {
      await does();
      if (typeof wanted === "function") { wanted(await text()); wanted = await text(); }
      if (wanted.includes("|here|")) await type("Zz");
      const goal = wanted.replace("|here|", "Zz");
      same(what, await text(), goal);
      let saved;
      for (let i = 0; i < 60; i++) { saved = fs.readFileSync(sheet, "utf8"); if (saved.trim().endsWith(goal)) break; await sleep(50); }
      if (!saved.trim().endsWith(goal)) failures.push("--- not saved: " + what + "\n" + saved);
      await reset();
      same("undo of " + what, await text(), page);
    } catch (error) { failures.push(what + ": " + error.message); await reset(); }
    // The next page is written when this one is saved.
    for (let i = 0; i < 60 && fs.readFileSync(sheet, "utf8") !== whole; i++) await sleep(50);
    await sleep(100);
  };
  const over = (from, to) => async () => { await select(from, to); await copy(); await paste(); };
  const THREE = "- Item One\n- Item Two\n- Item Three";
  if (part("items")) {
    await trying("paste over a part of two items", "Copied words\n\n" + THREE, async () => { await select(["Copied", 0], ["Copied", 6]); await copy(); await select(["Two", 1], ["Three", 3]); await paste(); }, "Copied words\n\n- Item One\n- Item TCopied|here|ee");
    await trying("copy a part of two items", THREE + "\n\nEnd", async () => { await select(["Two", 1], ["Three", 3]); await copy(); await select(["End", 3]); await paste(); }, THREE + "\n\nEnd\n\n- wo\n- Item Thr|here|");
    await trying("cut whole items and paste them below", THREE, async () => { await select(["Item One", 0], ["Item Two", 8]); await cut(); await select(["Item Three", 10]); await paste(); }, "-\n- Item Three\n- Item One\n- Item Two|here|");
    await trying("copy numbers from the middle", "1. a1\n2. b2\n3. c3\n\nEnd", async () => { await select(["b2", 0], ["c3", 2]); await copy(); await select(["End", 3]); await paste(); }, "1. a1\n2. b2\n3. c3\n\nEnd\n\n2. b2\n3. c3|here|");
    await trying("tasks into an empty item", "- [x] Done one\n- [ ] Open two\n\nEnd", async () => { await select(["Done", 0], ["two", 3]); await copy(); await select(["End", 3]); await press("Enter", "Enter", 13); await paste(); }, "- [x] Done one\n- [ ] Open two\n\nEnd\n\n- [x] Done one\n- [ ] Open two|here|");
    await trying("a heading into the middle of a list", "## Head\n\n" + THREE, async () => { await select(["Head", 0], ["Head", 4]); await run(""); await copy(); await select(["Two", 3]); await paste(); }, "## Head\n\n- Item One\n- Item TwoHead|here|\n- Item Three");
    await trying("two paragraphs into an item", "Aa\n\nBb\n\n" + THREE, async () => { await select(["Aa", 0], ["Bb", 2]); await copy(); await select(["Two", 1]); await paste(); }, "Aa\n\nBb\n\n- Item One\n- Item TAa\n- Bb|here|wo\n- Item Three");
    await trying("spaces at the ends stay", "one two three\n\nEnd", async () => { await select(["one two", 3], ["two three", 4]); await copy(); await select(["End", 3]); await paste(); }, "one two three\n\nEnd two |here|");
    // A linked picture is all that an item has.
    for (const [way, key] of [["Backspace", 8], ["Delete", 46]]) {
      await trying(way + " over an item with a linked picture", "- Item One\n- [![Pic](/favicon.svg)](https://example.com/) text\n- Item Three", async () => { await run(FRAME + "const e = root.querySelectorAll('li')[1]; d.getSelection().setBaseAndExtent(e, 0, e, e.childNodes.length)"); await press(way, way, key); }, "- Item One\n- |here|\n- Item Three");
      await trying(way + " over an item that is a linked picture", "- Item One\n- [![Pic](/favicon.svg)](https://example.com/)\n- Item Three", async () => { await run(FRAME + "const e = root.querySelectorAll('li')[1]; d.getSelection().setBaseAndExtent(e, 0, e, e.childNodes.length)"); await press(way, way, key); }, "- Item One\n- |here|\n- Item Three");
      await trying(way + " over a paragraph with a linked picture", "Above\n\n[![Pic](/favicon.svg)](https://example.com/) text\n\nBelow", async () => { await run(FRAME + "const e = root.querySelectorAll('p')[1]; d.getSelection().setBaseAndExtent(e, 0, e, e.childNodes.length)"); await press(way, way, key); }, "Above\n\n|here|\n\nBelow");
    }
    await trying("two items that leave a list and go", "- a1\n- b2\n- c3\n- d4", async () => {
      for (const words of ["b2", "c3"]) { await select([words, 0]); await press("Tab", "Tab", 9, 8); }
      for (const words of ["b2", "c3"]) { await select([words, 0], [words, 2]); await press("Backspace", "Backspace", 8); await press("Backspace", "Backspace", 8); }
    }, "- a1|here|\n- d4");
  }
  if (part("marks")) {
    await trying("Enter at the start of a bold paragraph", "**bold words**", async () => { await select(["bold", 0]); await press("Enter", "Enter", 13); }, "**|here|bold words**");
    await trying("Enter over a bold word in a heading", "## One **two** three", async () => { await select(["two", 0], ["two", 3]); await press("Enter", "Enter", 13); }, "## One\n\n|here| three");
    await trying("Enter over all of a bold heading", "## **two**\n\nEnd", async () => { await select(["two", 0], ["two", 3]); await press("Enter", "Enter", 13); }, "|here|\n\nEnd");
    await trying("bold into bold", "**aaa bbb**\n\n**Pst**", async () => { await select(["Pst", 0], ["Pst", 3]); await copy(); await select(["bbb", 0]); await paste(); }, "**aaa Pst|here|bbb**\n\n**Pst**");
    await trying("a link into a link", "[aaa bbb](https://a.com/)\n\n[Pst](https://b.com/)", async () => { await select(["Pst", 0], ["Pst", 3]); await copy(); await select(["bbb", 0]); await paste(); }, "[aaa Pstbbb](https://a.com/)\n\n[Pst](https://b.com/)");
  }

  // ---- From other programs --------------------------------------------------------
  if (part("others")) {
    const docs = (inner) => '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1">' + inner + "</b>";
    const gspan = (words, style = "font-weight:400") => `<span style="font-size:11pt;font-family:Arial,sans-serif;color:#000000;background-color:transparent;${style};font-style:normal;text-decoration:none;white-space:pre-wrap;">${words}</span>`;
    const gp = (inner) => `<p dir="ltr" style="line-height:1.38;margin-top:0pt;margin-bottom:0pt;">${inner}</p>`;
    const gli = (level, words) => `<li dir="ltr" style="list-style-type:disc;font-size:11pt;" aria-level="${level}"><p dir="ltr" style="line-height:1.38;" role="presentation">${gspan(words)}</p></li>`;
    const word = (inner) => `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta name=Generator content="Microsoft Word 15"><style><!-- p.MsoNormal {margin:0in;} @list l0:level1 {mso-level-number-format:bullet;} --></style></head><body lang=EN-US><!--StartFragment-->${inner}<!--EndFragment--></body></html>`;
    const wli = (level, mark, words, end = "") => `<p class=MsoListParagraphCxSpMiddle${end} style='margin-left:${level * 0.5}in;mso-add-space:auto;text-indent:-.25in;mso-list:l0 level${level} lfo1'><![if !supportLists]><span style='font-family:Symbol;mso-fareast-font-family:Symbol'><span style='mso-list:Ignore'>${mark}<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;&nbsp; </span></span></span><![endif]>${words}<o:p></o:p></p>`;
    const colored = (lines) => '<meta charset="utf-8"><div style="color: #cccccc;background-color: #1f1f1f;font-family: Menlo, Monaco, monospace;font-weight: normal;font-size: 12px;line-height: 18px;white-space: pre;">' + lines.map((l) => `<div><span style="color: #c586c0;">${l.replace(/</g, "&lt;")}</span></div>`).join("") + "</div>";
    const cases = [
      ["Google Docs, text", { "text/html": docs('<h2 dir="ltr" style="line-height:1.38;"><span style="font-size:16pt;font-weight:400;">Title</span></h2>' + gp(gspan("Plain ") + gspan("bold", "font-weight:700") + gspan(" and ") + '<a href="https://example.com/" style="text-decoration:none;"><span style="color:#1155cc;text-decoration:underline;">a link</span></a>')), "text/plain": "Title\nPlain bold and a link" }, "## Title\n\nPlain **bold** and [a link](https://example.com/)"],
      ["Google Docs, nested list", { "text/html": docs('<ul style="margin-top:0;margin-bottom:0;padding-inline-start:48px;">' + gli(1, "One") + "<ul>" + gli(2, "Inner") + "</ul>" + gli(1, "Two") + "</ul>"), "text/plain": "One\nInner\nTwo" }, "- One\n  - Inner\n- Two"],
      ["Google Docs, table", { "text/html": docs('<div dir="ltr" align="left"><table style="border:none;border-collapse:collapse;"><colgroup><col /><col /></colgroup><tbody><tr style="height:0pt"><td style="border-left:solid #000 1pt;">' + gp(gspan("A")) + "</td><td>" + gp(gspan("B")) + "</td></tr><tr><td>" + gp(gspan("1")) + "</td><td>" + gp(gspan("2")) + "</td></tr></tbody></table></div>"), "text/plain": "A\tB\n1\t2" }, "| A | B |\n| --- | --- |\n| 1 | 2 |"],
      ["Word, text", { "text/html": word("<h1>Title<o:p></o:p></h1><p class=MsoNormal>Plain <b>bold</b> and <i>slanted</i>.<o:p></o:p></p>"), "text/plain": "Title\nPlain bold and slanted." }, "# Title\n\nPlain **bold** and *slanted*."],
      ["Word, lists", { "text/html": word("<p class=MsoNormal>Before<o:p></o:p></p>" + wli(1, "·", "One") + wli(2, "o", "Inner") + wli(1, "·", "Two") + "<p class=MsoNormal>After<o:p></o:p></p>" + wli(1, "3.", "Three") + wli(1, "4.", "Four")), "text/plain": "x" }, "Before\n\n- One\n  - Inner\n- Two\n\nAfter\n\n3. Three\n4. Four"],
      ["a web page", { "text/html": '<meta charset="utf-8"><h3 style="color: rgb(0, 0, 0); font-family: serif;">Head</h3><p style="font-size: medium;">Text with <code>code</code> and <strong>bold</strong>.</p><ol><li><p>One</p></li><li><p>Two</p><ul><li>Inner</li></ul></li></ol><blockquote><p>Said</p></blockquote><pre><code class="language-js">let a = 1;\n</code></pre>', "text/plain": "x" }, "### Head\n\nText with `code` and **bold**.\n\n1. One\n2. Two\n   - Inner\n\n> Said\n\n```js\nlet a = 1;\n```"],
      ["a script in a web page", { "text/html": '<p>Safe</p><script>alert(1)</script><img src="https://example.com/x.png" onerror="window.bad = 1">', "text/plain": "Safe" }, "Safe\n\n![](https://example.com/x.png)"],
      ["VS Code, lines", { "text/html": colored(["if (a < b) {", "  c();", "}"]), "text/plain": "if (a < b) {\n  c();\n}", "vscode-editor-data": '{"version":1,"isFromEmptySelection":false,"multicursorText":null,"mode":"javascript","editAction":null}' }, "```js\nif (a < b) {\n  c();\n}\n```"],
      ["VS Code, a word", { "text/html": colored(["*name*"]), "text/plain": "*name*", "vscode-editor-data": '{"version":1,"mode":"javascript"}' }, "\\*name\\*"],
      ["VS Code, Markdown", { "text/html": colored(["## Head", "", "- One", "- **Two**"]), "text/plain": "## Head\n\n- One\n- **Two**", "vscode-editor-data": '{"version":1,"mode":"markdown"}' }, "## Head\n\n- One\n- **Two**"],
      ["Safari, hard spaces", { "text/html": '<span style="caret-color: rgb(0, 0, 0);">one<span class="Apple-converted-space">&nbsp;</span></span><b>two</b><span class="Apple-converted-space">&nbsp;</span>three', "text/plain": "one two three" }, "one **two** three"],
      ["plain lines", { "text/plain": "One line\nTwo line" }, "One line\n\nTwo line"],
      ["plain Markdown", { "text/plain": "# Head\r\n\r\n1. One\r\n2. Two" }, "# Head\n\n1. One\n2. Two"],
    ];
    for (const [what, types, wanted] of cases) {
      await trying(what, "Start here\n\nEnd", async () => { await other(types); await select(["Start", 0], ["here", 4]); await paste(); }, wanted + "\n\nEnd");
      await trying(what + ", in a list", THREE, async () => { await other(types); await select(["Two", 3]); await paste(); const seen = await text(); return seen; }, (seen) => { same("litter of " + what, litter(seen), null); same("letters of " + what + "\n" + seen, letters(seen), letters(THREE + wanted)); });
    }
  }

  // Last, as the page has another title after it.
  if (part("titles")) {
    const title = (does) => run(FRAME + "const e = d.querySelector('[data-rp-field=title]'); " + does);
    await trying("two paragraphs into the title", "**bold**\n\ntwo", async () => {
      await select(["bold", 0], ["two", 3]);
      await copy();
      await title("e.focus(); d.getSelection().selectAllChildren(e);");
      await paste();
      same("the title", await title("return e.textContent"), "bold two");
    }, "**bold**\n\ntwo");
  }
} catch (error) { failures.push(error.stack); }
await end(count + " pastes, pasting ok");
