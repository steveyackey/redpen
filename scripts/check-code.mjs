// Code blocks in the visual editor in headless Chrome, with real clicks and keys: the list of languages is the one that
// redpen colors, and a new language or title changes nothing else in the block's first line.
// Usage: node scripts/check-code.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, send, run, size, press, open, until, expect, click, button, settled, end } = await editorCheck("code", 4);
const site = path.join(work, "site");
const page = "content/pages/code.md";
const file = path.join(site, page);
const read = () => fs.readFileSync(file, "utf8");
const soon = async (what, test) => { for (let i = 0; i < 100; i++) { if (test()) return; await sleep(50); } throw new Error(`this never happened: ${what}\n${read()}`); };
const field = (name) => `[...document.querySelectorAll("#details label.field")].find((one) => one.firstChild.textContent === ${JSON.stringify(name)})?.querySelector("input")`;
const values = `[...${field("Language")}.nextElementSibling.options].map((one) => one.value)`;
const note = 'document.querySelector("#details small[role=status]")';

/** First lines of blocks: as written, with the language `zig`, and with the title `New "one"` after that. */
const LINES = [
  ["```", "```zig", '```zig title="New \\"one\\""'],
  ["```js", "```zig", '```zig title="New \\"one\\""'],
  ['```rust title="a b.rs" {1,3} linenos=table', '```zig title="a b.rs" {1,3} linenos=table', '```zig title="New \\"one\\"" {1,3} linenos=table'],
  ["```python   {2}   title='it is \"so\"'", "```zig   {2}   title='it is \"so\"'", '```zig   {2}   title="New \\"one\\""'],
  ['```title="only.txt"', '```zig title="only.txt"', '```zig title="New \\"one\\""'],
  ["```title=main.go go", "```title=main.go zig", '```title="New \\"one\\"" zig'],
  ["```{1,3}", "```zig {1,3}", '```zig title="New \\"one\\"" {1,3}'],
  ["```title=it's go {1}", "```title=it's zig {1}", '```title="New \\"one\\"" zig {1}'],
  ['```title="a"rust', '```title="a"zig', '```title="New \\"one\\""zig'],
  ["```js{1, 3}", "```zig {1, 3}", '```zig title="New \\"one\\"" {1, 3}'],
  ["```linenos=table rust", "```zig linenos=table rust", '```zig title="New \\"one\\"" linenos=table rust'],
  ["``` rust {1}  ", "``` zig {1}  ", '``` zig title="New \\"one\\"" {1}  '],
  ["~~~~cobol", "~~~~zig", '~~~~zig title="New \\"one\\""'],
];
/** The same in lists and quotes: what is around the first line, the line, and what it becomes. Quotes, and code four spaces in, show no titles. */
const NESTED = [
  ["- one\n\n  ", 'rust title="a \\"b\\"" {1,3}', "\n  let x = 1;\n\n    y\n  ", "\n- two\n", 'zig title="a \\"b\\"" {1,3}', 'zig title="T" {1,3}'],
  ["1. one\n   ", "rust {1} linenos=table", "\n   let x = 1;\n   ", "\n\n   - deep\n\n     ```js\n     x\n     ```\n2. two\n", "zig {1} linenos=table", 'zig title="T" {1} linenos=table'],
  ["> hi\n>\n> ", 'rust title="a" {1}', "\n> let x = 1;\n> ", "\n>\n> more\n", 'zig title="a" {1}', null],
  ['{{< callout type="note" >}}\n- one\n\n  ', "rust {1}", "\n  let x = 1;\n  ", "\n{{< /callout >}}\n", "zig {1}", 'zig title="T" {1}'],
  // Marks inside a line of the code end nothing, so the fence stays as long as it is.
  ["", "js {1}", "\n  x = '```' + '~~~~'\n", "\n\nend\n", "zig {1}", 'zig title="T" {1}'],
  ["- one\n\n  ", "js {1}", "\n  x = '```' + '~~~~'\n  ", "\n\nend\n", "zig {1}", 'zig title="T" {1}'],
  ["> ", "js {1}", "\n> x = '```' + '~~~~'\n> ", "\n>\n> more\n\nend\n", "zig {1}", null],
  // Neither does a line that the file has here, whatever it looks like.
  ["", "js {1}", "\n    ```\n    ~~~~\nx\n", "\n\nend\n", "zig {1}", 'zig title="T" {1}'],
  ["10. one\n\n    ", "js {1}", "\n    \t```\n    \t~~~~\n    x\n    ", "\n\nend\n", "zig {1}", null],
  // Two blocks that are the same: the first one changes.
  ["- one\n\n  ", "rust {1}", "\n  let x = 1;\n  ", "\n- two\n\n  ```rust {1}\n  let x = 1;\n  ```\n", "zig {1}", 'zig title="T" {1}'],
].flatMap(([before, line, code, after, ...now]) => ["```", "~~~~"].map((fence) => [line, ...now].map((one) => one && before + fence + one + code + fence + after)));
const nest = (text) => "---\ntitle: Nested\n---\n\n" + text;
const source = (lines) => "---\ntitle: Code\n---\n\n" + lines.map((line, i) => `Block ${i}.\n\n${line}\nlet x${i} = 1;\n\n    two\n${/^[`~]+/.exec(line)[0]}\n`).join("\n");

/** Put the caret into the code of the block at `i`, as a click does, and wait for its details. */
const choose = async (i) => {
  const at = await run(`const f = document.querySelector("#page"), one = [...f.contentDocument.querySelectorAll("[data-rp-root] pre")][${i}]; one.scrollIntoView({ block: "center" }); const a = f.getBoundingClientRect(), r = one.getBoundingClientRect(); return { x: a.x + r.x + 30, y: a.y + r.y + r.height / 2 }`);
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
  await until(`block ${i} has details`, `return !!${field("Language")}`);
  await sleep(100);
};
const write = async (name, text) => {
  await click(field(name));
  await run(`${field(name)}.select()`);
  if (text) await send("Input.insertText", { text }); else await press("Backspace", "Backspace", 8);
  await press("Enter", "Enter", 13);
};

try {
  await size(1440, 1000);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  const lines = LINES.map((line) => line[0]);
  fs.writeFileSync(file, source(lines));
  await open(site, page);
  await settled(page);
  // Save sooner than for a person, so that the check does not wait for that after each change.
  await run('const later = window.setTimeout; window.setTimeout = (does, wait, ...rest) => later(does, wait === 800 ? 100 : wait, ...rest);');

  // ---- The list -----------------------------------------------------------------------
  await choose(1);
  const offered = await run(`return ${values}`);
  const known = fs.readFileSync(new URL("../src/code_rules.blood", import.meta.url), "utf8").match(/_NAMES: str = "[^"]+\|[^"]+"/g).flatMap((list) => list.slice(list.indexOf('"') + 1, -1).split("|")).map((names) => names.split(" ")[0]);
  expect("the languages are those of redpen", [...offered].sort(), known.sort());
  expect("the ones of this page come first", offered.slice(0, 3), ["go", "python", "rust"]);
  expect("a short name that has colors", await run(`return ${note}.hidden`), true);

  // ---- Only the language changes, then only the title -------------------------------------
  for (const [name, text, at] of [["Language", "zig", 1], ["Title", 'New "one"', 2]]) {
    for (let i = 0; i < LINES.length; i++) {
      await choose(i);
      await write(name, text);
      lines[i] = LINES[i][at];
      await soon(`${name} of ${LINES[i][0]}`, () => read() === source(lines));
      if (at === 2) expect(`the title in the field of ${LINES[i][0]}`, await run(`return ${field("Title")}.value`), text);
    }
  }

  // ---- Undo, and clearing both fields ---------------------------------------------------------
  await click('document.querySelector("#undo")');
  await soon("Undo", () => read().includes("~~~~zig\n"));
  await choose(2);
  await write("Title", "");
  await soon("no title", () => read().includes("\n```zig {1,3} linenos=table\n"));
  await write("Language", "");
  await soon("no language", () => read().includes("\n```{1,3} linenos=table\n"));

  // ---- A name without colors stays, and a slip has an offer --------------------------------------
  await write("Language", "pyhton");
  await soon("the name as typed", () => read().includes("\n```pyhton {1,3} linenos=table\n"));
  await until("the offer", `return !${note}.hidden && ${note}.textContent.includes("no colors for “pyhton”")`);
  if (process.env.SHOTS) { const { data } = await send("Page.captureScreenshot", {}); fs.writeFileSync(path.join(process.env.SHOTS, "code.png"), Buffer.from(data, "base64")); }
  await click(button("Use python", "#details"));
  await soon("the offered name", () => read().includes("\n```python {1,3} linenos=table\n"));
  await until("colors", 'return !![...document.querySelector("#page").contentDocument.querySelectorAll("[data-rp-root] pre")][2].querySelector("span")');
  await write("Language", "cobol");
  await until("a name that nobody mistyped", `return !${note}.hidden && ${note}.textContent.includes("no colors for “cobol”") && !${note}.querySelector("button")`);
  await write("Language", "text");
  await soon("plain text", () => read().includes("\n```text {1,3} linenos=table\n"));
  await sleep(200);
  expect("plain text needs no note", await run(`return ${note}.hidden`), true);

  // ---- The title right after the language, at several speeds, while the page is saved and colored ------
  for (const pause of [20, 150, 400]) {
    await write("Title", "");
    await write("Language", "rust");
    await soon("a start", () => read().includes("\n```rust {1,3} linenos=table\n"));
    await click(field("Language"));
    await run(`${field("Language")}.select()`);
    const type = async (text) => { for (const char of text) { await send("Input.insertText", { text: char }); await sleep(pause); } };
    await type("zig");
    await press("Tab", "Tab", 9);
    await type("main.zig");
    await press("Enter", "Enter", 13);
    await soon(`both fields, with ${pause} ms between keys`, () => read().includes('\n```zig title="main.zig" {1,3} linenos=table\n'));
  }

  // ---- In lists, quotes, and components, and in a file from Windows -----------------------------------------
  const pages = [...NESTED, [`${"```rust {1}\nlet x = 1;\n```\n"}`, `${"```zig {1}\nlet x = 1;\n```\n"}`, `${"```zig title=\"T\" {1}\nlet x = 1;\n```\n"}`].map((text) => text.replaceAll("\n", "\r\n"))];
  pages.forEach(([text], i) => fs.writeFileSync(path.join(site, `content/pages/nested-${i}.md`), nest(text)));
  await sleep(1500);
  for (const [i, [was, language, title]] of pages.entries()) {
    const at = `content/pages/nested-${i}.md`;
    const now = () => fs.readFileSync(path.join(site, at), "utf8");
    const becomes = async (what, text) => { for (let n = 0; n < 60 && now() !== nest(text); n++) await sleep(50); expect(`${what} in ${JSON.stringify(was)}`, now(), nest(text)); };
    await run(`location.hash = ${JSON.stringify("#" + at)}`);
    await settled(at);
    await choose(0);
    // Away and back: the block is colored again when the caret leaves it.
    if (was.endsWith("end\n")) {
      const end = await run('const f = document.querySelector("#page"), a = f.getBoundingClientRect(), r = [...f.contentDocument.querySelectorAll("[data-rp-root] > p")].at(-1).getBoundingClientRect(); return { x: a.x + r.x + 10, y: a.y + r.y + r.height / 2 }');
      for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...end, button: "left", clickCount: 1 });
      await until("the details of the block are gone", 'return !document.querySelector("#details .block-settings")');
      await sleep(300);
      await choose(0);
    }
    await write("Language", "zig");
    await becomes("language", language);
    if (title) { await write("Title", "T"); await becomes("title", title); } else expect("no field for a title that would not show", await run('return [...document.querySelectorAll("#details .block-settings label.field")].length'), 1);
    for (let n = title ? 2 : 1; n > 0; n--) { await sleep(60); await click('document.querySelector("#undo")'); }
    await becomes("Undo", was);
  }

  // ---- Code that would end its own block, as it is typed or pasted -----------------------------------------------
  for (const [i, [before, lead, line]] of [["", "", "```"], ["", "", "\u00a0```"], ["- one\n\n  ", "  ", "\t```"], ["> ", "> ", "\t```"], ["> ", "> ", " \t```  "]].entries()) {
    const at = `content/pages/ends-${i}.md`;
    const now = () => fs.readFileSync(path.join(site, at), "utf8");
    fs.writeFileSync(path.join(site, at), nest(`${before}\`\`\`js\n${lead}z\n${lead}\`\`\`\n\nend\n`));
    await sleep(700);
    await run(`location.hash = ${JSON.stringify("#" + at)}`);
    await settled(at);
    await choose(0);
    await press("End", "End", 35);
    for (const text of [line, "b"]) { await press("Enter", "Enter", 13); await send("Input.insertText", { text }); }
    const wanted = nest(`${before}\`\`\`\`js\n${lead}z\n${lead}${line}\n${lead}b\n${lead}\`\`\`\`\n\nend\n`);
    for (let n = 0; n < 60 && now() !== wanted; n++) await sleep(50);
    expect(`a longer fence around ${JSON.stringify(before + line)}`, now(), wanted);
  }

  // ---- Indented code in a list has no first line, and may look like a fence -----------------------------------
  fs.writeFileSync(path.join(site, "content/pages/plain.md"), nest("- one\n\n      ```js\n      x\n      ```\n"));
  await sleep(700);
  await run('location.hash = "#content/pages/plain.md"');
  await settled("content/pages/plain.md");
  const at = await run('const f = document.querySelector("#page"), a = f.getBoundingClientRect(), r = f.contentDocument.querySelector("[data-rp-root] pre").getBoundingClientRect(); return { x: a.x + r.x + 30, y: a.y + r.y + r.height / 2 }');
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
  await until("the way to change it", 'return document.querySelector("#details .block-settings")?.textContent.includes("Switch to Markdown")');
} catch (error) {
  expect("the check", error.message, "no error");
}
await end("code blocks ok");
