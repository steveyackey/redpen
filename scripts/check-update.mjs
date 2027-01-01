// A newer theme in the visual editor, in headless Chrome with real clicks: the line on the start page, every page
// now and after, updating, and Undo, for a site with the theme of an older release.
// Usage: node scripts/check-update.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { freePort, sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, run, size, press, open, stop, until, expect, click, row, button, end } = await editorCheck("update", 2);
const site = path.join(work, "site");
const files = () => {
  const out = {};
  for (const one of fs.readdirSync(site, { recursive: true, withFileTypes: true })) {
    const file = path.join(one.parentPath, one.name);
    if (one.isFile() && !file.includes(".redpen-trash")) out[path.relative(site, file)] = fs.readFileSync(file, "base64");
  }
  return out;
};
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
const frame = 'document.querySelector("#dialog iframe")?.contentDocument';
const line = 'document.querySelector("#offer span")?.textContent';

try {
  await size(1440, 900);
  // The docs example as 0.21.0 had it.
  const release = execFileSync("git", ["archive", "v0.21.0", "examples/docs"], { cwd: path.resolve(import.meta.dirname, ".."), maxBuffer: 1e8 });
  fs.mkdirSync(path.join(work, "old"));
  execFileSync("tar", ["-x", "-C", path.join(work, "old")], { input: release });
  fs.renameSync(path.join(work, "old/examples/docs"), site);
  fs.writeFileSync(path.join(site, "content/docs/odd.md"), '---\ntitle: Odd\nslug: "Ünï 100% ?x#y"\n---\n\nOdd words.\n');
  fs.writeFileSync(path.join(site, "content/docs/moved.md"), '---\ntitle: Moved\nraw_html: true\n---\n\n<meta http-equiv="refresh" content="0;url=/">\n');
  fs.writeFileSync(path.join(site, "content/docs/percent.md"), '---\ntitle: Percent\nslug: "50%25 x"\n---\n\nPercent words.\n');
  const old = files();
  const port = await open(site);
  await until("the line is there", `return ${line} === "redpen has a newer theme for this site."`);

  // ---- While a page is open there is no line, and nothing asks ----------------------------------
  await click(row("Getting Started") + ' ?? document.querySelector("#tree a")');
  await until("a page is open", 'return document.querySelector("#welcome").hidden');
  expect("no line in the page", await run('return !!document.querySelector("#offer")?.checkVisibility() || document.querySelector("#dialog").open'), false);
  await run('location.hash = ""; return 1');
  await until("the start page is back", `return !document.querySelector("#welcome").hidden && !!${line}`);

  // ---- Now and after -----------------------------------------------------------------------------
  await click(button("See what changes", "#offer"));
  await until("the page after the update", `return ${frame}?.querySelector("main") && document.querySelector("#dialog [aria-pressed=true]").textContent === "After"`, 20000);
  const html = () => run(`return ${frame}.documentElement.outerHTML`);
  const looks = () => run(`const doc = ${frame}; const sheets = [...doc.styleSheets].length; return [sheets > 0, doc.defaultView.getComputedStyle(doc.body).fontFamily.length > 5]`);
  const after = await html();
  expect("it has its styles", await looks(), [true, true]);
  await run(`const at = ${frame}.defaultView; at.scrollTo(0, 150); return 1`);
  const down = await run(`return ${frame}.defaultView.scrollY`);
  await click(button("Now", "#dialog"));
  await until("the page as it is", `return document.querySelector("#dialog [aria-pressed=true]").textContent === "Now" && ${frame}?.readyState === "complete" && ${frame}.location.pathname.includes("/now/")`);
  await sleep(300);
  expect("both are different", (await html()) === after, false);
  expect("it has its styles too", await looks(), [true, true]);
  expect("at the same place", await run(`return ${frame}.defaultView.scrollY`), down);
  expect("it says what is new", await run('return document.querySelector("#dialog details li")?.textContent.length > 10'), true);
  // Another page, and a link that leads nowhere from here.
  const count = await run('return document.querySelectorAll("#dialog option").length');
  expect("there are pages to choose from", count > 3, true);
  await run('const list = document.querySelector("#dialog select"); list.selectedIndex = 2; list.dispatchEvent(new Event("change")); return 1');
  await until("the other page", `return ${frame}?.readyState === "complete" && ${frame}.location.pathname === "/_redpen/edit/trial/now" + document.querySelector("#dialog select").value`);
  await sleep(300);
  const there = await run(`return ${frame}.location.href`);
  await run(`${frame}.querySelector("a[href^='/']").click(); return 1`);
  await sleep(500);
  await run(`const link = ${frame}.querySelector("a[href^='/']"); link.target = "_self"; document.querySelector("#dialog iframe").onload(); link.click(); return 1`);
  await sleep(500);
  expect("a link stays here", await run(`return ${frame}.location.href`), there);
  // The search box of the page sends a form, and the page after it would be one of the live site.
  await run('const list = document.querySelector("#dialog select"); list.value = "/search/"; list.dispatchEvent(new Event("change")); return 1');
  await until("the search page", `return ${frame}?.readyState === "complete" && ${frame}.location.pathname.endsWith("/search/") && !!${frame}.querySelector("form")`);
  await run(`${frame}.querySelector("form").requestSubmit(); return 1`);
  await sleep(700);
  expect("a form stays here", await run(`return ${frame}.location.pathname`), "/_redpen/edit/trial/now/search/");
  // Whoever gets away, such as before the page is there, is brought back: one load out, and one back.
  await run('window.loads = 0; document.querySelector("#dialog iframe").addEventListener("load", () => window.loads++); return 1');
  await run(`${frame}.location.assign("/"); return 1`);
  await until("back from the site", `return window.loads === 2 && ${frame}?.readyState === "complete" && ${frame}.location.pathname === "/_redpen/edit/trial/now/search/"`);
  // Once for each choice, so another one comes first.
  await click(button("After", "#dialog"));
  await until("after", `return window.loads === 3 && ${frame}?.readyState === "complete"`);
  await click(button("Now", "#dialog"));
  await until("now", `return window.loads === 4 && ${frame}?.readyState === "complete"`);
  await run(`${frame}.location.assign("http://localhost:${port}/"); return 1`);
  await until("back from another website", `return window.loads === 6 && ${frame}?.readyState === "complete" && ${frame}.location.pathname === "/_redpen/edit/trial/now/search/"`);
  // A page that moves on by itself doesn't, or it would come and go without end.
  const choose = (title) => run(`const list = document.querySelector("#dialog select"); list.value = [...list.options].find((one) => one.textContent === "${title}").value; list.dispatchEvent(new Event("change")); return 1`);
  await choose("Moved");
  await sleep(1500);
  expect("it stays", await run(`return [window.loads, ${frame}.location.pathname]`), [7, "/_redpen/edit/trial/now/docs/moved/"]);
  await choose("Percent");
  await until("the page with a percent sign", `return ${frame}?.readyState === "complete" && ${frame}.querySelector("main")?.textContent.includes("Percent words.")`);
  // A page with signs in its address that have a meaning in one.
  await choose("Odd");
  await until("the page with an odd address", `return ${frame}?.readyState === "complete" && ${frame}.querySelector("main")?.textContent.includes("Odd words.")`);
  expect("it says that an older redpen may refuse the site", await run('return document.querySelector("#dialog").textContent.includes("An older redpen may refuse the site after this.")'), true);
  expect("looking wrote nothing", same(files(), old), true);
  expect("no script of the page can run", (await fetch(there)).headers.get("content-security-policy").includes("script-src 'none'"), true);
  await press("Escape", "Escape", 27);
  await until("Escape closes it", 'return !document.querySelector("#dialog").open');
  await until("the page goes with it", 'return !document.querySelector("#dialog iframe")');
  expect("and nothing is written", same(files(), old), true);

  // ---- Update, and Undo ----------------------------------------------------------------------------
  await click(button("See what changes", "#offer"));
  await until("it is there again", `return ${frame}?.querySelector("main")`, 20000);
  await click(button("Update site", "#dialog"));
  await until("the site is updated", `return ${line} === "This site has the newest theme now." && !document.querySelector("#dialog").open`, 20000);
  const updated = files();
  expect("the files are other ones", same(updated, old), false);
  // As the command does it.
  const twin = path.join(work, "twin");
  fs.mkdirSync(twin);
  execFileSync("tar", ["-x", "-C", twin], { input: release });
  execFileSync(redpen, ["update", path.join(twin, "examples/docs"), "--yes"], { stdio: "ignore", env: { ...process.env, REDPEN_DOCKER: "1" } });
  for (const [name, text] of Object.entries(updated)) if (name in old && old[name] !== text && fs.readFileSync(path.join(twin, "examples/docs", name), "base64") !== text) expect(name + " is as the command writes it", false, true);
  await click(button("Undo the update", "#offer"));
  await until("the offer is back", `return ${line} === "redpen has a newer theme for this site."`, 20000);
  expect("every byte is back", same(files(), old), true);

  // ---- A site below a path, with the hash in the names of its files ----------------------------------
  const config = fs.readFileSync(path.join(site, "site.yaml"), "utf8");
  fs.writeFileSync(path.join(site, "site.yaml"), config.replace(/base_url: .*/, 'base_url: "https://example.com/below"') + "\nfingerprint: true\n");
  await sleep(700);
  await click(button("See what changes", "#offer"));
  await until("it is there below a path", `return ${frame}?.querySelector("main")`, 20000);
  for (const side of ["Now", "After"]) {
    await click(button(side, "#dialog"));
    await until(side + " is loaded", `return ${frame}?.readyState === "complete" && ${frame}.location.pathname.includes("/${side.toLowerCase()}/")`);
    const missing = await run(`const doc = ${frame}; const all = [...doc.querySelectorAll("link[rel~=stylesheet], link[rel~=icon], link[rel~=preload], img[src]")].map((one) => one.href ?? one.src).filter((one) => one.startsWith(location.origin)); const bad = []; for (const one of new Set(all)) if (!(await fetch(one)).ok) bad.push(one); return bad`);
    expect("files that the page does not find, " + side, missing, []);
  }
  await press("Escape", "Escape", 27);
  fs.writeFileSync(path.join(site, "site.yaml"), config);
  await sleep(500);

  // ---- One that breaks while somebody looks ------------------------------------------------------------
  await click(button("See what changes", "#offer"));
  await until("it is there", `return ${frame}?.querySelector("main")`, 20000);
  fs.writeFileSync(path.join(site, "content/docs/bad.md"), "---\ntitle: Bad\ntemplate: none.html\n---\n\nx\n");
  await click(button("Update site", "#dialog"));
  await until("the reason is in the window", 'return document.querySelector("#dialog [role=alert]")?.checkVisibility() && document.querySelector("#dialog").textContent.includes("none.html")', 20000);
  await click('document.querySelector("#dialog [aria-label=Close]")');
  // The same, and the window is closed before the answer.
  fs.rmSync(path.join(site, "content/docs/bad.md"));
  await sleep(500);
  await click(button("See what changes", "#offer"));
  await until("it is there again", `return ${frame}?.querySelector("main")`, 20000);
  fs.writeFileSync(path.join(site, "content/docs/bad.md"), "---\ntitle: Bad\ntemplate: none.html\n---\n\nx\n");
  await run(`${button("Update site", "#dialog")}.click(); document.querySelector("#dialog").close(); return 1`);
  await until("the reason is said all the same", 'return document.querySelector("#toasts").textContent.includes("none.html")', 20000);
  fs.rmSync(path.join(site, "content/docs/bad.md"));
  expect("and nothing is written", same(files(), old), true);

  // ---- redpen ends while somebody looks ----------------------------------------------------------------
  await sleep(500);
  await click(button("See what changes", "#offer"));
  await until("it is there once more", `return ${frame}?.readyState === "complete" && ${frame}.querySelector("main")`, 20000);
  await stop();
  await run('window.loads = 0; document.querySelector("#dialog iframe").addEventListener("load", () => window.loads++); return 1');
  await click(button("Now", "#dialog"));
  await sleep(1500);
  expect("the page isn't asked for without end", await run('return window.loads'), 2);
  await click('document.querySelector("#dialog [aria-label=Close]")');
  await open(site);
  await until("the line is there after a new start", `return ${line} === "redpen has a newer theme for this site."`);

  // ---- One that would break the site -----------------------------------------------------------------
  fs.writeFileSync(path.join(site, "content/docs/bad.md"), "---\ntitle: Bad\ntemplate: none.html\n---\n\nx\n");
  await sleep(500);
  await click(button("See what changes", "#offer"));
  await until("it says why not", 'return document.querySelector("#dialog").textContent.includes("none.html") && document.querySelector("#dialog").textContent.includes("Nothing was changed.")', 20000);
  expect("there is no way to do it", await run(`return !!${button("Update site", "#dialog")}`), false);
  await click('document.querySelector("#dialog [aria-label=Close]")');
} catch (error) {
  expect(error.message, await run('return { welcome: document.querySelector("#welcome").innerText, dialog: document.querySelector("#dialog").innerText, toasts: document.querySelector("#toasts").textContent }').catch(() => null), "");
}

// ---- Nothing stays in the temporary folder, however the editor ends ------------------------------------
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  const tmp = path.join(work, "tmp" + signal);
  fs.mkdirSync(tmp);
  const port = await freePort();
  const child = spawn(redpen, ["edit", site, "--no-open", "-p", String(port)], { stdio: "ignore", env: { ...process.env, TMPDIR: tmp } });
  const ended = new Promise((done) => child.on("exit", done));
  for (let i = 0; i < 100; i++) { if (await fetch(`http://127.0.0.1:${port}/`).catch(() => null)) break; await sleep(50); }
  await fetch(`http://127.0.0.1:${port}/_redpen/api/trial`, { method: "POST", headers: { "X-Redpen-Edit": "1" }, body: "{}" });
  expect("the builds are there before " + signal, fs.readdirSync(tmp).length, 1);
  child.kill(signal);
  await ended;
  expect("nothing is left after " + signal, fs.readdirSync(tmp), []);
}
await end("A newer theme can be seen, applied, and taken back.");
