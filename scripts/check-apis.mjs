// API docs in the visual editor in headless Chrome, with real clicks: adding an API, a newer file in its place with
// what that changes, Undo, looking at an endpoint, and moving the section.
// Usage: node scripts/check-apis.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, failures, send, run, size, open, until, expect, click, row, button, settled, end } = await editorCheck("apis", 1);
const site = path.join(work, "site");
const read = (name) => fs.readFileSync(path.join(site, name), "utf8");
const has = (name) => fs.existsSync(path.join(site, name));
const soon = async (what, test) => { for (let i = 0; i < 100; i++) { if (test()) return; await sleep(50); } throw new Error("this never happened: " + what); };
const first = "content/docs/api/index.md";
const spec = "content/docs/api/openapi.yaml";
const group = '[...document.querySelectorAll("#tree .group")].find((one) => one.textContent.includes("endpoints"))';
const frameText = 'document.querySelector("#page").contentDocument?.querySelector("h1")?.textContent';
const above = 'document.querySelector("#above").innerText.replace(/\\s+/g, " ").trim()';
const problem = 'return document.querySelector("#dialog .problem[role=alert]:not([hidden])")?.textContent';
const shot = async (name) => { if (process.env.SHOT) { const { data } = await send("Page.captureScreenshot", {}); fs.writeFileSync(path.join(process.env.SHOT, name + ".png"), Buffer.from(data, "base64")); } };

const one = `openapi: 3.0.0
info: {title: Planets API, version: '1', summary: Look at planets and change them}
servers: [{url: https://api.example}]
paths:
  /planets:
    get: {operationId: listPlanets, summary: List planets, tags: [Planets], responses: {'200': {description: ok}}}
    post: {operationId: addPlanet, summary: Add a planet, tags: [Planets], responses: {'201': {description: made}}}
  /stars:
    get: {operationId: listStars, summary: List stars, tags: [Stars], responses: {'200': {description: ok}}}
`;
const two = one.replace("List stars", "List all stars").replace("addPlanet, summary: Add a planet", "makePlanet, summary: Make a planet");
const given = (name, text) => { const at = path.join(work, name); fs.writeFileSync(at, text); return at; };

/** Choose a file in the open window, as the picker of the system does. */
async function choose(file) {
  const { result } = await send("Runtime.evaluate", { expression: 'document.querySelector("#dialog input[type=file]")' });
  await send("DOM.setFileInputFiles", { files: [file], objectId: result.objectId });
}

try {
  await size(1440, 900);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  await open(site);
  expect("a site without an API has no list of endpoints", await run(`return !!${group}`), false);

  // ---- Adding one ----------------------------------------------------------------
  await click('document.querySelector("#new")');
  await click('[...document.querySelectorAll("#dialog .segments button")].find((one) => one.value === "api")');
  expect("what the window asks for", await run('return [...document.querySelectorAll("#dialog label")].filter((one) => one.checkVisibility()).map((one) => one.firstChild.textContent)'), ["OpenAPI file"]);
  await shot("new");
  await choose(given("bytes.yaml", Buffer.from([0xff, 0xfe, 0, 98])));
  await click(button("Create", "#dialog"));
  await until("a file that is no text is refused", problem + '.includes("can’t be read as text")');
  await choose(given("bad.yaml", "openapi: 3.0.0\npaths: {}\n"));
  await click(button("Create", "#dialog"));
  await until("a file with a mistake is refused", problem + '.includes("there are no endpoints in it")');
  expect("no file was made", has("content/docs/api"), false);
  await choose(given("one.yaml", one));
  await click(button("Create", "#dialog"));
  await settled(first);
  expect("the file beside the page", read(spec), one);
  expect("the page is a draft with the switch on", [/^draft: true$/m.test(read(first)), /^playground: true$/m.test(read(first))], [true, true]);
  await until("the details name the file", 'return document.querySelector("#details .api p").textContent === "The endpoints come from content/docs/api/openapi.yaml. It has 3 endpoints."');
  expect("fields that have a control are not listed again", await run('return document.querySelector("#details").innerText.toLowerCase().includes("openapi\\n")'), false);
  await shot("page");

  // ---- The switch ------------------------------------------------------------------
  await click('document.querySelector("#details .api .toggle input")');
  await soon("Try it is off", () => !read(first).includes("playground"));
  await click('document.querySelector("#details .api .toggle input")');
  await soon("Try it is on again", () => /^playground: true$/m.test(read(first)));

  // ---- The languages of the examples -------------------------------------------------
  const language = (title) => `[...document.querySelectorAll("#details .languages label")].find((one) => one.textContent.trim() === "${title}").querySelector("input")`;
  expect("all languages are on", await run('return [...document.querySelectorAll("#details .languages input")].map((one) => one.checked).join()'), "true,true,true,true,true,true,true");
  const boxes = 'return [...document.querySelectorAll("#details .languages input")].map((one) => Number(one.checked)).join("")';
  const goIsOff = () => /code_languages/.test(read(first)) && !/\bgo\b/.test(read(first));
  await click(language("Go"));
  await soon("Go is off in the file", goIsOff);
  // Both draw the details again, from what the page has now.
  await click('document.querySelector("#undo")');
  await soon("Undo brings Go back", () => !read(first).includes("code_languages"));
  expect("and its box", await run(boxes), "1111111");
  await click('document.querySelector("#redo")');
  await soon("Redo takes it away", goIsOff);
  expect("its box too", await run(boxes), "1110111");
  for (const title of ["curl", "JavaScript", "Rust"]) await click(language(title));
  await soon("the others are in the file", () => /^code_languages:\s*(\[python, csharp, blood\]|\n\s*- python\n\s*- csharp\n\s*- blood)$/m.test(read(first)));
  for (const title of ["C#", "Blood"]) await click(language(title));
  expect("the last one can't go", await run(`return ${language("Python")}.disabled`), true);
  for (const title of ["Rust", "curl", "JavaScript", "Go", "C#", "Blood"]) await click(language(title));
  await soon("with all of them, the line is gone", () => !read(first).includes("code_languages"));
  await shot("languages");

  // ---- Looking at an endpoint --------------------------------------------------------
  fs.writeFileSync(path.join(site, "content/docs/api/guide.md"), "---\ntitle: First steps\n---\n\nBegin with [the list](/docs/api/list-planets/) and [adding](/docs/api/add-planet/).\n");
  await until("the guide is listed", `return ${row("First steps")}`);
  await click(group);
  await click(row("Add a planet"));
  await until("the endpoint is shown", `return ${frameText} === "Add a planet"`);
  expect("the line above it", await run(`return ${above}`), "This page comes from content/docs/api/openapi.yaml, so it can’t be edited here. Open “Planets API”");
  expect("nothing in it can be edited", await run('return !!document.querySelector("#page").contentDocument.querySelector("[contenteditable]") || document.querySelector("#details").checkVisibility() || document.querySelector("#toggle-details").checkVisibility() || document.querySelector("#visual").checkVisibility()'), false);
  expect("the chosen row", await run('return document.querySelector("#tree [aria-current]").textContent'), "Add a planetPOST");
  expect("the address of View", await run('return new URL(document.querySelector("#view").href).pathname'), "/docs/api/add-planet/");
  await shot("endpoint");
  // Links in it lead to what the editor has.
  await run('[...document.querySelector("#page").contentDocument.querySelectorAll("a")].find((one) => new URL(one.href).pathname === "/docs/api/list-stars/").click()');
  await until("a link leads to the next endpoint", `return ${frameText} === "List stars"`);
  await run("history.back()");
  await until("Back leads to the one before", `return ${frameText} === "Add a planet"`);
  await send("Page.reload", {});
  await until("the address names the endpoint", `return ${frameText} === "Add a planet" && ${above}.startsWith("This page comes from")`);
  await click(button("Open “Planets API”", "#above"));
  await settled(first);
  expect("the line is gone", await run('return document.querySelector("#above").hidden'), true);
  await run('const field = document.querySelector("#filter"); field.value = "stars"; field.dispatchEvent(new Event("input"));');
  await until("the search finds endpoints", `return ${row("List stars")}?.closest("section").firstChild.textContent === "Endpoints"`);
  expect("the count has the endpoints in it", await run('return document.querySelector("#found").textContent'), "1 found");
  await shot("search");
  await click(row("List stars"));
  await until("one that was found opens", `return ${frameText} === "List stars"`);
  await run('const field = document.querySelector("#filter"); field.value = ""; field.dispatchEvent(new Event("input"));');
  await click(row("First steps"));
  await settled("content/docs/api/guide.md");
  await click('[...document.querySelectorAll("#tree .page")].find((one) => one.title === "' + first + '")');
  await settled(first);

  // ---- A newer file -----------------------------------------------------------------
  const newer = async (text) => { await click(button("Replace file…", "#details")); await choose(given("newer.yaml", text)); await click(button("Continue", "#dialog")); };
  await newer(one);
  await until("the same file says so", problem + '.startsWith("This is the same file")');
  await click(button("Cancel", "#dialog"));
  await newer(two);
  await until("the changes are listed", 'return document.querySelector("#dialog h2").textContent === "Replace openapi.yaml?"');
  expect("what changes", await run('return [...document.querySelectorAll("#dialog h3, #dialog li")].map((one) => one.textContent)'), ["1 new", "Make a planet (POST)", "1 changed", "List all stars (GET)", "1 gone", "Add a planet (POST)"]);
  expect("what would break", await run('return document.querySelector("#dialog p.problem:not([role])").textContent'), "1 page links to what is gone: First steps. Those links will lead nowhere.");
  expect("nothing is written yet", read(spec), one);
  await shot("newer");
  await click(button("Replace", "#dialog .actions"));
  await soon("the file is replaced", () => read(spec) === two);
  await until("the list follows", `return ${group}.textContent.includes("3") && ${row("Make a planet")}`);
  await until("the broken link is counted", 'return !document.querySelector("#broken").hidden');
  await click(button("Undo", "#toasts"));
  await soon("the old file is back", () => read(spec) === one);
  await until("and its endpoints", `return ${row("Add a planet")}`);

  // ---- What is wrong with the site -------------------------------------------------------------
  await newer(one.replace("listStars", "guide"));
  await until("an address that a page has is refused", problem + '.includes("which your page “First steps” has already")');
  await click(button("Cancel", "#dialog"));
  const twice = path.join(site, "content/docs/twice.md");
  fs.writeFileSync(twice, "---\ntitle: Twice\nurl: /docs/api/guide/\n---\n\nx\n");
  await sleep(1500);
  await newer(two);
  await click(button("Replace", "#dialog .actions"));
  await until("the editor says what is wrong", 'return !document.querySelector("#notice").hidden && document.querySelector("#notice").textContent.includes("both build to")');
  fs.rmSync(twice);
  await click(button("Undo", "#toasts"));
  await soon("the file from before is back", () => read(spec) === one);
  await until("nothing is said once it is right", 'return document.querySelector("#notice").hidden');
  await until("the list is right again", `return ${row("Add a planet")}`);

  // ---- An endpoint that goes away while it is shown --------------------------------------
  await click(row("Add a planet"));
  await until("it is shown", `return ${frameText} === "Add a planet"`);
  fs.writeFileSync(path.join(site, spec), two);
  await until("the editor says that it is gone", 'return document.querySelector("#toasts").textContent.includes("There is no endpoint at /docs/api/add-planet/ any more.") && !document.querySelector("#welcome").hidden');
  fs.writeFileSync(path.join(site, spec), one);

  // ---- A file that is missing ------------------------------------------------------------
  await click('[...document.querySelectorAll("#tree .page")].find((one) => one.title === "' + first + '")');
  await settled(first);
  fs.rmSync(path.join(site, spec));
  await until("the details say that it is missing", 'return document.querySelector("#details .api p")?.textContent.startsWith("The file content/docs/api/openapi.yaml is missing.")');
  await shot("missing");
  await click(button("Choose file…", "#details"));
  await choose(given("one.yaml", one));
  await click(button("Continue", "#dialog"));
  await click(button("Replace", "#dialog .actions"));
  await soon("the file is there again", () => has(spec) && read(spec) === one);
  await until("the details know it", 'return document.querySelector("#details .api p")?.textContent.includes("It has 3 endpoints.")');

  // ---- A narrow screen ---------------------------------------------------------------------
  await run('location.hash = "#!url=%2Fdocs%2Fapi%2Fadd-planet%2F"');
  await until("the endpoint is shown again", `return ${frameText} === "Add a planet"`);
  await size(375, 720);
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
  await run('document.body.classList.add("no-sidebar")');
  const wide = 'return [document.documentElement.scrollWidth, document.querySelector("#page").contentDocument.documentElement.scrollWidth].map((width) => width > 375)';
  expect("an endpoint fits", await run(wide), [false, false]);
  await shot("narrow");
  await run('document.querySelector("#new").click()');
  await click('[...document.querySelectorAll("#dialog .segments button")].find((one) => one.value === "api")');
  expect("the kinds fit in the window", await run('const box = document.querySelector("#dialog").getBoundingClientRect(); return box.right <= 375 && document.querySelector("#dialog").scrollWidth <= document.querySelector("#dialog").clientWidth && [...document.querySelectorAll("#dialog .segments button")].every((one) => one.getBoundingClientRect().right <= box.right && one.scrollWidth <= one.clientWidth)'), true);
  await shot("narrow-new");
  await click(button("Cancel", "#dialog"));
  await size(1440, 900);
  await run('document.body.classList.remove("no-sidebar")');
  await click('[...document.querySelectorAll("#tree .page")].find((one) => one.title === "' + first + '")');
  await settled(first);

  // ---- A file of the code ------------------------------------------------------------------
  fs.writeFileSync(path.join(site, "openapi.yaml"), one);
  fs.writeFileSync(path.join(site, first), read(first).replace(/^openapi: .*$/m, "openapi: /openapi.yaml"));
  await until("the editor leaves it alone", 'return document.querySelector("#details .api p")?.textContent.includes("so your code keeps it up to date") && ![...document.querySelectorAll("#details button")].some((one) => one.textContent.includes("file…"))');
} catch (error) { failures.push(error.message); await shot("failed"); }
await end("apis ok");
