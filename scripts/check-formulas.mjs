// Formulas in the visual editor, in headless Chrome with real clicks and keys: typing, inserting, changing and deleting
// them, and what the file says after each.
// Usage: node scripts/check-formulas.mjs path/to/redpen   (CHROME=path/to/chrome for another browser, SHOTS=folder for pictures)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, failures, send, on, run, size, press, open, until, expect, settled, end } = await editorCheck("formulas", 3);
const site = path.join(work, "site");
const HEAD = "---\ntitle: Formulas\n---\n\n";
const file = path.join(site, "content/pages/sums.md");
const read = () => fs.readFileSync(file, "utf8").replace(HEAD, "");
const FRAME = 'const f = document.querySelector("#page"), d = f.contentDocument, root = d.querySelector("[data-rp-root]");';
const errors = [];
on("Runtime.exceptionThrown", ({ exceptionDetails }) => errors.push(exceptionDetails.exception?.description ?? exceptionDetails.text));
const type = async (text) => { for (const char of text) { await send("Input.insertText", { text: char }); await sleep(10); } };
const says = async (what, wanted) => { for (let i = 0; i < 60; i++) { if (read() === wanted) return; await sleep(50); } failures.push(`--- ${what}\n${read()}\n--- wanted\n${wanted}`); };
const caret = (words) => run(`${FRAME}
  const walk = d.createTreeWalker(root, 4); let at = -1; while (at < 0 && walk.nextNode()) at = walk.currentNode.data.indexOf(${JSON.stringify(words)});
  f.contentWindow.focus(); walk.currentNode.parentElement.closest('[contenteditable="true"]').focus(); d.getSelection().collapse(walk.currentNode, at + ${words.length}); return 1`);
const clickFormula = async (i) => {
  const at = await run(`${FRAME} const one = root.querySelectorAll("rp-inline[data-rp-formula]")[${i}]; one.scrollIntoView({ block: "center", behavior: "instant" }); const a = f.getBoundingClientRect(), r = (one.querySelector("math") ?? one).getBoundingClientRect(); return { x: a.x + r.x + r.width / 2, y: a.y + r.y + r.height / 2 }`);
  for (const kind of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type: kind, ...at, button: "left", clickCount: 1 });
};
const box = 'document.querySelector("#tools textarea")';
const writing = () => until("the box for the formula", `return document.activeElement === ${box} && ${box}.checkVisibility()`);
const enter = () => press("Enter", "Enter", 13);
const drawn = (what, count) => until(what, `${FRAME} return root.querySelectorAll("rp-inline[data-rp-formula] math").length === ${count}`);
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
  fs.writeFileSync(settings, plain + "\nformulas: true\n");
  fs.writeFileSync(file, HEAD + "Alpha one.\n\nBeta two.\n");
  await open(site, "content/pages/sums.md");
  await settled("content/pages/sums.md");
  await send("Runtime.enable", {});

  // ---- Typed in the text -----------------------------------------------------------
  await caret("one");
  await type(" is $x^2$ here");
  await drawn("a typed formula", 1);
  await says("a typed formula", "Alpha one is $x^2$ here.\n\nBeta two.\n");

  // ---- From the menu, with a mistake on the way ------------------------------------
  await caret("two.");
  await type(" /formula");
  await until("the menu", 'return !document.querySelector("#menu").hidden && /Formula/.test(document.querySelector("#menu").textContent)');
  await enter();
  await writing();
  await type("\\frac{a}{b");
  await until("what is wrong", 'return /not closed/.test(document.querySelector("#tools .problem").textContent)');
  await shot("formula-mistake");
  await type("}");
  await until("no mistake", 'return document.querySelector("#tools .problem").textContent === ""');
  await drawn("the formula of the menu", 2);
  await shot("formula-writing");
  await enter();
  await type(" end");
  await says("a formula from the menu", "Alpha one is $x^2$ here.\n\nBeta two. $\\frac{a}{b}$ end\n");

  // ---- Clicked, changed, and put on its own line ------------------------------------
  await clickFormula(0);
  await writing();
  await type("+1");
  await run('[...document.querySelectorAll("#tools button")].find((one) => /own line/.test(one.textContent)).click(); return 1');
  await says("changed", "Alpha one is $$x^2+1$$ here.\n\nBeta two. $\\frac{a}{b}$ end\n");
  await enter();

  // ---- Money stays money ------------------------------------------------------------
  await start("Costs of things.\n");
  await caret("things");
  await type(" are $5 or $10 and $");
  await says("money", "Costs of things are \\$5 or \\$10 and \\$.\n");
  await sleep(300);
  await start("It costs \\$5 and \\$x.\n");
  await caret("It");
  await type("em");
  await says("signs stay signs", "Item costs \\$5 and \\$x.\n");

  // ---- Text around formulas changes, and they stay ------------------------------------
  const long = "Gamma\n\n> Quote\n> $$\n> a\n>\n> b\n> $$\n".replace(">\n", "");
  await start(long + "\n| a | b |\n| --- | --- |\n| $\\|x\\|$ | two |\n");
  await drawn("formulas in a quote and a table", 2);
  await caret("Gamma");
  await type("s");
  await says("other blocks", "Gammas" + long.slice(5) + "\n| a | b |\n| --- | --- |\n| $\\|x\\|$ | two |\n");
  await caret("two");
  await type("!");
  await says("its cell", "Gammas" + long.slice(5) + "\n| a | b |\n| --- | --- |\n| $\\|x\\|$ | two! |\n");
  await caret("Quote");
  await type("d");
  await sleep(900);
  // The browser may drop the line break, and then the formula stands in the line.
  if (!/^Gammas\n\n> Quoted(\n> )?\$\$(\n> a\n> b\n> |a b)\$\$\n/.test(read())) failures.push("--- the quote\n" + read());

  // ---- Right behind a word, a sign for money, and another formula ------------------------
  await start("Words the end.\n\n- Tea \n- Milk \n");
  await caret("the");
  await type("$x$");
  await drawn("a formula behind a word", 1);
  await type("$y$");
  await drawn("two next to each other", 2);
  await type(" US$");
  await caret("Tea");
  await type(" $5");
  await caret("Milk");
  await type(" 10$");
  await says("close together", "Words the$x$$y$ US$ end.\n\n- Tea $5\n- Milk 10$\n");
  await sleep(600);
  await drawn("only the two", 2);

  // ---- What would end a formula early, in a heading ----------------------------------------
  await start("## Head $x$ tail\n\nText $y$.\n");
  await drawn("one in a heading", 2);
  await clickFormula(0);
  await writing();
  await run('[...document.querySelectorAll("#tools button")].find((one) => /own line/.test(one.textContent)).click(); return 1');
  await press("Enter", "Enter", 13, 8);
  await type("+z");
  await says("in a heading", "## Head $$x +z$$ tail\n\nText $y$.\n");
  await enter();
  await clickFormula(1);
  await writing();
  await type(" \\text{`a'} % note");
  await press("Enter", "Enter", 13, 8);
  await type("+ b");
  await says("quotes and a comment", "## Head $$x +z$$ tail\n\nText $y \\text{\u2018a'} + b$.\n");
  await until("no mistake in it", 'return document.querySelector("#tools .problem").textContent === ""');
  await type("\\");
  await until("a last backslash", 'return /can.t be read|missing/.test(document.querySelector("#tools .problem").textContent)');
  await press("Backspace", "Backspace", 8);
  await enter();
  await says("without it", "## Head $$x +z$$ tail\n\nText $y \\text{\u2018a'} + b$.\n");

  // ---- In front of a formula, behind other text -----------------------------------------------
  await start("$q$ quite\n\nLime $x$ rest.\n\n$$a\n- b$$\n");
  await drawn("three", 3);
  await caret("quite");
  await press("Home", "Home", 36);
  await type("So ");
  await clickFormula(1);
  await writing();
  await run('[...document.querySelectorAll("#tools button")].find((one) => /own line/.test(one.textContent)).click(); return 1');
  await press("Enter", "Enter", 13, 8);
  await type("+ y");
  await enter();
  await says("in front and in the middle", "So $q$ quite\n\nLime $$x + y$$ rest.\n\n$$a\n- b$$\n");
  await clickFormula(1);
  await writing();
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "a", code: "KeyA", windowsVirtualKeyCode: 65, modifiers: 2, commands: ["selectAll"] });
  await type("% c");
  await enter();
  await says("only a comment", "So $q$ quite\n\nLime rest.\n\n$$a\n- b$$\n");

  await start("Lumpy $$a % why\n= b$$ tail\n");
  await drawn("one with a comment", 1);
  await caret("tail");
  await type("s");
  await says("a comment stays", "Lumpy $$a % why\n= b$$ tails\n");

  // ---- How columns stand -------------------------------------------------------------------
  await start("Sums\n\n$$\n\\begin{aligned} a+b+c &= 1 \\\\ d &= e+f+g \\end{aligned}\n$$\n");
  await drawn("aligned", 1);
  const edges = await run(`${FRAME} return [...root.querySelectorAll("mtr")].map((row) => [...row.children].map((cell) => { const r = d.createRange(); r.selectNodeContents(cell); const a = cell.getBoundingClientRect(), all = [...cell.children].map((one) => one.getBoundingClientRect()); return [Math.round(a.right - Math.max(...all.map((one) => one.right))), Math.round(Math.min(...all.map((one) => one.left)) - a.left)]; }))`);
  if (Math.abs(edges[0][0][0] - edges[1][0][0]) > 1 || Math.abs(edges[0][1][1] - edges[1][1][1]) > 1) failures.push("the sides of an equation don't line up: " + JSON.stringify(edges));

  // ---- Deleted ------------------------------------------------------------------------
  await start("Delta $y$ rest.\n");
  await drawn("the last formula", 1);
  await clickFormula(0);
  await writing();
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "a", code: "KeyA", windowsVirtualKeyCode: 65, modifiers: 2, commands: ["selectAll"] });
  await press("Backspace", "Backspace", 8);
  await enter();
  await says("an empty formula goes away", "Delta rest.\n");

  // ---- Without the setting, dollar signs are text --------------------------------------
  await sleep(700);
  fs.writeFileSync(settings, plain);
  await start("Omega one.\n");
  await until("the setting is gone", "return app.site.formulas === null").catch(() => {});
  await caret("one");
  await type(" $x$ and $5");
  await says("no setting", "Omega one $x$ and $5.\n");
  await type(" /formula");
  await sleep(300);
  if (await menuHas("x\\^2")) failures.push("the menu offers formulas without the setting");
  expect("errors in the page", errors, []);
} catch (error) {
  failures.push(String(error.stack ?? error));
  await shot("formulas-failed");
}
await end("ok: formulas can be typed, inserted, changed, and deleted in the visual editor");
