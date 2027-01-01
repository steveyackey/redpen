// Diagrams in the visual editor, in headless Chrome with real clicks and keys: seeing, changing, and inserting them, a
// mistake in one, and what the file says after each.
// Usage: node scripts/check-diagrams.mjs path/to/redpen   (CHROME=path/to/chrome for another browser, SHOTS=folder for pictures)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, failures, send, on, run, size, press, open, until, expect, settled, end } = await editorCheck("diagrams", 3);
const site = path.join(work, "site");
const HEAD = "---\ntitle: Diagrams\n---\n\n";
const file = path.join(site, "content/pages/flows.md");
const read = () => fs.readFileSync(file, "utf8").replace(HEAD, "");
const FRAME = 'const f = document.querySelector("#page"), d = f.contentDocument, root = d.querySelector("[data-rp-root]");';
const errors = [];
on("Runtime.exceptionThrown", ({ exceptionDetails }) => errors.push(exceptionDetails.exception?.description ?? exceptionDetails.text));
const type = async (text) => { for (const char of text) { await send("Input.insertText", { text: char }); await sleep(10); } };
const says = async (what, wanted) => { for (let i = 0; i < 60; i++) { if (read() === wanted) return; await sleep(50); } failures.push(`--- ${what}\n${read()}\n--- wanted\n${wanted}`); };
const caret = (words) => run(`${FRAME}
  const walk = d.createTreeWalker(root, 4); let at = -1; while (at < 0 && walk.nextNode()) at = walk.currentNode.data.indexOf(${JSON.stringify(words)});
  f.contentWindow.focus(); walk.currentNode.parentElement.closest('[contenteditable="true"]').focus(); d.getSelection().collapse(walk.currentNode, at + ${words.length}); return 1`);
const enter = () => press("Enter", "Enter", 13);
const click = async (selector, i = 0) => {
  const at = await run(`${FRAME} const one = root.querySelectorAll(${JSON.stringify(selector)})[${i}]; one.scrollIntoView({ block: "center", behavior: "instant" }); const a = f.getBoundingClientRect(), r = one.getBoundingClientRect(); return { x: a.x + r.x + r.width / 2, y: a.y + r.y + r.height / 2 }`);
  for (const kind of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type: kind, ...at, button: "left", clickCount: 1 });
};
const DRAWING = "pre[data-rp-diagram=drawn] svg";
/** The words in the drawings of the page. */
const shows = (what, wanted) => until(what, `${FRAME} return [...root.querySelectorAll(${JSON.stringify(DRAWING)})].map((one) => [...one.querySelectorAll("text")].map((text) => text.textContent).join(" ")).join(" | ") === ${JSON.stringify(wanted)}`);
const codeSeen = () => run(`${FRAME} return [...root.querySelectorAll("pre[data-rp-diagram] code")].map((one) => one.getBoundingClientRect().height > 20)`);
const shot = async (name) => { if (process.env.SHOTS) { const { data } = await send("Page.captureScreenshot", {}); fs.writeFileSync(path.join(process.env.SHOTS, name + ".png"), Buffer.from(data, "base64")); } };
const start = async (body) => {
  // What is on the screen is saved, and nobody merges it with the next text.
  await sleep(700);
  await until("everything is saved", `return document.querySelector("#status").textContent === "Saved"`);
  await sleep(300);
  fs.writeFileSync(file, HEAD + body);
  await until("the new text", `${FRAME} return root.textContent.includes(${JSON.stringify(/\w+/.exec(body)[0])})`);
  await sleep(500);
};
const menuHas = (word) => run(`return new RegExp(${JSON.stringify(word)}).test(document.querySelector("#menu").textContent)`);

try {
  await size(1280, 900);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  const settings = path.join(site, "site.yaml");
  const plain = fs.readFileSync(settings, "utf8");
  fs.writeFileSync(settings, plain + "\ndiagrams: true\n");
  const one = "```mermaid\nflowchart LR\n  A[Left] --> B[Right]\n```\n";
  fs.writeFileSync(file, HEAD + "Alpha one.\n\n" + one + "\nBeta two.\n");
  await open(site, "content/pages/flows.md");
  await settled("content/pages/flows.md");
  await send("Runtime.enable", {});

  // ---- A page with one ---------------------------------------------------------------
  await shows("the drawing", "Left Right");
  expect("its code is out of sight", await codeSeen(), [false]);
  await shot("diagram-reading");
  await caret("one");
  await type("s");
  await says("text beside it", "Alpha ones.\n\n" + one + "\nBeta two.\n");

  // ---- Clicked and changed ------------------------------------------------------------
  await click(DRAWING);
  await until("the code", `${FRAME} return d.activeElement.tagName === "CODE"`);
  expect("its code shows", await codeSeen(), [true]);
  await type("\n  B --> C[End]");
  await shows("the drawing follows", "Left Right End");
  await shot("diagram-writing");
  const two = one.replace("]\n```", "]\n  B --> C[End]\n```");
  await says("changed", "Alpha ones.\n\n" + two + "\nBeta two.\n");

  // ---- A mistake, and out of it -----------------------------------------------------------
  await type("\n  C --> D[Oops");
  await until("what is wrong", `${FRAME} return /can.t be drawn: line 4:/.test(root.querySelector(".rp-mistake")?.textContent)`);
  await shot("diagram-mistake");
  await caret("two");
  await sleep(600);
  expect("code with a mistake stays in sight", await codeSeen(), [true]);
  await says("a mistake is kept", "Alpha ones.\n\n" + two.replace("End]\n", "End]\n  C --> D[Oops\n") + "\nBeta two.\n");
  await caret("Oops");
  await type("]");
  await shows("mended", "Left Right End Oops");
  const three = two.replace("End]\n", "End]\n  C --> D[Oops]\n");
  await caret("two");
  await until("the code goes", `${FRAME} return root.querySelector("pre[data-rp-diagram] code").getBoundingClientRect().height < 20`);
  await shows("still drawn", "Left Right End Oops");

  // ---- With the keyboard alone --------------------------------------------------------
  await press("Home", "Home", 36);
  await press("ArrowUp", "ArrowUp", 38);
  await until("the caret in the code", `${FRAME} return d.activeElement.tagName === "CODE"`);
  expect("its code shows again", await codeSeen(), [true]);
  await press("ArrowDown", "ArrowDown", 40);
  await until("the caret behind it", `${FRAME} return d.activeElement === root`);

  // ---- From the menu, and taken back ------------------------------------------------------
  await caret("two.");
  await type(" /diagram");
  await until("the menu", 'return !document.querySelector("#menu").hidden && /Diagram/.test(document.querySelector("#menu").textContent)');
  await press("Enter", "Enter", 13);
  await shows("one from the menu", "Left Right End Oops | Start End");
  await says("from the menu", "Alpha ones.\n\n" + three + "\nBeta two.\n\n" + one.replace("Left", "Start").replace("Right", "End"));
  await caret("Alpha");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "z", code: "KeyZ", windowsVirtualKeyCode: 90, modifiers: 2 });
  await says("taken back", "Alpha ones.\n\n" + three + "\nBeta two. /diagram\n");

  // ---- In a list and with a title ------------------------------------------------------------
  const nested = "Gamma\n\n- Item\n\n  ```mermaid\n  pie\n    \"Ham\" : 1\n  ```\n\n```mermaid title=\"How it goes\"\nsequenceDiagram\n  A->>B: Hello\n```\n";
  await start(nested);
  await until("two drawings", `${FRAME} return root.querySelectorAll(${JSON.stringify(DRAWING)}).length === 2`);
  await shot("diagram-nested");
  await caret("Gamma");
  await type("s");
  await says("both stay", nested.replace("Gamma", "Gammas"));
  await click(DRAWING, 1);
  await type(" you");
  await says("the one with a title", nested.replace("Gamma", "Gammas").replace("Hello", "Hello you"));

  // ---- Undo right behind the last words --------------------------------------------------------
  await start("Delta\n\n" + one);
  await shows("the next one", "Left Right");
  await click(DRAWING);
  await until("the code", `${FRAME} return d.activeElement.tagName === "CODE"`);
  await type("\n  B --> C");
  await sleep(750);
  await type("\n  C --> Q[Late]");
  await shows("all of it", "Left Right C Late");
  const undo = () => send("Input.dispatchKeyEvent", { type: "keyDown", key: "z", code: "KeyZ", windowsVirtualKeyCode: 90, modifiers: 2 });
  await undo();
  await until("the drawing goes with the code", `${FRAME} const pre = root.querySelector("pre"), words = [...pre.querySelectorAll("svg text")].map((text) => text.textContent).join(" "); return !/Late/.test(pre.querySelector("code").textContent) && !/Late/.test(words) && /B --> C/.test(pre.querySelector("code").textContent) === / C$/.test(words)`);

  // ---- Another language, and back ----------------------------------------------------------
  const language = async (name) => {
    await click("pre code");
    const field = '[...document.querySelectorAll("#details label")].find((one) => one.textContent.trim().startsWith("Language"))?.querySelector("input")';
    await until("the language", `return !!${field}`);
    await run(`const field = ${field}; field.focus(); field.value = ${JSON.stringify(name)}; field.dispatchEvent(new Event("change")); return 1`);
  };
  await start("Kappa\n\n" + one);
  await shows("one more", "Left Right");
  await click(DRAWING);
  await language("text");
  await until("plain code again", `${FRAME} const pre = root.querySelector("pre"); return !pre.querySelector("svg") && pre.querySelector("code").getBoundingClientRect().height > 20`);
  await says("as text", "Kappa\n\n" + one.replace("mermaid", "text"));
  await language("mermaid");
  await shows("a diagram again", "Left Right");
  await says("as a diagram", "Kappa\n\n" + one);
  await run('document.activeElement.blur(); return 1');
  await caret("Kappa");

  // ---- Without the setting, it is code ---------------------------------------------------
  await sleep(700);
  fs.writeFileSync(settings, plain);
  await start("Omega one.\n\n" + one);
  await until("no drawing", `${FRAME} return root.querySelector("pre") && !root.querySelector("pre svg")`);
  await caret("one.");
  await type(" /diagram");
  await sleep(300);
  if (await menuHas("In Mermaid")) failures.push("the menu offers diagrams without the setting");
  expect("errors in the page", errors, []);
} catch (error) {
  failures.push(String(error.stack ?? error));
  await shot("diagrams-failed");
}
await end("ok: diagrams can be seen, written, and mended in the visual editor");
