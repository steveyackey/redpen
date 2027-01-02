// Writing in the visual editor on a phone: the row of tools above the keyboard, the menus that open there, and the bar
// at the top. The files say whether each tool did its work. The keyboard is only played: no browser on a computer has one.
// Usage: node scripts/check-phone.mjs path/to/redpen   (CHROME=path/to/chrome for another browser, SHOTS=folder for pictures)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, failures, send, run, size, press, open, until, expect, click, button, settled, end } = await editorCheck("phone", 3);
const site = path.join(work, "site");
const post = path.join(site, "content/posts/trip.md");
const text = () => fs.readFileSync(post, "utf8").replace(/^---\n[^]*?\n---\n/, "").trim();
const type = (words) => send("Input.insertText", { text: words });
const enter = () => press("Enter", "Enter", 13);
const inFrame = (body) => `const page = document.querySelector("#page").contentDocument; ${body}`;
const soon = async (what, test) => { for (let i = 0; i < 100; i++) { if (test()) return; await sleep(50); } throw new Error(`this never happened: ${what}\n${text()}`); };
const tool = (name) => click(`document.querySelector('#tools button[aria-label="${name}"]')`);
const tools = () => run('return document.querySelector("#tools").hidden ? [] : [...document.querySelectorAll("#tools button")].map((one) => one.getAttribute("aria-label"))');
/** Click the end of the line with `words`. */
const tap = async (words) => {
  const at = await until(words, inFrame(`const e = [...page.querySelectorAll("[data-rp-root] :is(p, li, h2, td, pre)")].find((one) => one.textContent.includes(${JSON.stringify(words)})); e.scrollIntoView({ block: "center" }); const f = document.querySelector("#page").getBoundingClientRect(), r = e.getBoundingClientRect(); return { x: f.x + r.x + Math.min(20, r.width / 2), y: f.y + r.y + r.height / 2 }`));
  for (const kind of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type: kind, ...at, button: "left", clickCount: 1 });
  await press("End", "End", 35);
};
const box = (what) => run(`const r = document.querySelector("${what}").getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }`);
/** Where the line with the caret ends in the window. */
const caret = () => run(inFrame('const s = page.getSelection().getRangeAt(0), own = s.getBoundingClientRect(), r = own.height ? own : (s.startContainer.nodeType === 1 ? s.startContainer : s.startContainer.parentElement).getBoundingClientRect(); return document.querySelector("#page").getBoundingClientRect().top + r.bottom'));
const keyboard = async (height) => { await run(`Object.defineProperty(visualViewport, "height", { configurable: true, get: () => innerHeight - ${height} }); visualViewport.dispatchEvent(new Event("resize"))`); await sleep(100); };
const shot = async (name) => process.env.SHOTS && fs.writeFileSync(path.join(process.env.SHOTS, `phone-${name}.png`), Buffer.from((await send("Page.captureScreenshot", {})).data, "base64"));

try {
  await size(390, 844);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  const lines = Array.from({ length: 12 }, (_, i) => `Line number ${i + 1} of the trip.`);
  fs.writeFileSync(post, `---\ntitle: Trip\ndate: 2026-01-02\ndraft: true\n---\n\nFirst we went north.\n\nThen we came back.\n\n| A | B |\n| --- | --- |\n| one | two |\n\n\`\`\`\nlet x;\n\`\`\`\n\n${lines.join("\n\n")}\n`);
  await open(site, "content/posts/trip.md");
  await settled("content/posts/trip.md");

  // ---- The bar at the top ------------------------------------------------------------
  for (const width of [320, 390, 760]) {
    await size(width, 700);
    const bar = await run('return [...document.querySelectorAll("#bar > *")].filter((one) => one.checkVisibility() && one.id).map((one) => { const r = one.getBoundingClientRect(); return [one.id, r.left, r.right, one.scrollWidth > one.clientWidth + 1]; })');
    expect(`nothing in the bar is cut or covers something else at ${width} px`, bar.filter(([, left, right, cut], i) => cut || left < 0 || right > width || i && left < bar[i - 1][2]), []);
  }
  await size(390, 844);

  // ---- The row of tools -----------------------------------------------------------------
  expect("no tools before anybody writes", await tools(), []);
  await tap("First we went");
  await until("the tools", 'return !document.querySelector("#tools").hidden');
  expect("the tools", await tools(), ["Add a block", "Bold", "Italic", "Link", "Heading", "Bulleted list", "Add a picture", "Block actions"]);
  for (const width of [320, 390]) {
    await size(width, 844);
    await sleep(100);
    const [row, page] = [await box("#tools"), await box("#page")];
    expect(`they stand at the bottom, below the page, at ${width} px`, [row.left, row.right, row.bottom, page.bottom <= row.top], [0, width, 844, true]);
    expect(`each is large enough for a finger at ${width} px`, await run('return [...document.querySelectorAll("#tools button")].filter((one) => { const r = one.getBoundingClientRect(); return r.width < 36 || r.height < 44 || r.left < 0 || r.right > innerWidth; }).length'), 0);
  }
  await shot("tools");
  await tool("Bold");
  expect("it shows that bold is on", await run('return document.querySelector(\'#tools [aria-label="Bold"]\').getAttribute("aria-pressed")'), "true");
  await type(" Far");
  await tool("Bold");
  await type(" away.");
  await soon("bold words", () => /^First we went north\. ?\*\* ?Far\*\* away\.$/m.test(text()));
  await tap("Then we came");
  await tool("Heading");
  await soon("a heading", () => /^## Then we came back\.$/m.test(text()));
  await tool("Heading");
  await soon("text again", () => /^Then we came back\.$/m.test(text()));
  await tool("Bulleted list");
  await soon("a list", () => /^- Then we came back\.$/m.test(text()));

  // ---- Another block ----------------------------------------------------------------------
  await tap("Line number 12");
  await tool("Add a block");
  await until("the menu", 'return !document.querySelector("#menu").hidden');
  await sleep(100);
  const [menu, row] = [await box("#menu"), await box("#tools")];
  expect("the menu opens above the tools, in the window", [menu.left >= 0, menu.right <= 390, menu.bottom <= row.top], [true, true, true]);
  expect("the line stays in view", await caret() <= menu.top, true);
  await shot("menu");
  await type("quo");
  await click(button("Quote", "#menu"));
  await type("Said somebody");
  await soon("a quote below", () => /Line number 12 of the trip\.\n\n> Said somebody$/.test(text()));

  // ---- What else to do with a block ----------------------------------------------------------
  await tap("Line number 2 of");
  await tool("Block actions");
  await click(button("Move up", "#menu"));
  await soon("it moved", () => text().indexOf("Line number 2 of") < text().indexOf("Line number 1 of"));

  // ---- A link ---------------------------------------------------------------------------------
  await tap("Line number 3 of");
  await run(inFrame('const s = page.getSelection(), n = s.anchorNode; s.setBaseAndExtent(n, 0, n, 4)'));
  await sleep(100);
  await tool("Link");
  await type("abou");
  await click(button("About", "#menu"));
  await soon("the link", () => text().includes("[Line](/about/) number 3"));
  await tap("number 3 of");
  await run(inFrame('const a = page.querySelector("[data-rp-root] a[href]"); page.getSelection().collapse(a.firstChild, 2)'));
  await until("what to do with a link", 'return document.querySelector("#tools").textContent.includes("Remove")');
  await tool("Remove link");
  await soon("no link", () => text().includes("\nLine number 3"));

  // ---- Where there is no text --------------------------------------------------------------------
  await tap("let x");
  await until("fewer tools in code", 'return !document.querySelector(\'#tools [aria-label="Bold"]\')');
  expect("the tools in code", await tools(), ["Add a block", "Add a picture", "Block actions"]);
  await tap("one");
  await until("the tools of a table", 'return document.querySelector("#tools").textContent.includes("Row")');

  // ---- With a keyboard --------------------------------------------------------------------------
  await tap("Line number 12");
  await keyboard(400);
  const over = await box("#tools");
  expect("the tools stand on the keyboard", over.bottom, 444);
  expect("the bar stays", (await box("#bar")).top, 0);
  expect("the line is above the tools", [await caret() <= over.top, await caret() > 56], [true, true]);
  await tool("Add a block");
  await until("the menu", 'return !document.querySelector("#menu").hidden');
  await sleep(100);
  const above = await box("#menu");
  expect("the menu fits between the line and the tools", [above.bottom <= over.top, await caret() <= above.top, above.top > 56], [true, true, true]);
  await shot("keyboard");
  await click(button("Heading", "#menu"));
  await type("Home");
  await soon("a heading", () => /^## Home$/m.test(text()));
  await keyboard(0);
  expect("they go down with it", (await box("#tools")).bottom, 844);

  // ---- In Markdown, in the title, and on a wide screen ----------------------------------------------
  await click('document.querySelector("#more")');
  await click(button("Edit as Markdown", "#menu"));
  await until("the Markdown", 'return !document.querySelector("#source").hidden');
  expect("no tools there, and no gap", [await tools(), (await box("#source")).bottom], [[], 844]);
  await click('document.querySelector("#more")');
  await click(button("Edit on the page", "#menu"));
  await settled("content/posts/trip.md");
  await until("the page again", 'return document.querySelector("#source").hidden');
  await tap("Line number 5");
  await until("the tools", 'return !document.querySelector("#tools").hidden');
  await run(inFrame('page.querySelector("[data-rp-field=title]").focus()'));
  await until("no tools in the title", 'return document.querySelector("#tools").hidden');
  await tap("Line number 5");
  await until("the tools", 'return !document.querySelector("#tools").hidden');
  await size(1280, 800);
  await sleep(150);
  expect("a wide window has none of it", [await tools(), (await box("#page")).bottom, await run('return [document.querySelector("#visual").checkVisibility(), document.querySelector("#more").checkVisibility()]')], [[], 800, [true, false]]);
} catch (error) {
  failures.push(String(error.stack ?? error));
}
await end("Writing on a phone works: the tools, the menus, and the bar.");
