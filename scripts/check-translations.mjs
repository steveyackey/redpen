// Translations in the visual editor in headless Chrome, with real clicks and keys: choosing a language, starting a
// translation, the original beside it, "Up to date", and what happens to translations when an original moves or goes.
// Usage: node scripts/check-translations.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, failures, send, run, size, press, open, until, expect, click, row, button, settled, end } = await editorCheck("translations", 1);
const site = path.join(work, "site");
const docs = "content/docs", german = "content/translations/de/docs";
const read = (name) => fs.readFileSync(path.join(site, name), "utf8");
const has = (name) => fs.existsSync(path.join(site, name));
const put = (name, title, body, more = "") => { fs.mkdirSync(path.dirname(path.join(site, name)), { recursive: true }); fs.writeFileSync(path.join(site, name), `---\ntitle: ${title}\n${more}---\n\n${body}\n`); };
const soon = async (what, test) => { for (let i = 0; i < 100; i++) { try { if (test()) return; } catch { /* a file that is not there yet */ } await sleep(50); } throw new Error("this never happened: " + what); };
const files = () => Object.fromEntries(fs.readdirSync(path.join(site, "content"), { recursive: true, withFileTypes: true }).filter((one) => one.isFile()).map((one) => { const at = path.join(one.parentPath, one.name); return [path.relative(site, at), fs.readFileSync(at, "utf8")]; }));
const choose = async (name) => { await click('document.querySelector("#language")'); await click(`[...document.querySelectorAll("#menu button")].find((one) => one.firstChild.textContent === ${JSON.stringify(name)})`); };
const language = 'document.querySelector("#language").innerText.trim()';
const above = 'document.querySelector("#above")';
const missing = (title) => `[...document.querySelectorAll("#tree .missing")].find((one) => one.textContent.includes(${JSON.stringify(title)}))`;
const inDetails = (name) => `[...document.querySelectorAll("#details .languages .page")].find((one) => one.textContent.startsWith(${JSON.stringify(name)}))`;
const body = 'document.querySelector("#page").contentDocument?.querySelector("[data-rp-root]")?.textContent';
const pane = 'document.querySelector("#original-page").contentDocument';
const shot = async (name) => { if (process.env.SHOTS) { const { data } = await send("Page.captureScreenshot", {}); fs.writeFileSync(path.join(process.env.SHOTS, name + ".png"), Buffer.from(data, "base64")); } };
const end_of = async () => {
  const at = await run('const f = document.querySelector("#page"), p = f.contentDocument.querySelector("[data-rp-root] p"); const a = f.getBoundingClientRect(), r = p.getBoundingClientRect(); return { x: a.x + r.x + 10, y: a.y + r.y + r.height / 2 }');
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
  await press("End", "End", 35);
};
const type = async (text) => { await end_of(); await send("Input.insertText", { text }); };

try {
  await size(1440, 900);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  put(docs + "/start/install.md", "Install", "Install it.\n\nThen restart.", "order: 1\n");
  put(docs + "/start/setup.md", "Setup", "See [install](install.md) and [again](/docs/start/install/).", "order: 2\n");
  put(docs + "/start/tour.md", "Tour", "Look around.", "order: 3\n");

  // ---- A site in one language has nothing of it ----------------------------------
  await open(site, docs + "/start/install.md");
  await settled(docs + "/start/install.md");
  expect("what a site in one language shows", await run('return ["#language", "#original", "#above", "#details .languages"].filter((one) => document.querySelector(one)?.checkVisibility())'), []);

  // ---- A language appears while the editor is open -----------------------------------
  execFileSync(redpen, ["new", "translation", "de"], { cwd: site, stdio: "ignore" });
  await until("the menu names the main language", `return ${language} === "English"`);
  await until("the details list the languages", `return !!${inDetails("Deutsch")}`);

  // ---- The page that is open is not translated yet --------------------------------------
  const before = files();
  await choose("Deutsch");
  await until("a message says that it is not there", 'return document.querySelector("#toasts").textContent.includes("“Install” is not in Deutsch yet.")');
  expect("the language", await run(`return ${language}`), "Deutsch");
  expect("the list marks what is missing", await run('return ["Install", "Setup", "Tour"].every((title) => [...document.querySelectorAll("#tree .missing")].some((one) => one.textContent === title + "Not translated"))'), true);
  expect("section menus outside of the main language", await run('return document.querySelectorAll("#tree .options").length'), 0);
  await shot("list");

  // ---- A click asks, and makes nothing ------------------------------------------------------
  await click(missing("Install"));
  await until("the question", 'return document.querySelector("#dialog").open && document.querySelector("#dialog").innerText.includes("“Install” is not in Deutsch yet.")');
  await press("Escape", "Escape", 27);
  await until("Escape closes it", 'return !document.querySelector("#dialog").open');
  await click(missing("Install"));
  await click(button("Open in English", "#dialog"));
  await settled(docs + "/start/install.md");
  await until("the main language is listed", `return ${language} === "English"`);
  expect("files after looking around", files(), before);

  // ---- Translate it ----------------------------------------------------------------------
  await choose("Deutsch");
  await until("the list is in German", `return !!${missing("Install")}`);
  await click(missing("Install"));
  await click(button("Translate this page", "#dialog"));
  await settled(german + "/start/install.md");
  execFileSync(redpen, ["new", "translation", "de", "docs/start/setup"], { cwd: site, stdio: "ignore" });
  const made = read(german + "/start/install.md");
  expect("the copy", [/^draft: true$/m.test(made), /^translation_of: /m.test(made), made.includes("Install it.")], [true, true, true]);
  await until("the original is beside it", `return document.querySelector("#original").checkVisibility() && ${pane}?.body?.innerText.includes("Then restart.")`);
  expect("what the original shows of the site around it", await run(`return ${pane}.body.innerText.replace(/\\s+/g, " ").trim()`), "Install Install it. Then restart.");
  await type(" Zuerst.");
  await soon("the translation is saved", () => read(german + "/start/install.md").includes("Install it. Zuerst."));
  expect("the original after that", read(docs + "/start/install.md"), before[docs + "/start/install.md"]);
  expect("the address of View", await run('return new URL(document.querySelector("#view").href).pathname'), "/de/docs/start/install/");
  expect("controls that are for all languages", await run('return /Section|Order number|Move up/.test(document.querySelector("#details").innerText)'), false);
  await shot("beside");

  // ---- The original changes ---------------------------------------------------------------
  put(docs + "/start/install.md", "Install", "Install it.\n\nThen restart twice.", "order: 1\n");
  await until("the line above the page", `return ${above}.checkVisibility() && ${above}.textContent.includes("The English page changed since this was translated.")`);
  await until("the original shows what changed", `return ${pane}?.querySelector(".rp-gone")?.textContent.trim() === "Then restart." && ${pane}.querySelector(".rp-come").textContent.trim() === "Then restart twice."`);
  await until("the list says so too", 'return document.querySelector("#tree [aria-current]").textContent.includes("Outdated")');
  await shot("outdated");
  const was = read(german + "/start/install.md");
  await click(button("Up to date", "#above"));
  await soon("the translation names the new original", () => read(german + "/start/install.md") !== was);
  await until("the line is gone, and the marks too", `return !${above}.checkVisibility() && !${pane}?.querySelector(".rp-gone") && !document.querySelector("#tree [aria-current]").textContent.includes("Outdated")`);
  expect("what else changed", read(german + "/start/install.md").replace(/^translation_of: .*$/m, ""), was.replace(/^translation_of: .*$/m, ""));
  await click('document.querySelector("#undo")');
  await until("Undo brings the line back", `return ${above}.checkVisibility()`);
  await soon("and the file", () => read(german + "/start/install.md") === was);

  // ---- A question about the page that gets no answer is asked again -----------------------------
  await run('const real = window.fetch; window.failed = 0; window.fetch = (to, ...more) => String(to).includes("doc?path=") && failed < 1 ? (failed++, Promise.reject(new TypeError("no answer"))) : real(to, ...more)');
  fs.writeFileSync(path.join(site, german + "/start/install.md"), was.replace("Install it.", "Installieren."));
  await until("the page is up to date after an answer got lost", `return failed === 1 && ${body}.includes("Installieren.")`);
  fs.writeFileSync(path.join(site, german + "/start/install.md"), was);
  await until("the page as it was", `return !${body}.includes("Installieren.")`);

  // ---- The original in its frame leads nowhere --------------------------------------------------
  await run(`const link = ${pane}.createElement("a"); link.href = "/"; link.textContent = "x"; ${pane}.querySelector("#rp-original").append(link); link.click();`);
  await sleep(200);
  // One that the page gave a target of its own, before it had loaded.
  await run(`const link = ${pane}.querySelector("#rp-original").lastElementChild; link.target = "_self"; document.querySelector("#original-page").onload(); link.click();`);
  await sleep(200);
  await run(`const drawing = ${pane}.createElement("div"); drawing.innerHTML = '<svg><a href="/"><text>x</text></a></svg>'; ${pane}.querySelector("#rp-original").append(drawing); document.querySelector("#original-page").onload(); drawing.querySelector("a").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));`);
  await sleep(200);
  expect("the frame after a click on a link", await run(`return ${pane}.location.pathname`), "/_redpen/edit/original");
  await click('document.querySelector("#original-close")');
  await until("the original is closed", 'return !document.querySelector("#original").checkVisibility()');
  await click('[...document.querySelectorAll("#details .toggle")].find((one) => one.textContent.startsWith("Show English")).querySelector("input")');
  await until("the original is there again", `return document.querySelector("#original").checkVisibility() && !!${pane}?.querySelector("#rp-original")`);

  // ---- Between the languages, and Back -----------------------------------------------------
  await click(inDetails("English"));
  await settled(docs + "/start/install.md");
  await until("the list follows", `return ${language} === "English" && !document.querySelector("#original").checkVisibility()`);
  await run("history.back()");
  await settled(german + "/start/install.md");
  await until("Back lists German again", `return ${language} === "Deutsch"`);
  await choose("English");
  await settled(docs + "/start/install.md");

  // ---- An address is for all languages; so is the trash ------------------------------------------
  const german_setup = read(german + "/start/setup.md");
  await run('const field = [...document.querySelectorAll("#details label")].find((one) => one.textContent.startsWith("Section")).querySelector("select"); field.value = ""; field.dispatchEvent(new Event("change"));');
  await soon("the translation moves along", () => has(german + "/install.md") && !has(german + "/start/install.md"));
  await soon("links in both languages follow", () => read(docs + "/start/setup.md").includes("/docs/install/") && read(german + "/start/setup.md").includes("/docs/install/"));
  await settled(docs + "/install.md");
  await click('document.querySelector("#undo")');
  await soon("Undo moves both back", () => has(german + "/start/install.md") && read(german + "/start/setup.md") === german_setup);
  await settled(docs + "/start/install.md");
  await click(button("Move to trash", "#details"));
  await until("the question names the languages", 'return document.querySelector("#dialog").innerText.includes("Its translation goes along: Deutsch.")');
  await shot("trash");
  await click(button("Move to trash", "#dialog"));
  await soon("both are gone", () => !has(docs + "/start/install.md") && !has(german + "/start/install.md"));
  await click(button("Undo", "#toasts"));
  await soon("Undo brings both back", () => has(docs + "/start/install.md") && read(german + "/start/install.md") === was);
  await settled(docs + "/start/install.md");

  // ---- Translate from the details, and Undo ------------------------------------------------------
  await click(row("Tour"));
  await settled(docs + "/start/tour.md");
  await click(inDetails("Deutsch"));
  await settled(german + "/start/tour.md");
  await click(button("Undo", "#toasts"));
  await soon("Undo takes the copy away", () => !has(german + "/start/tour.md"));

  // ---- Languages with other letters and another direction --------------------------------------------
  for (const [code, name, text, done] of [["ar", "العربية", " مرحبا بالعالم", "مرحبا بالعالم"], ["ja", "日本語", "", "日本語です"]]) {
    execFileSync(redpen, ["new", "translation", code, "docs/start/tour"], { cwd: site, stdio: "ignore" });
    const there = `content/translations/${code}/docs/start/tour.md`;
    await until(name + " is in the menu", `document.querySelector("#language").click(); const found = [...document.querySelectorAll("#menu button")].some((one) => one.firstChild.textContent === ${JSON.stringify(name)}); document.querySelector("#language").click(); return found;`);
    await run(`location.hash = ${JSON.stringify(there)}`);
    await settled(there);
    await until("the list is in " + name, `return ${language} === ${JSON.stringify(name)}`);
    if (text) await type(text); else {
      await end_of();
      // As a person writes Japanese: letters that become words before they are taken.
      for (const part of ["に", "にほんご", "日本語です"]) await send("Input.imeSetComposition", { text: part, selectionStart: part.length, selectionEnd: part.length });
      await sleep(1200);
      await send("Input.insertText", { text: "日本語です" });
    }
    await soon(name + " is saved", () => read(there).includes("Look around." + (text ? " " : "") + done + "\n"));
    await until("nothing is left to save", 'return document.querySelector("#status").textContent === "Saved"');
    expect("the direction of the page in " + name, await run('return document.querySelector("#page").contentDocument.documentElement.dir || "ltr"'), code === "ar" ? "rtl" : "ltr");
    await shot(code);
  }

  // ---- Small windows, and a link straight to a translation ----------------------------------------------
  await open(site, german + "/start/install.md");
  await settled(german + "/start/install.md");
  expect("the language after a direct link", await run(`return ${language}`), "Deutsch");
  // The address of a list has its language too, for a bookmark and after loading again.
  await run('location.hash = "#?show=Docs&lang=de"');
  const list = 'const all = document.querySelectorAll("#welcome tbody tr"), says = document.querySelector("#welcome [role=status]")?.innerText; ';
  await until("the list of docs in German", list + 'return all.length > 0 && says.startsWith(String(all.length))');
  const [address, rows] = await run('return [location.hash, [...document.querySelectorAll("#welcome tbody [title]")].map((one) => one.title)]');
  expect("what is in it", rows.every((one) => one.startsWith(german + "/")), true);
  await send("Page.reload");
  await sleep(300);
  await until("the same list after loading again", list + `return all.length === ${rows.length} && all[0].querySelector("[title]").title === ${JSON.stringify(rows[0])}`);
  expect("the language and the address after loading again", await run(`return [${language}, location.hash]`), ["Deutsch", address]);
  await choose("English");
  await until("the list and its address follow the language", list + `return ${language} === "English" && location.hash === "#?show=Docs" && all[0].querySelector("a").title.startsWith("${docs}/")`);
  await run(`location.hash = "#" + ${JSON.stringify(german + "/start/install.md")}`);
  await settled(german + "/start/install.md");
  await run('localStorage.setItem("redpen.beside", "on")');
  for (const width of [320, 760, 1440]) {
    await size(width, 900);
    expect("nothing is wider than the window at " + width, await run("return document.documentElement.scrollWidth <= innerWidth"), true);
    expect("both pages have room at " + width, await run('return ["#page", "#original-page"].every((one) => { const { width, height } = document.querySelector(one).getBoundingClientRect(); return width > 200 && height > 200; })'), true);
    await shot("wide-" + width);
  }

  // ---- A language that is taken away -------------------------------------------------------------------
  fs.writeFileSync(path.join(site, "site.yaml"), read("site.yaml").replace(/^languages:.*\n/m, ""));
  await until("the page closes, and says why", 'return !document.querySelector("#welcome").hidden && document.querySelector("#toasts").textContent.includes("no longer part of the site")');
  expect("the menu, and the file", [await run('return document.querySelector("#language").checkVisibility()'), has(german + "/start/install.md")], [false, true]);
} catch (error) {
  failures.push(error.message);
}
await end("translations ok");
