// A browser without a window for the checks in this folder: start it, open pages, run code in them.
import { spawn } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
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

/** Playwright has Firefox and WebKit, the engine of Safari. It is not part of this repository: PLAYWRIGHT=path/to/node_modules/playwright. */
export function playwright() {
  try { return createRequire(import.meta.url)(process.env.PLAYWRIGHT ? path.resolve(process.env.PLAYWRIGHT) : "playwright"); } catch { throw new Error("set PLAYWRIGHT to the folder of Playwright"); }
}

/** The Firefox that people have, FIREFOX=path/to/firefox. The one of Playwright loses the keyboard when a frame gets another page. */
export const launch = (name) => playwright()[name].launch(name === "firefox" && process.env.FIREFOX ? { channel: "moz-firefox", executablePath: process.env.FIREFOX } : {});

const MODIFIERS = [[1, "Alt"], [2, "Control"], [4, "Meta"], [8, "Shift"]];

/** The same as `openBrowser`, in another engine: what the checks say in the DevTools protocol of Chrome is said to Playwright. */
async function openEngine(name) {
  const browser = await launch(name);
  let page;
  const hearing = new Map(), objects = [];
  let thrown = null;
  const open = async (options) => {
    page = await (await browser.newContext({ viewport: { width: 800, height: 600 }, ...options })).newPage();
    // Requests that end because the page goes away are errors in these engines, and not in Chrome.
    page.on("pageerror", (error) => { if (!/access control|NetworkError|Failed to fetch|Load failed|aborted|Cross-Origin Request Blocked/i.test(error)) thrown ??= String(error) + "\n" + error.stack; });
    page.on("request", (request) => hearing.get("Network.requestWillBeSent")?.({ request: { url: request.url(), method: request.method() } }));
  };
  await open({});
  const held = async (modifiers, does) => {
    const keys = MODIFIERS.filter(([bit]) => modifiers & bit).map(([, key]) => key);
    for (const key of keys) await page.keyboard.down(key);
    await does();
    for (const key of keys.reverse()) await page.keyboard.up(key);
  };
  const media = ({ features = [] }) => {
    const value = (feature) => features.find((it) => it.name === feature)?.value ?? null;
    return page.emulateMedia({ colorScheme: value("prefers-color-scheme"), reducedMotion: value("prefers-reduced-motion"), contrast: value("prefers-contrast"), forcedColors: value("forced-colors") });
  };
  const does = {
    "Input.insertText": ({ text }) => text === "\n" ? page.keyboard.press("Enter") : text.includes("\n") ? page.keyboard.insertText(text) : page.keyboard.type(text),
    "Input.dispatchMouseEvent": ({ type, x, y, clickCount = 1, deltaX = 0, deltaY = 0, modifiers = 0 }) => held(modifiers, async () => {
      // One long step is no drag in Firefox. And there three presses are a triple click only if they come as one.
      await page.mouse.move(x, y, { steps: type === "mouseMoved" ? 3 : 1 });
      if (name === "firefox" && clickCount > 1) { if (type === "mousePressed") await page.mouse.click(x, y, { clickCount }); return; }
      if (type === "mousePressed") await page.mouse.down({ clickCount });
      if (type === "mouseReleased") await page.mouse.up({ clickCount });
      if (type === "mouseWheel") await page.mouse.wheel(deltaX, deltaY);
    }),
    // A key is pressed and let go at once, so what the checks say about letting go has no part here.
    "Input.dispatchKeyEvent": ({ type, key, modifiers = 0 }) => type !== "keyUp" && held(modifiers, () => key.length === 1 && !modifiers ? page.keyboard.type(key) : page.keyboard.press(key === " " ? "Space" : key)),
    // The steps of writing Japanese stay untried. What they lead to is inserted after them.
    "Input.imeSetComposition": () => {},
    // Playwright drags with the mouse itself.
    "Input.setInterceptDrags": () => {},
    "Page.navigate": ({ url }) => page.goto(url, { waitUntil: "commit" }).catch(() => {}),
    "Page.reload": () => page.reload({ waitUntil: "commit" }),
    "Page.captureScreenshot": async () => ({ data: (await page.screenshot()).toString("base64") }),
    "Page.addScriptToEvaluateOnNewDocument": ({ source }) => page.addInitScript(source),
    "Page.enable": () => {},
    "Network.enable": () => {},
    "Runtime.enable": () => {},
    "Fetch.enable": ({ patterns: [{ urlPattern }] }) => page.route("*" + urlPattern, (route) => hearing.get("Fetch.requestPaused")({ requestId: objects.push(route) - 1, request: { url: route.request().url() } })),
    "Fetch.fulfillRequest": ({ requestId, responseCode, responseHeaders, body }) => objects[requestId].fulfill({ status: responseCode, headers: Object.fromEntries(responseHeaders.map(({ name, value }) => [name, value])), body: Buffer.from(body, "base64") }),
    "Emulation.setEmulatedMedia": media,
    "Emulation.setScriptExecutionDisabled": ({ value }) => open({ javaScriptEnabled: !value }),
    "Runtime.evaluate": async ({ expression }) => ({ result: { objectId: objects.push(await page.evaluateHandle(expression)) - 1 } }),
    "DOM.setFileInputFiles": ({ files, objectId }) => objects[objectId].asElement().setInputFiles(files),
  };
  const send = async (method, params = {}) => {
    if (!does[method]) throw new Error(method + " can't be said to " + name);
    return await does[method](params) ?? {};
  };
  const run = async (body) => {
    if (thrown) { const what = thrown; thrown = null; throw new Error("the page threw " + what); }
    let late;
    // Without scripts, a page keeps no promise.
    const answer = page.evaluate(`(${body.includes("await") ? "async " : ""}() => { ${body} })()`);
    answer.catch(() => {});
    try { return await Promise.race([answer, new Promise((_, fail) => { late = setTimeout(() => fail(new Error("no answer")), 2000); })]); } finally { clearTimeout(late); }
  };
  const size = (width, height = 800) => page.setViewportSize({ width, height });
  const press = (key, code = key, keyCode = 0, modifiers = 0) => held(modifiers, () => page.keyboard.press(key === " " ? "Space" : key));
  return { send, run, size, press, on: (event, what) => hearing.set(event, what) };
}

/** Open Chrome (CHROME=path for another one), or Firefox or Safari's engine with ENGINE=firefox or ENGINE=webkit. `send` speaks the DevTools protocol, `run` runs the body of a function in the page. */
export async function openBrowser({ work, start }) {
  if (process.env.ENGINE) return openEngine(process.env.ENGINE);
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
    for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode: keyCode, modifiers, ...(type === "keyDown" && (key === "Enter" ? { text: "\r" } : key.length === 1 && !(modifiers & 7) && { text: key })) });
  };
  /** Call `does` with every event of a kind that the browser reports. */
  const on = (event, does) => hearing.set(event, does);
  return { send, run, size, press, on };
}
