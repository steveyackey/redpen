// The visual editor at every window width, in headless Chrome: the page must keep its room and
// every control must stay in reach, with the page list and the details open and closed.
// Usage: node scripts/check-editor.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import path from "node:path";
import { freePort, openBrowser, sleep, workspace } from "./browser.mjs";

const redpen = path.resolve(process.argv[2] ?? "result/bin/redpen");
const WIDTHS = [559, 560, 759, 760, 761, 1099, 1101, 1280];
for (let width = 320; width <= 1100; width += 20) if (!WIDTHS.includes(width)) WIDTHS.push(width);
const PAGE = "content/pages/about.md";

const space = workspace("check-editor", 3);
const { work, start, finish } = space;

const failures = [];
try {
  const site = path.join(work, "site");
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  const port = await freePort();
  start(redpen, ["edit", site, "--no-open", "-p", String(port)]);
  const { send, run, size } = await openBrowser(space);
  let loads = 0;
  const load = async () => {
    const nth = ++loads;
    await send("Page.navigate", { url: `http://127.0.0.1:${port}/_redpen/edit?load=${nth}#${PAGE}` });
    for (let i = 0; i < 200; i++) {
      await sleep(50);
      if (await run(`return location.search === "?load=${nth}" && !!document.querySelector("#page")?.contentDocument?.querySelector("[contenteditable]")`).catch(() => false)) return;
    }
    throw new Error("the page did not open");
  };

  const measure = () => run(`
    const box = (id) => document.getElementById(id).getBoundingClientRect();
    const shown = (id) => getComputedStyle(document.getElementById(id)).visibility !== "hidden";
    const list = shown("sidebar"), details = shown("details"), page = box("page"), problems = [];
    const over = (id) => getComputedStyle(document.getElementById(id)).position === "fixed";
    const want = innerWidth - (list && !over("sidebar") ? box("sidebar").width : 0) - (details && !over("details") ? box("details").width : 0);
    if (Math.abs(page.width - want) > 4) problems.push("the page is " + Math.round(page.width) + " px wide, not " + Math.round(want));
    if (page.width < 300 || page.height < 500) problems.push("the page is only " + Math.round(page.width) + " x " + Math.round(page.height));
    if (list && box("sidebar").width < 200) problems.push("the page list is " + Math.round(box("sidebar").width) + " px wide");
    if (details && box("details").width < 200) problems.push("the details are " + Math.round(box("details").width) + " px wide");
    if (document.documentElement.scrollWidth > innerWidth) problems.push("the window scrolls sideways");
    for (const control of document.querySelectorAll("#bar button, #bar a")) {
      if (!control.checkVisibility()) continue;
      const r = control.getBoundingClientRect();
      if (r.right > box("bar").right + .5 || r.left < box("bar").left - .5) problems.push("#" + control.id + " is partly outside of the bar");
      if (!control.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) problems.push("#" + control.id + " cannot be clicked");
    }
    return { list, details, problems };`);
  const set = (list, details) => run(`
    const shown = (id) => getComputedStyle(document.getElementById(id)).visibility !== "hidden";
    if (shown("sidebar") !== ${list}) document.getElementById("toggle-sidebar").click();
    if (shown("details") !== ${details}) document.getElementById("toggle-details").click();`);
  const note = (width, how, { list, details, problems }) => {
    for (const problem of problems) failures.push(`${width} px, ${how}, list ${list ? "open" : "closed"}, details ${details ? "open" : "closed"}: ${problem}`);
  };

  const fill = () => run('document.getElementById("publish").hidden = false; document.getElementById("status").textContent = "Not saved"');

  for (const width of WIDTHS.sort((a, b) => a - b)) {
    await size(width);
    await load();
    const first = await measure();
    note(width, "as opened", first);
    if (width <= 760 && (first.list || first.details)) failures.push(`${width} px: a panel covers the page as it opens`);
    for (const list of [false, true]) for (const details of [false, true]) {
      await set(list, details);
      const seen = await measure();
      if (seen.list !== list || seen.details !== details) failures.push(`${width} px: a panel button does nothing`);
      note(width, "after the buttons", seen);
    }
    // The fullest bar: a draft with unsaved text.
    await set(false, false);
    await fill();
    note(width, "a draft", await measure());
    if (width > 760) { await set(true, false); note(width, "a draft", await measure()); }
  }
  // Fingers need larger buttons, on tablets too. Only Chrome can be told to have a touch screen.
  if (!process.env.ENGINE) {
    await send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await send("Emulation.setDeviceMetricsOverride", { width: 768, height: 800, deviceScaleFactor: 1, mobile: true });
    await load();
    if (!await run('return matchMedia("(pointer: coarse)").matches')) failures.push("the browser doesn't pretend to have a touch screen");
    await fill();
    for (let width = 320; width <= 1100; width += 12) for (const list of [false, true]) {
      await send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: true });
      await set(list && width > 760, false);
      note(width, "a draft, with fingers", await measure());
      await run('document.getElementById("publish").classList.add("over")');
      note(width, "published, with fingers", await measure());
      await run('document.getElementById("publish").classList.remove("over")');
    }
    await send("Emulation.setTouchEmulationEnabled", { enabled: false });
  }
  // A window that was wide and becomes narrow keeps its panels.
  await size(1280);
  await load();
  await set(true, true);
  for (const width of WIDTHS) { await size(width); await sleep(30); note(width, "made narrower", await measure()); }
} catch (error) {
  failures.push(error.message);
}
if (failures.length) console.error(failures.join("\n") + `\n${failures.length} problems`);
else console.log(`editor ok at ${WIDTHS.length} widths from ${WIDTHS[0]} to ${WIDTHS.at(-1)} px`);
await finish(failures.length ? 1 : 0);
