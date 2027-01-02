// Writing in the visual editor on a phone: the row of tools above the keyboard, the menus that open there, and the bar
// at the top. The files say whether each tool did its work. The keyboard is only played: no browser on a computer has one.
// Usage: node scripts/check-phone.mjs path/to/redpen   (CHROME=path/to/chrome for another browser, SHOTS=folder for pictures)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, failures, send, run, size, press, open, until, expect, click, button, settled, stop, end } = await editorCheck("phone", 3);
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
/** Play a keyboard. Safari also moves the window under it, by `over`, and two fingers can zoom. */
const keyboard = async (height, over = 0, scale = 1) => {
  await run('for (const name of ["height", "offsetTop", "scale"]) delete visualViewport[name]');
  if (height) await run(`for (const [name, value] of Object.entries({ height: (innerHeight - ${height}) / ${scale}, offsetTop: ${over}, scale: ${scale} })) Object.defineProperty(visualViewport, name, { configurable: true, get: () => value })`);
  await run('visualViewport.dispatchEvent(new Event("resize"))');
  await sleep(150);
};
const inside = async (what, selector, top, bottom) => { const r = await box(selector); expect(what, [r.top >= top, r.bottom <= bottom + .5, r.bottom > r.top], [true, true, true]); };
const pickMenu = async (name) => { await tool("Block actions"); await click(button(name, "#menu")); };
const shot = async (name) => process.env.SHOTS && fs.writeFileSync(path.join(process.env.SHOTS, `phone-${name}.png`), Buffer.from((await send("Page.captureScreenshot", {})).data, "base64"));

try {
  await size(390, 844);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  const lines = Array.from({ length: 12 }, (_, i) => `Line number ${i + 1} of the trip.`);
  fs.writeFileSync(post, `---\ntitle: Trip\ndate: 2026-01-02\ndraft: true\n---\n\nFirst we went north.\n\nThen we came back.\n\n| A | B |\n| --- | --- |\n| one | two |\n\n\`\`\`\nlet x;\n\`\`\`\n\n![A dot](/images/dot.svg)\n\n${lines.join("\n\n")}\n`);
  fs.mkdirSync(path.join(site, "static/images"), { recursive: true });
  fs.writeFileSync(path.join(site, "static/images/dot.svg"), '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><circle cx="50" cy="50" r="40"/></svg>');
  await open(site, "content/posts/trip.md");
  await settled("content/posts/trip.md");

  // ---- The bar at the top ------------------------------------------------------------
  for (const width of [320, 390, 760]) {
    await size(width, 700);
    const bar = await run('return [...document.querySelectorAll("#bar > *")].filter((one) => one.checkVisibility() && one.id).map((one) => { const r = one.getBoundingClientRect(); return [one.id, r.left, r.right, one.scrollWidth > one.clientWidth + 1]; })');
    expect(`nothing in the bar is cut or covers something else at ${width} px`, bar.filter(([, left, right, cut], i) => cut || left < 0 || right > width || i && left < bar[i - 1][2]), []);
  }
  // This site has no Git, so that Publish is shown by hand.
  for (const width of [320, 390, 760]) {
    await size(width, 700);
    const seen = await run(`const publish = document.querySelector("#publish"); publish.hidden = false; publish.textContent = "Publish";
      const r = publish.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, hit = (x, y) => document.elementFromPoint(x, y) === publish;
      const words = document.createRange(); words.selectNodeContents(publish);
      const first = document.querySelector("#toggle-sidebar svg").getBoundingClientRect(), last = document.querySelector("#toggle-details svg").getBoundingClientRect();
      const found = { height: r.height, pressed: [hit(x, y - 21.5), hit(x, y + 21.5)], sides: words.getBoundingClientRect().left - r.left >= 14, next: document.querySelector("#more").getBoundingClientRect().left - r.right >= 4, edges: Math.abs(first.left - (innerWidth - last.right)) <= 1 && first.left >= 16 };
      publish.hidden = true; return found;`);
    expect(`Publish has room around it, and is pressed on 44 px, at ${width} px`, seen, { height: 36, pressed: [true, true], sides: true, next: true, edges: true });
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
  await pickMenu("Remove link");
  await soon("no link", () => text().includes("\nLine number 3"));

  // ---- Where there is no text --------------------------------------------------------------------
  await tap("let x");
  await until("fewer tools in code", 'return !document.querySelector(\'#tools [aria-label="Bold"]\')');
  expect("the tools in code", await tools(), ["Add a block", "Add a picture", "Block actions"]);
  await tap("one");
  await until("the tools for words in a table", `return document.querySelector('#tools [aria-label="Bold"]')`);
  await pickMenu("Add a row below");
  await soon("a row", () => /\| one +\| two +\|\n\| +\| +\|/.test(text()));
  await tap("one");
  await pickMenu("Delete this column");
  await soon("one column", () => /^\| B +\|$/m.test(text()));
  await tap("Line number 4 of");
  await run(inFrame('const s = page.getSelection(), n = s.anchorNode; s.setBaseAndExtent(n, 0, n, 4)'));
  await sleep(100);
  await pickMenu("Strikethrough");
  await soon("words that no longer count", () => text().includes("~~Line~~ number 4"));
  // A second press of the first button takes back what it began.
  await tap("Line number 6 of");
  await tool("Add a block");
  await until("the menu", 'return !document.querySelector("#menu").hidden');
  await tool("Add a block");
  expect("a second press closes it", await run('return document.querySelector("#menu").hidden'), true);
  await sleep(1200);
  expect("and leaves nothing in the text", /^\/$/m.test(text()), false);

  // ---- After a picture -----------------------------------------------------------------------------
  const press2 = async (find) => { const at = await run(inFrame(`const e = ${find}; e.scrollIntoView({ block: "center" }); const f = document.querySelector("#page").getBoundingClientRect(), r = e.getBoundingClientRect(); return { x: f.x + r.x + r.width / 2, y: f.y + r.y + r.height / 2 }`)); for (const kind of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type: kind, ...at, button: "left", clickCount: 1 }); };
  await press2('page.querySelector("[data-rp-root] img")');
  await until("the tools for a picture", `return !document.querySelector("#tools").hidden && !document.querySelector('#tools [aria-label="Bold"]')`);
  await tool("Add a block");
  await until("the menu", 'return !document.querySelector("#menu").hidden');
  await keyboard(400);
  await inside("a menu that was open goes up with the tools", "#menu", 56, (await box("#tools")).top);
  await press("Escape", "Escape", 27);
  await keyboard(0);
  await press2('page.querySelector("[data-rp-root] img")');
  await until("the tools for a picture", `return !document.querySelector("#tools").hidden && !document.querySelector('#tools [aria-label="Bold"]')`);
  await press2('page.querySelector("[data-rp-field=title]")');
  await until("no tools in the title after a picture", 'return document.querySelector("#tools").hidden');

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
  // Panels and windows have to end above it too, also when Safari moved the window.
  for (const over of [0, 120]) {
    await keyboard(400, over);
    const [top, bottom] = [over, 444 + over];
    expect(`the bar at ${over}`, (await box("#bar")).top, top);
    expect(`the tools at ${over}`, (await box("#tools")).bottom, bottom);
    for (const panel of ["sidebar", "details"]) {
      await click(`document.querySelector("#toggle-${panel}")`);
      await inside(`the ${panel} at ${over}`, "#" + panel, top, bottom);
      await until("nothing lies over its end", `const r = document.querySelector("#${panel}").getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.bottom - 10)?.closest("#${panel}")`);
      await click(`document.querySelector("#toggle-${panel}")`);
    }
    await tap("Line number 7 of");
    await pickMenu("Edit as Markdown");
    await inside(`a window at ${over}`, "#dialog", top, bottom);
    await click(button("Cancel", "#dialog"));
  }
  // What was tapped stays in view when the row comes, and zooming in changes nothing.
  await keyboard(400);
  await run(inFrame('page.querySelector("[data-rp-field=title]").focus()'));
  await until("no tools", 'return document.querySelector("#tools").hidden');
  const low = await run(inFrame('const e = [...page.querySelectorAll("[data-rp-root] p")].find((one) => one.textContent.includes("number 8 of")), f = document.querySelector("#page").getBoundingClientRect(); page.defaultView.scrollBy(0, e.getBoundingClientRect().bottom - f.height + 4); const r = e.getBoundingClientRect(); return { x: f.x + r.x + 20, y: f.y + r.y + r.height / 2 }'));
  for (const kind of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type: kind, ...low, button: "left", clickCount: 1 });
  await until("the tools", 'return !document.querySelector("#tools").hidden');
  await sleep(100);
  expect("a line at the edge moves up", await caret() <= (await box("#tools")).top, true);
  await keyboard(400, 50, 2);
  await type("!");
  await sleep(100);
  expect("the tools stay while somebody zooms in", (await box("#tools")).bottom, 444);
  // A note: its box stays when the keyboard comes, and grows upwards.
  await keyboard(0);
  await press("End", "End", 35);
  await type(" ");
  await type("/");
  await type("footnote");
  await until("the menu", 'return !document.querySelector("#menu").hidden');
  await enter();
  await until("the box of the note", 'return document.querySelector("#tools textarea")');
  await keyboard(400);
  await run('document.querySelector("#tools textarea").style.height = "180px"');
  await sleep(100);
  expect("the box of a note stands on the keyboard", [(await box("#tools")).bottom, await run('return document.activeElement?.tagName')], [444, "TEXTAREA"]);
  await enter();
  await tap("Line number 9 of");
  await until("the tools", `return document.querySelector('#tools [aria-label="Bold"]')`);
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

  // ---- A translation below its original -----------------------------------------------------------------
  await stop();
  execFileSync(redpen, ["new", "translation", "de", "posts/trip"], { cwd: site, stdio: "ignore" });
  await size(390, 664);
  await open(site, "content/translations/de/posts/trip.md");
  await run('localStorage.setItem("redpen.beside", "on"); setTimeout(() => location.reload()); window.before = true');
  await until("the page again", 'return !window.before && document.querySelector("#where")?.title');
  await settled("content/translations/de/posts/trip.md");
  await until("the original", 'return !document.querySelector("#original").hidden');
  // What is found in the page list has room above the keyboard.
  await click('document.querySelector("#toggle-sidebar")');
  await click('document.querySelector("#filter")');
  await keyboard(336);
  await type("trip");
  await until("what is found", 'return [...document.querySelectorAll("#tree a")].some((one) => one.textContent.includes("Trip"))');
  await sleep(100);
  expect("what is found can be seen", await run('const r = [...document.querySelectorAll("#tree a")].find((one) => one.textContent.includes("Trip")).getBoundingClientRect(); return r.bottom <= innerHeight - 336 && document.elementFromPoint(r.left + 20, r.top + r.height / 2)?.closest("a.page") !== null && document.querySelector("#tree").clientHeight >= 88'), true);
  await keyboard(0);
  await run('document.body.classList.add("no-sidebar")');
  await tap("Line number 5");
  await keyboard(300);
  const [own, end] = [await box("#page"), (await box("#tools")).top];
  expect("there is room to write below the original", [own.bottom <= end, own.bottom - own.top > 120, await caret() <= end, await caret() > own.top], [true, true, true, true]);
} catch (error) {
  failures.push(String(error.stack ?? error));
}
await end("Writing on a phone works: the tools, the menus, and the bar.");
