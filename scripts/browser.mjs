// Headless Chrome for the checks in this folder: start it, open pages, run code in them.
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export const freePort = () => new Promise((done) => {
  const server = net.createServer().listen(0, "127.0.0.1", () => { const { port } = server.address(); server.close(() => done(port)); });
});

/** A folder for the check's files, and programs that stop when it ends. */
export function workspace(name, minutes) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), `redpen-${name}-`));
  // Earlier versions of pages go here, and not into the folder of whoever runs this.
  process.env.XDG_STATE_HOME = path.join(work, "state");
  const children = [];
  const finish = async (code) => {
    await Promise.all(children.map((child) => new Promise((done) => { if (child.exitCode !== null || child.signalCode) return done(); child.on("exit", done); child.kill(); })));
    // A browser that is slow to stop may still write there. That says nothing about the check.
    try { fs.rmSync(work, { recursive: true, force: true, maxRetries: 5 }); } catch { /* the system empties this folder */ }
    process.exit(code);
  };
  setTimeout(() => { console.error(`error: took longer than ${minutes} minutes`); finish(1); }, minutes * 60000).unref();
  const start = (program, args, options = { stdio: "ignore" }) => { const child = spawn(program, args, options); children.push(child); return child; };
  return { work, start, finish };
}

/** Open Chrome (CHROME=path for another one). `send` speaks the DevTools protocol, `run` runs the body of a function in the page. */
export async function openBrowser({ work, start }) {
  const chrome = process.env.CHROME ?? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((file) => fs.existsSync(file));
  if (!chrome) throw new Error("set CHROME to the path of Chrome");
  const browser = start(chrome, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + path.join(work, "chrome"), "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const debug = await new Promise((done) => { let said = ""; browser.stderr.on("data", (data) => { said += data; const at = /ws:\/\/([^/]+)/.exec(said); if (at) done(at[1]); }); });
  const target = (await (await fetch(`http://${debug}/json`)).json()).find((t) => t.type === "page");
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done) => { socket.onopen = done; });
  let id = 0;
  const waiting = new Map(), hearing = new Map();
  socket.onmessage = (event) => { const m = JSON.parse(event.data); hearing.get(m.method)?.(m.params); waiting.get(m.id)?.(m.result ?? m); waiting.delete(m.id); };
  // Chrome can lose the answer of a page that is just being replaced.
  const send = (method, params = {}) => new Promise((done, fail) => {
    const mine = ++id, late = setTimeout(() => { waiting.delete(mine); done({ exceptionDetails: { text: "no answer to " + method } }); }, 2000);
    // A key or click that the browser refuses would leave a check that tests nothing.
    waiting.set(mine, (reply) => { clearTimeout(late); if (reply.error && method.startsWith("Input.")) fail(new Error("refused " + method + " " + JSON.stringify(params) + ": " + reply.error.message)); else done(reply); });
    socket.send(JSON.stringify({ id: mine, method, params }));
  });
  // An error in the page would go unseen, as the page often looks right until it is saved.
  let thrown = null;
  hearing.set("Runtime.exceptionThrown", ({ exceptionDetails: { exception, text } }) => { thrown ??= exception?.description ?? text; });
  await send("Runtime.enable");
  const run = async (body) => {
    if (thrown) { const what = thrown; thrown = null; throw new Error("the page threw " + what); }
    const reply = await send("Runtime.evaluate", { expression: `(async () => { ${body} })()`, awaitPromise: true, returnByValue: true });
    if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text);
    return reply.result?.value;
  };
  const size = (width, height = 800) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  const press = async (key, code = key, keyCode = 0, modifiers = 0) => {
    for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode: keyCode, modifiers, ...(key === "Enter" && type === "keyDown" && { text: "\r" }) });
  };
  /** Call `does` with every event of a kind that the browser reports. */
  const on = (event, does) => hearing.set(event, does);
  return { send, run, size, press, on };
}
