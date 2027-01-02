// The design rules in docs/design.md, measured in headless Chrome: the site, both examples, a new
// site, and the editor, light and dark, from 320 to 1280 px. Also reads the stylesheets.
// Usage: node scripts/check-design.mjs path/to/redpen [site|blog|docs|new|versions|editor|styles ...]
// SHOTS=folder keeps a picture of every page. CHROME=path/to/chrome for another browser.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { freePort, openBrowser, sleep, workspace } from "./browser.mjs";

const repo = path.resolve(import.meta.dirname, "..");
const redpen = path.resolve(process.argv[2] ?? "result/bin/redpen");
const only = process.argv.slice(3);
const wanted = (name) => !only.length || only.includes(name);
const shots = process.env.SHOTS;
const failures = new Map();
const fail = (where, problem) => { if (!failures.has(problem)) failures.set(problem, []); failures.get(problem).push(where); };
const audit = fs.readFileSync(path.join(import.meta.dirname, "design-audit.js"), "utf8").replace(/^\/\/.*\n/, "");

// ---- Stylesheets: values come from the tokens in :root ----------------------
function styles(name, css) {
  // A class name that is used twice changes the look of the other place.
  if (name.startsWith("editor/")) {
    const seen = new Set();
    for (const [, selector] of css.matchAll(/^([^\s@/][^{]*) \{/gm)) { if (seen.has(selector)) fail(name, `two rules for "${selector}"`); seen.add(selector); }
  }
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/:root\s*\{[^}]*\}/g, "");
  // Without this, Safari on iPhones enlarges some code with long lines. No desktop browser shows it. The editor's own text wraps.
  const html = rules.match(/^html\s*\{([^}]*)\}/m)?.[1] ?? "";
  if (!name.startsWith("editor/")) for (const property of ["-webkit-text-size-adjust", "text-size-adjust"]) {
    if (!new RegExp(`(^|[;\\s])${property}:\\s*100%`).test(html)) fail(name, `no "${property}: 100%" on html, so iPhones enlarge code`);
  }
  for (const [, property, value] of rules.matchAll(/[;{\s]([a-z-]+):\s*([^;{}]+)(?=[;}])/g)) {
    const say = (what) => fail(name, `${what}: "${property}: ${value.trim()}"`);
    if (/#[0-9a-f]{3,8}\b/i.test(value) && !/mask/.test(property)) say("a color outside :root");
    if (property === "font-size" && !/^(var\(--t-|inherit|[\d.]+em|0$)/.test(value.trim())) say("a text size outside the scale");
    if (property === "border-radius" && !value.trim().split(/\s+/).every((part) => /^(var\(|0$|50%)/.test(part))) say("a radius outside the tokens");
    if (/^(margin|padding|gap|row-gap|column-gap)/.test(property)) {
      for (const [, size] of value.replace(/(calc|clamp|min|max)\([^)]*\)/g, "").matchAll(/(?<![\w.])-?(\d*\.?\d+)rem/g)) if (Number(size) % 0.125) say("spacing off the 2 px grid");
    }
  }
}
if (wanted("styles")) {
  const read = (file) => fs.readFileSync(path.join(repo, file), "utf8");
  for (const file of ["theme/static/style.css", "site/static/style.css", "editor/app.css", "web/_web/start.css"]) styles(file, read(file));
}

const report = () => {
  for (const [problem, places] of failures) console.error(`${problem}\n    ${places.slice(0, 3).join("; ")}${places.length > 3 ? `; and ${places.length - 3} more` : ""}`);
  console.log(failures.size ? `${failures.size} problems` : "design ok");
  return failures.size ? 1 : 0;
};
// The stylesheets alone need no browser and no redpen.
if (only.length && only.every((name) => name === "styles")) process.exit(report());

const space = workspace("check-design", 10);
const PAGES = ["ar/docs/start/quickstart/", "ar/docs/start/install/", "ar/docs/1.0/start/quickstart/", "ar/search/", "ar/", "docs/1.0/start/quickstart/", "search/1.0/", "", "docs/", "docs/reference/cli/", "docs/guides/editor/", "docs/example-api/", "docs/guides/getting-started/", "docs/start/install/", "blog/", "blog/hello-world/", "blog/markdown-kitchen-sink/", "about/", "tags/", "archive/", "search/?q=page", "404.html"];
try {
  const { send, run, size, press } = await openBrowser(space);
  const scheme = (dark, more = []) => send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }, { name: "prefers-reduced-motion", value: "reduce" }, ...more] });
  const measure = async (where, options = {}) => { for (const problem of await run(`return (${audit})(${JSON.stringify(options)})`)) fail(where, problem); };
  const shoot = async (name) => {
    if (!shots) return;
    fs.mkdirSync(shots, { recursive: true });
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    if (data) fs.writeFileSync(path.join(shots, name + ".png"), Buffer.from(data, "base64"));
  };
  const open = async (url, ready = "true") => {
    await send("Page.navigate", { url });
    for (let i = 0; i < 200; i++) {
      await sleep(25);
      if (await run(`return document.readyState === "complete" && location.href.startsWith(${JSON.stringify(url.split("#")[0])}) && (${ready})`).catch(() => false)) return;
    }
    throw new Error(url + " did not open");
  };
  /** Walk through the page with Tab: every stop shows where it is, and nothing covers it (WCAG 2.4.7, 2.4.11, 2.4.13). */
  const walk = async (where, stops) => {
    await run("document.activeElement?.blur(); scrollTo(0, 0)");
    for (let i = 0; i < stops; i++) {
      await press("Tab", "Tab", 9);
      const look = () => run(`
        const e = document.activeElement;
        if (!e || e === document.body) return "end";
        if (e.tagName === "IFRAME" || e.id === "source") return "skip";
        // The buttons in a video are the browser's own, with its own ring. The video itself is a stop too, and is checked.
        if (e.tagName === "VIDEO" && !e.matches(":focus-visible")) return "skip";
        const name = e.tagName.toLowerCase() + (e.id ? "#" + e.id : "." + e.classList[0]) + ' "' + (e.getAttribute("aria-label") || e.textContent).trim().slice(0, 24) + '"';
        const box = e.getBoundingClientRect(), style = getComputedStyle(e);
        const ring = [style, getComputedStyle(e.closest(".chips, form, #tools") ?? e)].some((s) => (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2 && !/, 0\\)$|transparent/.test(s.outlineColor)) || (s.boxShadow !== "none" && e.matches("input")));
        if (!ring) return "no focus ring: " + name;
        const points = [[.5, .5], [.1, .5], [.9, .5], [.5, .1], [.5, .9]].map(([x, y]) => document.elementFromPoint(box.x + box.width * x, box.y + box.height * y));
        if (!points.some((p) => p && (e.contains(p) || p.contains(e)))) return "covered while in focus: " + name;
        return "";`);
      let problem = await look();
      // WebKit scrolls to it a moment later.
      for (let wait = 0; process.env.ENGINE && /^covered/.test(problem) && wait < 10; wait++) { await sleep(50); problem = await look(); }
      if (problem === "end") break;
      if (problem && problem !== "skip") fail(where, problem);
    }
  };

  /** The top bar, the docs columns, and the footer share their left and right edges, and only the page scrolls. */
  const layout = async (where) => {
    for (const problem of await run(`
      const problems = [], box = (e) => e.getBoundingClientRect(), seen = (e) => e && box(e).width > 0;
      const one = (list) => [...document.querySelectorAll(list)].find(seen);
      const bar = one("body > header .container, body > header .wrap"), foot = one("body > footer .container, body > footer .wrap"), docs = one(".docs-shell, .docs-layout");
      const same = (name, left, right) => {
        if (left !== null && Math.abs(left - box(bar).left) > 1.5) problems.push(name + " starts " + Math.round(left - box(bar).left) + " px from the top bar's left edge");
        if (right !== null && Math.abs(right - box(bar).right) > 1.5) problems.push(name + " ends " + Math.round(right - box(bar).right) + " px from the top bar's right edge");
      };
      // What is seen in the bar: its words and pictures, without the space around them.
      const ink = [];
      for (const walk = document.createTreeWalker(bar, NodeFilter.SHOW_ALL); walk.nextNode();) {
        const n = walk.currentNode, range = document.createRange();
        if (n.nodeType === 3 && n.data.trim()) { range.selectNodeContents(n); if (seen(range)) ink.push(box(range)); } else if (/^(svg|img)$/i.test(n.nodeName) && seen(n)) ink.push(box(n))
        // A button with an edge or a color of its own is seen as a whole.
        else if (/^(A|BUTTON)$/.test(n.nodeName) && seen(n) && (parseFloat(getComputedStyle(n).borderRightWidth) > 0 || getComputedStyle(n).boxShadow !== "none")) ink.push(box(n));
      }
      const oneRow = Math.max(...ink.map((r) => r.top)) - Math.min(...ink.map((r) => r.top)) < 30;
      same("what the top bar shows", Math.min(...ink.map((r) => r.left)), oneRow ? Math.max(...ink.map((r) => r.right)) : null);
      same("the footer", box(foot).left, box(foot).right);
      const art = one(".hero-art");
      // The file has room for the glow around the editor: 5.3% of its width on the right.
      if (art && innerWidth > 640) { const { right, width } = box(art); same("the home page picture", null, right - width * .053); }
      // Everything in a column of text starts and ends where the column does.
      for (const column of document.querySelectorAll(".prose, .doc, .doc-body, .callout, .docs-main")) {
        if (!seen(column)) continue;
        const style = getComputedStyle(column);
        const text = column.matches(".doc, .docs-main") ? [...column.children].find((e) => seen(e) && e.matches("header, .breadcrumbs")) ?? column.querySelector(".doc > header") : null;
        const left = text ? box(text).left : box(column).left + parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
        const right = text ? box(text).right : box(column).right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth);
        for (const e of column.querySelectorAll(":scope > *, :scope > .table-scroll > table")) {
          if (!seen(e) || e.matches(".toc-box, .doc-grid, img, a, .tags") || /^inline/.test(getComputedStyle(e).display)) continue;
          const wide = e.matches("table") && box(e).right > right;
          if (Math.abs(box(e).left - left) > 1.5 || (Math.abs(box(e).right - right) > 1.5 && !wide)) problems.push("its own width in a column of text: " + e.tagName.toLowerCase() + (e.classList[0] ? "." + e.classList[0] : "") + " ends " + Math.round(box(e).right - right) + " px from the edge");
        }
      }
      if (docs) {
        same("the docs layout", box(docs).left, box(docs).right);
        const rtl = document.documentElement.dir === "rtl", title = one(".docs-nav-title"), toc = one(".toc-box"), side = one(".docs-sidebar");
        if (title && !one(".docs-nav-mobile > summary")) same("the page list", rtl ? null : box(title).left, rtl ? box(title).right : null);
        if (toc && !seen(toc.querySelector("summary"))) same("On this page", rtl ? box(toc).left : null, rtl ? null : box(toc).right);
        if (side && box(side).bottom > box(foot).top + 1) problems.push("the page list runs into the footer");
        for (const e of docs.querySelectorAll("*")) if (/auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1 && !e.closest("pre, table")) problems.push("scrolls by itself: ." + (e.classList[0] ?? e.tagName));
      }
      return problems;`)) fail(where, problem);
  };

  // ---- Sites ----------------------------------------------------------------
  const fresh = path.join(space.work, "new");
  execFileSync(redpen, ["new", fresh], { stdio: "ignore" });
  const scripted = path.join(space.work, "new-script");
  fs.cpSync(fresh, scripted, { recursive: true });
  fs.writeFileSync(path.join(scripted, "site.yaml"), fs.readFileSync(path.join(scripted, "site.yaml"), "utf8").replace("page_script: false", "page_script: true"));
  const versions = path.join(space.work, "versions");
  fs.cpSync(path.join(repo, "examples/docs"), versions, { recursive: true });
  execFileSync(redpen, ["new", "version", "2.0", "--from", "1.0", versions], { stdio: "ignore" });
  // The same site in Arabic too: one page translated, the others with the note.
  execFileSync(redpen, ["new", "translation", "ar", "docs/start/quickstart", versions], { stdio: "ignore" });
  const quickstart = path.join(versions, "content/translations/ar/docs/start/quickstart.md");
  fs.writeFileSync(quickstart, fs.readFileSync(quickstart, "utf8").replace("draft: true", "draft: false").replace(/^title: .*/m, "title: البداية السريعة").replace(/^description: .*/m, "description: أنشئ موقعك الأول في بضع دقائق."));
  for (const [name, folder] of Object.entries({ site: path.join(repo, "site"), blog: path.join(repo, "examples/blog"), docs: path.join(repo, "examples/docs"), new: fresh, "new-script": scripted, versions })) {
    if (!wanted(name.split("-")[0])) continue;
    const port = await freePort(), out = path.join(space.work, "out-" + name), base = `http://127.0.0.1:${port}/`;
    space.start(redpen, ["serve", folder, "-o", out, "-p", String(port)]);
    for (let i = 0; i < 100 && !await fetch(base).catch(() => null); i++) await sleep(50);
    // Without this, a site that doesn't build has no pages to check, and so no problems.
    if (!fs.existsSync(path.join(out, "index.html"))) throw new Error(`${name} did not build: run redpen build ${folder} to see why`);
    for (const page of PAGES) {
      if (!fs.existsSync(path.join(out, page.endsWith(".html") ? page : page.split("?")[0] + "index.html"))) continue;
      const label = name + "-" + (page.replace(/\?.*/, "").replaceAll("/", "-").replace(/-$/, "") || "home");
      for (const dark of [false, true]) {
        await scheme(dark);
        for (const width of [320, 768, 1280]) {
          await size(width);
          await open(base + page);
          const where = `${name} /${page} ${width} ${dark ? "dark" : "light"}`;
          await measure(where);
          await layout(where);
          await shoot(`${label}-${width}-${dark ? "dark" : "light"}`);
          if (!dark && width !== 768) await walk(where, 40);
          if (!dark && width === 320) {
            // Readers may set their own spacing (WCAG 1.4.12).
            await run("const s = document.createElement('style'); s.textContent = '*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}'; document.head.append(s)");
            await measure(where + " with wider text spacing", { only: "overflow" });
          }
        }
      }
      await scheme(false);
      for (const width of [600, 901, 1023, 1100, 1440, 1920, 2560]) { await size(width); await open(base + page); await layout(`${name} /${page} ${width}`); }
      if (name === "site" && page === "docs/") {
        // Every docs page has its own length and its own list of headings.
        await size(1280);
        for (const file of fs.readdirSync(path.join(out, "docs"), { recursive: true }).filter((file) => file.endsWith("index.html"))) { const at = "docs/" + file.replaceAll("\\", "/").slice(0, -10); await open(base + at); await layout(`${name} /${at} 1280`); }
        await open(base + page);
        await run("document.querySelector('.search-open')?.click()");
        await sleep(100);
        await measure(name + " search panel");
        await shoot(label + "-search");
      }
    }
  }

  // ---- The editor -----------------------------------------------------------
  if (wanted("editor")) {
    const site = path.join(space.work, "edit");
    execFileSync(redpen, ["new", site], { stdio: "ignore" });
    const post = path.join(site, "content/posts/hello-world.md");
    fs.appendFileSync(post, "\nA picture:\n\n![A red dot](/images/dot.svg)\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n");
    fs.mkdirSync(path.join(site, "static/images"), { recursive: true });
    fs.writeFileSync(path.join(site, "static/images/dot.svg"), '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><circle cx="50" cy="50" r="40" fill="red"/></svg>');
    const port = await freePort(), editor = `http://127.0.0.1:${port}/_redpen/edit`;
    space.start(redpen, ["edit", site, "--no-open", "-p", String(port)]);
    for (let i = 0; i < 100 && !await fetch(editor).catch(() => null); i++) await sleep(50);
    const frame = "document.getElementById('page').contentDocument";
    const loaded = `!!${frame}?.querySelector("[contenteditable]")`;
    let nth = 0;
    const page = async () => { await open(`${editor}?n=${++nth}#content/posts/hello-world.md`, loaded); await sleep(100); };
    // Two heights, that of a row in the list, and that of a switch inside of its box. What lies in a field, a heading, or a picture of a theme has its own.
    const heights = async (where) => {
      for (const odd of await run(`
        const rem = (name) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) * 16;
        const fine = [rem("--control"), rem("--control-s"), rem("--row"), rem("--control") - 4];
        return [...document.querySelectorAll("button, .button, input:not([type=checkbox], [type=radio], [type=color]), select")].filter((e) => e.checkVisibility() && !(e.id === "publish" && rem("--control") === 44 && e.offsetHeight === 36) && !e.closest(".chips, th, td, .themes, #handle, .toast, .page.full")).map((e) => [e.offsetHeight, e]).filter(([height]) => !fine.includes(height)).map(([height, e]) => height + " px: " + (e.id || e.textContent.trim() || e.className));`)) fail(where, "a button or field with a height of its own, " + odd);
    };
    const STATES = {
      start: async () => { await open(`${editor}?n=${++nth}`, "!document.getElementById('welcome').hidden"); },
      page,
      list: async () => { await open(`${editor}?n=${++nth}#?show=Posts`, "!!document.querySelector('#welcome tbody')"); await run("document.querySelector('#welcome tbody input').click()"); },
      // The buttons beside the block under the mouse.
      handle: async () => {
        await page();
        const at = await run(`const f = document.getElementById("page").getBoundingClientRect(), p = ${frame}.querySelector("[contenteditable] p").getBoundingClientRect(); return { x: f.x + p.x + 40, y: f.y + p.y + 10 }`);
        await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...at });
        await sleep(100);
        if (await run("return document.getElementById('handle').hidden")) fail("editor", "no buttons beside the block under the mouse");
      },
      "both-panels": async () => { await page(); await run("document.body.classList.remove('no-sidebar', 'no-details')"); },
      new: async () => { await page(); await run("document.getElementById('new-kind').click()"); },
      labels: async () => { await page(); await run("document.getElementById('labels').click()"); },
      menu: async () => { await page(); await run("document.getElementById('status').focus(); document.getElementById('status').click()"); },
      colors: async () => { await STATES.start(); await run("[...document.querySelectorAll('#welcome button')].at(-1).click()"); },
      image: async () => { await page(); await run(`document.body.classList.remove("no-details"); const i = ${frame}.querySelector("[contenteditable] img"); i.scrollIntoView(); for (const type of ["mousedown", "mouseup", "click"]) i.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: document.getElementById("page").contentWindow }))`); },
      markdown: async () => { await page(); await run("document.getElementById('markdown').click()"); await sleep(150); },
      conflict: async () => {
        await page();
        await run(`localStorage.setItem("redpen.autosave", "on"); const p = ${frame}.querySelector("[contenteditable] p"); p.append(" mine"); p.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }))`);
        // The same paragraph, so that it has to ask.
        fs.writeFileSync(post, fs.readFileSync(post, "utf8").replace("\n---\n\n", "\n---\n\nOutside. "));
        for (let i = 0; i < 60 && await run("return document.getElementById('notice').hidden"); i++) await sleep(50);
        if (await run("return document.getElementById('notice').hidden")) fail("editor", "no notice about text that both sides changed");
      },
      changes: async () => {
        await page();
        fs.writeFileSync(post, fs.readFileSync(post, "utf8").replace("\n---\n\n", "\n---\n\nNewer. ").replace(/^title: /m, "summary2: Added\ntitle: "));
        for (let i = 0; i < 60 && !await run("return document.getElementById('toasts').textContent.includes('Show changes')"); i++) await sleep(50);
        await run("[...document.querySelectorAll('#toasts button')].at(-1)?.click()");
        for (let i = 0; i < 60 && await run("return document.getElementById('compare').hidden"); i++) await sleep(50);
        if (await run("return document.getElementById('compare').hidden")) fail("editor", "no view of what changed");
      },
    };
    for (const [state, reach] of Object.entries(STATES)) for (const dark of [false, true]) for (const width of [320, 768, 1280]) {
      await scheme(dark);
      await size(width);
      await reach();
      await sleep(150);
      const where = `editor ${state} ${width} ${dark ? "dark" : "light"}`;
      await measure(where);
      await heights(where);
      await shoot(`editor-${state}-${width}-${dark ? "dark" : "light"}`);
      if (width === 1280 && !dark && ["start", "page", "new", "labels", "colors"].includes(state)) await walk(where, 45);
    }
    // The chosen colors of the editor: the ready themes, and pairs that are hard to read as they are.
    const themes = ["", "Flexoki", "Everforest", "Nord", "Tokyo Night", "Catppuccin", "Rosé Pine"].flatMap((theme) => ["light", "dark"].map((mode) => ({ theme, mode })));
    for (const colors of [...themes, ["#777777", "#777777"], ["#ffff00", "#ffffff"], ["#0000ff", "#ff0000"], ["#ffffff", "#ffff00"]]) {
      const name = colors.mode ? `${colors.theme || "Redpen"} ${colors.mode}` : String(colors);
      await scheme(colors.mode !== "dark");
      await size(1280);
      await run(`localStorage.setItem("redpen.colors", ${JSON.stringify(JSON.stringify(colors))})`);
      for (const state of ["start", "both-panels", "new", "labels", "menu", "markdown", "colors"]) {
        await STATES[state]();
        await sleep(150);
        await measure(`editor ${state} in ${name}`);
        await shoot(`editor-${state}-${name.replace(/[#, ]/g, "")}`);
      }
    }
    await run('localStorage.removeItem("redpen.colors")');
    // Forced colors drop gradients, and with them the arrow of a list to choose from.
    await scheme(false, [{ name: "forced-colors", value: "active" }]);
    await STATES.list();
    if (await run('return getComputedStyle(document.querySelector("#welcome select")).appearance') === "none") fail("editor", "a list to choose from has no arrow in forced colors");
  }
} catch (error) {
  fail("the check", error.stack ?? String(error));
}
await space.finish(report());
