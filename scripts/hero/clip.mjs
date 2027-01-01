// Records the clip of the editor for the home page, frame by frame from the real editor, so nothing in it is drawn
// but the mouse pointer: headless Chrome shows none. Usage: scripts/hero/clip.sh (sets up the tools; see that file)
import fs from "node:fs";
import path from "node:path";
import { sleep } from "../browser.mjs";
import { editorCheck } from "../editor-check.mjs";
import { DEMO, demo } from "./demo.mjs";

const out = process.argv[3], FPS = 20, WIDTH = 1280, HEIGHT = 720;
const { redpen, work, failures, send, run, open, until, settled, end } = await editorCheck("clip", 4);
const site = path.join(work, "site"), file = `content/posts/${DEMO.post}.md`;
demo(redpen, site);
// The clip puts the card in again.
const post = path.join(site, file);
fs.writeFileSync(post, fs.readFileSync(post, "utf8").replace(/\{\{< benchmark.*\n\n/, ""));

await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
await send("Emulation.setDeviceMetricsOverride", { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1.5, mobile: false });
await send("Emulation.setScrollbarsHidden", { hidden: true });
await open(site, file);
await settled(file);
await sleep(1000);

// Each picture is kept once, with the number of frames that it stays.
const list = [];
let shots = 0;
const keep = (frames) => list.push(`file 'f${shots}.png'`, `duration ${frames / FPS}`);
async function frame(frames = 1) {
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  if (!data) throw new Error("no picture");
  fs.writeFileSync(path.join(out, `f${++shots}.png`), Buffer.from(data, "base64"));
  keep(frames);
}
const hold = async (seconds) => { await sleep(350); await frame(Math.round(seconds * FPS)); };

let mouse = { x: 760, y: 520 };
await run(`const p = document.createElement("div"); p.id = "pointer"; p.popover = "manual";
  p.style.cssText = "position:fixed;inset:0 auto auto 0;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;width:24px;height:24px";
  p.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24"><path d="M5 2v17l4.6-4.3 2.9 6.6 3-1.3-2.9-6.5H19Z" fill="#fff" stroke="#000" stroke-width="1.4"/></svg>';
  document.body.append(p);`);
const point = async () => { await run(`const p = document.querySelector("#pointer"); p.hidePopover(); p.showPopover(); p.style.translate = "${mouse.x - 5}px ${mouse.y - 2}px";`); await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...mouse }); };
async function click(find) {
  const to = await until(find, `const e = ${find}; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + Math.min(r.width / 2, 90), y: r.y + r.height / 2 };`);
  const from = mouse, steps = 11;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, ease = t * t * (3 - 2 * t);
    mouse = { x: from.x + (to.x - from.x) * ease, y: from.y + (to.y - from.y) * ease };
    await point();
    await frame();
  }
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...mouse, button: "left", clickCount: 1 });
}
const key = async (key, code, text) => { for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key, windowsVirtualKeyCode: code, ...(type === "keyDown" && text && { text }) }); };
async function type(words, frames = 1) {
  // The codes of these letters are those of Delete and other keys.
  const codes = { ".": 190, "/": 191 };
  for (const letter of words) { await key(letter, codes[letter] ?? letter.toUpperCase().charCodeAt(0), letter); await sleep(20); await frame(letter === " " ? frames + 1 : frames); }
}
const field = (label) => `[...document.querySelectorAll("aside label, #details label")].find((l) => l.checkVisibility() && l.textContent.trim().startsWith("${label}"))?.querySelector("input")`;

// Write a sentence on the page.
await run(`const view = document.querySelector("#page").contentWindow, doc = view.document;
  const line = [...doc.querySelectorAll("[contenteditable] p")].find((p) => p.textContent.trim());
  line.closest("[contenteditable]").focus(); view.getSelection().selectAllChildren(line); view.getSelection().collapseToEnd();`);
await point();
await hold(.8);
await type(" An index was missing.");
await hold(.4);
// Put in a component from the menu, and fill in its form.
await key("Enter", 13, "\r");
await hold(.3);
await type("/bench", 3);
await hold(.8);
await key("Enter", 13, "\r");
await hold(.7);
for (const [label, words] of [["Name", "Order history"], ["Before", "9.1 s"], ["After", "12 ms"]]) {
  await click(field(label));
  // A new component starts with the names of its fields.
  await run("document.activeElement.select();");
  await type(words);
  await hold(.3);
}
await hold(.7);
fs.copyFileSync(path.join(out, `f${shots}.png`), path.join(out, "poster.png"));
// The file behind it is plain Markdown.
await click('document.querySelector("#markdown")');
await hold(2.6);
await click('document.querySelector("#visual")');
await hold(1.5);
keep(1);
fs.writeFileSync(path.join(out, "frames.txt"), list.join("\n") + "\n");
if (!fs.readFileSync(post, "utf8").includes('An index was missing.\n\n{{< benchmark name="Order history" before="9.1 s" after="12 ms" >}}\n')) failures.push("the editor saved something else:\n" + fs.readFileSync(post, "utf8"));
await end("the clip has " + shots + " pictures");
