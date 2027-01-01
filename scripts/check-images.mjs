// Pictures in the visual editor in headless Chrome: the name of a pasted one, its size on the page, its caption, and
// picking one that the site already has.
// Usage: node scripts/check-images.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, failures, send, run, size, press, open, until, expect, click, button, settled, end } = await editorCheck("images", 1);
const site = path.join(work, "site");
const page = path.join(site, "content/docs/install.md");
const images = path.join(site, "static/images");
const START = "---\ntitle: Install\n---\n\nWords.\n\nMore words.\n";
const text = () => fs.readFileSync(page, "utf8");
const FRAME = 'const f = document.querySelector("#page"), d = f.contentDocument;';
const becomes = async (what, wanted) => {
  for (let i = 0; i < 80 && text() !== wanted; i++) await sleep(50);
  expect(what, text(), wanted);
};
const caret = async () => {
  const at = await run(FRAME + `const p = [...d.querySelectorAll("[data-rp-root] p")].find((p) => p.textContent === "Words."); const a = f.getBoundingClientRect(), r = p.getBoundingClientRect(); return { x: a.x + r.x + 10, y: a.y + r.y + r.height / 2 }`);
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
  await press("End", "End", 35);
};
/** Paste a picture as the clipboard gives it. */
const paste = async (name, width, height, color) => {
  const before = await run(FRAME + 'return d.querySelectorAll("[data-rp-root] img").length');
  await run(FRAME + `const c = document.createElement("canvas"); c.width = ${width}; c.height = ${height}; const x = c.getContext("2d"); x.fillStyle = "${color}"; x.fillRect(0, 0, ${width / 2}, ${height});
    const data = new DataTransfer(); data.items.add(new File([await new Promise((done) => c.toBlob(done))], ${JSON.stringify(name)}, { type: "image/png" }));
    const event = new f.contentWindow.ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true });
    // Firefox leaves files out of an event that a script makes.
    if (!event.clipboardData.files.length) Object.defineProperty(event, "clipboardData", { value: data });
    d.querySelector("[data-rp-root]").dispatchEvent(event)`);
  await until("the picture is there", FRAME + `return d.querySelectorAll("[data-rp-root] img").length === ${before + 1}`);
};
const sizes = () => run(`return [...document.querySelectorAll('#details [aria-label="Size"] button')].map((b) => b.textContent + (b.getAttribute("aria-pressed") === "true" ? "*" : ""))`);
/** The details move until the thumbnail and the sizes are there. */
const atRest = async (what) => {
  let last, still = 0;
  for (let i = 0; i < 60; i++) {
    const now = await run(`const r = ${what}?.getBoundingClientRect(); return r && r.width ? [r.x, r.y].join() : null`);
    still = now && now === last ? still + 1 : 0;
    if (still === 4) return;
    last = now;
    await sleep(60);
  }
  throw new Error(what + " did not come to rest");
};
const choose = async (label) => { await atRest(button(label, "#details [aria-label='Size']")); await click(button(label, "#details [aria-label='Size']")); await until(label + " is chosen", `return document.querySelector('#details [aria-label="Size"] [aria-pressed="true"]')?.textContent === ${JSON.stringify(label)}`); };
const type = async (text) => { for (const letter of text) await send("Input.insertText", { text: letter }); };
const reset = async () => {
  await until("everything is saved", 'return document.querySelector("#status").textContent === "Saved"');
  fs.writeFileSync(page, START);
  await until("the page is as it was", FRAME + 'return !d.querySelector("[data-rp-root] img") && !document.querySelector("#canvas").inert && [...d.querySelectorAll("[data-rp-root] p")].some((p) => p.textContent === "Words.")');
};
const swapTo = async (url) => { await run(`const field = document.querySelector('#details [aria-label="File"] input'); field.value = ${JSON.stringify(url)}; field.dispatchEvent(new Event("change"))`); };
const shownWidth = () => run(FRAME + 'return Math.round(d.querySelector("[data-rp-root] img").getBoundingClientRect().width)');
const withPicture = (picture) => START.replace("Words.\n", "Words.\n\n" + picture + "\n");

try {
  await size(1440, 900);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  fs.writeFileSync(page, START);
  fs.writeFileSync(path.join(site, "content/pages/index.md"), "---\ntitle: Home\n---\n\nWords.\n");
  fs.mkdirSync(images, { recursive: true });
  // 1 by 1 pixel.
  fs.writeFileSync(path.join(images, "tiny.png"), Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
  await open(site, "content/docs/install.md");
  await settled("content/docs/install.md");

  // ---- Names (IN1) --------------------------------------------------------------
  await caret();
  await paste("image.png", 1200, 800, "red");
  await becomes("a pasted picture is called after its page", withPicture("![](/images/install.webp)"));
  const stored = fs.readFileSync(path.join(images, "install.webp"));

  // ---- Sizes: there and back changes no file (IA1, IN2) -------------------------
  await until("the sizes", `return document.querySelector('#details [aria-label="Size"] button')`);
  expect("the sizes of a large picture", await sizes(), ["Small", "Medium", "Full*"]);
  await choose("Small");
  await becomes("a small picture", withPicture('{{< figure src="/images/install.webp" width="240" >}}'));
  expect("how wide a small picture is", await shownWidth(), 240);
  await choose("Medium");
  await becomes("a medium picture", withPicture('{{< figure src="/images/install.webp" width="440" >}}'));
  expect("how wide a medium picture is", await shownWidth(), 440);
  await choose("Full");
  await becomes("the picture at its full size again", withPicture("![](/images/install.webp)"));
  expect("a full picture is wider", await shownWidth() > 440, true);
  expect("the file of the picture", fs.readFileSync(path.join(images, "install.webp")).equals(stored), true);
  expect("the pictures of the site", fs.readdirSync(images).filter((name) => name.startsWith("install")), ["install.webp"]);

  // ---- A size, a description, and a caption together ------------------------------
  await choose("Small");
  await click(`document.querySelector('#details [data-attribute="alt"] input')`);
  await send("Input.insertText", { text: "A red box" });
  await choose("Medium");
  await becomes("words typed right before a size is chosen", withPicture('{{< figure src="/images/install.webp" width="440" alt="A red box" >}}'));
  await click(`document.querySelector('#details [data-attribute="caption"] input')`);
  await send("Input.insertText", { text: "Boxes" });
  await sleep(300);
  await choose("Full");
  await becomes("a caption stays at full size", withPicture('{{< figure src="/images/install.webp" alt="A red box" caption="Boxes" >}}'));
  await click('document.querySelector("#undo")');
  await becomes("undo gives the size back", withPicture('{{< figure src="/images/install.webp" width="440" alt="A red box" caption="Boxes" >}}'));

  // ---- What is chosen and typed while the server is slow ---------------------------
  await reset();
  await caret();
  await paste("image.png", 1200, 800, "red");
  await until("the sizes", `return document.querySelector('#details [aria-label="Size"] button')`);
  await run('const plain = window.fetch; window.fetch = async (url, more) => { if (String(url).includes("/render")) await new Promise((done) => setTimeout(done, 500)); return plain(url, more); }; window.fast = () => { window.fetch = plain; }');
  await choose("Small");
  await choose("Medium");
  await click(`document.querySelector('#details [data-attribute="alt"] input')`);
  await run(FRAME + 'const picture = d.querySelector("[data-rp-root] img"); let loads = 0; picture.addEventListener("load", () => { loads += 1; }); window.loads = () => picture.isConnected ? loads : "another picture"');
  await type("A red box here");
  await sleep(200);
  expect("times the picture loads again while it is described", await run("return window.loads()"), 0);
  await run("window.fast()");
  await becomes("no answer of the server is waited for", withPicture('{{< figure src="/images/install.webp" width="440" alt="A red box here" >}}'));

  // ---- Writing goes on below a picture that just got a size ----------------------
  await reset();
  await caret();
  await paste("image.png", 1200, 800, "red");
  await until("the sizes", `return document.querySelector('#details [aria-label="Size"] button')`);
  await choose("Small");
  await click(`(() => { const f = document.querySelector("#page"), p = f.contentDocument.querySelector("[data-rp-root] > figure").nextElementSibling, a = f.getBoundingClientRect(), r = p.getBoundingClientRect(); return { scrollIntoView() {}, getBoundingClientRect: () => ({ x: a.x + r.x, y: a.y + r.y, width: 40, height: r.height }) }; })()`);
  await until("the picture's details stay", `return document.querySelector("#details h2").textContent === "Image with caption"`);
  await atRest(`document.querySelector('#details [data-attribute="alt"] input')`);
  await click(`document.querySelector('#details [data-attribute="alt"] input')`);
  await type("A red box");
  await becomes("a description after a click below", withPicture('{{< figure src="/images/install.webp" width="240" alt="A red box" >}}'));
  await swapTo("/images/tiny.png");
  await becomes("another file after a click below", withPicture("![A red box](/images/tiny.png)"));
  await swapTo("/images/install.webp");
  await until("the sizes again", `return document.querySelector('#details [aria-label="Size"] button')`);
  await choose("Medium");
  await click(`document.querySelector('#details [data-attribute="alt"] input')`);
  await type(" here");
  await becomes("a second description", withPicture('{{< figure src="/images/install.webp" alt="A red box here" width="440" >}}'));

  // ---- Another picture in its place -------------------------------------------------
  await swapTo("/images/tiny.png");
  await becomes("a small picture is not blown up", withPicture("![A red box here](/images/tiny.png)"));
  await until("no sizes for the small picture", `return !document.querySelector('#details [aria-label="Size"]')`);

  // ---- A late answer changes the picture it was asked for, not the one that is selected by then ----
  const two = START.replace("Words.\n", '{{< figure src="/images/install.webp" alt="First" width="440" >}}\n\n{{< figure src="/images/install.webp" alt="Second" caption="Two" >}}\n');
  const figure = (alt) => `(() => { const f = document.querySelector("#page"), i = [...f.contentDocument.querySelectorAll("[data-rp-root] img")].find((i) => i.alt === "${alt}"), a = f.getBoundingClientRect(); return { scrollIntoView: () => i.scrollIntoView({ block: "nearest", behavior: "instant" }), getBoundingClientRect: () => { const r = i.getBoundingClientRect(); return { x: a.x + r.x, y: a.y + r.y, width: Math.min(r.width, 60), height: Math.min(r.height, 60) }; } }; })()`;
  const field = (name) => `document.querySelector('#details [data-attribute="${name}"] input')`;
  const chosen = (alt) => until(alt + " is chosen", `return ${field("alt")}?.value === "${alt}"`);
  await until("everything is saved", 'return document.querySelector("#status").textContent === "Saved"');
  fs.writeFileSync(page, two);
  await until("both figures", FRAME + 'return d.querySelectorAll("[data-rp-root] img").length === 2');
  await run('const Plain = window.Image; window.Image = class extends Plain { set src(url) { setTimeout(() => { super.src = url; }, 600); } get src() { return super.src; } }; window.fastImages = () => { window.Image = Plain; }');
  await click(figure("First"));
  await chosen("First");
  await swapTo("/images/tiny.png");
  await sleep(200);
  await click(figure("Second"));
  await chosen("Second");
  await becomes("the first figure is small, the second as it was", two.replace('{{< figure src="/images/install.webp" alt="First" width="440" >}}', "![First](/images/tiny.png)"));
  expect("the second is still chosen", await run(`return ${field("alt")}.value`), "Second");
  await run("window.fastImages()");
  await reset();
  await caret();
  await paste("image.png", 1200, 800, "red");
  await until("sizes", `return document.querySelector('#details [aria-label="Size"] button')`);
  await swapTo("/images/tiny.png");
  await until("no sizes for the small picture", `return !document.querySelector('#details [aria-label="Size"]')`);
  await swapTo("/images/install.webp");
  await until("sizes for the large picture", `return document.querySelector('#details [aria-label="Size"] button')`);
  await swapTo("/images/tiny.png");
  await until("no sizes for the small picture again", `return !document.querySelector('#details [aria-label="Size"]')`);

  // ---- A picture that has no larger size, and one with a name of its own ----------
  await reset();
  await caret();
  await paste("Harbour wall.png", 120, 80, "blue");
  await becomes("a picture with a name keeps it", withPicture("![Harbour wall](/images/harbour-wall.webp)"));
  await paste("東京タワー.png", 120, 80, "yellow");
  await until("a name in another alphabet is a name", FRAME + 'return [...d.querySelectorAll("[data-rp-root] img")].some((i) => i.alt === "東京タワー")');
  await sleep(200);
  expect("sizes of a tiny picture", await sizes(), []);

  // ---- A picture that the site has (IA2) ------------------------------------------
  await reset();
  const before = fs.readdirSync(images);
  await caret();
  await press("Enter", "Enter", 13);
  await send("Input.insertText", { text: "/" });
  await until("the menu", 'return !document.querySelector("#menu").hidden');
  expect("files before a name is typed", await run('return document.querySelector("#menu").textContent.includes("harbour")'), false);
  await send("Input.insertText", { text: "harb" });
  await until("the file in the menu", 'return document.querySelector("#menu button")?.textContent.includes("harbour-wall.webp")');
  await press("Enter", "Enter", 13);
  await becomes("a picture from the site", withPicture("![Harbour wall](/images/harbour-wall.webp)"));
  expect("no new files", fs.readdirSync(images), before);
  expect("the File field offers the pictures of the site", await run(`return [...document.querySelector('#details [aria-label="File"] input').list.options].map((o) => o.value).includes("/images/install.webp")`), true);

  // ---- A picture named after a page says nothing about what it shows -----------------
  await reset();
  await caret();
  await press("Enter", "Enter", 13);
  await type("/inst");
  await until("the pasted picture in the menu", 'return [...document.querySelectorAll("#menu button")].some((b) => b.textContent.includes("install.webp"))');
  await click('[...document.querySelectorAll("#menu button")].find((b) => b.textContent.includes("install.webp"))');
  await becomes("no description from the name of a page", withPicture("![](/images/install.webp)"));

  // ---- The home page, and what cameras call their pictures ----------------------------
  await run('location.hash = "content/pages/index.md"');
  await settled("content/pages/index.md");
  await caret();
  await paste("IMG-20240101-WA0001.jpg", 300, 200, "green");
  await until("the picture of the home page", FRAME + 'return [...d.querySelectorAll("[data-rp-root] img")].some((i) => /\\/home\\.\\w+$/.test(i.getAttribute("src")) && i.alt === "")');
} catch (error) {
  failures.push(error.message);
}
await end("images ok");
