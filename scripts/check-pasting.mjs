// Copy, cut, and paste in the visual editor, in headless Chrome with real keys and the real clipboard: between all
// kinds of blocks, from the page, from another page, and from what other programs put on the clipboard.
// Usage: node scripts/check-pasting.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const window = {};
const { redpen, work, failures, send, on, run, size, press, open, reach, until, settled, end } = await editorCheck("pasting", 15);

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
// Firefox passes on no types of other programs, so the language is not known there, and it makes a typed hard space a normal one.
const FIREFOX = process.env.ENGINE === "firefox";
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
/** Without a wait between the keys, like someone who types fast. */
const type = (words) => Promise.all([...words].map((c) => send("Input.dispatchKeyEvent", { type: "keyDown", key: c, text: c, code: c === " " ? "Space" : "Key" + c.toUpperCase() })));
/** Copy with the types that another program would write. */
const other = async (types) => {
  await run(`const box = document.createElement("textarea"); box.id = "other"; box.value = "x"; document.body.append(box); box.focus(); box.select();
    box.addEventListener("copy", (event) => { event.preventDefault(); event.stopPropagation(); for (const [type, data] of Object.entries(${JSON.stringify(types)})) event.clipboardData.setData(type, data); });`);
  await copy();
  await run('document.querySelector("#other").remove()');
};
/** The letters of a text, whatever they are in now. */
const letters = (markdown) => (markdown.replace(/\{\{<.*?>\}\}|`{3,}(js)?/g, "").replace(/\[x\]/g, "").match(/[a-zäöü]/gi) ?? []).sort().join("");
const litter = (markdown) => /\\<|<\/?(li|ul|ol|p|span|div|table|td|tr|br)\b|&nbsp;|\*{3,}|\*\* \*\*|^#+ *$/m.exec(markdown)?.[0] ?? null;
let count = 0;
const same = (what, seen, wanted) => { count++; if (seen !== wanted) failures.push(`--- ${what}\n${seen}\n--- wanted\n${wanted}\n`); };

// Places in the middle of a text, in the order of the page.
const NESTED = "- A1 textual\n  - B1 one\n  - B2 more\n    - C1 cat\n    - C2 dog\n  - B3 fox\n  - B4 owl\n- A2 ant\n\nMid\n\n1. Install it\n\n   Run the command below.\n\n   - on Mac\n   - on Linux\n\n2. Done\n\nEnd";
const MORE = "- [linked](https://b.com/)\n- **boldly**\n- Mixed [tail](https://c.com/)\n\nWords\n\n1. Loose uno\n\n   Second dos\n\n2. Loose tres\n\n{{< bare >}}\n\n```js\ncode quatro\n  deeper cinco\n```\n\nAfter seis words\n\nEnd";
const spots = [["alpha", 2], ["beta", 2], ["gamma", 2], ["delta", 2], ["epsilon", 2], ["zeta", 2], ["eta three", 2], ["theta", 2], ["iota", 2], ["kappa", 2], ["lambda", 2], ["Quote mu", 7], ["Quote nu", 7], ["Left xi", 2], ["Right pi", 2], ["Last sigma", 7], ["tau", 2], ["upsilon", 2], ["Inner phi", 7], ["omega", 2]];
const inTable = (i) => i >= 13 && i <= 15, inNote = (i) => i === 17 || i === 18;

try {
  await size(1440, 900);
  const site = path.join(work, "site"), sheet = path.join(site, "content/pages/sheet.md");
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  fs.writeFileSync(sheet, PAGE);
  fs.mkdirSync(path.join(site, "templates/components"), { recursive: true });
  fs.writeFileSync(path.join(site, "templates/components/bare.html"), "<ul><li>Bare item</li></ul>");
  fs.writeFileSync(path.join(site, "templates/components/dot.html"), '<span class="dot"></span>');
  fs.writeFileSync(path.join(site, "templates/components/said.html"), "<blockquote><p>Bare words</p></blockquote>");
  fs.writeFileSync(path.join(site, "templates/components/top.html"), "<h2>Bare head</h2>");
  await reach(["text: () => regionMarkdown(root, region.first, region.tail).trim()", "reset: () => { while (past.length > 1) undo(); }", "idle: () => !app.dirty", "back: () => undo()", "code: () => turnInto(blockAt(caretRange().startContainer), 'code')", "forth: () => redo()", "outline: () => { const out = [], lines = new Map(), w = page.createTreeWalker(root, 4); while (w.nextNode()) { const at = w.currentNode.parentElement; if (at.closest('[data-rp-md], [data-rp-chrome]')) continue; const line = at.closest('p, li, h1, h2, h3, h4, h5, h6, td, th, pre') ?? at; lines.set(line, (lines.get(line) ?? '') + w.currentNode.data); } for (const [line, text] of lines) { let depth = 0; for (let li = line.closest('li'); li && root.contains(li); li = li.parentElement.closest('li')) depth++; for (const word of text.match(/[a-z\\d]+/gi) ?? []) out.push([word, depth]); } return out; }"]);
  await open(site, "content/pages/sheet.md");
  await settled("content/pages/sheet.md");
  // Save sooner than for a person, so that the check does not wait for that after each case.
  await run('const later = window.setTimeout; window.setTimeout = (does, wait, ...rest) => later(does, wait === 800 ? 100 : wait, ...rest);');
  await run('window.rendering = 0; const was = window.fetch; window.fetch = (...all) => { if (!String(all[0]?.url ?? all[0]).includes("render")) return was(...all); window.rendering++; return new Promise((go) => setTimeout(go, window.slow ?? 0)).then(() => window.failing ? Promise.reject(new TypeError("offline")) : was(...all)).finally(() => setTimeout(() => window.rendering--, 5)); };');
  same("the page as it is", await text(), BODY);
  const only = process.env.ONLY ?? "";
  let shown = PAGE;
  /** Another text for the page, as if another program had saved it. */
  const show = async (body, head = "title: Sheet") => {
    // What was undone last has to be saved first.
    for (let i = 0; i < 500 && !(await run("return inside.idle()") && fs.readFileSync(sheet, "utf8") === shown); i++) await sleep(20);
    await sleep(40);
    shown = `---\n${head}\n---\n\n${body}\n`;
    fs.writeFileSync(sheet, shown);
    for (let i = 0; i < 250 && await text().catch(() => null) !== body; i++) await sleep(20);
    if (await text() !== body) throw new Error("not open: " + body.slice(0, 40) + "\n" + await run('return document.querySelector("#notice").textContent + "\\n" + inside.text()'));
    await sleep(150);
  };
  const part = (name) => !only || only.split(",").includes(name);

  // ---- Every selection, over itself and back again ---------------------------
  /** `whole` tells whether a cut from one place to another can be put back as it was. */
  const pairs = async (spots, body, whole) => {
    const outline = () => run("return inside.outline()"), all = await outline();
    /** Words that are there once and that a selection leaves alone keep their order, and their depth in lists. */
    const untouched = async (what, i, j, depths) => {
      const place = ([words, by]) => { const at = body.indexOf(words) + by; return at; };
      const outside = body.slice(0, place(spots[i])).replace(/[a-z\d]+$/i, "") + " " + body.slice(place(spots[j])).replace(/^[a-z\d]+/i, "");
      const kept = all.filter(([word]) => all.filter(([other]) => other === word).length === 1 && new RegExp(`\\b${word}\\b`).test(outside)).map(([word]) => word);
      const list = (words) => words.filter(([word]) => kept.includes(word)).map(([word, depth]) => depths ? word + depth : word).join(" ");
      same("order after " + what, list(await outline()), list(all));
    };
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) for (const [way, take] of [["copy", copy], ["cut", cut], ["Backspace", null], ["typing", null]]) {
      const what = `${way} and paste from ${spots[i][0]} to ${spots[j][0]}`;
      await select(spots[i], spots[j]);
      if (!take) {
        if (way === "Backspace") await press("Backspace", "Backspace", 8);
        await type("Zy");
        await untouched(what.replace("and paste ", ""), i, j, false);
        if ((await text()).split("Zy").length !== 2) failures.push("--- typing goes nowhere after " + what.replace("and paste ", "") + "\n" + await text());
        await reset();
        continue;
      }
      await take(); await paste();
      const seen = await text();
      if (whole(i, j)) same(what, seen, body);
      else { same("letters after " + what, letters(seen), letters(body)); same("litter after " + what, litter(seen), null); }
      if (whole(i, j)) await untouched(what, i, j, true); else await untouched(what, i, j, false);
      await type("Zy");
      const typed = await text();
      if (typed.split("Zy").length !== 2) failures.push("--- typing goes nowhere after " + what + "\n" + typed);
      if (litter(typed)) failures.push("--- litter after typing after " + what + "\n" + typed);
      await reset();
    }
  };
  // Cells and components keep their shape when a part of them is deleted, so what is pasted cannot be put back as it was.
  if (part("pairs")) await pairs(spots, BODY, (i, j) => !inTable(i) && !inTable(j));
  if (part("nested")) {
    await show(NESTED);
    await pairs([["A1", 2], ["textual", 4], ["B1 one", 4], ["more", 0], ["more", 2], ["cat", 1], ["dog", 3], ["fox", 1], ["owl", 2], ["ant", 1], ["Mid", 1], ["Install", 3], ["Run", 1], ["below.", 6], ["Mac", 1], ["Linux", 2], ["Done", 2], ["End", 3]], NESTED, () => true);
    await show(BODY);
  }
  if (part("more")) {
    await show(MORE);
    await pairs([["linked", 0], ["linked", 6], ["boldly", 0], ["boldly", 6], ["Mixed", 2], ["tail", 4], ["uno", 1], ["Second", 7], ["dos", 3], ["tres", 2], ["quatro", 2], ["cinco", 2], ["seis", 2], ["End", 3]], MORE, (i, j) => (i < 10 || i > 11) && (j < 10 || j > 11));
    await show(BODY);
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
      await type("Zy");
      const typed = await text();
      if (typed.split("Zy").length !== 2) failures.push("--- typing goes nowhere after " + what + "\n" + typed);
      await reset();
    }
  }
  same("the page after all of that", await text(), BODY);
  for (let i = 0; i < 100 && fs.readFileSync(sheet, "utf8") !== PAGE; i++) await sleep(50);
  await sleep(1000);

  // ---- One thing at a time ------------------------------------------------------
  /** Do something on a page of its own, and compare what is saved. In the wanted text, | is where typing goes on. */
  const trying = async (what, page, does, wanted, head = "title: Sheet") => {
    const whole = `---\n${head}\n---\n\n${page}\n`;
    fs.writeFileSync(sheet, whole);
    for (let i = 0; i < 250 && await text().catch(() => null) !== page; i++) await sleep(20);
    if (await text() !== page) { failures.push("--- not open: " + what); return; }
    await sleep(60);
    try {
      const did = await does();
      if (typeof wanted === "function") { wanted(await text()); wanted = await text(); }
      if (wanted.includes("|here|")) await type("Zy");
      const goal = wanted.replace("|here|", "Zy");
      same(what, await text(), goal);
      let saved;
      for (let i = 0; i < 150; i++) { saved = fs.readFileSync(sheet, "utf8"); if (saved.trim().endsWith(goal)) break; await sleep(20); }
      if (!saved.trim().endsWith(goal)) failures.push("--- not saved: " + what + "\n" + saved);
      if (!page.includes("&nbsp;")) same("hard spaces after " + what, (await text()).match(/.{0,20}&nbsp;.{0,20}/)?.[0] ?? null, null);
      if (!goal.includes("Zy") && did !== "title") {
        await type("Zy");
        same("typing after " + what, (await text()).split("Zy").length, 2);
      }
      await reset();
      same("undo of " + what, await text(), page);
    } catch (error) { failures.push(what + ": " + error.message); await reset(); }
    // The next page is written when this one is saved.
    for (let i = 0; i < 150 && fs.readFileSync(sheet, "utf8") !== whole; i++) await sleep(20);
    await sleep(40);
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

  // ---- What the first version of this lost ------------------------------------------
  const LINKS = "- [linked](https://b.com/)\n- **boldly**\n- Three";
  const copyWords = async (from, to = from) => { await select(from, to); await copy(); };
  if (part("lost")) {
    const over = async (words, offsets = [0, words.length]) => select([words, offsets[0]], [words, offsets[1]]);
    await trying("words over an item that is a link", LINKS + "\n\nPst", async () => { await copyWords(["Pst", 0], ["Pst", 3]); await over("linked"); await paste(); }, "- [Pst](https://b.com/)|here|\n- **boldly**\n- Three\n\nPst");
    await trying("words over an item that is bold", LINKS + "\n\nPst", async () => { await copyWords(["Pst", 0], ["Pst", 3]); await over("boldly"); await paste(); }, "- [linked](https://b.com/)\n- **Pst|here|**\n- Three\n\nPst");
    await trying("bold over an item that is a link", LINKS, async () => { await copyWords(["boldly", 0], ["boldly", 6]); await over("linked"); await paste(); }, "- **boldly|here|**\n- **boldly**\n- Three");
    await trying("cut an item that is a link, and type", LINKS, async () => { await over("linked"); await cut(); }, "- |here|\n- **boldly**\n- Three");
    await trying("Backspace over an item that is a link, and type", LINKS, async () => { await over("linked"); await press("Backspace", "Backspace", 8); }, "- |here|\n- **boldly**\n- Three");
    await trying("words over a heading", "## Gamma\n\nPst", async () => { await copyWords(["Pst", 0], ["Pst", 3]); await over("Gamma"); await paste(); }, "## Pst|here|\n\nPst");
    await trying("words over inline code", "one `two` three\n\nPst", async () => { await copyWords(["Pst", 0], ["Pst", 3]); await over("two"); await paste(); }, "one `Pst|here|` three\n\nPst");
    await trying("words over a word", "alpha beta gamma\n\nPst", async () => { await copyWords(["Pst", 0], ["Pst", 3]); await over("beta"); await paste(); }, "alpha Pst|here| gamma\n\nPst");
    await trying("words over a word with its spaces", "alpha beta gamma\n\none Pst two", async () => { await copyWords(["Pst", -1], ["Pst", 4]); await over("beta"); await paste(); }, "alpha Pst|here| gamma\n\none Pst two");
    await trying("cut a word, and go on elsewhere", "alpha beta gamma\n\nEnd", async () => { await over("beta"); await cut(); await select(["End", 3]); await paste(); }, "alpha gamma\n\nEndbeta|here|");
    await trying("a hard space of the author", "10&nbsp;kg more\n\nPst", async () => { await copyWords(["Pst", 0], ["Pst", 3]); await over("kg", [0, 2]); await paste(); }, "10&nbsp;Pst|here| more\n\nPst");
    await trying("a picture into inline code", "one `twothree` four\n\n![Pic](/favicon.svg) end", async () => { await run(FRAME + "const e = root.querySelectorAll('p')[1]; e.closest('[contenteditable]').focus(); d.getSelection().setBaseAndExtent(e, 0, e, 1)"); await copy(); await select(["twothree", 3]); await paste(); }, "one `two`![Pic](/favicon.svg)|here|`three` four\n\n![Pic](/favicon.svg) end");
    await trying("from the second paragraph of an item", "- One one\n\n  Second para\n\n- Two two\n\nWords\n\n1. Fx fy", async () => { await copyWords(["para", 1], ["Two two", 2]); await select(["Fx fy", 4]); await paste(); }, "- One one\n\n  Second para\n\n- Two two\n\nWords\n\n1. Fx fara\n2. Tw|here|y");
    const CODE = "Before words\n\n```js\nfirst\n  second\nthird\n```\n\nAfter";
    const LEFT = "Befo|here|\n\n```js\ncond\nthird\n```\n\nAfter";
    const into = () => select(["Before", 4], ["second", 2]);
    for (const [way, key] of [["Backspace", 8], ["Delete", 46], ["Enter", 13]]) await trying(way + " over a part of code", CODE, async () => { await into(); await press(way, way, key); }, LEFT);
    await trying("cut a part of code with what is above", CODE, async () => { await into(); await cut(); }, LEFT);
    await trying("typing over a part of code", CODE, into, LEFT);
    await trying("paste over a part of code", CODE, async () => { await copyWords(["After", 0], ["After", 5]); await into(); await paste(); }, LEFT.replace("|here|", "After|here|"));
    for (const [name, words] of [["bare", "a list"], ["said", "a quote"], ["top", "a heading"]]) {
      const tag = "{{< " + name + " >}}";
      const grab = async () => { await run(FRAME + "root.querySelector('[data-rp-name=" + name + "]').click()"); await copy(); };
      await trying("a component that is " + words + ", into a list", THREE + "\n\n" + tag + "\n\nEnd", async () => { await grab(); await select(["Two", 3]); await paste(); }, "- Item One\n- Item Two\n\n" + tag + "\n\n|here|\n\n- Item Three\n\n" + tag + "\n\nEnd");
      await trying("a component that is " + words + ", at the end", tag + "\n\nEnd", async () => { await grab(); await select(["End", 3]); await paste(); }, tag + "\n\nEnd\n\n" + tag + "\n\n|here|");
    }
    await trying("raw HTML into a list", THREE + "\n\nAbove\n\n<ul><li>Raw</li></ul>\n\nBelow", async () => { await copyWords(["Above", 0], ["Below", 5]); await select(["Two", 3]); await paste(); }, "- Item One\n- Item TwoAbove\n\n<ul><li>Raw</li></ul>\n\nBelow|here|\n\n- Item Three\n\nAbove\n\n<ul><li>Raw</li></ul>\n\nBelow", "title: Sheet\nraw_html: true");
    const STEPS = "1. Install it\n\n   Run the command below.\n\n   - on Mac\n   - on Linux\n\n2. Done";
    await trying("two paragraphs above a list in an item", "Aa\n\nBb\n\n" + STEPS, async () => { await copyWords(["Aa", 0], ["Bb", 2]); await select(["below.", 6]); await paste(); }, "Aa\n\nBb\n\n" + STEPS.replace("below.", "below.Aa\n\n   Bb|here|"));
    await trying("two plain lines above a list in an item", STEPS, async () => { await other({ "text/plain": "Aa\nBb" }); await select(["below.", 6]); await paste(); }, STEPS.replace("below.", "below.Aa\n\n   Bb|here|"));
    for (const [where, by, wanted] of [["before", 0, "- Alpha\n- |here|{{< dot >}}Bravo"], ["after", 1, "- Alpha\n- {{< dot >}}\n- |here|Bravo"]]) await trying("Enter and typing " + where + " a component in an item", "- Alpha\n- {{< dot >}}Bravo", async () => { await run(FRAME + "const e = root.querySelectorAll('li')[1]; root.focus(); d.getSelection().collapse(e, " + by + ")"); await press("Enter", "Enter", 13); }, by ? wanted : "- Alpha\n-\n- |here|{{< dot >}}Bravo");
    const BREAKS = "One a\\\ntwo b\n\nThree c";
    await trying("over a line break and the next paragraph", BREAKS, async () => { await copyWords(["two", 0], ["Three", 2]); await paste(); }, BREAKS.replace("Three", "Th|here|ree"));
    const RULES = "+ p\n\n- a\n- - - x\n- b\n\n+ r";
    await trying("empty items between other lists", RULES, async () => { await select(["x", 0], ["x", 1]); await press("Backspace", "Backspace", 8); await sleep(900); return "title"; }, (now) => { if (/^\s*- - -\s*$/m.test(now) || !now.startsWith("+ p\n\n- a\n") || !now.endsWith("\n- b\n\n+ r")) failures.push("--- empty items between other lists\n" + now); });
    const DEEP = "- A1 text\n  - B1\n  - B2 more\n    - C1\n    - C2\n  - B3\n  - B4";
    await trying("Backspace from an item into one inside", DEEP, async () => { await select(["text", 0], ["more", 0]); await press("Backspace", "Backspace", 8); }, "- A1 |here|more\n  - C1\n  - C2\n  - B3\n  - B4");

    // Cut and put back, from a paragraph into a component, or from one component into the next.
    const BOX = 'Para tail\n\n{{< callout type="note" title="Note" >}}\nInner cc\n\n- Item dd\n  - Nested ee\n    - Deep ff\n- Item gg\n{{< /callout >}}\n\nEnd';
    for (const [what, to, wanted] of [["before a word in it", ["cc", 0], ["cc", "|here|cc"]], ["to an item with a list below", ["ee", 2], ["ee", "ee|here|"]], ["to a first item with a list below", ["dd", 2], ["dd", "dd|here|"]]]) {
      for (const from of [["Para", 0], ["tail", 2]]) await trying("cut from " + from[0] + " " + what + ", and put back", BOX, async () => { await select(from, to); await cut(); await paste(); if (!await run(FRAME + "return root.querySelector('.callout-title')?.previousElementSibling === null;")) failures.push("--- the title of a callout is not above its text\n"); }, BOX.replace(...wanted));
    }

    // What other programs get.
    const elsewhere = async (get = "value") => {
      await run('const box = document.createElement("textarea"); box.id = "other"; document.body.append(box); box.focus();');
      await chord("v", "paste"); await sleep(60);
      const got = await run('const box = document.querySelector("#other"); const { value } = box; box.remove(); return value;');
      return got;
    };
    const got = async (what, page, from, to, wanted) => trying(what, page, async () => { await copyWords(from, to); same(what + ", elsewhere", await elsewhere(), wanted); return "title"; }, page);
    await got("words of inline code", "Run `npm install` now", ["npm", 0], ["install", 7], "npm install");
    await got("words with code between them", "Run `npm install` **now** [here](/x/)", ["Run", 0], ["here", 4], "Run npm install now here");
    await got("two paragraphs", "Run `npm`\n\n**now**", ["Run", 0], ["now", 3], "Run `npm`\n\n**now**");

    // The same words from another program have a form of their own.
    await trying("the same words, copied elsewhere", "Pst here\n\nEnd", async () => {
      await copyWords(["Pst", 0], ["Pst", 3]);
      await other({ "text/plain": "Pst", "text/html": '<a href="https://c.com/">Pst</a>' });
      await select(["End", 3]); await paste();
    }, "Pst here\n\nEnd[Pst](https://c.com/)|here|");

    // With Shift, only the words. Chrome on a Mac needs the command, and elsewhere it would paste a second time.
    const words = async () => { for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: "V", code: "KeyV", windowsVirtualKeyCode: 86, modifiers: MOD | 8, commands: type === "keyDown" && MOD === 4 ? ["pasteAndMatchStyle"] : [] }); await sleep(60); };
    await trying("only the words of bold and a link", "**bold** and [linked](/x/)\n\nEnd", async () => { await copyWords(["bold", 0], ["linked", 6]); await select(["End", 3]); await words(); }, "**bold** and [linked](/x/)\n\nEndbold and linked|here|");
    await trying("only the words of two blocks", "## Head\n\n- **bold**\n\nEnd", async () => { await copyWords(["Head", 0], ["bold", 4]); await select(["End", 3]); await words(); }, "## Head\n\n- **bold**\n\nEndHead\n\nbold|here|");
    await trying("only the words of another program", "End", async () => { await other({ "text/plain": "# Not a head", "text/html": "<h1>Not a head</h1>" }); await select(["End", 3]); await words(); }, "End# Not a head|here|");

    // A paste that fails can be tried again.
    await trying("a paste that fails", "Start here", async () => {
      await copyWords(["Start", 0], ["Start", 5]);
      await select(["here", 0], ["here", 4]);
      await run("window.failing = true;");
      await paste();
      same("the page after a paste that failed", await text(), "Start here");
      await run("window.failing = false;");
      const again = "[...document.querySelectorAll('button')].find((b) => b.checkVisibility() && b.textContent.trim() === 'Try again')";
      await until("a button to try again", "return Boolean(" + again + ")");
      await run(again + ".click()"); await sleep(150);
    }, "Start Start|here|");
    // Typing straight over a selection that begins with formatted text.
    for (const [mark, page] of Object.entries({ code: "Aa `code` bb", bold: "Aa **code** bb", link: "Aa [code](/x/) bb", "code in bold": "Aa **`code` dd** bb" })) {
      const full = page + "\n\n- next one\n- two", begin = "Aa ";
      for (const [where, from] of [["at", ["code", 0]], ["before", ["Aa ", 3]]]) for (const [what, to, wanted] of [["into a list", ["next", 2], "help|here|xt one\n\n- two"], ["in the paragraph", ["bb", 1], "help|here|b\n\n- next one\n- two"], ["right after it", [" bb", 0], null]]) {
        // Chrome goes on in bold.
        const kept = mark === "bold" ? "**" : "";
        if (!wanted && mark !== "code") continue;
        await trying("fast typing from " + where + " the start of " + mark + " to a place " + what, full, async () => { await select(from, to); await type("help"); }, begin + (wanted ? wanted.replace("help|here|", kept + "help|here|" + kept) : '`help|here|` bb\n\n- next one\n- two'));
      }
    }
    // The end of the selection is right after the code, in the text that stays.
    for (const [key, code] of [["Backspace", 8], ["Delete", 46], ["cutting", 0]]) {
      await trying(key + " over code to a place right after it", "Aa `code` bb", async () => { await select(["code", 0], [" bb", 0]); if (code) await press(key, key, code); else await cut(); }, code ? "Aa `|here|` bb" : "Aa |here| bb");
    }
    // Text that nobody touched stays, also when it is only a hard space.
    const HARD = "Top\n\n&nbsp;\n\nMid\n\n> &nbsp;\n\n- &nbsp;\n- a\n\n| &nbsp; | b |\n| --- | --- |\n\nTail";
    await trying("typing below paragraphs of a hard space", HARD, async () => { await select(["Tail", 4]); }, HARD + "|here|");
    const RUN = "a&nbsp;km b&nbsp;&nbsp;&nbsp;c\n\n&nbsp;start and end&nbsp;";
    await trying("typing beside several hard spaces", RUN, async () => { await select(["km", 2]); }, RUN.replace("km", "km|here|"));
    await trying("typing between hard spaces at the ends", RUN, async () => { await select(["start", 5]); }, RUN.replace("start", "start|here|"));
    await trying("cut from a hard space, and paste", RUN, async () => { await run(FRAME + "const n = at('km', 0)[0]; d.getSelection().setBaseAndExtent(n, 1, n, n.data.indexOf('km') + 2);"); await cut(); await paste(); }, RUN.replace("km", "km|here|"));
    for (const [mark, page, wanted] of [["a link", "see [one two](/x/) end", "see [one two](/x/)|here| end"], ["bold", "see **one two** end", "see **one two|here|** end"], ["code", "see `one two` end", "see `one two|here|` end"]]) {
      await trying("cut the last word of " + mark + ", and paste", page, async () => { await select(["two", 0], ["two", 3]); await cut(); await paste(); }, wanted);
      await trying("cut the first word of " + mark + ", paste, Undo, and Redo", "Top\n\n" + page, async () => { await select(["one", 0], ["one", 3]); await cut(); await paste(); await run("inside.back(); inside.forth();"); }, "Top\n\n" + page.replace("one", "one|here|"));
    }
    await trying("a paragraph with hard spaces turned into code", "Alpha one\n\nEnd", async () => { await select(["Alpha", 0], ["Alpha", 5]); await press("Backspace", "Backspace", 8); await run("inside.code();"); return "title"; }, (text) => same("the spaces in the code", text, "```\n one\n```\n\nEnd"));
    for (const key of ["Backspace", "typing"]) await trying(key + " over plain words between bold ones", "**a** bcd **e**", async () => { await select([" bcd ", 0], [" bcd ", 5]); if (key === "Backspace") await press("Backspace", "Backspace", 8); }, "**a**|here|**e**");
    // The space after the first word of a line is not seen without that word, and has to come back with the next one.
    for (const [kind, begin] of [["a paragraph", ""], ["an item", "- "], ["a heading", "## "], ["a quote", "> "]]) for (const key of ["Backspace", "Delete", "typing", "cutting"]) {
      await trying(key + " over the first word of " + kind, begin + "Alpha one more", async () => {
        await select(["Alpha", 0], ["Alpha", 5]);
        if (key === "cutting") await cut(); else if (key !== "typing") await press(key, key, key === "Delete" ? 46 : 8);
      }, begin + "|here| one more");
    }
    // The server takes its time.
    await run("window.slow = 400;");
    await trying("typing while a paste is on its way", "Start here", async () => { await copyWords(["Start", 0], ["Start", 5]); await select(["here", 4]); await chord("v", "paste"); await type("Qq"); await sleep(700); }, "Start hereStartQq|here|");
    await trying("two pastes at once", "Start here", async () => { await copyWords(["Start", 0], ["Start", 5]); await select(["here", 4]); await chord("v", "paste"); await chord("v", "paste"); await sleep(1100); }, "Start hereStartStart|here|");
    await trying("a paste over words, and typing elsewhere", "Start here\n\nEnd", async () => { await copyWords(["Start", 0], ["Start", 5]); await select(["here", 0], ["here", 4]); await chord("v", "paste"); await select(["End", 3]); await type("Qq"); await sleep(700); }, "Start Start\n\nEndQq|here|");
    const undone = async () => { await run('document.querySelector("#undo").click()'); };
    await trying("Undo elsewhere while a paste is on its way", "Start here\n\nEnd", async () => { await copyWords(["Start", 0], ["Start", 5]); await select(["End", 3]); await type("q"); await select(["here", 4]); await chord("v", "paste"); await undone(); await sleep(700); }, "Start hereStart\n\nEnd");
    await trying("Undo of the place for a paste", "Start here\n\nEnd", async () => {
      await copyWords(["Start", 0], ["Start", 5]); await select(["End", 3]); await type("q"); await chord("v", "paste"); await undone(); await sleep(700);
      same("the message about its place", /its place is gone/.test(await run("return document.body.innerText")), true);
      return "title";
    }, "Start here\n\nEnd");
    await run("window.slow = 0;");
  }
  if (part("drag")) {
    const spot = (words, by) => run(FRAME + "const r = d.createRange(); r.setStart(...at(" + JSON.stringify(words) + ", " + by + ")); r.collapse(true); const b = r.getBoundingClientRect(), a = document.querySelector('#page').getBoundingClientRect(); return { x: a.x + b.x, y: a.y + b.y + b.height / 2 };");
    let data = null;
    on("Input.dragIntercepted", (event) => { data = event.data; });
    await send("Input.setInterceptDrags", { enabled: true });
    /** Drag the selection by some words in it, and drop it at a place. */
    const drag = async (words, to) => {
      const from = await spot(words, 1), there = await spot(...to), mouse = (type, at) => send("Input.dispatchMouseEvent", { type, ...at, button: "left", buttons: 1, clickCount: 1 });
      data = null;
      await mouse("mousePressed", from); await sleep(300);
      await mouse("mouseMoved", { x: from.x + 6, y: from.y }); await mouse("mouseMoved", { x: from.x + 12, y: from.y }); await sleep(100);
      if (data) for (const type of ["dragEnter", "dragOver", "drop"]) await send("Input.dispatchDragEvent", { type, ...there, data });
      else await mouse("mouseMoved", there);
      await mouse("mouseReleased", there); await sleep(150);
    };
    await trying("drag a word", "alpha beta gamma\n\nEnd here", async () => { await select(["beta", 0], ["beta", 4]); await drag("beta", ["End", 3]); }, "alpha gamma\n\nEndbeta|here| here");
    await trying("drag from a paragraph into a list", "alpha **beta** gamma\n\n" + THREE, async () => { await select(["beta", 0], ["beta", 4]); await drag("beta", ["Two", 1]); }, "alpha gamma\n\n- Item One\n- Item T**beta|here|**wo\n- Item Three");
    await send("Input.setInterceptDrags", { enabled: false });
    // A drag keeps types that the clipboard of Firefox does not, and a copy has to be known there after it.
    const titled = (title) => '**bold**\n\ntwo\n\n{{< callout type="note" title="' + title + '" >}}\nInner\n{{< /callout >}}';
    await trying("a copy after a drag, into the title of a component", titled("Note"), async () => {
      await copyWords(["bold", 0], ["two", 3]);
      await run(FRAME + "const e = d.querySelector('[data-rp-text]'); e.focus(); d.getSelection().selectAllChildren(e);");
      await paste();
    }, titled("bold two|here|"));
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
      ["VS Code, lines", { "text/html": colored(["if (a < b) {", "  c();", "}"]), "text/plain": "if (a < b) {\n  c();\n}", "vscode-editor-data": '{"version":1,"isFromEmptySelection":false,"multicursorText":null,"mode":"javascript","editAction":null}' }, (FIREFOX ? "```" : "```js") + "\nif (a < b) {\n  c();\n}\n```"],
      ["VS Code, a word", { "text/html": colored(["*name*"]), "text/plain": "*name*", "vscode-editor-data": '{"version":1,"mode":"javascript"}' }, "\\*name\\*"],
      ["VS Code, Markdown", { "text/html": colored(["## Head", "", "- One", "- **Two**"]), "text/plain": "## Head\n\n- One\n- **Two**", "vscode-editor-data": '{"version":1,"mode":"markdown"}' }, "## Head\n\n- One\n- **Two**"],
      ["Safari, hard spaces", { "text/html": '<span style="caret-color: rgb(0, 0, 0);">one<span class="Apple-converted-space">&nbsp;</span></span><b>two</b><span class="Apple-converted-space">&nbsp;</span>three', "text/plain": "one two three" }, "one **two** three"],
      ["Google Sheets", { "text/html": '<meta charset="utf-8"><google-sheets-html-origin><style type="text/css"><!--td {border: 1px solid #cccccc;}--></style><table xmlns="http://www.w3.org/1999/xhtml" cellspacing="0" cellpadding="0" dir="ltr" border="1" data-sheets-root="1"><colgroup><col width="100"/><col width="100"/></colgroup><tbody><tr style="height:21px;"><td data-sheets-value="{&quot;1&quot;:2,&quot;2&quot;:&quot;Name&quot;}">Name</td><td>Sum</td></tr><tr><td>Ann</td><td style="text-align:right;">12</td></tr></tbody></table></google-sheets-html-origin>', "text/plain": "Name\tSum\nAnn\t12" }, "| Name | Sum |\n| --- | --- |\n| Ann | 12 |"],
      ["code of a web page", { "text/html": '<meta charset="utf-8"><pre style="font-family: ui-monospace, monospace; white-space: pre;"><code class="hljs language-py"><span>def</span> a():\n    <span>return</span> b\n</code></pre>', "text/plain": "def a():\n    return b\n" }, "```py\ndef a():\n    return b\n```"],
      ["code with a line in each element", { "text/html": '<pre><div>if a:</div><div>    b()</div></pre><p>After</p>', "text/plain": "if a:\n    b()\nAfter" }, "```\nif a:\n    b()\n```\n\nAfter"],
      ["a part of the code of a web page", { "text/html": '<meta charset="utf-8"><span style="font-family: monospace; white-space: pre;">if a:\n    b()</span>', "text/plain": "if a:\n    b()" }, "```\nif a:\n    b()\n```"],
      ["plain lines", { "text/plain": "One line\nTwo line" }, "One line\n\nTwo line"],
      ["plain Markdown", { "text/plain": "# Head\r\n\r\n1. One\r\n2. Two" }, "# Head\n\n1. One\n2. Two"],
    ];
    for (const [what, types, wanted] of cases) {
      await trying(what, "Start here\n\nEnd", async () => { await other(types); await select(["Start", 0], ["here", 4]); await paste(); }, wanted + "\n\nEnd");
      await trying(what + ", in a list", THREE, async () => { await other(types); await select(["Two", 3]); await paste(); const seen = await text(); return seen; }, (seen) => { same("litter of " + what, litter(seen), null); same("letters of " + what + "\n" + seen, letters(seen), letters(THREE + wanted)); });
    }
  }

  if (part("pages")) {
    // Pages in different folders, and a paste that is on its way when another page opens.
    const post = path.join(site, "content/posts/other.md"), POST = "---\ntitle: Other\ndate: 2026-01-02\n---\n\nPost words\n";
    fs.writeFileSync(post, POST);
    fs.writeFileSync(path.join(site, "content/pages/near.md"), "---\ntitle: Near\n---\n\nNear words\n");
    const BOTH = "See [near](../near/), [file](near.md), and ![Pic](../favicon.svg) here";
    await show(BOTH);
    await until("the list has the new page", 'return document.querySelector("#tree a[title^=\'content/posts/other.md\']")');
    const go = async (file) => { await run("location.hash = " + JSON.stringify(file)); await settled(file); await sleep(200); };
    await copyWords(["See", 0], ["here", 4]);
    await go("content/posts/other.md");
    await select(["words", 5]);
    await paste();
    const seen = await text();
    const url = await run("return document.querySelector('#page').contentWindow.location.origin");
    same("the link to a page on another page", new URL(seen.match(/\[near\]\(([^)]*)\)/)?.[1] ?? "none", url + "/blog/other/").pathname, "/near/");
    // It begins at the folder that the page is in.
    same("the link to a file on another page", new URL(seen.match(/\[file\]\(([^)]*)\)/)?.[1] ?? "none", url + "/blog/").pathname, "/near.md");
    same("the picture on another page", new URL(seen.match(/!\[Pic\]\(([^)]*)\)/)?.[1] ?? "none", url + "/blog/other/").pathname, "/favicon.svg");
    await reset();
    for (let i = 0; i < 60 && fs.readFileSync(post, "utf8") !== POST; i++) await sleep(50);
    await sleep(500);
    await run("window.slow = 900;");
    await select(["words", 5]);
    await chord("v", "paste");
    await go("content/pages/near.md");
    await sleep(1500);
    same("a late paste on the next page", await text(), "Near words");
    same("a late paste on its own page", fs.readFileSync(post, "utf8"), POST);
    // Leaving and coming back.
    await go("content/posts/other.md");
    await run("window.slow = 2500;");
    await select(["words", 5]);
    await chord("v", "paste");
    await go("content/pages/near.md");
    await go("content/posts/other.md");
    await sleep(3000);
    same("a paste after coming back", (await text()).startsWith("Post wordsSee [near]("), true);
    // A paste that failed belongs to its own page, also where another one has the same text.
    const button = (words) => "[...document.querySelectorAll('button')].find((b) => b.checkVisibility() && b.textContent.trim() === " + JSON.stringify(words) + ")";
    const twin = "content/pages/twin.md", twinFile = path.join(site, twin), sheetFile = path.join(site, "content/pages/sheet.md");
    for (const [what, label, body] of [["with the same text", "Try again", "Same words"], ["also empty", "Try again", ""], ["when its place is gone", "Paste here", "Same words"]]) {
      await go("content/posts/other.md");
      for (const file of [twinFile, sheetFile]) fs.writeFileSync(file, "---\ntitle: Twin\n---\n\n" + body + "\n");
      await run("window.slow = 0;"); await sleep(500);
      await go("content/pages/sheet.md");
      await other({ "text/plain": "**stray** words", "text/html": "<b>stray</b> words" });
      if (body) await select(["words", 5]); else await run(FRAME + "const e = root.querySelector('p'); e.closest('[contenteditable=\"true\"]').focus(); d.getSelection().collapse(e, 0);");
      if (label === "Try again") { await run("window.failing = true;"); await paste(); await run("window.failing = false;"); }
      else { await type("q"); await run("window.slow = 600;"); await chord("v", "paste"); await run('document.querySelector("#undo").click()'); await sleep(900); await run("window.slow = 0;"); }
      await until("the button " + label + " " + what, "return Boolean(" + button(label) + ")");
      const before = fs.readFileSync(twinFile, "utf8");
      await go(twin);
      if (body) await select(["words", 5]); else await run(FRAME + "const e = root.querySelector('p'); e.closest('[contenteditable=\"true\"]').focus(); d.getSelection().collapse(e, 0);");
      if (await run("return Boolean(" + button(label) + ")")) { await run(button(label) + ".click()"); await sleep(1200); }
      else failures.push("--- the message is gone on the other page " + what);
      same("another page " + what, await text(), body);
      same("the file of another page " + what, fs.readFileSync(twinFile, "utf8"), before);
      // Back on its own page, it still works.
      await go("content/pages/sheet.md");
      if (body) await select(["words", 5]);
      await until("the button again " + what, "return Boolean(" + button("Try again") + ")");
      await run(button("Try again") + ".click()"); await sleep(400);
      same("its own page " + what, (await text()).includes("**stray** words"), true);
      await until("the page is saved " + what, "return inside.idle()");
    }
    await run("window.slow = 0;");
    await go("content/pages/sheet.md");
  }

  // ---- A deleted word leaves the spaces around it, wherever typing goes on -----
  if (part("words")) {
    const lines = ["Gone two words", "one Gone words", "one two Gone", "Gone **two** words", "one **two** Gone", "one **two** Gone **three** four", "one [two](/x/) Gone [three](/x/) four"];
    for (const [a, b] of [["**", "**"], ["*", "*"], ["[", "](/x/)"], ["`", "`"]]) lines.push(a + "Gone" + b + " two words", a + "Gone two" + b + " words", "one " + a + "Gone two" + b + " words", "one " + a + "two Gone" + b + " words", "one " + a + "Gone" + b + " words", "one two " + a + "Gone" + b);
    const places = {
      paragraph: (line) => line + "\n\n", "line after a break": (line) => "First\\\n" + line + "\n\n", heading: (line) => "## " + line + "\n\n",
      item: (line) => "- " + line + "\n", "item after a break": (line) => "- First\\\n  " + line + "\n", "nested item": (line) => "- Outer\n  - " + line + "\n",
      quote: (line) => "> " + line + "\n>\n", "quote after a break": (line) => "> First\\\n> " + line + "\n>\n", cell: (line) => "| " + line + " | side |\n",
    };
    const bare = (markdown) => markdown.replace(/\]\(\/x\/\)|[[*_`]/g, "");
    const words = (markdown) => bare(markdown).split(/[\s>#|\\-]+/).join(" ").trim();
    const wordBack = async () => { for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: "Backspace", code: "Backspace", windowsVirtualKeyCode: 8, modifiers: MOD === 4 ? 1 : 2, commands: MOD === 4 && type === "keyDown" ? ["deleteWordBackward"] : [] }); };
    const keep = "window.kept = [d.getSelection().focusNode, d.getSelection().focusOffset];";
    for (const [place, make] of Object.entries(places)) {
      const gone = (i) => "Gone" + String.fromCharCode(97 + i / 26, 97 + i % 26);
      const page = (place === "cell" ? "| head | side |\n| --- | --- |\n" : "") + lines.map((line, i) => make(line.replace("Gone", gone(i)))).join("").replace(/[\n>]+$/, "") + "\n\nEnd";
      await show(page);
      const start = await text();
      for (let i = 0; i < lines.length; i++) for (const [way, remove] of [["Backspace", () => press("Backspace", "Backspace", 8)], ["Delete", () => press("Delete", "Delete", 46)], ["cut", cut], ["word deletion", wordBack]]) {
        for (const then of way === "Backspace" ? ["at once", "Enter", "away and back", "Undo and Redo", "twice"] : ["at once", "away and back", "Undo and Redo"]) {
          if (then === "Enter" && place === "cell") continue;
          await select([gone(i), way === "word deletion" ? 6 : 0], [gone(i), 6]);
          await remove();
          const what = way + " on a word in a " + place + ", " + lines[i] + ", then typing " + then;
          same(what + ", before it", words(await text()), words(start.replace(gone(i), "")));
          if (then === "Enter") await press("Enter", "Enter", 13);
          if (then === "away and back") { await run(FRAME + keep); await select(["End", 3]); await type("z"); await run(FRAME + "d.getSelection().collapse(...window.kept);"); }
          if (then === "Undo and Redo") await run("inside.back(); inside.forth();");
          if (then === "twice") { await type("q"); await press("Backspace", "Backspace", 8); }
          await type("Xy");
          const seen = await text(), wanted = start.replace(gone(i), "Xy").replace(/End$/, then === "away and back" ? "Endz" : "End");
          const plain = then === "Enter" ? words : bare;
          same(what, plain(seen), plain(wanted));
          if (/&nbsp;|\xa0|\u{fe0d}/u.test(seen)) failures.push("--- a hard space after " + what + "\n" + seen);
          await reset();
        }
      }
      same("all as before in a " + place, await text(), start);
    }
  }

  // ---- Hard spaces: those of the file stay, and no others are saved --------------
  if (part("words")) {
    const back = () => press("Backspace", "Backspace", 8), sheet = "5&nbsp;km far\n\nEnd";
    for (const [what, does, wanted] of [
      ["typing beside one", async () => { await select(["5", 1]); await back(); await type("7"); }, "7&nbsp;km far"],
      ["one arrow key goes over one", async () => { await select(["5", 1]); await press("ArrowRight", "ArrowRight", 39); await type("X"); }, "5&nbsp;Xkm far"],
      ["one Backspace deletes one", async () => { await select(["km", 0]); await back(); }, "5km far"],
      ["a space in place of one", async () => { await select(["km", 0]); await back(); await type(" "); }, "5 km far"],
      ["one that is typed", async () => { await select(["far", 3]); await type(String.fromCharCode(160) + "x"); }, FIREFOX ? "5&nbsp;km far x" : "5&nbsp;km far&nbsp;x"],
      ["one that is copied", async () => { await select(["5", 0], ["far", 0]); await copy(); await select(["End", 3]); await paste(); }, "5&nbsp;km far\n\nEnd5&nbsp;km"],
    ]) {
      await show(sheet);
      await does();
      same("hard spaces, " + what, (await text()).trim(), wanted.includes("End") ? wanted : wanted + "\n\nEnd");
      await reset();
    }
    // What other programs get has no marks of the editor.
    await show("5&nbsp;km far away\n\nEnd");
    await run(FRAME + "d.addEventListener('copy', (event) => { window.put = event.clipboardData.getData('text/html'); }, { once: true });");
    await select(["far", 0], ["far", 3]); await back();
    await select(["5", 0], ["away", 4]); await copy();
    same("hard spaces of the copied HTML", (await run("return window.put;")).replace(/<[^>]*>/g, ""), "5&nbsp;km  away");
    await reset();
    // Saved before the next part writes the file.
    await show(sheet + "s");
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
      return "title";
    }, "**bold**\n\ntwo");
  }
} catch (error) { failures.push(error.stack); }
await end(count + " pastes, pasting ok");
