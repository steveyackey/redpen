// Footnotes in the visual editor, in headless Chrome with real clicks and keys: adding, writing, moving, copying and
// deleting them, and what the file says after each.
// Usage: node scripts/check-footnotes.mjs path/to/redpen   (CHROME=path/to/chrome for another browser, SHOTS=folder for pictures)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, failures, send, on, run, size, press, open, until, expect, click, row, button, settled, end } = await editorCheck("footnotes", 2);
const site = path.join(work, "site");
const HEAD = "---\ntitle: Notes\n---\n\n";
const file = (name) => path.join(site, "content/pages", name);
const read = (name = "notes.md") => fs.readFileSync(file(name), "utf8").replace(HEAD, "");
const FRAME = 'const f = document.querySelector("#page"), d = f.contentDocument, root = d.querySelector("[data-rp-root]");';
const errors = [];
on("Runtime.exceptionThrown", ({ exceptionDetails }) => errors.push(exceptionDetails.exception?.description ?? exceptionDetails.text));
const type = async (text) => { for (const char of text) { await send("Input.insertText", { text: char }); await sleep(10); } };
/** Wait until the file says this, and nothing else. */
const says = async (what, wanted, name) => { for (let i = 0; i < 60; i++) { if (read(name) === wanted) return; await sleep(50); } failures.push(`--- ${what}\n${read(name)}\n--- wanted\n${wanted}`); };
/** The numbers in the text and on the notes, as the page shows them. */
const numbers = () => run(FRAME + 'return [[...root.querySelectorAll("rp-inline[data-rp-note]")], [...root.querySelectorAll(".rp-note-mark")]].map((all) => all.map((one) => one.textContent + (one.matches(".rp-loose") || one.querySelector(".rp-loose") ? "?" : "")).join(" ")).join(" | ")');
/** Put the caret behind some words, or select from there to behind others. */
const caret = (words, to) => run(`${FRAME}
  const find = (words) => { const walk = d.createTreeWalker(root, 4); while (walk.nextNode()) { const at = walk.currentNode.data.indexOf(words); if (at >= 0) return [walk.currentNode, at + words.length]; } throw new Error("no " + words); };
  const [node, at] = find(${JSON.stringify(words)}), [last, end] = ${to ? `find(${JSON.stringify(to)})` : "[node, at]"};
  f.contentWindow.focus(); node.parentElement.closest('[contenteditable="true"]').focus(); d.getSelection().setBaseAndExtent(node, at, last, end); return 1`);
/** Click the number at `i`. */
const clickNumber = async (i) => {
  const at = await run(`${FRAME} const one = root.querySelectorAll("rp-inline[data-rp-note]")[${i}]; one.scrollIntoView({ block: "center", behavior: "instant" }); const a = f.getBoundingClientRect(), r = one.querySelector("sup").getBoundingClientRect(); return { x: a.x + r.x + r.width / 2, y: a.y + r.y + r.height / 2 }`);
  for (const kind of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type: kind, ...at, button: "left", clickCount: 1 });
};
const box = 'document.querySelector("#tools textarea")';
const writing = () => until("the box for the note", `return document.activeElement === ${box} && ${box}.checkVisibility()`);
const enter = () => press("Enter", "Enter", 13);
const chord = async (key, command) => { await send("Input.dispatchKeyEvent", { type: "keyDown", key, code: "Key" + key.toUpperCase(), windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0), modifiers: 2, ...(command && { commands: [command] }) }); await send("Input.dispatchKeyEvent", { type: "keyUp", key, code: "Key" + key.toUpperCase(), windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0), modifiers: 2 }); await sleep(250); };
const shot = async (name) => { if (process.env.SHOTS) { const { data } = await send("Page.captureScreenshot", {}); fs.writeFileSync(path.join(process.env.SHOTS, name + ".png"), Buffer.from(data, "base64")); } };
/** Start again with another text. */
const start = async (body, name = "notes.md") => {
  await sleep(700);
  fs.writeFileSync(file(name), HEAD + body);
  await until("the new text", `${FRAME} return root.textContent.includes(${JSON.stringify(/\w+/.exec(body)[0])})`);
  await sleep(500);
};
const insert = async () => { await type(" /footnote"); await until("the menu", 'return !document.querySelector("#menu").hidden && /Footnote/.test(document.querySelector("#menu").textContent)'); await enter(); await writing(); };

try {
  await size(1280, 900);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  fs.writeFileSync(file("notes.md"), HEAD + "Alpha one.\n\nBeta two.\n");
  fs.writeFileSync(file("other.md"), HEAD.replace("Notes", "Other") + "Other words[^1].\n\n[^1]: Theirs.\n");
  await open(site, "content/pages/notes.md");
  await settled("content/pages/notes.md");
  await send("Runtime.enable", {});

  // ---- Adding one, and one before it (FA1) ---------------------------------------
  await caret("two.");
  await insert();
  await type("Second *note*.");
  await shot("footnote-writing");
  await enter();
  await sleep(100);
  await type("Go on");
  await says("a footnote", "Alpha one.\n\nBeta two.[^1] Go on\n\n[^1]: Second *note*.\n");
  await caret("Alpha");
  await insert();
  await type("First");
  await press("Enter", "Enter", 13, 8);
  await enter();
  await says("a footnote before the other", "Alpha[^2] one.\n\nBeta two.[^1] Go on\n\n[^1]: Second *note*.\n\n[^2]: First\n");
  expect("numbers in the order of the text", await numbers(), "1 2 | 2 1");
  await shot("footnotes");

  // ---- Nothing written: nothing stays ---------------------------------------------------
  await caret("Go on");
  await insert();
  await press("Escape", "Escape", 27);
  await sleep(100);
  await type("!");
  await says("an empty footnote goes away", "Alpha[^2] one.\n\nBeta two.[^1] Go on!\n\n[^1]: Second *note*.\n\n[^2]: First\n".replace("Go on!", "Go on !"));

  // ---- Changing one from its number, and in place ------------------------------------------
  await start("Gamma[^a] and[^b].\n\n[^a]: Old.\n[^b]: Long.\n\n    Two *parts*.\n");
  expect("names from the file have numbers", await numbers(), "1 2 | 1 2");
  await clickNumber(1);
  await writing();
  expect("the Markdown of the note", await run(`return ${box}.value`), "Long.\n\nTwo *parts*.");
  await press("Escape", "Escape", 27);
  await clickNumber(0);
  await writing();
  await run(`${box}.select()`);
  await type("New [link](/).");
  await enter();
  await says("a note changed from its number", "Gamma[^a] and[^b].\n\n[^a]: New [link](/).\n[^b]: Long.\n\n    Two *parts*.\n");
  await caret("parts");
  await type(" more");
  await says("a note changed in place", "Gamma[^a] and[^b].\n\n[^a]: New [link](/).\n[^b]: Long.\n\n    Two *parts more*.\n");

  // ---- Deleting the number (FN1) --------------------------------------------------------------
  await caret(" and");
  await press("Backspace", "Backspace", 8); await press("Backspace", "Backspace", 8); await press("Backspace", "Backspace", 8); await press("Backspace", "Backspace", 8);
  await press("Backspace", "Backspace", 8);
  await sleep(100);
  if (await run(FRAME + 'return root.querySelectorAll("rp-inline[data-rp-note]").length === 2')) await press("Backspace", "Backspace", 8);
  await says("only the number goes", "Gamma[^b].\n\n[^a]: New [link](/).\n[^b]: Long.\n\n    Two *parts more*.\n");
  expect("the note without a number shows", await numbers(), "1 | a? 1");
  await shot("footnote-lost");
  await click(button("Delete the note", "#toasts"));
  await says("the note goes too", "Gamma[^b].\n\n[^b]: Long.\n\n    Two *parts more*.\n");
  await clickNumber(0);
  await writing();
  await click(button("Remove", "#tools"));
  await says("Remove takes both", "Gamma.\n");
  await click('document.querySelector("#undo")');
  await says("Undo brings both back", "Gamma[^b].\n\n[^b]: Long.\n\n    Two *parts more*.\n");

  // ---- Typed by hand (FF1) --------------------------------------------------------------------------
  await start("Delta.\n");
  await caret("Delta.");
  await type("[^1] x [^a-z] y");
  await says("a typed number", "Delta.[^1] x \\[^a-z] y\n");
  expect("a number without a note", await numbers(), "1? | ");
  await clickNumber(0);
  await writing();
  await type("Now.");
  await enter();
  await says("a note for it", "Delta.[^1] x \\[^a-z] y\n\n[^1]: Now.\n");
  await caret("] y");
  await type(" [^1]");
  await says("the same note again", "Delta.[^1] x \\[^a-z] y [^1]\n\n[^1]: Now.\n");
  expect("the same number again", await numbers(), "1 1 | 1");

  // ---- Copying to another page, where the name is taken ---------------------------------------------------
  await start("Epsilon[^1] end.\n\nLast.\n\n[^1]: Mine.\n");
  await caret("Epsil", " end");
  await chord("c", "copy");
  await caret("Last.");
  await chord("v", "paste");
  await says("pasted on the same page", "Epsilon[^1] end.\n\nLast.on[^1] end\n\n[^1]: Mine.\n");
  await click(row("Other"));
  await settled("content/pages/other.md");
  await caret(" words");
  await chord("v", "paste");
  await says("pasted on another page", HEAD.replace("Notes", "Other") + "Other wordson[^2] end[^1].\n\n[^1]: Theirs.\n\n[^2]: Mine.\n", "other.md");
  expect("numbers after pasting", await numbers(), "1 2 | 2 1");

  // ---- Moving a block, and keys in and around the notes ----------------------------------------------------------
  await click(row("Notes"));
  await settled("content/pages/notes.md");
  await start("Eta[^x].\n\nTheta[^y].\n\n[^x]: Ex.\n[^y]: Why.\n");
  await caret("Eta");
  await press("ArrowDown", "ArrowDown", 40, 1 + 8);
  await says("a paragraph moved down", "Theta[^y].\n\nEta[^x].\n\n[^x]: Ex.\n[^y]: Why.\n");
  expect("numbers after moving", await numbers(), "1 2 | 2 1");
  await caret("Ex.");
  await enter();
  await type("More");
  await says("a second paragraph", "Theta[^y].\n\nEta[^x].\n\n[^x]: Ex.\n\n    More\n[^y]: Why.\n");
  await enter(); await enter();
  await sleep(700);
  const left = read();
  if (!left.startsWith("Theta[^y].\n\nEta[^x].\n\n[^x]: Ex.\n\n    More\n") || !left.includes("[^y]: Why.")) failures.push("Enter twice in a note: " + left);
  await start("Iota[^1].\n\n[^1]: Note.\n");
  await run(FRAME + 'const t = root.querySelector("section p").firstChild; t.parentElement.closest(\'[contenteditable="true"]\').focus(); d.getSelection().collapse(t, 0)');
  await press("Backspace", "Backspace", 8);
  await sleep(700);
  expect("Backspace at the start of a note", read(), "Iota[^1].\n\n[^1]: Note.\n");
  // Everything at once.
  await caret("Iota");
  await chord("a", "selectAll");
  await press("Backspace", "Backspace", 8);
  await sleep(700);
  await click('document.querySelector("#undo")');
  await says("all deleted, and undone", "Iota[^1].\n\n[^1]: Note.\n");
  expect("the numbers are back", await numbers(), "1 | 1");
  // Heading and list texts take one too.
  await start("## Kappa\n\n- Item\n");
  await caret("Kappa");
  await insert();
  await type("On a heading");
  await enter();
  await caret("Item");
  await insert();
  await type("In a list");
  await enter();
  await says("in a heading and a list", "## Kappa[^1]\n\n- Item[^2]\n\n[^1]: On a heading\n\n[^2]: In a list\n");

  expect("errors in the page", errors, []);
} catch (error) {
  failures.push(error.stack ?? String(error));
  await shot("footnote-failed");
}
await end("ok: footnotes can be added, written, copied, and deleted in the visual editor");
