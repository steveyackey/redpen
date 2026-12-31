// What the checks of the visual editor share: opening a site in it, waiting, and clicking.
import path from "node:path";
import { freePort, openBrowser, sleep, workspace } from "./browser.mjs";

/** Start a check. The program to check is the first argument of the script. */
export async function editorCheck(name, minutes) {
  const redpen = path.resolve(process.argv[2] ?? "result/bin/redpen");
  const space = workspace(name, minutes);
  const { work, start, finish } = space;
  const failures = [];
  const { send, run, size, press, on } = await openBrowser(space);

  /** Make names of the editor's script reachable for `run`, as `inside.name`. Call it before `open`. */
  async function reach(names) {
    on("Fetch.requestPaused", async ({ requestId, request }) => {
      const script = await (await fetch(request.url)).text() + `\nwindow.inside = { ${names.join(", ")} };`;
      send("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "text/javascript" }], body: Buffer.from(script).toString("base64") });
    });
    await send("Fetch.enable", { patterns: [{ urlPattern: "*/_redpen/edit/app.js*" }] });
  }

  let editor;
  /** End the editor that `open` started last. */
  const stop = () => new Promise((done) => { editor.on("exit", done); editor.kill(); });

  async function open(site, hash = "", options = []) {
    const port = await freePort();
    editor = start(redpen, ["edit", site, "--no-open", "-p", String(port), ...options]);
    for (let i = 0; i < 100; i++) { if (await fetch(`http://127.0.0.1:${port}/`).catch(() => null)) break; await sleep(50); }
    await send("Page.navigate", { url: `http://127.0.0.1:${port}/_redpen/edit${hash ? "#" + hash : ""}` });
    await until("the editor opens", 'return document.querySelector("#tree a, #tree p") && (!document.querySelector("#welcome").hidden || document.querySelector("#page").contentDocument?.querySelector("[data-rp-root]"))');
    return port;
  }

  /** Wait until code in the page returns something true. */
  async function until(what, body, ms = 5000) {
    for (let waited = 0; waited < ms; waited += 50) {
      const value = await run(body).catch(() => null);
      if (value) return value;
      await sleep(50);
    }
    throw new Error("this never happened: " + what);
  }

  const expect = (what, seen, wanted) => { if (JSON.stringify(seen) !== JSON.stringify(wanted)) failures.push(`${what}: ${JSON.stringify(seen)}, not ${JSON.stringify(wanted)}`); };

  /** Click the middle of an element with the mouse. */
  async function click(find, modifiers = 0) {
    const at = await until(find, `const e = ${find}; if (!e) return null; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };`);
    for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1, modifiers });
  }
  const row = (title) => `[...document.querySelectorAll("#tree a")].find((a) => a.textContent.includes(${JSON.stringify(title)}))`;
  const button = (text, inside = "body") => `[...document.querySelectorAll("${inside} button")].find((b) => b.checkVisibility() && b.textContent.trim().startsWith(${JSON.stringify(text)}))`;

  /** The page that each part of the window shows. All of them have to agree. */
  const shown = () => run(`
    const inFrame = document.querySelector("#page").contentWindow.location.search;
    return { address: decodeURIComponent(location.hash.slice(1)), view: new URLSearchParams(inFrame).get("path"), title: document.querySelector("#details label input")?.value, list: document.querySelector("#tree a[aria-current]")?.getAttribute("title")?.split(" · ")[0] ?? null };`);
  const settled = (file) => until(file + " is open", `return document.querySelector("#where").title === ${JSON.stringify(file)} && new URLSearchParams(document.querySelector("#page").contentWindow.location.search).get("path") === ${JSON.stringify(file)} && document.querySelector("#page").contentDocument?.querySelector("[data-rp-root]") && !document.querySelector("#canvas").inert`);

  /** Say what went wrong, and stop everything. */
  const end = async (ok) => {
    if (failures.length) console.error(failures.join("\n") + `\n${failures.length} problems`);
    else console.log(ok);
    await finish(failures.length ? 1 : 0);
  };
  return { redpen, work, failures, send, on, run, size, press, open, stop, reach, until, expect, click, row, button, shown, settled, end };
}
