// What the visual editor says about hooks, in headless Chrome with real clicks and keys: one that fails, its output,
// running it again, a page that a hook writes, a slow hook while someone types, and a click while the list changes.
// Usage: node scripts/check-hooks.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, send, run, size, press, open, until, expect, click, row, button, settled, end } = await editorCheck("hooks", 2);
const site = path.join(work, "site");
const file = (name) => path.join(site, name);
const wrong = 'document.querySelector("#hooks .wrong span")?.textContent';

try {
  await size(1440, 900);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  // The hook writes a page, and then does what the file `mode` says.
  fs.writeFileSync(file("hook.mjs"), `import fs from "node:fs";
fs.mkdirSync("content/docs", { recursive: true });
fs.writeFileSync("content/docs/made.md", "---\\ntitle: Made\\n---\\n\\nBy a hook.\\n");
const mode = fs.readFileSync("mode", "utf8");
fs.appendFileSync("runs", "x");
if (mode.startsWith("slow")) await new Promise((done) => setTimeout(done, 3000));
if (mode.endsWith("fail") || mode === "fail other") { console.log("secret <b>words</b>"); console.error(mode === "fail other" ? "The disk is full" : "No such color: blurple " + Date.now()); process.exit(3); }
`);
  fs.writeFileSync(file("mode"), "fail");
  fs.mkdirSync(file("content/docs"), { recursive: true });
  fs.writeFileSync(file("content/docs/own.md"), "---\ntitle: Own\n---\n\nWords.\n");
  fs.appendFileSync(file("site.yaml"), "\nhooks:\n  before_build:\n    - node hook.mjs\n");
  const runs = () => fs.readFileSync(file("runs"), "utf8").length;
  const port = await open(site, "content/docs/own.md", ["--hooks"]);
  await settled("content/docs/own.md");

  // ---- One that fails -------------------------------------------------------------
  expect("the line about the failure", await until("the failure is told", "return " + wrong), "The command “node hook.mjs” failed, so the site may be out of date.");
  await click(button("Show why", "#hooks"));
  const output = await until("its output is shown", 'return document.querySelector("#dialog .output")?.textContent');
  expect("the output says why", output.includes("No such color: blurple") && output.includes("secret <b>words</b>"), true);
  for (const address of ["/", "/docs/own/", "/_redpen/edit/page?path=content/docs/own.md"]) expect("the output in " + address, (await (await fetch(`http://127.0.0.1:${port}${address}`)).text()).includes("blurple"), false);

  await click(button("Run again", "#dialog"));
  await until("it fails again", 'return document.querySelector("#toasts").textContent.includes("The command failed again.")');
  await click(button("Hide", "#hooks"));
  await until("the line is hidden", 'return document.querySelector("#hooks").hidden');
  expect("focus after Hide", await run("return document.activeElement.id"), "status");
  const again = async () => { const before = runs(); fs.appendFileSync(file("site.yaml"), "\n"); for (let i = 0; i < 100 && runs() === before; i++) await sleep(50); };
  await again();
  await sleep(1000);
  expect("the same failure stays hidden", await run('return document.querySelector("#hooks").hidden'), true);
  fs.writeFileSync(file("mode"), "fail other");
  await again();
  await until("another failure is told", "return " + wrong);
  await click(button("Hide", "#hooks"));

  // ---- It works again -------------------------------------------------------------
  // Hidden words come back for the next failure, not for the same one.
  fs.writeFileSync(file("mode"), "");
  fs.appendFileSync(file("site.yaml"), "\n");
  await until("the good run is noticed", "return fetch('/_redpen/api/hooks', { headers: { 'X-Redpen-Edit': '1' } }).then((r) => r.json()).then((r) => !r.running && !r.hooks[0].failed)");
  await sleep(300);
  fs.writeFileSync(file("mode"), "fail");
  fs.appendFileSync(file("site.yaml"), "\n");
  await until("the next failure is told", "return " + wrong);
  fs.writeFileSync(file("mode"), "");
  await click(button("Show why", "#hooks"));
  await click(button("Run again", "#dialog"));
  await until("it worked", 'return document.querySelector("#toasts").textContent.includes("The command worked.") && document.querySelector("#hooks").hidden');

  // ---- Asked for during another run --------------------------------------------------
  fs.writeFileSync(file("mode"), "fail");
  await again();
  await until("a failure to start from", "return " + wrong);
  fs.writeFileSync(file("mode"), "slow fail");
  await again();
  fs.writeFileSync(file("mode"), "");
  await run("window.said = []; new MutationObserver((all) => said.push(...all.flatMap((one) => [...one.addedNodes].map((node) => node.textContent)))).observe(document.querySelector('#toasts'), { childList: true, subtree: true }); return 1");
  await click(button("Show why", "#hooks"));
  await click(button("Run again", "#dialog"));
  await until("the run that was asked for worked", 'return said.some((one) => one.includes("The command worked."))', 9000);
  expect("the end of the earlier run is not told", await run('return said.some((one) => one.includes("failed again"))'), false);

  // ---- A page that a hook writes -------------------------------------------------
  await click(row("Made"));
  await settled("content/docs/made.md");
  await until("the page says who writes it", 'return document.querySelector("#hooks").checkVisibility() && document.querySelector("#hooks").textContent.startsWith("The command “node hook.mjs” wrote this page.")');
  await click(row("Own"));
  await settled("content/docs/own.md");
  expect("a page of one's own says nothing", await run('return document.querySelector("#hooks").hidden'), true);

  // ---- Typing while a slow hook runs ----------------------------------------------
  fs.writeFileSync(file("mode"), "slow");
  fs.appendFileSync(file("site.yaml"), "\n");
  const before = runs();
  for (let i = 0; i < 100 && runs() === before; i++) await sleep(50);
  const at = await run('const f = document.querySelector("#page"), p = f.contentDocument.querySelector("[data-rp-root] p"), a = f.getBoundingClientRect(), r = p.getBoundingClientRect(); return { x: a.x + r.x + 10, y: a.y + r.y + r.height / 2 }');
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
  await press("End", "End", 35);
  for (const letter of " typed on") { await send("Input.insertText", { text: letter }); await sleep(60); }
  await until("the text is saved while the hook runs", "return fetch('/_redpen/api/hooks', { headers: { 'X-Redpen-Edit': '1' } }).then((r) => r.json()).then((r) => r.running) && document.querySelector('#status').textContent.includes('Saved')", 2500);
  expect("the file", fs.readFileSync(file("content/docs/own.md"), "utf8").endsWith("\nWords. typed on\n"), true);
  await sleep(4500);
  expect("the text after the hook", await run('return document.querySelector("#page").contentDocument.querySelector("[data-rp-root] p").textContent'), "Words. typed on");

  // ---- The list changes while the mouse button is down on it --------------------------
  fs.writeFileSync(file("mode"), "");
  const place = await run(`const r = ${row("Made")}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", ...place, button: "left", clickCount: 1 });
  fs.writeFileSync(file("content/docs/zebra.md"), "---\ntitle: Zebra\n---\n\nNew.\n");
  await sleep(1500);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...place, button: "left", clickCount: 1 });
  await settled("content/docs/made.md");
  await until("the new page is listed", `return !!${row("Zebra")}`);

  // ---- A press on the list that ends over the page -------------------------------------
  const from = await run(`const r = ${row("Own")}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", ...from, button: "left", clickCount: 1 });
  for (const x of [40, 400, 700]) { await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: from.x + x, y: from.y, button: "left", buttons: 1 }); await sleep(50); }
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: from.x + 700, y: from.y, button: "left", clickCount: 1 });
  fs.writeFileSync(file("content/docs/yak.md"), "---\ntitle: Yak\n---\n\nNew.\n");
  await until("the list goes on after it", `return !!${row("Yak")}`);
  expect("the page takes the mouse again", await run('return document.body.className.includes("pressing")'), false);

  // ---- Components that a hook draws ------------------------------------------------------
  // The hook writes their templates from the file `price`, in three places: alone, in a callout, and in a line.
  fs.writeFileSync(file("mode"), "");
  fs.mkdirSync(file("templates/components"), { recursive: true });
  fs.writeFileSync(file("price"), "div 10");
  fs.writeFileSync(file("templates/components/tip.html"), "<span class=\"tip\">{{ content }}</span>\n");
  fs.appendFileSync(file("hook.mjs"), `
const [tag, amount] = fs.readFileSync("price", "utf8").split(" ");
fs.writeFileSync("templates/components/price.html", "{# Price\\nname: text\\n#}<" + tag + " class=\\"price\\"><h4>{{ name }}</h4><i>" + amount + (amount === "broken" ? "{% if %}" : "") + "</i></" + tag + ">\\n");
fs.writeFileSync("templates/components/rate.html", "<em class=\\"rate\\">" + amount + "%</em>\\n");
`);
  const source = '---\ntitle: Prices\n---\n\nSee {{< tip >}}the {{< rate >}} rule{{< /tip >}} first. At {{< rate >}} a year.\n\n{{< price name="Small" >}}\n\n{{< callout type="note" title="Look" >}}\n{{< price name="Inside" >}}\n{{< /callout >}}\n\nThe end.\n';
  fs.writeFileSync(file("content/docs/prices.md"), source);
  await again();
  const inPage = (body) => `const d = document.querySelector("#page").contentDocument, prices = [...d.querySelectorAll(".price")]; ${body}`;
  const amounts = inPage('return [...d.querySelectorAll(".rate, .price i")].map((one) => one.textContent).join(" ")');
  const shows = (what, wanted) => until(what, amounts + ` === ${JSON.stringify(wanted)}`, 9000);
  const priced = (text) => fs.writeFileSync(file("price"), text);
  await until("the page about prices is listed", `return !!${row("Prices")}`);
  await click(row("Prices"));
  await settled("content/docs/prices.md");
  await shows("the first drawing", "10% 10% 10 10");
  await run('window.asked = 0; const before = fetch; window.fetch = (...all) => { if (String(all[0]).includes("/render")) asked++; return before(...all); }; return 1');
  priced("div 20");
  await again();
  await shows("every component shows what the hook wrote", "20% 20% 20 20");
  expect("one question for all of them", await run("return asked <= 3"), true);
  expect("the file after a drawing", fs.readFileSync(file("content/docs/prices.md"), "utf8"), source);
  expect("nothing to save", await run('return document.querySelector("#status").textContent.includes("Saved") || document.querySelector("#status").textContent'), true);

  // One change alone, as the next refresh would hide what this one left out.
  fs.writeFileSync(file("templates/components/rate.html"), '<em class="rate">21%</em>\n');
  await shows("what stands inside and behind another component", "21% 21% 20 20");

  // Its form stays, with the caret in it, and goes on working, also when the template has another element.
  const clickInPage = async (find) => {
    const at = await until(find, inPage(`const e = ${find}; if (!e) return null; e.scrollIntoView({ block: "center" }); const f = document.querySelector("#page").getBoundingClientRect(), r = e.getBoundingClientRect(); return { x: f.x + r.x + r.width / 2, y: f.y + r.y + r.height / 2 }`));
    for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
  };
  const field = '[...document.querySelectorAll("#details [data-attribute=\\"name\\"] input")][0]';
  await clickInPage('prices[0].querySelector("i")');
  await click(field);
  await press("End", "End", 35);
  await send("Input.insertText", { text: "er" });
  await until("the new name is drawn", inPage('return prices[0].querySelector("h4").textContent === "Smaller"'));
  priced("section 30");
  await again();
  await shows("a picked component shows what the hook wrote", "30% 30% 30 30");
  expect("the field keeps the caret", await run(`return document.activeElement === ${field} && ${field}.value`), "Smaller");
  await send("Input.insertText", { text: " one" });
  await until("the form still changes it", inPage('return prices[0].querySelector("h4").textContent === "Smaller one"'));
  const named = source.replace('"Small"', '"Smaller one"');
  for (let i = 0; i < 100 && fs.readFileSync(file("content/docs/prices.md"), "utf8") !== named; i++) await sleep(50);
  expect("the file after the form", fs.readFileSync(file("content/docs/prices.md"), "utf8"), named);

  // A title that someone types on the page is not drawn again under the caret.
  await clickInPage('prices[1].querySelector("h4")');
  await press("End", "End", 35);
  priced("section 40");
  await again();
  await shows("the others show what the hook wrote", "40% 40% 40 30");
  await send("Input.insertText", { text: "r" });
  await until("typing goes on", inPage('return prices[1].querySelector("h4").textContent === "Insider"'));
  const last = named.replace('"Inside"', '"Insider"');
  for (let i = 0; i < 100 && fs.readFileSync(file("content/docs/prices.md"), "utf8") !== last; i++) await sleep(50);
  expect("the file after typing on the page", fs.readFileSync(file("content/docs/prices.md"), "utf8"), last);
  await clickInPage('[...d.querySelectorAll("[data-rp-root] p")].at(-1)');

  // While a template is broken, the page stays as it was.
  priced("section broken");
  await again();
  await sleep(1500);
  expect("a broken template leaves the last drawing", await run(amounts), "40% 40% 40 40");
  await press("End", "End", 35);
  await send("Input.insertText", { text: " Now" });
  await until("saving says what is wrong with the site", 'return document.querySelector("#notice").checkVisibility() && document.querySelector("#notice").textContent.includes("price.html")');
  priced("section 50");
  await again();
  await shows("the good template is shown", "50% 50% 50 50");
  await until("nothing is said to be wrong any more", 'return document.querySelector("#notice").hidden');
  expect("the file at the end", fs.readFileSync(file("content/docs/prices.md"), "utf8"), last.replace("The end.", "The end. Now"));

  // Everything that holds on to a component while the hook draws it: an open dialog, the grip, and Undo.
  // The two neighbors have no empty line between them, and Undo must not add one.
  const pair = `---\ntitle: Pair\n---\n\nTop.\n\n- {{< price name="Listed" >}}\n- b\n\n{{< price name="One" >}}\n{{< price name="Two" >}}\n\nThe end.\n`;
  const pairFile = file("content/docs/pair.md");
  const stored = async (what, wanted) => { for (let i = 0; i < 100 && fs.readFileSync(pairFile, "utf8") !== wanted; i++) await sleep(50); expect(what, fs.readFileSync(pairFile, "utf8"), wanted); };
  const draw = async (text, wanted) => { priced(text); await again(); await shows("drawn with " + text, wanted); };
  const typeAtEnd = async (text) => { await clickInPage('[...d.querySelectorAll("[data-rp-root] p")].at(-1)'); await press("End", "End", 35); await send("Input.insertText", { text }); };
  fs.writeFileSync(pairFile, pair);
  await until("the pair is listed", `return !!${row("Pair")}`);
  await click(row("Pair"));
  await settled("content/docs/pair.md");
  await shows("the pair", "50 50 50");

  await run(inPage("window.touched = 0; new MutationObserver((all) => { touched += all.filter((one) => one.type === 'childList' && one.target.closest?.('.price, rp-inline, ul')).length; }).observe(d.querySelector('[data-rp-root]'), { subtree: true, childList: true }); return 1"));
  await typeAtEnd(" More");
  await stored("typing beside components", pair.replace("end.", "end. More"));
  await sleep(700);
  expect("components that were drawn again without a change", await run("return touched"), 0);
  await draw("section 41", "41 41 41");
  await draw("details 45", "45 41 41");
  expect("a box does not become a fold", await run(inPage("return prices.slice(1).map((one) => one.checkVisibility() && one.tagName).join()")), "SECTION,SECTION");
  await draw("section 41", "41 41 41");
  await press("z", "KeyZ", 90, 2);
  await stored("the file after Undo", pair);
  await shows("Undo leaves no old drawing", "41 41 41");

  // A box can't be in a paragraph. Undo reads the page from HTML, and the box would fall out as text of the page.
  const falls = `---\ntitle: Falls\n---\n\nAt {{< rate >}} a year.\n\nThe end.\n`;
  const fallsFile = file("content/docs/falls.md");
  fs.writeFileSync(fallsFile, falls);
  const rate = fs.readFileSync(file("hook.mjs"), "utf8");
  await until("the page with paragraphs is listed", `return !!${row("Falls")}`);
  await click(row("Falls"));
  await settled("content/docs/falls.md");
  await shows("the page with paragraphs", "41%");
  fs.writeFileSync(file("hook.mjs"), rate.replaceAll("<em class", "<div class").replace('">" + amount + "%</em>', '"><p>" + amount + "%</p></div>'));
  await again();
  await sleep(1500);
  await typeAtEnd(" More");
  for (let i = 0; i < 100 && !fs.readFileSync(fallsFile, "utf8").includes("More"); i++) await sleep(50);
  await press("z", "KeyZ", 90, 2);
  for (let i = 0; i < 60 && fs.readFileSync(fallsFile, "utf8").includes("More"); i++) await sleep(50);
  expect("a box in a paragraph after Undo", fs.readFileSync(fallsFile, "utf8"), falls);
  fs.writeFileSync(file("hook.mjs"), rate);
  await again();
  await click(row("Pair"));
  await settled("content/docs/pair.md");
  await shows("the pair again", "41 41 41");

  const middle = (find) => run(`const r = ${find}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }`);
  const spot = (find) => run(inPage(`const f = document.querySelector("#page").getBoundingClientRect(), r = ${find}.getBoundingClientRect(); return { x: f.x + r.x + r.width / 2, y: f.y + r.y + r.height / 2 }`));
  const move = (to, buttons) => send("Input.dispatchMouseEvent", { type: "mouseMoved", ...to, button: buttons ? "left" : "none", buttons });
  await move(await spot("prices[2]"), 0);
  await until("the grip is there", 'return document.querySelector("#grip").checkVisibility()');
  const grip = await middle('document.querySelector("#grip")');
  const top = (await spot('d.querySelector("[data-rp-root] p")')).y - 12;
  await move(grip, 0);
  await draw("div 42", "42 42 42");
  await send("Input.dispatchMouseEvent", { type: "mousePressed", ...grip, button: "left", clickCount: 1 });
  await move({ x: grip.x, y: grip.y - 20 }, 1);
  await move({ x: grip.x, y: top }, 1);
  await draw("div 43", "43 43 43");
  await move({ x: grip.x, y: top - 1 }, 1);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: grip.x, y: top - 1, button: "left", clickCount: 1 });
  await stored("the file after a drag", pair.replace('{{< price name="Two" >}}\n', "").replace("Top.", '{{< price name="Two" >}}\n\nTop.'));

  await move(await spot("prices.at(-1)"), 0);
  await click('document.querySelector("#grip")');
  await click(button("Edit as Markdown"));
  await until("the dialog is open", 'return document.querySelector("#dialog textarea")');
  await run(`document.querySelector("#dialog textarea").value = '{{< price name="Written in the dialog" >}}'; return 1`);
  await draw("div 44", "44 44 44");
  await click(button("Apply", "#dialog"));
  await until("what was written in the dialog is there", inPage('return prices.at(-1).textContent.startsWith("Written in the dialog")'));

  // ---- Other hooks in site.yaml --------------------------------------------------------
  fs.writeFileSync(file("site.yaml"), fs.readFileSync(file("site.yaml"), "utf8").replace("node hook.mjs", "node other.mjs"));
  await until("the editor says that they wait", `return ${wrong}?.startsWith("“hooks” in site.yaml changed")`);
} catch (error) {
  const state = await run('return { where: document.querySelector("#where").title, status: document.querySelector("#status").textContent, hooks: document.querySelector("#hooks").textContent, toasts: document.querySelector("#toasts").textContent, dialog: document.querySelector("#dialog").textContent }').catch(() => null);
  expect(error.message, state, "");
}
await end("Hooks and the list work in the editor.");
