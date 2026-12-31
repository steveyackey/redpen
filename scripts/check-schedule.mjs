// Pages that go online by themselves, in the visual editor in headless Chrome with real clicks: choosing a time, summer
// time, moving and canceling it, a time that comes while the editor is open, going online through Git, and that the
// editor and redpen agree about what is an exact time.
// Usage: node scripts/check-schedule.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
process.env.TZ = "America/New_York";
const { freePort, sleep } = await import("./browser.mjs");
const { editorCheck } = await import("./editor-check.mjs");

const { redpen, work, run, size, reach, open, stop, until, expect, click, button, settled, end } = await editorCheck("schedule", 2);
const site = path.join(work, "site"), online = path.join(work, "online.git");
fs.writeFileSync(path.join(work, "gitconfig"), "[user]\n\tname = T\n\temail = t@t.example\n[init]\n\tdefaultBranch = main\n[commit]\n\tgpgsign = false\n");
Object.assign(process.env, { GIT_CONFIG_GLOBAL: path.join(work, "gitconfig"), GIT_CONFIG_NOSYSTEM: "1", XDG_CONFIG_HOME: path.join(work, "settings") });
const git = (dir, ...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
const file = (name) => path.join(site, `content/posts/${name}.md`);
const read = (name) => fs.readFileSync(file(name), "utf8");
const write = (name, front) => fs.writeFileSync(file(name), `---\ntitle: ${name}\ndescription: D\ndate: 2026-01-01\n${front}---\n\nWords.\n`);
const go = async (name) => { await run(`location.hash = "content/posts/${name}.md"; return 1`); await settled(`content/posts/${name}.md`); };
const saved = async (name, test, what) => { for (let i = 0; i < 100 && !test(read(name)); i++) await sleep(50); expect(what, test(read(name)) || read(name), true); };
const status = () => run('return document.querySelector("#details [data-field=draft] [aria-pressed=true]").textContent');
const choices = () => run('return [...document.querySelectorAll("#details [data-field=draft] button")].map((one) => one.textContent)');
const field = '#details [data-field="publish_at"] input';
const note = () => run('return document.querySelector("#details [data-field=publish_at] [role=status]")?.textContent ?? ""');
const pick = (value) => run(`const e = document.querySelector('${field}'); e.value = ${JSON.stringify(value)}; for (const type of ["input", "change"]) e.dispatchEvent(new Event(type, { bubbles: true })); return 1`);
const year = new Date().getFullYear() + 1;

/** Ways to write a time. The editor and redpen have to agree about each. */
const WAYS = ["2099-01-05 09:00 -05:00", "2099-01-05 9:00 -0500", "2099-01-05T09:00:00-05:00", "2099-01-05  14:00Z", "2099-01-05 14:00 UTC", "2099-01-05 14:00 GMT", "2099-01-05 14:00:30.5 z", "2099-01-05", "2099-01-05 09:00", "2099-01-05 9:00 AM", "2099-01-05 09:00 EST", "2099-02-30 09:00 Z", "2099-01-05 25:00 Z", "2099-01-05 09:60 Z", "2099-01-05 24:00 Z", "2099-01-05 09:00 +5", "2099-01-05 9:5 Z", "2099-01-05 009:00 Z", "2099-01-05 09:00:00.5.5 Z", "2026-12-30 09:00 Z", "soon", "true", "2099"];

try {
  await size(1440, 1000);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  write("idea", "draft: true\n");
  write("live", "");
  WAYS.forEach((way, i) => write(`way-${i}`, `draft: true\npublish_at: ${way}\n`));

  // ---- The editor and redpen agree ------------------------------------------------------
  await reach(["momentOf"]);
  await open(site, "content/posts/idea.md");
  await settled("content/posts/idea.md");
  const known = new Map(JSON.parse(execFileSync(redpen, ["list", site, "--scheduled", "--json"], { encoding: "utf8" })).waiting.map((one) => [one.file, Date.parse(one.publish_at)]));
  for (const [i, way] of WAYS.entries()) expect(`“${way}”`, await run(`return window.inside.momentOf(${JSON.stringify(way)})?.getTime() ?? null`), known.get(`content/posts/way-${i}.md`) ?? null);
  expect("a list is no time", await run('return window.inside.momentOf(["2099-01-05 09:00 Z"])'), null);
  expect("times that redpen reads", known.size, 7);
  await go("way-8");
  expect("a time without an offset", [await status(), (await note()).startsWith("This is not a time that redpen can read")], ["Scheduled", true]);
  WAYS.forEach((_, i) => fs.rmSync(file(`way-${i}`)));

  // ---- Choosing a time ----------------------------------------------------------------------
  await go("idea");
  await until("the others are gone", 'return ![...document.querySelectorAll("#tree a")].some((a) => a.textContent.includes("way-"))');
  expect("what a post can be", [await choices(), await status()], [["Draft", "Scheduled", "Published"], "Draft"]);
  await click(button("Scheduled", "#details"));
  await saved("idea", (text) => /draft: true/.test(text) && /publish_at: .* 09:00 -0[45]:00/.test(text), "tomorrow at nine to start with");
  expect("the first one says what it needs", await run('return document.querySelector("#details").textContent.includes("The site needs a timer for this. Set it up once")'), true);
  await pick(`${year}-07-06T08:30`);
  await saved("idea", (text) => text.includes(`${year}-07-06 08:30 -04:00`), "summer time");
  await pick(`${year}-01-05T09:00`);
  await saved("idea", (text) => text.includes(`${year}-01-05 09:00 -05:00`), "winter time");
  expect("the note", (await note()).replace(/\s/g, " "), `Goes online ${new Date(year, 0, 5).toLocaleDateString("en", { weekday: "long" })}, January 5, ${year} at 9:00 AM, your time`);
  await pick("2020-01-01T09:00");
  expect("a time that has passed", await note(), "Choose a time that is still ahead");
  await sleep(1200);
  expect("and it is not written", read("idea").includes(`${year}-01-05 09:00 -05:00`), true);
  await until("the list says so", 'return [...document.querySelectorAll("#tree a")].some((a) => a.textContent.includes("idea") && a.textContent.includes("Scheduled"))');
  expect("no Publish button without Git", await run('return document.querySelector("#publish").hidden'), true);

  // ---- Changing one's mind ---------------------------------------------------------------------
  await click(button("Draft", "#details"));
  await saved("idea", (text) => /draft: true/.test(text) && !text.includes("publish_at"), "back to a draft");
  await click(button("Scheduled", "#details"));
  await saved("idea", (text) => text.includes("publish_at"), "scheduled again");
  const planned = read("idea");
  await click(button("Published", "#details"));
  await saved("idea", (text) => !text.includes("publish_at") && !text.includes("draft: true") && !text.includes("date: 2026-01-01"), "published now, with the date of today");
  await click(button("Undo", "#toasts"));
  await saved("idea", (text) => text.includes(/publish_at: .*/.exec(planned)[0]) && /draft: true/.test(text), "undone");
  await go("live");
  expect("a published post", await status(), "Published");
  await run('location.hash = "content/pages/about.md"; return 1');
  await settled("content/pages/about.md");
  expect("a page has two states", await choices(), ["Draft", "Published"]);

  // ---- A field of the site's own with that name -------------------------------------------------
  for (const own of ["2024-05-01", "soon"]) {
    write("live", `draft: true\npublish_at: ${own}\n`);
    await go("live");
    await until("a draft with a field of its own", 'return document.querySelector("#details [data-field=draft] [aria-pressed=true]").textContent === "Draft"');
    await click(button("Published", "#details"));
    await saved("live", (text) => !text.includes("draft: true") && text.includes(`publish_at: ${own}`) && text.includes("date: 2026-01-01"), "published, and the field and the date stay");
    await click(button("Draft", "#details"));
    await saved("live", (text) => text.includes("draft: true") && text.includes(`publish_at: ${own}`) && text.includes("date: 2026-01-01"), "a draft again, and they stay");
    await until("it is saved", 'return document.querySelector("#status").textContent === "Saved"');
    await run('location.hash = "content/pages/about.md"; return 1');
    await settled("content/pages/about.md");
  }

  // ---- Its time comes ------------------------------------------------------------------------------
  const soon = new Date(Date.now() + 4000).toISOString();
  write("live", `draft: true\npublish_at: ${soon}\n`);
  await go("live");
  await until("it waits", 'return document.querySelector("#details [data-field=draft] [aria-pressed=true]").textContent === "Scheduled"');
  await until("it is published by itself", 'return document.querySelector("#details [data-field=draft] [aria-pressed=true]").textContent === "Published"', 15000);
  expect("its date", await run('return document.querySelector("#details [data-field=date] input").value'), soon.slice(0, 10));
  expect("nothing was written", read("live").includes(soon) && read("live").includes("draft: true"), true);
  await click(button("Draft", "#details"));
  await saved("live", (text) => /draft: true/.test(text) && !text.includes("publish_at") && text.includes(`date: ${soon.slice(0, 10)}`), "taken back, it keeps the day");
  // Chrome would ask before it leaves a page that is not saved.
  await until("the editor is done", 'return document.querySelector("#status").textContent === "Saved"');
  await stop();

  // ---- Through Git ----------------------------------------------------------------------------------
  git(work, "init", "--quiet", "--bare", online);
  git(site, "init", "--quiet");
  git(site, "add", "--all");
  git(site, "commit", "--quiet", "--message", "start");
  git(site, "remote", "add", "origin", online);
  git(site, "push", "--quiet", "--set-upstream", "origin", "main");
  const child = spawn("script", ["-qec", `'${redpen}' edit '${site}' --allow-publish --no-open -p ${await freePort()}`, "/dev/null"], { stdio: ["pipe", "pipe", "ignore"] });
  let out = "";
  child.stdout.on("data", (data) => { if (!out.includes("[y/N]") && (out + data).includes("[y/N]")) child.stdin.write("y\n"); out += data; });
  for (let i = 0; i < 100 && !out.includes("editing "); i++) await sleep(50);
  child.kill();
  write("idea", `draft: true\npublish_at: ${year}-01-05 09:00 -05:00\n`);
  await open(site, "content/posts/idea.md");
  await settled("content/posts/idea.md");
  await until("the button is there", 'return !document.querySelector("#publish").hidden');
  expect("the note says what to do now", (await note()).endsWith("your time. Choose Publish now, once"), true);
  await click('document.querySelector("#publish")');
  await until("the list", 'return document.querySelector("#dialog").innerText.includes("Put online")', 15000);
  expect("the list says when", (await run('return document.querySelector("#dialog .rows").innerText')).replace(/\s+/g, " ").trim(), `idea content/posts/idea.md Goes online Jan 5, ${year}, 9:00 AM`);
  await click(button("Put online", "#dialog"));
  await until("it is on its way", 'return document.querySelector("#toasts").textContent.includes("on its way")', 15000);
  const pushed = git(online, "show", "main:content/posts/idea.md");
  expect("what is in Git still waits", pushed.includes("draft: true") && pushed.includes(`publish_at: ${year}-01-05 09:00 -05:00`), true);
} catch (error) { expect("the check", error.stack, ""); } finally { await end("Pages can be scheduled in the editor."); }
