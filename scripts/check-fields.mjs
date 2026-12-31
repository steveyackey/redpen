// The fields that `post_fields` in site.yaml gives every post, in the visual editor in headless Chrome with real clicks
// and keys: they show on every post, suggest their values, say what is missing as `redpen check` does, and are never
// written by themselves. Usage: node scripts/check-fields.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, send, run, size, press, open, until, expect, click, button, settled, end } = await editorCheck("fields", 2);
const site = path.join(work, "site");
const file = (name) => path.join(site, name);
const read = (name) => fs.readFileSync(file(name), "utf8");
const type = (text) => send("Input.insertText", { text });
const field = (name, part = "") => `document.querySelector('#details [data-field="${name}"]${part}')`;
const mark = (name) => run(`const e = ${field(name, " .needs")}; return e && !e.hidden ? e.textContent : ""`);
const go = async (name) => { await run(`location.hash = "content/posts/${name}.md"; return 1`); await settled(`content/posts/${name}.md`); };
const saved = (name, text) => until(`${name} has ${text}`, "return 1").then(async () => {
  for (let i = 0; i < 100 && !read(`content/posts/${name}.md`).includes(text); i++) await sleep(50);
  expect(`${name}.md`, read(`content/posts/${name}.md`).includes(text) || read(`content/posts/${name}.md`), true);
});

/** Ways to write a field. The editor and `redpen check` have to agree about each. */
const WAYS = ["", "KEY:", 'KEY: "  "', "KEY: []", 'KEY: [""]', "KEY: News", 'KEY: " News "', "KEY: news", "KEY: [News, Guides]", "KEY: [News, Odd]", "KEY: 7", "KEY: 0", "KEY: 1.0", "KEY: 1", "KEY: [1.0]", "KEY: {name: 1.0}", "KEY: 2.5", "KEY: 2.50", 'KEY: "2.5"', "KEY: 2", "KEY: false", "KEY: {}", "KEY: {name: News}", "KEY: {a: b}"];

try {
  await size(1440, 1000);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  fs.rmSync(file("content/posts/hello-world.md"));
  fs.appendFileSync(file("site.yaml"), `
authors:
  - name: Ann Lee
  - name: King, Jr.
post_fields:
  author:
    required: true
  category:
    required: true
    values: [News, Guides, "1.0", "2.50", "true"]
  reviewed_by:
  tags:
    required: true
  topics_covered:
    values: ["Food, drink", Music]
  slug:
  aliases:
  series_order:
`);
  const write = (name, front, body = "Words.") => fs.writeFileSync(file(`content/posts/${name}.md`), `---\ntitle: ${name}\ndescription: D\ndate: 2026-01-01\n${front}---\n\n${body}\n`);
  WAYS.forEach((way, i) => write(`way-${i}`, `author: Ann Lee\ntags: [x]\n${way && way.replace("KEY", "category") + "\n"}`));
  write("bare", "draft: true\n");
  write("mood-a", "author: Ann Lee\ncategory: News\ntags: [x]\nmood: Calm\n");
  write("mood-b", "author: Ann Lee\ncategory: News\ntags: [x]\nmood: Wild\ntopics_covered: [Music]\n");
  await open(site, "content/posts/bare.md");
  await settled("content/posts/bare.md");

  // ---- What shows, and that showing writes nothing ----------------------------------
  const untouched = read("content/posts/bare.md");
  expect("the marks of a bare post", [await mark("author"), await mark("category"), await mark("reviewed_by"), await mark("tags")], ["Missing. Every post needs it", "Missing. Every post needs it", "", "Missing. Every post needs it"]);
  await go("way-5");
  await go("bare");
  expect("a post that was only looked at", read("content/posts/bare.md"), untouched);
  await run('location.hash = "content/pages/about.md"; return 1');
  await settled("content/pages/about.md");
  expect("a page has none of the fields", await run(`return !!${field("author")} || !!document.querySelector(".needs")`), false);

  // ---- The editor and `redpen check` agree --------------------------------------------
  const said = spawnSync(redpen, ["check", site], { encoding: "utf8" }).stderr;
  for (const [i, way] of WAYS.entries()) {
    await go(`way-${i}`);
    const seen = await mark("category");
    // check names five files for each fault, so ask about this one alone.
    const alone = path.join(work, `alone-${i}`);
    fs.mkdirSync(path.join(alone, "content/posts"), { recursive: true });
    fs.cpSync(file("templates"), path.join(alone, "templates"), { recursive: true });
    fs.cpSync(file("site.yaml"), path.join(alone, "site.yaml"));
    fs.cpSync(file(`content/posts/way-${i}.md`), path.join(alone, `content/posts/way-${i}.md`));
    const { status, stderr } = spawnSync(redpen, ["check", alone], { encoding: "utf8" });
    expect(`${way || "nothing"}: the editor says “${seen}”, and check ${stderr}`, seen === "", status === 0);
    expect(`${way || "nothing"}: missing`, seen.startsWith("Missing"), stderr.includes("`category` is missing"));
  }
  expect("check on the whole site", said.includes("`category` is `Odd`") && !said.includes("bare.md"), true);

  // ---- Filling them ---------------------------------------------------------------------
  await go("bare");
  expect("the names that Author suggests", await run(`return [...${field("author")}.querySelectorAll("option")].map((o) => o.value)`), ["Ann Lee", "King, Jr."]);
  await click(field("author", " input"));
  await type("ann lee");
  await press("Enter");
  await saved("bare", 'author: "Ann Lee"\n');
  expect("the mark goes at once", await mark("author"), "");
  // A comma in a name on the list does not end the name.
  await click(field("author", " input"));
  await type("King");
  await press(",");
  await type(", Jr.");
  await press("Enter");
  await saved("bare", 'author: ["Ann Lee", "King, Jr."]');
  await click(field("author", ' [aria-label="Remove Ann Lee"]'));
  await saved("bare", 'author: "King, Jr."\n');

  await click(field("category", " input"));
  await type("Odd");
  await press("Enter");
  await press("Tab");
  await until("the wrong value is named", `return ${field("category", " .needs")}.textContent.includes("“Odd” is not one of the choices")`);
  await saved("bare", "Odd");

  // ---- What other posts hold does not change a field that has choices ----------------------
  await go("way-10");
  expect("a number in the way", await run(`const i = ${field("category", " input")}; return [i.type, i.value, i.getAttribute("list") !== null]`), ["text", "7", true]);
  expect("one control for each field", await run(`return ["slug", "aliases", "series_order"].map((n) => document.querySelectorAll('#details [data-field="' + n + '"]').length)`), [1, 1, 1]);
  expect("and one label", await run(`return ["Slug", "Aliases", "Series order"].filter((n) => [...document.querySelectorAll("#details label, #details .label")].some((l) => l.textContent.trim().startsWith(n)))`), []);
  // A choice with a comma in it, typed and in other capitals.
  await go("mood-b");
  await click(field("topics_covered", " input"));
  await type("food");
  await press(",");
  await type(", drink");
  await press("Enter");
  await saved("mood-b", 'topics_covered: [Music, "Food, drink"]');
  // Without choices, the writer decides about capitals, whatever others wrote.
  await go("mood-b");
  await click(field("mood", " input"));
  await run(`${field("mood", " input")}.select(); return 1`);
  await type("calm");
  await press("Tab");
  await saved("mood-b", "mood: calm\n");
  await go("bare");

  // ---- Publishing goes on, and says what is left ------------------------------------------
  await click(button("Publish"));
  await until("the message names what is left", 'return document.querySelector("#toasts").textContent.includes("It still needs: Category, Tags.")');
  await saved("bare", "category");
  for (let i = 0; i < 100 && /draft: true/.test(read("content/posts/bare.md")); i++) await sleep(50);
  expect("the post is published", /draft: true/.test(read("content/posts/bare.md")), false);

  // ---- A new post ----------------------------------------------------------------------------
  execFileSync(redpen, ["new", "post", "Fresh", site], { stdio: "ignore" });
  await until("the new post is in the list", 'return [...document.querySelectorAll("#tree a")].some((a) => a.textContent.includes("Fresh"))');
  await go("fresh");
  expect("its empty line is missing", await mark("author"), "Missing. Every post needs it");
  await click(field("reviewed_by", " input"));
  await type("Cy");
  await press("Tab");
  await saved("fresh", "reviewed_by: Cy\n");
  expect("the other lines", read("content/posts/fresh.md").includes("author:\ncategory:\n"), true);

  // ---- Another program changes the page while a field is half typed ------------------------------
  for (const [name, half, whole] of [["category", "Gui", "category: "], ["reviewed_by", "Bo", "reviewed_by: Bob"]]) {
    await click(field(name, " input"));
    await run(`${field(name, " input")}.select(); return 1`);
    await type(half);
    const now = "Words from outside, for " + name + ".";
    fs.writeFileSync(file("content/posts/fresh.md"), read("content/posts/fresh.md").replace(/\n\n[^]*$/, "\n\n" + now + "\n"));
    await sleep(1000);
    expect("half a word in " + name, await run(`return ${field(name, " input")}.value`), half);
    await type(name === "category" ? "des" : "b");
    await press("Tab");
    await saved("fresh", whole);
    await until("the page shows the text from outside", `return document.querySelector("#page").contentDocument?.querySelector("[data-rp-root]")?.textContent.includes(${JSON.stringify(now)})`);
    await until(name + " is stored", `return document.querySelector("#status").textContent.startsWith("Saved")`);
    expect(name + " and the text from outside", [/category: .*Guides/.test(read("content/posts/fresh.md")) || name !== "category", /reviewed_by: Bob/.test(read("content/posts/fresh.md")) || name !== "reviewed_by", read("content/posts/fresh.md").includes(now)], [true, true, true]);
  }

  // ---- A site without the two settings: one name for each post, as text ------------------------------
  const plain = path.join(work, "plain");
  execFileSync(redpen, ["new", plain], { stdio: "ignore" });
  const post = (name) => path.join(plain, `content/posts/${name}.md`);
  for (const [name, front] of [["one", "author: Ann Lee\nfeatured: true\nlabels: [a]\n"], ["two", "author: Bob\nfeatured:\nlabels:\n"]]) fs.writeFileSync(post(name), `---\ntitle: ${name}\ndescription: D\ndate: 2026-01-01\n${front}---\n\nWords.\n`);
  await open(plain, "content/posts/two.md");
  await settled("content/posts/two.md");
  await click(field("author", " input"));
  await run(`${field("author", " input")}.select(); return 1`);
  await type("ann lee");
  await press("Tab");
  for (let i = 0; i < 100 && !fs.readFileSync(post("two"), "utf8").includes("ann lee"); i++) await sleep(50);
  expect("the name as typed, in place of the other", fs.readFileSync(post("two"), "utf8").split("\n").filter((line) => /^(author|featured)/.test(line)), ["author: ann lee", "featured:"]);
  expect("an empty field stays text", await run(`return ${field("featured", " input")}.type`), "text");
  await click(field("labels", " input"));
  await type("zz");
  await press("Tab");
  for (let i = 0; i < 100 && !fs.readFileSync(post("two"), "utf8").includes("zz"); i++) await sleep(50);
  expect("an empty field takes the text as it is", fs.readFileSync(post("two"), "utf8").includes("\nlabels: zz\n"), true);
  expect("no marks", await run('return document.querySelectorAll(".needs, .fixed").length'), 0);
} catch (error) {
  expect("the check", error.message, "no error");
}
await end("fields: the editor shows them, agrees with check, and writes only what was typed");
