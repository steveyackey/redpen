// Makes the home page picture and the share image from real screenshots:
// a new demo site, the visual editor on it, and one finished page, all in dark mode.
// Usage: scripts/hero/shoot.sh (sets up the tools; see that file)
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const [redpen, chrome, work] = process.argv.slice(2);
const site = path.join(work, "site");
const EDIT = Number(process.env.PORT ?? 8941), VIEW = EDIT + 1;
let port = EDIT + 2;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const children = [];
const start = (command, args) => { const child = spawn(command, args, { stdio: "ignore" }); children.push(child); return child; };

// A new browser each time: leaving the editor with unsaved text waits for an answer.
async function browser() {
  const DEBUG = port++;
  start(chrome, ["--headless=new", "--remote-debugging-port=" + DEBUG, "--user-data-dir=" + path.join(work, "chrome-" + DEBUG), "--hide-scrollbars", "--allow-file-access-from-files", "about:blank"]);
  let target;
  for (let i = 0; i < 200 && !target; i++) {
    await sleep(100);
    target = await fetch(`http://127.0.0.1:${DEBUG}/json`).then((r) => r.json()).then((all) => all.find((t) => t.type === "page")).catch(() => null);
  }
  if (!target) throw new Error(`Chrome did not start on port ${DEBUG}. Is the port in use? Set PORT to another number.`);
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done) => { socket.onopen = done; });
  let id = 0;
  const waiting = new Map();
  socket.onmessage = (event) => { const m = JSON.parse(event.data); if (m.id) { waiting.get(m.id)(m.result ?? m); waiting.delete(m.id); } };
  const send = (method, params = {}) => new Promise((done) => { waiting.set(++id, done); socket.send(JSON.stringify({ id, method, params })); });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
  return {
    send,
    async open(url, width, height, scale, settle = 1500) {
      await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: false });
      await send("Page.navigate", { url: "about:blank" });
      await send("Page.navigate", { url });
      await sleep(settle);
    },
    async run(expression) {
      const reply = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text);
      return reply.result.value;
    },
    async key(key, code, text) {
      await send("Input.dispatchKeyEvent", { type: "keyDown", key, windowsVirtualKeyCode: code, text });
      await send("Input.dispatchKeyEvent", { type: "keyUp", key, windowsVirtualKeyCode: code });
    },
    async shoot(name, transparent) {
      await send("Emulation.setDefaultBackgroundColorOverride", transparent ? { color: { r: 0, g: 0, b: 0, a: 0 } } : {});
      const { data } = await send("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(work, name + ".png"), Buffer.from(data, "base64"));
    },
  };
}

function demo() {
  fs.rmSync(site, { recursive: true, force: true });
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  fs.rmSync(path.join(site, "content"), { recursive: true });
  fs.cpSync(path.join(here, "demo"), site, { recursive: true });
  fs.appendFileSync(path.join(site, "static/style.css"), fs.readFileSync(path.join(here, "demo/demo.css")));
  const config = path.join(site, "site.yaml");
  fs.writeFileSync(config, fs.readFileSync(config, "utf8")
    .replace(/^title: .*$/m, 'title: "Kiln Notes"')
    .replace(/^description: .*$/m, 'description: "A small pottery studio, writing things down."')
    .replace(/^author: .*$/m, 'author: "Kiln Notes"')
    .replace(/^docs_title: .*$/m, 'docs_title: "Handbook"'));
}

setTimeout(() => { console.error("error: took longer than two minutes"); for (const child of children) child.kill(); process.exit(1); }, 120000).unref();

try {
  if (!process.argv.includes("--compose-only")) demo();
  if (!process.argv.includes("--compose-only")) {
    const page = await browser();
    start(redpen, ["serve", site, "-o", path.join(work, "out"), "-p", String(VIEW)]);
    await sleep(1000);
    await page.open(`http://127.0.0.1:${VIEW}/blog/the-green-cup/`, 390, 800, 3);
    await page.shoot("phone");
    start(redpen, ["edit", site, "--no-open", "-p", String(EDIT)]);
    await sleep(1000);
    await page.open(`http://127.0.0.1:${EDIT}/_redpen/edit#content/posts/the-green-cup.md`, 1120, 640, 3, 2500);
    // A click on the card opens its form in the side panel.
    const at = await page.run(`(() => {
      const frame = document.querySelector("iframe"), card = frame.contentWindow.document.querySelector(".glaze");
      card.scrollIntoView({ block: "center", behavior: "instant" });
      const box = card.getBoundingClientRect(), outer = frame.getBoundingClientRect();
      return { x: outer.x + box.x + box.width / 2, y: outer.y + box.y + 20 };
    })()`);
    for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
    await sleep(1000);
    await page.shoot("component");
    await page.open(`http://127.0.0.1:${EDIT}/_redpen/edit#content/posts/the-green-cup.md`, 1200, 800, 3, 2500);
    // A new line after the first paragraph, then "/" to open the insert menu.
    await page.run(`(() => {
      const view = document.querySelector("iframe").contentWindow, doc = view.document;
      const line = [...doc.querySelectorAll("p")].find((p) => p.textContent.startsWith("It took eleven"));
      line.closest("[contenteditable]").focus();
      view.getSelection().selectAllChildren(line);
      view.getSelection().collapseToEnd();
    })()`);
    await page.key("Enter", 13, "\r");
    await page.key("/", 191, "/");
    await sleep(1500);
    await page.shoot("editor");
  }
  const pen = fs.readFileSync(path.join(here, "../../site/static/pen.svg"), "utf8");
  fs.writeFileSync(path.join(work, "pen.svg"), pen.replace(/<\/defs>[\s\S]*?<!-- pen:/, "</defs><!-- pen:").replace(/<!-- glint -->[\s\S]*?<\/svg>/, "</svg>"));
  fs.copyFileSync(path.join(here, "compose.html"), path.join(work, "compose.html"));
  const page = await browser();
  const layouts = { runaway: [1500, 1240], layered: [1500, 1240], phone: [780, 700], share: [1200, 630] };
  for (const [name, [width, height]] of Object.entries(layouts)) {
    await page.open(`file://${work}/compose.html#${name}`, width, height, 2, 1500);
    await page.shoot("hero-" + name, name !== "share");
  }
} finally {
  for (const child of children) child.kill();
}
process.exit(0);
