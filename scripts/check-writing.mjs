// Writing in the visual editor, in headless Chrome with real clicks and keys: what a selection takes, the edges
// and titles of components, typing after new blocks, leaving the text with the keyboard, and Undo and Redo.
// Usage: node scripts/check-writing.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, failures, send, run, size, press, open, until, expect, click, row, button, settled, end } = await editorCheck("writing", 10);

try {
  await size(1440, 900);
  // ---- What a triple click selects -------------------------------------------
  // The browser's selection ends at the start of the next block, which has to stay as it is.
  const blocks = path.join(work, "blocks"), sheet = path.join(blocks, "content/pages/sheet.md");
  execFileSync(redpen, ["new", blocks], { stdio: "ignore" });
  const text = `---
title: Sheet
---

Plain words

## Heading words

After words

- First item
- Second item
  - Nested item
- Third item

> Quoted words

Under words

| Left cell | Right cell |
| --- | --- |
| Low cell | Last cell |

Before words

{{< callout type="note" title="Note" >}}
Inner words

More words
{{< /callout >}}

{{< cards >}}
{{< card title="One" >}}
Card words
{{< /card >}}

{{< card title="Two" >}}
Other words
{{< /card >}}
{{< /cards >}}

End words
`;
  fs.mkdirSync(path.join(blocks, "templates/components"), { recursive: true });
  fs.writeFileSync(path.join(blocks, "templates/components/dot.html"), '<span class="dot"></span>');
  fs.writeFileSync(sheet, text);
  await open(blocks, "content/pages/sheet.md");
  await settled("content/pages/sheet.md");
  const holder = (words) => `[...document.querySelector("#page").contentDocument.querySelectorAll("[data-rp-root] :is(p, h2, li, td, th)")].findLast((e) => e.textContent.includes(${JSON.stringify(words)}))`;
  const spotOf = async (words, x = 12) => {
    await run(`${holder(words)}.scrollIntoView({ block: "center", behavior: "instant" })`);
    await sleep(60);
    return until(words, `const e = ${holder(words)}, d = e.ownerDocument, r = d.createRange(), a = document.querySelector("#page").getBoundingClientRect(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return { x: a.x + b.x + ${x}, y: a.y + b.y + 10 }`);
  };
  const mouse = (type, at, clickCount = 1) => send("Input.dispatchMouseEvent", { type, ...at, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount });
  const triple = async (words) => {
    const at = await spotOf(words);
    for (const count of [1, 2, 3]) for (const type of ["mousePressed", "mouseReleased"]) await mouse(type, at, count);
    await sleep(80);
  };
  const MOD = process.platform === "darwin" ? 4 : 2;
  const chord = async (letter, commands = []) => { for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: letter, code: "Key" + letter.toUpperCase(), windowsVirtualKeyCode: letter.toUpperCase().charCodeAt(0), modifiers: MOD, commands: type === "keyDown" ? commands : [] }); };
  const becomesText = async (what, wanted) => {
    let seen;
    for (let i = 0; i < 60; i++) { seen = fs.readFileSync(sheet, "utf8"); if (seen === wanted) return; await sleep(50); }
    const a = seen.split("\n"), b = wanted.split("\n");
    expect(what, a.filter((l) => !b.includes(l)).concat("without", b.filter((l) => !a.includes(l))), "the wanted text");
  };
  const back = async (what) => {
    for (let i = 0; i < 6 && fs.readFileSync(sheet, "utf8") !== text; i++) { await click('document.querySelector("#undo")'); await sleep(700); }
    await becomesText("undo of " + what, text);
    if (fs.readFileSync(sheet, "utf8") !== text) { fs.writeFileSync(sheet, text); await sleep(900); }
  };
  const swap = (from, to) => text.replace(from, () => to);
  for (const words of ["Plain words", "Heading words", "After words", "First item", "Second item", "Nested item", "Third item", "Quoted words", "Under words", "Left cell", "Right cell", "Low cell", "Last cell", "Before words", "Inner words", "More words", "Card words", "Other words"]) {
    await triple(words);
    await send("Input.insertText", { text: "Typed" });
    await becomesText("typing over " + words, swap(words, "Typed"));
    await back("typing over " + words);
  }
  const ways = {
    "Shift+Down": async (words) => { const at = await spotOf(words, 1); await mouse("mousePressed", at); await mouse("mouseReleased", at); await press("Home", "Home", 36); await press("ArrowDown", "ArrowDown", 40, 8); },
    "dragging": async (words, next) => { const a = await spotOf(words, 1), b = await spotOf(next, 0); const from = await spotOf(words, 1); await mouse("mousePressed", from); await mouse("mouseMoved", { x: b.x - 1, y: from.y + b.y - a.y }); await mouse("mouseReleased", { x: b.x - 1, y: from.y + b.y - a.y }); },
    "a triple click": triple,
  };
  for (const [way, select] of Object.entries(ways)) {
    const over = async (action, does, wanted) => { await select("Plain words", "Heading words"); await sleep(80); await does(); await becomesText(action + " after " + way, wanted); await back(action + " after " + way); };
    await over("typing", () => send("Input.insertText", { text: "Typed" }), swap("Plain words", "Typed"));
    await over("Backspace", () => press("Backspace", "Backspace", 8), swap("Plain words\n\n", ""));
    await over("Delete", () => press("Delete", "Delete", 46), swap("Plain words\n\n", ""));
    await over("Enter", async () => { await press("Enter", "Enter", 13); await send("Input.insertText", { text: "Typed" }); }, swap("Plain words", "Typed"));
    await over("bold", () => chord("b"), swap("Plain words", "**Plain words**"));
    await over("cut", () => chord("x", ["cut"]), swap("Plain words\n\n", ""));
    await over("paste", () => chord("v", ["paste"]), text.replace("Plain words", "Plain words"));
    await over("a heading", () => click('document.querySelector("#tools [aria-label^=Heading]")'), swap("Plain words", "## Plain words"));
    await over("a link", async () => { await chord("k"); await sleep(100); await send("Input.insertText", { text: "https://example.com/" }); await press("Enter", "Enter", 13); }, swap("Plain words", "[Plain words](https://example.com/)"));
  }

  // ---- Components ----------------------------------------------------------
  // Text of one component never goes into another one, whatever the keys and the mouse do at its edges.
  const type = async (words) => { for (const c of words) await send("Input.dispatchKeyEvent", { type: "keyDown", key: c, text: c, code: c === " " ? "Space" : "Key" + c.toUpperCase() }); };
  const FRAME = 'const f = document.querySelector("#page"), d = f.contentDocument; ';
  const caret = async (words, end) => {
    const at = await spotOf(words, 1);
    for (const kind of ["mousePressed", "mouseReleased"]) await mouse(kind, at);
    await run(FRAME + `const e = ${holder(words)}, w = d.createTreeWalker(e, 4); let t = w.nextNode(); while (!t.data.trim()) t = w.nextNode(); d.getSelection().collapse(t, ${end ? "t.data.length" : "0"})`);
    await sleep(60);
  };
  const parts = `---
title: Sheet
---

Plain words

{{< cards >}}
{{< card title="One" >}}
Card words
{{< /card >}}

{{< card title="Two" >}}
Other words
{{< /card >}}

{{< card title="Three" description="Set in the panel" >}}
{{< /cards >}}

{{< callout type="note" title="Good to know" >}}
Inner words
{{< /callout >}}

{{< callout type="tip" >}}
Bare words
{{< /callout >}}

{{< details summary="More here" >}}
Hidden words
{{< /details >}}

{{< steps >}}
1. First step
2. Last step
{{< /steps >}}

{{< link-card title="Read on" href="/docs/" description="Start here" >}}

End words
`;
  fs.writeFileSync(sheet, parts);
  await until("the page with components is there", FRAME + 'return !!d.querySelector("[data-rp-name=details]")');
  const becomes = async (what, wanted) => {
    let seen;
    for (let i = 0; i < 60; i++) { seen = fs.readFileSync(sheet, "utf8"); if (seen === wanted) return; await sleep(50); }
    const a = seen.split("\n"), b = wanted.split("\n");
    expect(what, a.filter((l) => !b.includes(l)).concat("without", b.filter((l) => !a.includes(l))), "the wanted text");
  };
  /** Do something with the page, and check the file after that and after undoing it. */
  const trying = async (what, does, wanted) => {
    await does();
    if (wanted === parts) await sleep(1100);
    await becomes(what, wanted);
    for (let i = 0; i < 6 && fs.readFileSync(sheet, "utf8") !== parts; i++) { await click('document.querySelector("#undo")'); await sleep(700); }
    await becomes("undo of " + what, parts);
    if (fs.readFileSync(sheet, "utf8") !== parts) { fs.writeFileSync(sheet, parts); await sleep(900); }
  };
  const swapped = (from, to) => parts.replace(from, () => to);
  for (const words of ["Card words", "Other words", "Inner words", "Bare words", "Hidden words", "Last step"]) {
    await trying("Delete at the end of " + words, async () => { await caret(words, true); await press("Delete", "Delete", 46); }, parts);
    await trying("typing over " + words, async () => { await triple(words); await type("New"); }, swapped(words, "New"));
    await trying("emptying " + words, async () => { await triple(words); await press("Backspace", "Backspace", 8); await sleep(80); await type("New"); }, swapped(words, "New"));
  }
  for (const words of ["Card words", "Bare words"]) await trying("Backspace at the start of " + words, async () => { await caret(words); await press("Backspace", "Backspace", 8); }, parts);
  await trying("Delete at the end of the text before the cards", async () => { await caret("Plain words", true); await press("Delete", "Delete", 46); }, parts);
  await trying("Backspace at the start of the text after a card", async () => { await caret("End words"); await press("Backspace", "Backspace", 8); }, parts);
  const across = async (from, to) => run(FRAME + `const text = (e) => d.createTreeWalker(e, 4).nextNode(); d.getSelection().setBaseAndExtent(text(${holder(from)}), 5, text(${holder(to)}), 6)`);
  for (const [key, code] of [["Backspace", 8], ["Delete", 46]]) await trying(key + " with text of two cards selected", async () => { await caret("Card words"); await across("Card words", "Other words"); await press(key, key, code); }, swapped("Card words", "Card").replace("Other words", "words"));
  await trying("typing over text of two cards", async () => { await caret("Card words"); await across("Card words", "Other words"); await type("New"); }, swapped("Card words", "Card New").replace("Other words", "words"));

  // Titles are typed where they are seen, and the details show the same.
  const own = (words) => `[...document.querySelector("#page").contentDocument.querySelectorAll("[data-rp-text]")].find((e) => e.textContent === ${JSON.stringify(words)})`;
  const clickOwn = async (words, times = 1) => {
    await run(`${own(words)}.scrollIntoView({ block: "center", behavior: "instant" })`);
    await sleep(60);
    const at = await until(words, `const e = ${own(words)}, a = document.querySelector("#page").getBoundingClientRect(), b = e.getBoundingClientRect(); return { x: a.x + b.x + 4, y: a.y + b.y + b.height / 2 }`);
    for (let n = 1; n <= times; n++) for (const kind of ["mousePressed", "mouseReleased"]) await mouse(kind, at, n);
    await sleep(80);
  };
  for (const [words, from, to] of [["One", 'title="One"', 'title="My own"'], ["Three", 'title="Three"', 'title="My own"'], ["Set in the panel", 'description="Set in the panel"', 'description="My own"'], ["Good to know", 'title="Good to know"', 'title="My own"'], ["More here", 'summary="More here"', 'summary="My own"'], ["Read on", 'title="Read on"', 'title="My own"']]) {
    await trying("typing the title " + words, async () => {
      await clickOwn(words, 3);
      await type("My own");
      expect("the details after typing the title " + words, await run(`return [...document.querySelectorAll("#details .block-settings input")].some((i) => i.value === "My own")`), true);
    }, swapped(from, to));
  }
  await trying("a title from the page and a description from the details", async () => {
    await clickOwn("Three", 3);
    await type("My own");
    await click('document.querySelector("#details [data-attribute=description] input")');
    await press("End", "End", 35);
    await run('const i = document.querySelector("#details [data-attribute=description] input"); i.setSelectionRange(i.value.length, i.value.length)');
    await type(" too");
  }, swapped('title="Three" description="Set in the panel"', 'title="My own" description="Set in the panel too"'));
  const selectAll = async () => {
    // Headless Chrome only selects when the key brings the command along.
    const key = { key: "a", code: "KeyA", windowsVirtualKeyCode: 65, modifiers: process.platform === "darwin" ? 4 : 2 };
    await send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...key, commands: ["selectAll"] });
    await send("Input.dispatchKeyEvent", { type: "keyUp", ...key });
  };
  await trying("selecting all in a title, and typing", async () => { await clickOwn("One"); await selectAll(); await type("My own"); }, swapped('title="One"', 'title="My own"'));
  await trying("emptying a title", async () => {
    await clickOwn("One");
    await selectAll();
    await press("Backspace", "Backspace", 8);
    await becomes("the file with an empty title", swapped('card title="One"', 'card'));
    for (const file of ["content/pages/about.md", "content/pages/sheet.md"]) { await run(`location.hash = "#${file}"`); await settled(file); }
    expect("the text of a card without a title in the editor", await run(FRAME + 'return [...d.querySelectorAll("article.card")].some((e) => e.textContent.includes("Card words") && e.getBoundingClientRect().height > 20)'), true);
    fs.writeFileSync(sheet, parts);
    await sleep(900);
  }, parts);
  await trying("Enter in a title", async () => { await clickOwn("Good to know"); await press("Enter", "Enter", 13); await type("New "); }, swapped("Inner words", "New Inner words"));

  // ---- Nothing typed is lost -------------------------------------------------
  const insert = async (name) => {
    await caret("Plain words", true);
    await press("Enter", "Enter", 13);
    await type("/");
    await until("the menu", 'return !document.querySelector("#menu").hidden');
    await type(name);
    await sleep(150);
    await press("Enter", "Enter", 13);
    await sleep(500);
  };
  for (const [name, wanted] of [["link card", '{{< link-card title="Title" href="/" >}}\n\nNew'], ["card", '{{< card title="Title" >}}\nNew\n{{< /card >}}'], ["callout", '{{< callout type="note" >}}\nNew\n{{< /callout >}}'], ["steps", "{{< steps >}}\n1. New\n2. Second step\n{{< /steps >}}"], ["divider", "---\n\nNew"], ["code", "```\nNew\n```"], ["quote", "> New"]]) {
    await trying("typing right after inserting " + name, async () => { await insert(name); await type("New"); }, swapped("Plain words\n", "Plain words\n\n" + wanted + "\n"));
  }
  const paste = async () => {
    await caret("Plain words", true);
    await run(FRAME + `const c = document.createElement("canvas"); c.width = c.height = 40; c.getContext("2d").fillRect(0, 0, 30, 30);
      const data = new DataTransfer(); data.items.add(new File([await new Promise((done) => c.toBlob(done))], "harbour.png", { type: "image/png" }));
      const event = new f.contentWindow.ClipboardEvent("paste", { bubbles: true, cancelable: true });
      // Firefox leaves files out of a paste that a page makes.
      Object.defineProperty(event, "clipboardData", { value: data });
      d.querySelector("[data-rp-root]").dispatchEvent(event);`);
  };
  const upload = async () => {
    await paste();
    await until("the picture is there", FRAME + 'return d.querySelector("[data-rp-root] > p > img")');
    await sleep(150);
  };
  const picture = () => /!\[Harbour\]\([^)]*\)/.exec(fs.readFileSync(sheet, "utf8"))?.[0] ?? "no picture";
  await upload();
  expect("the details after adding a picture", await run('return document.querySelector("#details h2").textContent'), "Image");
  await type("New");
  await sleep(1000);
  await becomes("typing right after adding a picture", swapped("Plain words\n", "Plain words\n\n" + picture() + "\n\nNew\n"));
  fs.writeFileSync(sheet, parts);
  await sleep(900);
  await upload();
  await click('document.querySelector("#details .block-settings textarea")');
  await run('const a = document.querySelector("#details .block-settings textarea"); a.setSelectionRange(a.value.length, a.value.length)');
  await type(" wall");
  await sleep(1100);
  expect("the description of a picture", /!\[(.*?)\]/.exec(fs.readFileSync(sheet, "utf8"))?.[1], "Harbour wall");
  fs.writeFileSync(sheet, parts);
  await sleep(900);

  for (const [what, before, after] of [
    ["a list inside", "- Outer item\n  - Inner item\n", "- Outer item\n- New\n  - Inner item\n"],
    ["bold and a list inside", "- **Outer item**\n  - Inner item\n", "- **Outer item**\n- New\n  - Inner item\n"],
    ["blank lines and a list inside", "- Outer item\n\n  - Inner item\n\n- Last\n", "- Outer item\n\n- New\n\n  - Inner item\n\n- Last\n"],
    ["a second paragraph", "- Outer item\n\n  Its second text\n\n- Last\n", "- Outer item\n\n- New\n\n  Its second text\n\n- Last\n"],
  ]) await trying("Enter at the end of an item with " + what, async () => {
    fs.writeFileSync(sheet, parts + "\n" + before);
    await sleep(900);
    await caret("Outer item", true);
    await press("Enter", "Enter", 13);
    await type("New");
    await becomes("the list after Enter in an item with " + what, parts + "\n" + after);
    // Let the save end first, or the change below counts as one made at the same time.
    await sleep(400);
    fs.writeFileSync(sheet, parts);
    await sleep(900);
  }, parts);

  // Raw HTML stays that when it, or a component around it, is edited as Markdown.
  const RAW = '---\ntitle: Sheet\nraw_html: true\n---\n\nPlain words\n\n<div class="old">Raw words</div>\n\n{{< callout type="note" title="Note" >}}\n<div>Kept words</div>\n{{< /callout >}}\n\nEnd words\n';
  const field = async (find, from, to) => {
    await until("the source to edit", "return " + find);
    await run("const a = " + find + "; a.focus(); a.value = a.value.replace(" + JSON.stringify(from) + ", " + JSON.stringify(to) + "); a.dispatchEvent(new Event('input', { bubbles: true }));");
  };
  fs.writeFileSync(sheet, RAW);
  await until("the raw HTML", FRAME + 'return d.querySelector("[data-rp-root] div.old")');
  await run(FRAME + 'd.querySelector("[data-rp-root] div.old").click()');
  await field('document.querySelector("#details .block-settings textarea")', "old", "new");
  await click(button("Apply", "#details"));
  await until("the raw HTML after a change", FRAME + 'return d.querySelector("[data-rp-root] div.new")').catch((error) => failures.push(error.message));
  await becomes("the source of raw HTML", RAW.replace("old", "new"));
  await run(FRAME + 'd.querySelector("[data-rp-name=callout] [data-rp-md]").click()');
  await field('document.querySelector("#details .block-settings textarea")', "Kept", "Other");
  await click(button("Apply", "#details"));
  await until("the raw HTML in a component after a change", FRAME + 'return [...d.querySelectorAll("[data-rp-name=callout] [data-rp-md] div, [data-rp-name=callout] div[data-rp-md]")].some((e) => e.textContent === "Other words" )').catch((error) => failures.push(error.message));
  await becomes("the source of raw HTML in a component", RAW.replace("old", "new").replace("Kept", "Other"));
  await sleep(400);
  fs.writeFileSync(sheet, parts);
  await sleep(900);

  const pic = "![Pic](/images/pic.png)";
  for (const [what, before, after] of [
    ["that ends in a picture, before it, with a list inside", `- Outer item ${pic}\n  - Inner item\n`, `- Outer item\n-\n- New${pic}\n  - Inner item\n`],
    ["that ends in a picture, before it", `- Outer item ${pic}\n- Last\n`, `- Outer item\n-\n- New${pic}\n- Last\n`],
    ["in the middle of a list", "- Outer item\n- Last\n", "- Outer item\n\nNew\n\n- Last\n"],
    ["at the end of a list", "- First\n- Outer item\n", "- First\n- Outer item\n\nNew\n"],
  ]) await trying("Enter twice in an item " + what, async () => {
    fs.writeFileSync(sheet, parts + "\n" + before);
    await sleep(900);
    await caret("Outer item", true);
    for (let i = 0; i < 2; i++) await press("Enter", "Enter", 13);
    await type("New");
    await becomes("the page after Enter twice in an item " + what, parts + "\n" + after);
    await sleep(400);
    fs.writeFileSync(sheet, parts);
    await sleep(900);
  }, parts);

  // Items that hold only a picture with a link or in bold, and empty ones: reached with the arrow keys.
  const outdent = async () => { await press("Tab", "Tab", 9, 8); };
  for (const [what, before, keys, after] of [
    ["Shift+Tab in an item with only a linked picture", `- Outer item\n- [${pic}](/x/)\n- Last\n`, ["right", outdent], `- Outer item\n\nNew[${pic}](/x/)\n\n- Last\n`],
    ["Backspace in an item with only a bold picture", `- Outer item\n- **${pic}**\n`, ["right", "back"], `- Outer item\n\n**New${pic}**\n`],
    ["Enter in an empty item", "- Outer item\n-\n- Last\n", ["right", "enter"], "- Outer item\n\nNew\n\n- Last\n"],
    ["Shift+Tab in an empty item of a numbered list", "1. Outer item\n2.\n3. Last\n", ["right", outdent], "1. Outer item\n\nNew\n\n1. Last\n"],
    ["Backspace in an empty item in a quote", "> - Outer item\n> -\n> - Last\n", ["right", "back"], "> - Outer item\n>\n> New\n>\n> - Last\n"],
    ["Shift+Tab in an empty item of a list inside", "- Top\n  - Outer item\n  -\n  - Last\n", ["right", outdent], "- Top\n  - Outer item\n- New\n  - Last\n"],
    // The click that sets the caret ticks the box too.
    ["Enter and Shift+Tab before the picture of a task", `- [ ] Outer item ${pic}\n- [ ] Last\n`, ["enter", outdent], `- [x] Outer item\n\nNew${pic}\n\n- [ ] Last\n`],
  ]) await trying(what, async () => {
    fs.writeFileSync(sheet, parts + "\n" + before);
    await sleep(900);
    await caret("Outer item", true);
    for (const one of keys) await (one === "right" ? press("ArrowRight", "ArrowRight", 39) : one === "enter" ? press("Enter", "Enter", 13) : one === "back" ? press("Backspace", "Backspace", 8) : one());
    await type("New");
    await becomes("the page after " + what, parts + "\n" + after);
    await sleep(400);
    fs.writeFileSync(sheet, parts);
    await sleep(900);
  }, parts);

  // Changing the text next to a picture, a component without text, or a line break leaves those alone.
  const choose = async (words) => {
    await caret(words);
    await run(FRAME + `const w = d.createTreeWalker(${holder(words)}, 4); let t; while ((t = w.nextNode())) { const at = t.data.indexOf(${JSON.stringify(words)}); if (at >= 0) { d.getSelection().setBaseAndExtent(t, at, t, at + ${words.length}); break; } }`);
    await sleep(60);
  };
  const dot = "{{< dot >}}", enter = () => press("Enter", "Enter", 13), backspace = () => press("Backspace", "Backspace", 8);
  const unbold = async () => { await choose("Outer item"); await chord("b"); };
  const lines = async () => { await caret("Outer item"); await run(FRAME + `const e = ${holder("Outer item")}; d.getSelection().selectAllChildren(e)`); await chord("b"); };
  const into = (label) => async () => {
    await caret("Outer item", true);
    await mouse("mouseMoved", await spotOf("Outer item", 0.5));
    await until("the button of the block", 'return !document.querySelector("#handle").hidden');
    await click('document.querySelector("#grip")');
    await click(`[...document.querySelectorAll("#menu [role=menuitem], #menu button")].find((e) => e.textContent.trim() === ${JSON.stringify(label)})`);
  };
  const over = (typed) => async () => { await choose("Outer item"); await type(typed); await enter(); await type("New"); };
  const split = (end) => async () => { await caret("Outer item", end); await enter(); await type("New"); };
  for (const [what, before, does, after] of [
    ["bold taken from the text after a picture", `**${pic}Outer item** end\n`, unbold, `**${pic}**&#79;uter item end\n`],
    ["bold taken from the text after a component", `**${dot}Outer item** end\n`, unbold, `**${dot}**&#79;uter item end\n`],
    ["bold taken from the text before a component", `**Outer item${dot}** end\n`, unbold, `Outer ite&#109;**${dot}** end\n`],
    ["bold taken from two lines", "**Outer item\\\nmore**\n", lines, "Outer item\\\nmore\n"],
    ["Enter in an item before a bold component", `- Outer item**${dot}**\n- Last\n`, split(true), `- Outer item\n- Ne&#119;**${dot}**\n- Last\n`],
    ["Enter in a heading before a picture", `## Outer item${pic}\n`, split(true), `## Outer item\n\nNew${pic}\n`],
    ["Enter in a heading after a picture", `## ${pic}Outer item\n`, split(false), `## ${pic}\n\nNewOuter item\n`],
    ["a list marker after a picture", `${pic}Outer item\n`, async () => { await caret("Outer item"); await type("- "); }, `${pic}- Outer item\n`],
    ["a line of dashes after a picture", `${pic}Outer item\n`, over("---"), `${pic}---\n\nNew\n`],
    ["a code fence after a picture", `${pic}Outer item\n`, over("```"), `${pic}\\\`\\\`\\\`\n\nNew\n`],
    ["turning a line with a picture into code", `Outer item ${pic}\\\nmore\n`, into("Code"), `\`\`\`\nOuter item ${pic}\nmore\n\`\`\`\n`],
    ["turning a list with a component into a quote", `- Outer item\n- **${dot}**\n`, into("Quote"), `> Outer item\n>\n> **${dot}**\n`],
    // A list that was cut in two is a single one again when nothing is between.
    ["Enter and Backspace twice in a list", "- Outer item\n- Last\n", async () => { await caret("Outer item", true); await enter(); await backspace(); await backspace(); await type(" New"); }, "- Outer item New\n- Last\n"],
    ["Backspace twice in an empty item", "1. Outer item\n2.\n3. Last\n", async () => { await caret("Outer item", true); await press("ArrowRight", "ArrowRight", 39); await backspace(); await backspace(); await type(" New"); }, "1. Outer item New\n2. Last\n"],
    ["Backspace in an empty line between two lists", "- Outer item\n\nMiddle\n\n* Last\n", async () => { await choose("Middle"); await backspace(); await backspace(); await type(" New"); }, "- Outer item New\n\n* Last\n"],
  ]) await trying(what, async () => {
    fs.writeFileSync(sheet, parts + "\n" + before);
    await sleep(900);
    await does();
    await becomes("the page after " + what, parts + "\n" + after);
    await sleep(400);
    fs.writeFileSync(sheet, parts);
    await sleep(900);
  }, parts);

  // An upload that takes a while.
  const other = path.join(blocks, "content/pages/about.md"), about = fs.readFileSync(other, "utf8");
  await run(`const real = window.fetch; window.fetch = async (url, how) => { if (String(url).includes("upload?")) await new Promise((done) => { window.finishUpload = done; }); return real(url, how); }`);
  await paste();
  await until("the upload has started", "return !!window.finishUpload");
  await type(" and mo");
  await run("window.finishUpload(); window.finishUpload = null");
  await until("the picture is there", FRAME + 'return d.querySelector("[data-rp-root] > p > img")');
  await type("re");
  await sleep(1000);
  await becomes("typing on while a picture uploads", swapped("Plain words\n", "Plain words and more\n\n" + picture() + "\n"));
  fs.writeFileSync(sheet, parts);
  await sleep(900);

  // The caret can be outside the page by then.
  await paste();
  await until("the upload has started", "return !!window.finishUpload");
  await click('document.querySelector("#filter")');
  await type("zz");
  await run("window.finishUpload(); window.finishUpload = null");
  await until("the picture is there", FRAME + 'return d.querySelector("[data-rp-root] > p > img")');
  await type("yy");
  await sleep(1000);
  expect("typing in the filter while a picture uploads", await run('return [document.querySelector("#filter").value, document.activeElement.id]'), ["zzyy", "filter"]);
  await becomes("the page after an upload without the caret", swapped("Plain words\n", "Plain words\n\n" + picture() + "\n"));
  await press("Escape", "Escape", 27);
  await sleep(400);
  fs.writeFileSync(sheet, parts);
  await sleep(900);

  // One that ends on another page.
  await paste();
  await until("the upload has started", "return !!window.finishUpload");
  await run('location.hash = "#content/pages/about.md"');
  await settled("content/pages/about.md");
  await run("window.finishUpload()");
  await until("where the picture is", 'return document.body.textContent.includes("you left the page before the upload finished")');
  await sleep(1100);
  expect("the other page after a late upload", [fs.readFileSync(other, "utf8") === about, await run(FRAME + 'return !!d.querySelector("[data-rp-root] img[src*=harbour]")')], [true, false]);
  expect("the page of a late upload", fs.readFileSync(sheet, "utf8") === parts, true);
  await run('location.hash = "#content/pages/sheet.md"');
  await settled("content/pages/sheet.md");

  // ---- Leaving the text with the keyboard ---------------------------------------
  const where = () => run('const a = document.activeElement; return ["sidebar", "bar", "canvas", "details"].find((id) => document.querySelector("#" + id).contains(a)) ?? a.tagName');
  await caret("Plain words", true);
  await press("Tab", "Tab", 9);
  expect("Tab in the text", await where(), "canvas");
  await press("Escape", "Escape", 27);
  await press("Tab", "Tab", 9);
  expect("Escape and Tab in the text", await where(), "details");
  await caret("First step", true);
  await press("Escape", "Escape", 27);
  await press("Tab", "Tab", 9, 8);
  expect("Escape and Shift+Tab in a list", await where(), "sidebar");
  await caret("Plain words", true);
  await press("Escape", "Escape", 27);
  await type("x");
  await press("Tab", "Tab", 9);
  expect("Tab after typing on", await where(), "canvas");
  await run('document.querySelector("#undo").click()');
  await sleep(900);

  // ---- Page changes, wherever the keys are --------------------------------------
  const docs = path.join(work, "docs");
  execFileSync(redpen, ["new", docs], { stdio: "ignore" });
  const page = (file) => path.join(docs, "content/docs", file);
  for (const [s, name] of [["one", "First part"], ["two", "Second part"]]) {
    fs.mkdirSync(page(s), { recursive: true });
    fs.writeFileSync(page(s + "/index.md"), `---\ntitle: ${name}\nsection_title: ${name}\nsection_order: ${s === "one" ? 10 : 20}\n---\n\nAbout.\n`);
    for (const n of [1, 2, 3]) fs.writeFileSync(page(`${s}/page-${n}.md`), `---\ntitle: ${name.split(" ")[0]} ${n}\norder: ${n * 10}\ntags: [old]\n---\n\nText of it.\n`);
  }
  const all = () => { const out = {}; const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else out[path.relative(docs, p)] = fs.readFileSync(p, "utf8"); } }; walk(path.join(docs, "content")); return out; };
  await open(docs, "content/docs/one/page-1.md");
  await settled("content/docs/one/page-1.md");
  await run(FRAME + 'f.contentWindow.focus(); const p = d.querySelector("[data-rp-root] p"); p.closest("[contenteditable]").focus(); d.getSelection().collapse(p.firstChild, 4)');
  const states = [all()];
  const step = async (what, does) => {
    const before = JSON.stringify(all());
    await does();
    await until(what, 'return !document.querySelector("#canvas").inert');
    for (let i = 0; i < 60 && JSON.stringify(all()) === before; i++) await sleep(50);
    await sleep(400);
    states.push(all());
  };
  const head = (title) => `[...document.querySelectorAll("#tree .head")].find((h) => h.textContent.startsWith(${JSON.stringify(title)})).querySelector(".options")`;
  await step("a section is renamed", async () => {
    await click(head("First part"));
    await click(button("Rename", "#menu"));
    await sleep(100);
    await send("Input.insertText", { text: "New name" });
    await press("Enter", "Enter", 13);
  });
  const around = FRAME + 'return [...d.querySelectorAll("nav, aside")].map((n) => n.textContent).join(" ")';
  expect("the menu of the open page after its section got a new name", await until("the menu is new", around + '.includes("New name")').catch(() => false), true);
  expect("the old name is gone", (await run(around)).includes("First part"), false);
  expect("the caret after that", await run(FRAME + 'return d.getSelection().anchorNode?.data.slice(0, d.getSelection().anchorOffset)'), "Text");
  await step("a page moves", async () => { await run('const s = document.querySelector("#details select"); s.value = "two"; s.dispatchEvent(new Event("change"))'); });
  await step("it gets back", async () => { await run('const s = document.querySelector("#details select"); s.value = "one"; s.dispatchEvent(new Event("change"))'); });
  expect("the page has its old address again", fs.existsSync(page("one/page-1.md")), true);
  await step("tags change", async () => {
    await click(row("Second 2"), 8);
    await click(button("Add tags", "#selection"));
    await sleep(100);
    await send("Input.insertText", { text: "fresh" });
    await press("Enter", "Enter", 13);
    await click(button("Add tags", "#dialog"));
  });
  // The search field had the focus when its Undo had nothing to do.
  await run('document.querySelector("#filter").focus()');
  for (let i = states.length - 2; i >= 0; i--) {
    await chord("z", ["undo"]);
    await sleep(800);
    expect("the files after undoing change " + (i + 1), JSON.stringify(all()) === JSON.stringify(states[i]), true);
  }
  for (let i = 1; i < states.length; i++) {
    await click('document.querySelector("#redo")');
    await sleep(800);
    expect("the files after redoing change " + i, JSON.stringify(all()) === JSON.stringify(states[i]), true);
  }
  // What is typed in the field is undone there first.
  await click('document.querySelector("#filter")');
  await type("x");
  await chord("z", ["undo"]);
  await sleep(500);
  expect("undoing in the search field", [await run('return document.querySelector("#filter").value'), JSON.stringify(all()) === JSON.stringify(states.at(-1))], ["", true]);
  // A file that changed since is never overwritten.
  fs.appendFileSync(page("two/page-2.md"), "Written elsewhere.\n");
  await sleep(500);
  await click('document.querySelector("#undo")');
  await sleep(600);
  expect("a file that changed since the change", fs.readFileSync(page("two/page-2.md"), "utf8").includes("Written elsewhere."), true);
  expect("what the message says", await run('return /changed since/.test(document.querySelector("#toasts").textContent)'), true);
  // The changes before it stay too.
  const stopped = JSON.stringify(all());
  await click('document.querySelector("#undo")');
  await sleep(600);
  expect("Undo again after a file changed", JSON.stringify(all()) === stopped, true);
  // The button says what it is about, also after typing in a field of the page.
  expect("the Undo button after a change to pages", await run('return document.querySelector("#undo").title.startsWith("Undo: ")'), true);
  await click('document.querySelector("#details label input")');
  await type("x");
  await sleep(100);
  expect("the Undo button after typing in the title", await run('return document.querySelector("#undo").title'), "Undo");
} catch (error) {
  failures.push(error.message);
}
await end("writing ok");
