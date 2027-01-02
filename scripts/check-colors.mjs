// The colors of the visual editor, in headless Chrome with real clicks: that text can be read whatever somebody
// picks, that a choice stays, and that the page and the site are not touched.
// Usage: node scripts/check-colors.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, send, run, size, press, open, reach, until, expect, click, row, button, end } = await editorCheck("colors", 2);
const site = path.join(work, "site");
const files = () => fs.readdirSync(site, { recursive: true, withFileTypes: true }).filter((one) => one.isFile()).map((one) => [path.join(one.parentPath, one.name), fs.readFileSync(path.join(one.parentPath, one.name), "base64")]).sort().join("\n");
const ground = () => run('return getComputedStyle(document.body).backgroundColor');
const computer = (scheme) => send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
const page = 'document.querySelector("#page").contentWindow';

try {
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  const old = files();
  await size(1280, 800);
  await computer("light");
  await reach(["themeColors", "THEMES", "versions"]);
  const port = await open(site);
  const address = `http://127.0.0.1:${port}/_redpen/edit`;
  await until("the script is reachable", "return window.inside");

  // ---- Every pair of colors can be read --------------------------------------------------------------
  // The contrast is worked out here once more, so that a mistake in the editor's own sum shows.
  // In parts, because a busy computer needs a while for all.
  const bad = [];
  let pairs = 0;
  for (let part = 0; part < 8; part++) {
    const [count, wrong] = await run(`
    let seed = ${part + 7};
    const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const any = () => "#" + Math.floor(next() * 16777216).toString(16).padStart(6, "0");
    const gray = (v) => "#" + v.toString(16).padStart(2, "0").repeat(3);
    const lum = (c) => [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => { const v = parseInt(c.slice(1 + 2 * i, 3 + 2 * i), 16) / 255; return sum + weight * (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); }, 0);
    const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    const pairs = [];
    for (let v = 0; v < 256; v++) pairs.push([gray(v), gray(v)], [gray(v), any()], [any(), gray(v)]);
    for (const a of ["#ff0000", "#00ff00", "#0000ff", "#ffff00", "#00ffff", "#ff00ff", "#000000", "#ffffff"]) for (const b of ["#ff0000", "#00ff00", "#0000ff", "#ffff00", "#00ffff", "#ff00ff", "#000000", "#ffffff"]) pairs.push([a, b]);
    while (pairs.length < 4000) pairs.push([any(), any()]);
    const bad = [], mine = pairs.slice(${part * 500}, ${part * 500 + 500}).map(([back, accent]) => [back, accent, inside.themeColors(back, accent)]);
    // The ready themes too, in light and dark.
    const themes = ${part} ? [] : Object.keys(inside.THEMES).flatMap((name) => inside.versions(name).map((c, i) => [c.chrome, name + (i ? " dark" : " light"), c]));
    for (const [back, accent, c] of [...mine, ...themes]) {
      const say = (what, a, b, least) => { if (!(ratio(a, b) >= least)) bad.push(back + " " + accent + ": " + what + " " + ratio(a, b).toFixed(2)); };
      if (c.chrome !== back) bad.push(back + " is not the background");
      for (const [name, color] of Object.entries(c)) if (!/^#[0-9a-f]{6}$/.test(color)) bad.push(back + " " + accent + ": " + name + " is " + color);
      for (const on of ["chrome", "surface", "raised", "hover", "pressed", "accent-soft", "red-soft"]) {
        for (const name of ["text", "muted", "accent", "red"]) say(name + " on " + on, c[name], c[on], 4.5);
        for (const name of ["field", "accent-fill", "saved", "unsaved"]) say(name + " on " + on, c[name], c[on], 3);
      }
      for (const on of ["accent-fill", "accent-press"]) say("on-accent on " + on, c["on-accent"], c[on], 4.5);
      if (themes.some((one) => one[2] === c)) for (const on of ["chrome", "surface", "raised"]) say("text on " + on, c.text, c[on], 7);
      say("on-note", c["on-note"], c.note, 4.5);
    }
    return [mine.length + themes.length, bad.slice(0, 5)];`);
    pairs += count;
    bad.push(...wrong);
  }
  expect("pairs that can't be read", [pairs, bad], [4012, []]);
  // app.css has the same colors, or one would stay as it was in a theme.
  const css = await (await fetch(address + "/app.css")).text();
  const named = [...css.slice(0, css.indexOf("}")).matchAll(/--([a-z-]+): *(?:light-dark|#|var)/g)].map((one) => one[1]).filter((one) => !["shade", "paper", "mark", "page-muted", "page-accent"].includes(one)).sort();
  expect("every color is worked out", await run('return Object.keys(inside.themeColors("#ffffff", "#000000")).sort()'), named);

  // ---- Choosing ----------------------------------------------------------------------------------------
  const plain = await ground();
  await click(button("Editor colors…", "#welcome"));
  await click(button("Tokyo Night", "#dialog"));
  expect("it shows at once, light like the computer", await ground(), "rgb(230, 231, 237)");
  await computer("dark");
  expect("and gets dark with the computer", await ground(), "rgb(22, 22, 30)");
  await computer("light");
  await click(button("Dark", "#dialog"));
  expect("or when somebody says so", await ground(), "rgb(22, 22, 30)");
  await click(button("Nord", "#dialog"));
  const card = await run('return getComputedStyle([...document.querySelectorAll("#dialog .themes button")].at(-1).querySelector("i")).backgroundColor');
  expect("the card of your own shows what it would begin with", card, "rgb(46, 52, 64)");
  expect("another theme stays dark", await ground(), "rgb(46, 52, 64)");
  await click(button("Tokyo Night", "#dialog"));
  // The dialog begins on the chosen one, and that shows.
  const outline = 'const style = getComputedStyle(document.querySelector("#dialog .themes [aria-pressed=true]")); return style.outlineStyle + style.outlineWidth';
  await press("Tab", "Tab", 9);
  await run('document.querySelector("#dialog .themes [aria-pressed=true]").focus(); return 1');
  const focused = await run(outline);
  await run('document.querySelector("#dialog [aria-label=Close]").focus(); return 1');
  expect("the focus shows on the chosen one", [focused, await run(outline) === focused], ["solid2px", false]);
  expect("the grey text in an empty field is as strong as other quiet text", await run('const style = getComputedStyle(document.querySelector("#filter"), "::placeholder"); const probe = getComputedStyle(document.querySelector("#labels")); return [style.opacity, style.color === probe.color]'), ["1", true]);
  expect("one is chosen", await run('return [...document.querySelectorAll("#dialog [aria-pressed=true]")].map((one) => one.textContent)'), ["Tokyo Night", "Dark"]);
  await press("Escape", "Escape", 27);
  await click(row("Hello"));
  await until("the page is open", `return ${page}.document.querySelector("[data-rp-root]")`);
  // Without a pretended computer, which would hide what the editor's own colors do to the page. This one is light.
  await send("Emulation.setEmulatedMedia", { features: [] });
  const dark = () => run(`return ${page}.matchMedia("(prefers-color-scheme: dark)").matches`);
  await sleep(200);
  expect("the page doesn't get dark with the editor", await dark(), false);
  await computer("dark");
  expect("but with the computer", await dark(), true);

  // The buttons beside a paragraph lie on the page.
  const hold = (what) => run(`
    const lum = (c) => c.match(/[\\d.]+/g).slice(0, 3).reduce((sum, v, i) => { v /= 255; return sum + [0.2126, 0.7152, 0.0722][i] * (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); }, 0);
    const doc = ${page}.document;
    const paper = [doc.body, doc.documentElement].map((one) => doc.defaultView.getComputedStyle(one).backgroundColor).find((one) => !/, 0\\)$/.test(one)) ?? "rgb(255, 255, 255)";
    const [a, b] = [lum(${what}), lum(paper)];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);`);
  for (const scheme of ["dark", "light"]) {
    await computer(scheme);
    await sleep(200);
    expect("the buttons on the page can be seen, on a computer that is " + scheme, await hold('getComputedStyle(document.querySelector("#grip")).color') >= 4.5, true);
  }
  // A real drag, back to where it began, so that nothing moves.
  const mouse = (type, x, y) => send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" ? "none" : "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  const at = await run(`const f = document.querySelector("#page").getBoundingClientRect(), p = ${page}.document.querySelector("[data-rp-root] p").getBoundingClientRect(); return [f.x + p.x + 40, f.y + p.y + 10]`);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: at[0], y: at[1] });
  const grip = await until("the buttons are there", 'const g = document.querySelector("#grip"); if (!g.checkVisibility()) return null; const r = g.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]');
  await mouse("mousePressed", ...grip);
  for (const by of [10, 40, 90, 140]) await mouse("mouseMoved", grip[0], grip[1] + by);
  await until("the line is there", 'return !document.querySelector("#drop-line").hidden');
  expect("the line while something is dragged can be seen", await hold('getComputedStyle(document.querySelector("#drop-line")).backgroundColor') >= 3, true);
  await mouse("mouseMoved", ...grip);
  await mouse("mouseReleased", ...grip);
  await computer("dark");

  // Your own begins with what is there, from the menu of a page.
  await click('document.querySelector("#status")');
  await click(button("Editor colors…", "#menu"));
  await click(button("Your own", "#dialog"));
  expect("it begins with what is there", await run('return [...document.querySelectorAll("#dialog input")].map((one) => one.value)'), ["#16161e", "#7aa2f7"]);
  await run('const one = document.querySelector("#dialog input"); one.value = "#fff1f1"; one.dispatchEvent(new Event("input")); return 1');
  expect("the picked color is the background", await ground(), "rgb(255, 241, 241)");
  // Looking at another theme doesn't lose them.
  await click(button("Flexoki", "#dialog"));
  expect("dark stays after your own", await ground(), "rgb(16, 15, 15)");
  await click(button("Your own", "#dialog"));
  expect("your own are still there", [await ground(), await run('return localStorage.getItem("redpen.colors")')], ["rgb(255, 241, 241)", '["#fff1f1","#7aa2f7"]']);
  // Quiet text gets as strong as other text as soon as the computer asks for more contrast.
  const quiet = () => run('const style = getComputedStyle(document.documentElement); return style.getPropertyValue("--muted") === style.getPropertyValue("--text")');
  expect("quiet text is quiet", await quiet(), false);
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-contrast", value: "more" }] });
  await sleep(200);
  expect("but not with more contrast", await quiet(), true);
  await computer("dark");
  await press("Escape", "Escape", 27);

  // ---- It stays, from the first moment -------------------------------------------------------------------
  await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: 'window.first = []; const look = () => { if (document.body) first.push(getComputedStyle(document.body).backgroundColor); if (first.length < 20) requestAnimationFrame(look); }; requestAnimationFrame(look);' });
  await send("Page.navigate", { url: address + "?again" });
  await until("it opens again", 'return document.querySelector("#tree a") && window.first?.length > 5');
  expect("no other color before it", await run('return [...new Set(first)]'), ["rgb(255, 241, 241)"]);
  // The fields have the saved colors, so that changing one keeps the other.
  await sleep(300);
  await click(button("Editor colors…", "#welcome"));
  expect("the saved colors are in the fields and on the card", await run('return [...[...document.querySelectorAll("#dialog input")].map((one) => one.value), getComputedStyle([...document.querySelectorAll("#dialog .themes button")].at(-1).querySelector("i")).backgroundColor]'), ["#fff1f1", "#7aa2f7", "rgb(255, 241, 241)"]);
  await run('const one = document.querySelectorAll("#dialog input")[1]; one.value = "#35a77c"; one.dispatchEvent(new Event("input")); return 1');
  expect("the other color stays", await run('return ["colors", "own-colors"].map((name) => localStorage.getItem("redpen." + name))'), ['["#fff1f1","#35a77c"]', '["#fff1f1","#35a77c"]']);

  // ---- What was chosen in an earlier version ---------------------------------------------------------------
  await computer("light");
  for (const [was, color] of Object.entries({ light: plain, dark: "rgb(23, 24, 27)", Paper: "rgb(242, 240, 229)", Sage: "rgb(242, 239, 223)", Midnight: "rgb(22, 22, 30)", Forest: "rgb(35, 42, 46)", Plum: "rgb(25, 23, 36)" })) {
    await run(`localStorage.setItem("redpen.colors", ${JSON.stringify(JSON.stringify(was))}); return 1`);
    await send("Page.navigate", { url: address + "?was=" + was });
    await until("it opens with " + was, `return location.search === "?was=${was}" && document.querySelector("#tree a")`);
    expect("what comes nearest to " + was, await ground(), color);
  }

  // ---- What can't be used ----------------------------------------------------------------------------------
  await computer("light");
  for (const wrong of ["{", "7", "null", '"Nope"', '"constructor"', '["Paper"]', '["#fff","#000"]', '["#ffffff","red;"]', '{"a":1}', '{"theme":"constructor","mode":""}', '{"theme":"Nord","mode":"red"}', '{"theme":["Nord"],"mode":""}']) {
    await run(`localStorage.setItem("redpen.colors", ${JSON.stringify(wrong)}); return 1`);
    await send("Page.navigate", { url: address + "?wrong=" + encodeURIComponent(wrong) });
    await until("it opens with " + wrong, 'return location.search.startsWith("?wrong=" + ' + JSON.stringify(encodeURIComponent(wrong)) + ') && document.querySelector("#tree a")');
    expect("as if nothing was chosen, with " + wrong, [await ground(), await run('return document.documentElement.getAttribute("style") || ""')], [plain, ""]);
  }

  // ---- Back to the computer's ------------------------------------------------------------------------------
  // The start page is drawn again after it opened, and the button moves.
  await sleep(300);
  await click(button("Editor colors…", "#welcome"));
  await click(button("Dark", "#dialog"));
  expect("dark on a light computer", await ground(), "rgb(23, 24, 27)");
  await click(button("Automatic", "#dialog"));
  await size(390, 844);
  expect("on a phone the three share the width, and the cross ends where the themes do", await run(`const at = (one) => document.querySelector("#dialog " + one).getBoundingClientRect(), themes = at(".themes");
    const widths = [...document.querySelectorAll("#dialog .how .segments button")].map((one) => Math.round(one.getBoundingClientRect().width));
    return [Math.max(...widths) - Math.min(...widths) <= 1, Math.abs(at(".how .segments").right - themes.right) <= 1, Math.abs(at("header svg").right - themes.right) <= 1]`), [true, true, true]);
  expect("nothing is left", [await ground(), await run('return localStorage.getItem("redpen.colors")')], [plain, null]);
  expect("the site is as it was", files() === old, true);
} catch (error) {
  expect(error.message, await run('return { at: location.href, dialog: document.querySelector("#dialog").innerText, colors: localStorage.getItem("redpen.colors") }').catch(() => null), "");
}
await end("The colors of the editor can be read and stay.");
