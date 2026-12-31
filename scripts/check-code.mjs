// Code blocks in the visual editor in headless Chrome, with real clicks and keys: the list of languages is the one that
// redpen colors, and a new language or title changes nothing else in the block's first line.
// Usage: node scripts/check-code.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, send, run, size, press, open, until, expect, click, button, settled, end } = await editorCheck("code", 2);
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
  ["~~~~cobol", "~~~~zig", '~~~~zig title="New \\"one\\""'],
];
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
} catch (error) {
  expect("the check", error.message, "no error");
}
await end("code blocks ok");
