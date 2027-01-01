// Makes the home page picture and the share image from real screenshots:
// a new demo site, the visual editor on it, and one finished page, all in dark mode.
// Usage: scripts/hero/shoot.sh (sets up the tools; see that file)
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEMO, demo } from "./demo.mjs";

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
      await sleep(300); // Chrome drops the answer to a second navigation that starts too soon.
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

setTimeout(() => { console.error("error: took longer than two minutes"); for (const child of children) child.kill(); process.exit(1); }, 120000).unref();

try {
  if (!process.argv.includes("--compose-only")) demo(redpen, site);
  if (!process.argv.includes("--compose-only")) {
    const page = await browser();
    start(redpen, ["serve", site, "-o", path.join(work, "out"), "-p", String(VIEW)]);
    await sleep(1000);
    await page.open(`http://127.0.0.1:${VIEW}/blog/${DEMO.post}/`, 390, 800, 3);
    await page.shoot("phone");
    start(redpen, ["edit", site, "--no-open", "-p", String(EDIT)]);
    await sleep(1000);
    await page.open(`http://127.0.0.1:${EDIT}/_redpen/edit#content/posts/${DEMO.post}.md`, 1200, 800, 3, 2500);
    // A new line after the first paragraph, then "/" to open the insert menu. Also where the title is, for the pen's line.
    const title = await page.run(`(() => {
      const frame = document.querySelector("iframe"), view = frame.contentWindow, doc = view.document;
      const heading = doc.createRange(), outer = frame.getBoundingClientRect();
      heading.selectNodeContents(doc.querySelector("h1"));
      const box = heading.getBoundingClientRect();
      const line = [...doc.querySelectorAll("[contenteditable] p")].find((p) => p.textContent.trim());
      line.closest("[contenteditable]").focus();
      view.getSelection().selectAllChildren(line);
      view.getSelection().collapseToEnd();
      return { x: outer.x + box.x, y: outer.y + box.bottom, width: box.width };
    })()`);
    fs.writeFileSync(path.join(work, "title.json"), JSON.stringify(title));
    await page.key("Enter", 13, "\r");
    await page.key("/", 191, "/");
    await sleep(1500);
    await page.shoot("editor");
  }
  const pen = fs.readFileSync(path.join(here, "../../site/static/pen.svg"), "utf8");
  fs.writeFileSync(path.join(work, "pen.svg"), pen.replace(/<\/defs>[\s\S]*?<!-- pen:/, "</defs><!-- pen:").replace(/<!-- glint -->[\s\S]*?<\/svg>/, "</svg>"));
  const title = JSON.parse(fs.readFileSync(path.join(work, "title.json"), "utf8"));
  fs.writeFileSync(path.join(work, "compose.html"), fs.readFileSync(path.join(here, "compose.html"), "utf8")
    .replace("--title-x: 222px; --title-y: 180px; --title-width: 262px;", `--title-x: ${title.x}px; --title-y: ${title.y}px; --title-width: ${title.width}px;`));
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
