#!/usr/bin/env node
// Checks "Try it" on the pages of an API in headless Chrome, against two servers on this computer: that it
// sends what the examples in code send, only after a press on Send and only to the chosen server, where keys
// stay, and that an answer never becomes part of the page.
//
// Usage: node scripts/check-playground.mjs path/to/redpen   (CHROME=path for another browser)
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { freePort, openBrowser, sleep, workspace } from "./browser.mjs";
import { SAME, shape, trickySpec } from "./tricky-api.mjs";

const redpen = path.resolve(process.argv[2] ?? "redpen");
const { work, start, finish } = workspace("playground", 3);
let failed = 0;
const check = (name, ok, more = "") => {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : " " + JSON.stringify(more)}`);
};

// ---- Two servers: one allows the page, the other only when asked ----------
const seen = [];
const [own, other, docs] = [await freePort(), await freePort(), await freePort()];
const serve = (port) => http.createServer((request, response) => {
  const chunks = [];
  request.on("data", (chunk) => chunks.push(chunk)).on("end", () => {
    const body = Buffer.concat(chunks);
    const allowed = port === own || request.url.startsWith("/allowed");
    if (allowed) for (const [name, value] of [["Origin", "*"], ["Headers", "*, Authorization"], ["Methods", "*"]]) response.setHeader(`Access-Control-Allow-${name}`, value);
    if (request.method === "OPTIONS") return response.end();
    seen.push({ port, method: request.method, url: request.url, headers: request.headers, body });
    if (request.url.startsWith("/v1/moved")) return response.writeHead(307, { Location: `http://127.0.0.1:${other}/allowed` }).end();
    if (request.url.startsWith("/v1/evil")) return response.writeHead(200, { "Content-Type": "text/html" }).end("<img src=x onerror='window.evil = 1'><script>window.evil = 1</script>");
    if (request.url.startsWith("/v1/picture")) return response.writeHead(200, { "Content-Type": "image/png" }).end(Buffer.alloc(1500));
    if (request.url.startsWith("/v1/long")) return response.writeHead(200, { "Content-Type": "text/plain" }).end("x".repeat(300000));
    if (request.url.startsWith("/v1/slow")) return setTimeout(() => response.writeHead(200).end("late"), 400);
    if (request.url.startsWith("/v1/missing")) return response.writeHead(404, { "Content-Type": "application/json" }).end("{\"error\":\"no such thing\"}");
    response.writeHead(200, { "Content-Type": "application/json" }).end("{\"id\":12345678901234567890,\"tags\":[],\"deep\":{\"a\":[1,\"x, y: {z}\"]}}");
  });
}).listen(port, "127.0.0.1");
const servers = [serve(own), serve(other)];

// ---- A site ----------------------------------------------------------------
const spec = trickySpec(own, other);
const site = path.join(work, "site");
execFileSync(redpen, ["new", site], { stdio: "ignore" });
fs.writeFileSync(path.join(site, "openapi.json"), JSON.stringify(spec));
execFileSync(redpen, ["new", "api", "openapi.json"], { cwd: site, stdio: "ignore" });
execFileSync(redpen, ["build"], { cwd: site, stdio: "ignore" });
execFileSync(redpen, ["audit"], { cwd: site, stdio: "inherit" });
start(redpen, ["serve", site, "-p", String(docs)]);
const home = `http://127.0.0.1:${docs}`;
for (let i = 0; i < 100; i += 1) { try { await fetch(home); break; } catch { await sleep(50); } }

const browser = await openBrowser({ work, start });
const asked = [];
await browser.send("Network.enable");
browser.on("Network.requestWillBeSent", ({ request }) => { if (!/\/_redpen\/|\/favicon\.svg$/.test(request.url)) asked.push(request.url); });
await browser.size(1280, 900);
const visit = async (name) => {
  await browser.send("Page.navigate", { url: `${home}/docs/api/${name}/` });
  for (let i = 0; i < 60; i += 1) { try { if (await browser.run(`return document.readyState === "complete" && location.pathname.includes("/${name}/") && !!document.querySelector(".api-try")`)) return; } catch { /* the page is changing */ } await sleep(50); }
  throw new Error(`${name} did not load`);
};
const set = (what, value) => browser.run(`const it = document.querySelector(${JSON.stringify(what)}); it.value = ${JSON.stringify(value)}; it.dispatchEvent(new Event(it.tagName === "SELECT" ? "change" : "input", { bubbles: true }));`);
const get = (what) => browser.run(`return document.querySelector(${JSON.stringify(what)}).value`);
const open = () => browser.run(`document.querySelector(".api-try").click()`);
const state = () => browser.run(`return { text: document.querySelector(".play-state").textContent, tone: document.querySelector(".play-state").className, answer: document.querySelector(".play-answer").textContent }`);
const send = async () => {
  await browser.run(`document.querySelector(".play-send").click()`);
  let now = await state();
  for (let i = 0; i < 80 && (!now.text || now.text.startsWith("Waiting")); i += 1) { await sleep(25); now = await state(); }
  return now;
};
const TOKEN = '[data-secret="token"]';

// ---- What is sent is what the examples say (A1) ----------------------------
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const run = (program, args) => new Promise((done) => { const child = spawn(program, args, { stdio: "ignore" }); child.on("exit", done); child.on("error", () => done(-1)); });
const hasRequests = (await run("python3", ["-c", "import requests"])) === 0;
for (const name of SAME) {
  await visit(name);
  await open();
  if (name === "with-login") {
    await set('[data-secret="login user"]', "USER");
    await set('[data-secret="login"]', "PASSWORD");
  } else await set(TOKEN, "TOKEN");
  seen.length = 0;
  const now = await send();
  const mine = seen.length === 1 ? shape(seen[0]) : null;
  check(`${name}: one request, and its answer shows`, mine && now.text.startsWith("200"), { now, count: seen.length });
  const codes = await browser.run(`return [...document.querySelectorAll(".api-side .tabs")][0].querySelectorAll("code").length && [...[...document.querySelectorAll(".api-side .tabs")][0].querySelectorAll("code")].map((code) => code.textContent)`);
  const runs = [["curl", "sh", ["-c", codes[0]]], ["JavaScript", "node", ["--input-type=module", "-e", codes[1]]]];
  if (hasRequests) runs.push(["Python", "python3", ["-c", codes[2]]]);
  for (const [what, program, args] of runs) {
    seen.length = 0;
    await run(program, args);
    check(`${name}: ${what} sends the same`, seen.length === 1 && same(shape(seen[0]), mine), { theirs: seen[0] && shape(seen[0]), mine });
  }
}
if (!hasRequests) console.log("note python3 has no `requests` here, so the Python examples did not run");

// ---- Nothing before Send, and only to the chosen server (N3) -----------
await visit("plain");
asked.length = 0;
seen.length = 0;
await open();
await set('[data-name="more"]', "x");
await sleep(150);
check("nothing is sent before Send", asked.length === 0 && seen.length === 0, asked);
await send();
check("Send asks the chosen server and nobody else", asked.length > 0 && asked.every((url) => url.startsWith(`http://127.0.0.1:${own}/v1/`)) && seen.length === 1, asked);
check("a value typed into an optional field goes along", seen[0]?.url.endsWith("more=x"), seen[0]?.url);
await set('[data-name="id"]', "");
seen.length = 0;
await browser.run(`document.querySelector(".play-send").click()`);
await sleep(100);
check("without a required value nothing goes out", seen.length === 0);
await visit("plain");
await open();
seen.length = 0;
await browser.run(`document.querySelector('[data-name="page"]').focus()`);
await browser.press("Enter", "Enter", 13);
await sleep(200);
check("Enter in a field sends", seen.length === 1, seen.length);

// ---- Keys (N4) -------------------------------------------------------------
await visit("plain");
await open();
await set(TOKEN, "secret-1");
await set(".play-server", `http://127.0.0.1:${other}`);
check("a key is gone when the server changes", await get(TOKEN) === "");
seen.length = 0;
const refused = await send();
check("a server that allows no page is named, with what to do", refused.tone.includes("api-bad") && refused.text.includes(`http://127.0.0.1:${other}`) && refused.text.includes("CORS") && refused.text.includes(home), refused);
check("the other server never got the key", seen.every((it) => !JSON.stringify(it.headers).includes("secret-1")), seen);
check("the form keeps its values", await get('[data-name="id"]') === "a/b c?d");
await set(".play-server", `http://127.0.0.1:${own}/v1`);
check("the key is back with its server", await get(TOKEN) === "secret-1");

// ---- The prompt for an agent -----------------------------------------------
const copied = async (works = true) => {
  await browser.run(`window.copied = ""; navigator.clipboard.writeText = async (text) => { if (!${works}) throw new Error("no"); window.copied = text; }; document.querySelector(".api-ask").click()`);
  await sleep(50);
  return browser.run(`const ask = document.querySelector(".api-ask"); const text = document.querySelector(".api-prompt"); return { text: window.copied, says: ask.textContent, shown: !ask.hidden, open: !text.hidden && text.open }`);
};
const prompt = await copied();
check("the button copies the prompt and says so", prompt.shown && prompt.says === "Copied" && !prompt.open && prompt.text.startsWith("I want to use ") && prompt.text.endsWith("in Git."), prompt);
const addresses = prompt.text.match(/https?:\/\/[^\s`]+/g) ?? [];
check("its addresses are those that the reader sees, and work", addresses.length === 2 && addresses.every((url) => url.startsWith(home)) && (await Promise.all(addresses.map((url) => fetch(url)))).every((answer) => answer.ok), addresses);
check("it says where the key goes, and has no key in it", prompt.text.includes("Authorization: Bearer TOKEN") && !prompt.text.includes("secret-1"), prompt.text);
await sleep(2100);
check("the button has its name back", (await browser.run(`return document.querySelector(".api-ask").textContent`)) === "Copy prompt for an AI agent");
const refusedCopy = await copied(false);
check("a browser that refuses to copy gets the text to select", refusedCopy.open && refusedCopy.says !== "Copied", refusedCopy);
await visit("plain");
await open();
await visit("lists");
await open();
check("the next endpoint has the key", await get(TOKEN) === "secret-1");
const places = await browser.run(`return { lasting: JSON.stringify(localStorage) + document.cookie, page: document.documentElement.outerHTML, address: location.href }`);
check("the key is in no lasting storage, page, or address", !JSON.stringify(places).includes("secret-1"));
await visit("moved");
await open();
await set(TOKEN, "secret-2");
seen.length = 0;
const moved = await send();
check("a redirect to another server is not followed", seen.length === 1 && seen[0].port === own && moved.tone.includes("api-bad"), { moved, seen: seen.map((it) => it.port) });

await visit("plain");
await open();
await set(TOKEN, "secret-3");
await browser.run(`document.querySelector(".play-server").value = "http://127.0.0.1:${String(own).slice(0, -1)}"; document.querySelector(".play-server").dispatchEvent(new Event("input")); document.querySelector(".api-try").dataset.path = "${String(own).slice(-1)}/v1/x"`);
await set(TOKEN, "secret-3");
seen.length = 0;
await browser.run(`document.querySelector(".play-send").click()`);
await sleep(150);
check("a path that changes the server is not sent", seen.length === 0 && (await state()).tone.includes("api-bad"), await state());
await visit("built-in");
await open();
check("a name that JavaScript knows fills in nothing", await get('[data-secret="constructor"]') === "");

// ---- The language of the examples --------------------------------------------
const shownCode = () => browser.run(`const on = document.querySelector(".api-code input:checked"); return [on.labels[0].textContent, [...document.querySelectorAll(".api-code .tab-panel")].filter((it) => it.checkVisibility()).length]`);
await visit("plain");
check("the first language is open at first", same(await shownCode(), ["curl", 1]), await shownCode());
await browser.run(`[...document.querySelectorAll(".api-code label")].find((it) => it.textContent === "Go").click()`);
await visit("lists");
check("the chosen language is open on the next page", same(await shownCode(), ["Go", 1]), await shownCode());
await browser.run(`localStorage.setItem("redpen-code", "Gone")`);
await visit("plain");
check("a language that is not there changes nothing", same(await shownCode(), ["curl", 1]), await shownCode());

// ---- "Authorize" -------------------------------------------------------------
const top = async () => { await browser.send("Page.navigate", { url: `${home}/docs/api/` }); await sleep(50); for (let i = 0; i < 60; i += 1) { try { if (await browser.run(`return document.readyState === "complete" && location.pathname === "/docs/api/" && !document.querySelector(".api-authorize").hidden`)) return; } catch { /* the page is changing */ } await sleep(50); } throw new Error("the start page did not load"); };
const label = () => browser.run(`return document.querySelector(".api-authorize").textContent`);
const inAuth = (what, value) => browser.run(`const it = document.querySelector(${JSON.stringify(`.api-auth ${what}`)}); if (it.type === "checkbox") it.checked = ${JSON.stringify(value)}; else it.value = ${JSON.stringify(value)}; it.dispatchEvent(new Event("input", { bubbles: true }))`);
const fromAuth = (what) => browser.run(`const it = document.querySelector(${JSON.stringify(`.api-auth ${what}`)}); return it.type === "checkbox" ? it.checked : it.value`);
const press = (what) => browser.run(`document.querySelector("${what}").click()`);
const stored = () => browser.run(`return { tab: sessionStorage.getItem("redpen-api") || "", device: localStorage.getItem("redpen-api") || "" }`);
await browser.run(`sessionStorage.clear(); localStorage.clear()`);
await top();
check("the start page says that there is no key yet", (await label()) === "Authorize");
await press(".api-authorize");
check("nothing is remembered unless the reader says so", (await fromAuth(".play-lasts")) === false);
await inAuth(TOKEN, "from-the-top");
await press(".play-done");
check("the button says that a key is there", (await label()) === "✓ Key entered" && !(await browser.run(`return document.querySelector(".api-auth").open`)), await label());
check("the key is only in this tab", (await stored()).tab.includes("from-the-top") && !(await stored()).device.includes("from-the-top"), await stored());
await visit("plain");
check("the pages of endpoints say it too", (await label()) === "✓ Key entered");
await open();
seen.length = 0;
await send();
check("their forms send it", seen[0]?.headers.authorization === "Bearer from-the-top", seen[0]?.headers);
await press(".play-close");
await press(".api-authorize");
await inAuth('[data-secret="key"]', "second-key");
await inAuth(".play-lasts", true);
check("remembered, both keys are on the device and no longer in the tab", await stored().then(({ tab, device }) => ["from-the-top", "second-key"].every((key) => device.includes(key) && !tab.includes(key))), await stored());
await browser.run(`sessionStorage.clear()`);
await visit("lists");
check("a new tab has the keys", (await label()) === "✓ Key entered");
await open();
check("and the form has its key", (await get(TOKEN)) === "from-the-top");
await set(TOKEN, "changed");
check("a key typed into the form takes the place of the remembered one, and the other stays", await stored().then(({ tab, device }) => device.includes("changed") && device.includes("second-key") && !device.includes("from-the-top") && !tab.includes("changed")), await stored());
await press(".play-close");
await press(".api-authorize");
check("the dialog shows that it is remembered", (await fromAuth(".play-lasts")) === true && (await fromAuth(TOKEN)) === "changed");
await inAuth(".play-server", `http://127.0.0.1:${other}`);
check("another server has no key, and isn't remembered", (await fromAuth(TOKEN)) === "" && (await fromAuth(".play-lasts")) === false);
await inAuth(TOKEN, "for-the-other");
await inAuth(".play-server", `http://127.0.0.1:${own}/v1`);
await inAuth(".play-lasts", false);
check("no longer remembered, the keys are in this tab only", await stored().then(({ tab, device }) => tab.includes("changed") && !device.includes("changed")), await stored());
await inAuth(".play-lasts", true);
await browser.run(`const it = JSON.parse(localStorage.getItem("redpen-api")); it["/docs/elsewhere/ https://x.example"] = [["token", "not-mine"]]; localStorage.setItem("redpen-api", JSON.stringify(it))`);
await press(".play-out");
check("signing out takes all keys of this API from the tab and the device, and no others", await stored().then(({ tab, device }) => !/changed|second-key|for-the-other/.test(tab + device) && device.includes("not-mine")) && (await label()) === "Authorize", await stored());
await open();
check("and from the form", (await get(TOKEN)) === "");
await press(".play-close");
// A browser that keeps nothing on the device.
await browser.run(`const real = Storage.prototype.setItem; Storage.prototype.setItem = function (...args) { if (this === localStorage) throw new Error("full"); return real.apply(this, args); }`);
await press(".api-authorize");
await inAuth(TOKEN, "kept-here");
await inAuth(".play-lasts", true);
check("where nothing can be remembered, the box is empty again and the key stays in the tab", (await fromAuth(".play-lasts")) === false && (await stored()).tab.includes("kept-here"), await stored());
for (const width of [320, 1280]) {
  await browser.size(width, 800);
  const wide = await browser.run(`const box = document.querySelector(".api-auth"); return [box.scrollWidth - box.clientWidth, box.getBoundingClientRect().right - innerWidth]`);
  check(`nothing of "Authorize" is cut off at ${width} px`, wide.every((it) => it <= 0), wide);
}
await browser.size(1280, 900);
const keep = (where, pairs) => browser.run(`const it = {}; it[document.querySelector(".api-auth").dataset.api + " http://127.0.0.1:${own}"] = ${JSON.stringify(pairs)}; ${where}.setItem("redpen-api", JSON.stringify(it))`);
const fresh = async (name) => { await browser.run(`sessionStorage.clear(); localStorage.clear()`); await (name ? visit(name) : top()); };

// A key for a server that is not the first, here one that the reader typed.
await fresh();
await press(".api-authorize");
await inAuth(".play-server", `http://127.0.0.1:${other}/allowed`);
await inAuth(TOKEN, "typed-server");
await press(".play-done");
await visit("plain");
await open();
seen.length = 0;
await send();
check("a form starts with the server that has the key", seen.length === 1 && seen[0].port === other && seen[0].url.startsWith("/allowed/") && seen[0].headers.authorization === "Bearer typed-server", seen.map((it) => [it.port, it.url, it.headers.authorization]));

// A key for the second way to sign in.
await fresh("two-ways");
await press(".api-authorize");
await inAuth('[data-secret="key"]', "k1");
await inAuth('[data-secret="inQuery"]', "k2");
await press(".play-done");
await open();
seen.length = 0;
await send();
check("a form starts with the way to sign in that has its keys", seen[0]?.headers["x-key"] === "k1" && !seen[0].headers.authorization, seen[0]?.headers);

// No server, as in a file that names none.
await fresh();
await press(".api-authorize");
await inAuth(".play-server", "");
await inAuth(TOKEN, "before-the-server");
await press(".play-done");
check("a key without a server is not taken, and the form stays open", (await label()) === "Authorize" && (await browser.run(`return document.querySelector(".api-auth").open`)) && !(await stored()).tab.includes("before"), await stored());
await inAuth(".play-server", "http://127.0.0.1:1");
await inAuth(".play-server", `http://127.0.0.1:${own}/v1`);
check("while the server is typed, the key waits and is kept for no half address", (await fromAuth(TOKEN)) === "before-the-server" && !(await stored()).tab.includes("before"), await stored());
await press(".play-done");
check("with a server it is taken", (await label()) === "✓ Key entered" && await stored().then(({ tab }) => tab.includes(`:${own}`) && !tab.includes(":1\"")), await stored());

// A key that waits for its server in the form of an endpoint never meets another server.
await fresh("plain");
await open();
await set(".play-server", "");
await set(TOKEN, "waiting");
await press(".play-close");
await press(".api-authorize");
await inAuth(TOKEN, "for-this-server");
await press(".play-done");
await open();
seen.length = 0;
await send();
check("a key that waited is gone when the form opens with a server", seen[0]?.headers.authorization === "Bearer for-this-server", seen[0]?.headers);
await set(".play-server", "");
await set(TOKEN, "waiting");
await press(".play-close");
await press(".api-authorize");
await press(".play-out");
await open();
check("and when the reader signs out", (await get(TOKEN)) === "");
await press(".play-close");

// Two tabs: this one has a key of its own, another one remembers.
await fresh();
await keep("sessionStorage", [["token", "of-this-tab"]]);
await keep("localStorage", [["token", "of-the-device"], ["key", "second"]]);
await press(".api-authorize");
check("the key of the tab shows, and not as remembered", (await fromAuth(TOKEN)) === "of-this-tab" && (await fromAuth(".play-lasts")) === false);
await inAuth(TOKEN, "of-this-tab-2");
check("changing it leaves the device alone", await stored().then(({ tab, device }) => tab.includes("of-this-tab-2") && device.includes("of-the-device") && device.includes("second") && !device.includes("of-this-tab")), await stored());
await inAuth(".play-lasts", true);
check("remembering it keeps what else is remembered", await stored().then(({ tab, device }) => !tab.includes("of-this-tab") && device.includes("of-this-tab-2") && device.includes("second")), await stored());

check("and shows it, so that the next change keeps it too", (await fromAuth('[data-secret="key"]')) === "second");
for (const where of ["the form", "Authorize"]) {
  await fresh("plain");
  await keep("sessionStorage", [["token", "of-this-tab"]]);
  await keep("localStorage", [["token", "of-the-device"], ["key", "second"]]);
  const type = (value) => (where === "the form" ? set(TOKEN, value) : inAuth(TOKEN, value));
  await (where === "the form" ? open() : press(".api-authorize"));
  await type("");
  await type("new-here");
  check(`a key cleared and typed again in ${where} leaves the device alone`, await stored().then(({ tab, device }) => tab.includes("new-here") && device.includes("of-the-device") && device.includes("second") && !device.includes("new-here")), await stored());
}

// Without a server for a moment, and nothing typed: what is kept stays.
await fresh("two-ways");
await keep("sessionStorage", [["token", "one"], ["key", "two"]]);
await open();
await set(".play-server", "");
await set(TOKEN, "x");
await set(TOKEN, "");
await set(".play-server", `http://127.0.0.1:${own}/v1`);
await browser.run(`document.querySelector(".play-server").dispatchEvent(new Event("change", { bubbles: true }))`);
check("empty fields take away nothing from a server that is typed again", await stored().then(({ tab }) => tab.includes("one") && tab.includes("two")) && (await get(TOKEN)) === "one", await stored());

// A remembered key that is cleared ends the remembering.
await fresh("plain");
await keep("localStorage", [["token", "remembered"]]);
await press(".api-authorize");
await inAuth(TOKEN, "");
await press(".play-done");
await open();
await set(TOKEN, "a-later-one");
check("after a remembered key was removed, the next one is only in the tab", await stored().then(({ tab, device }) => tab.includes("a-later-one") && !device.includes("a-later-one")), await stored());
await keep("localStorage", [["token", "remembered"]]);
await browser.run(`sessionStorage.clear()`);

// Cleared and typed again in a form, a remembered key is still remembered.
await visit("plain");
await open();
await set(TOKEN, "");
await set(TOKEN, "typed-again");
check("a remembered key stays remembered when it is replaced", await stored().then(({ tab, device }) => device.includes("typed-again") && !tab.includes("typed-again")), await stored());

// A storage that is full, and one that somebody else wrote into.
await fresh();
await press(".api-authorize");
await inAuth(TOKEN, "old");
await inAuth(".play-lasts", true);
await browser.run(`const real = Storage.prototype.setItem; Storage.prototype.setItem = function (name, text) { if (this === localStorage && text.includes("longer")) throw new Error("full"); return real.call(this, name, text); }`);
await inAuth(TOKEN, "longer-than-there-is-room");
check("when the new key has no room on the device, the old one goes too", (await fromAuth(".play-lasts")) === false && await stored().then(({ tab, device }) => tab.includes("longer") && !device.includes("old")), await stored());
for (const bad of ["5", "null", "{bad", '{"/docs/api/ x": null}', '{"/docs/api/ x": 5}', '{"/docs/api/ x": [1]}']) {
  await browser.run(`sessionStorage.clear(); localStorage.setItem("redpen-api", ${JSON.stringify(bad)})`);
  await visit("plain");
  await press(".api-authorize");
  await inAuth(TOKEN, "fine");
  check(`${bad} on the device breaks nothing`, (await label()) === "✓ Key entered");
}
await browser.run(`sessionStorage.clear(); localStorage.clear()`);

// ---- More than one way to sign in ------------------------------------------
await visit("two-ways");
await open();
const shown = () => browser.run(`return [...document.querySelectorAll(".play-form [data-secret]")].filter((it) => it.checkVisibility()).map((it) => it.dataset.secret)`);
check("only the first way shows at first", same(await shown(), ["token"]), await shown());
check("a cookie is named as what a page can't send", await browser.run(`return document.querySelector(".play-note").textContent.includes("sid")`));
await set(TOKEN, "first");
await browser.run(`const it = document.querySelector(".play-choice"); it.selectedIndex = 1; it.dispatchEvent(new Event("change"))`);
check("the other way shows its fields", same(await shown(), ["key", "inQuery"]), await shown());
await set('[data-secret="key"]', "k1");
await set('[data-secret="inQuery"]', "k 2");
seen.length = 0;
await send();
check("only the chosen way is sent", seen[0]?.headers["x-key"] === "k1" && seen[0].url.endsWith("?api%20key=k%202") && !seen[0].headers.authorization, seen[0]?.url);
await visit("two-ways");
await open();
check("the choice stays", same(await shown(), ["key", "inQuery"]));

// ---- Answers (N5) ----------------------------------------------------------
const answer = async (name) => { await visit(name); await open(); return send(); };
await visit("send-json");
await open();
const pretty = await send();
check("JSON has line breaks and keeps long numbers", pretty.answer === "{\n  \"id\": 12345678901234567890,\n  \"tags\": [],\n  \"deep\": {\n    \"a\": [\n      1,\n      \"x, y: {z}\"\n    ]\n  }\n}", pretty.answer);
const evil = await answer("evil");
await sleep(100);
check("HTML in an answer is text", evil.answer.includes("<script>") && await browser.run(`return window.evil === undefined && !document.querySelector(".play-answer *")`));
const picture = await answer("picture");
check("a picture is named, with its size", picture.answer === "" && picture.text.includes("image/png") && picture.text.includes("1.5 kB"), picture);
for (const lang of ["", "en_US"]) {
  await visit("evil");
  await browser.run(`document.documentElement.lang = ${JSON.stringify(lang)}`);
  await open();
  const now = await send();
  check(`an answer shows on a page with the language "${lang}"`, now.text.startsWith("200"), now);
}
const long = await answer("long");
check("a long answer is cut, and says so", long.answer.length === 200000 && long.text.includes("only the start"), long.text);
const missing = await answer("missing");
check("an error of the API shows with its answer", missing.text.startsWith("404") && missing.tone.includes("api-bad") && missing.answer.includes("no such thing"), missing);
await visit("slow");
await open();
await browser.run(`document.querySelector(".play-send").click()`);
await sleep(50);
await browser.run(`document.querySelector(".play-close").click()`);
await sleep(500);
check("closing stops the request", (await state()).answer === "", await state());

// ---- Files -----------------------------------------------------------------
const pick = (what) => browser.run(`const files = new DataTransfer(); files.items.add(new File(["bytes"], "a.png", { type: "image/png" })); document.querySelector(${JSON.stringify(what)}).files = files.files`);
await visit("upload");
await open();
await pick('[data-in="file"]');
seen.length = 0;
await send();
const parts = seen[0]?.body.toString() ?? "";
check("a form with a file is sent in parts", seen[0]?.headers["content-type"].startsWith("multipart/form-data; boundary=") && parts.includes('name="title"') && parts.includes('name="photo"; filename="a.png"') && parts.includes("bytes"), parts);
await visit("get-body");
await open();
seen.length = 0;
await send();
check("a body that browsers can't send is named, and the rest is sent", seen.length === 1 && await browser.run(`return document.querySelector(".play-note").textContent.includes("GET + body")`), seen.length);
await visit("put-blob");
await open();
await pick('[data-in="raw"]');
seen.length = 0;
await send();
check("a body can be a file", seen[0]?.headers["content-type"] === "image/png" && seen[0].body.toString() === "bytes", seen[0]?.headers);
await visit("send-form");
await open();
await set('[data-in="form"]', "no equals sign");
seen.length = 0;
const wrong = await send();
check("a line that is no pair is not sent, and the form says why", seen.length === 0 && wrong.text.includes("name=value"), wrong);

// ---- The dialog ------------------------------------------------------------
for (const width of [320, 1280]) {
  await browser.size(width, 800);
  await visit("lists");
  await open();
  await send();
  const wide = await browser.run(`const box = document.querySelector(".api-play"); return [box.scrollWidth - box.clientWidth, box.getBoundingClientRect().right - innerWidth, document.documentElement.scrollWidth - innerWidth]`);
  check(`nothing is cut off at ${width} px`, wide.every((it) => it <= 0), wide);
}
// A theme of one's own may not have all of the names.
for (const scheme of ["light", "dark"]) {
  await browser.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
  for (const missing of [[], ["accent"], ["accent", "text"], ["accent", "text", "bg"]]) {
    const ratios = await browser.run(`for (const name of ["accent", "text", "bg"]) document.documentElement.style.setProperty("--" + name, ${JSON.stringify(missing)}.includes(name) ? "initial" : "");
      const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      const light = (color) => { pen.fillStyle = color; pen.fillRect(0, 0, 1, 1); return [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255).map((v) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0) + .05; };
      const ratios = [".api-try", ".play-send"].map((name) => { const { color, backgroundColor } = getComputedStyle(document.querySelector(name)); const [a, b] = [light(color), light(backgroundColor)]; return Math.max(a, b) / Math.min(a, b); });
      document.documentElement.removeAttribute("style"); return ratios;`);
    check(`the buttons can be read, ${scheme}, without ${missing.join(", ") || "nothing"}`, ratios.every((one) => one >= 4.5), ratios);
  }
}
await browser.run(`document.querySelector(".play-close").click(); document.querySelector(".api-try").focus(); document.querySelector(".api-try").click()`);
await browser.press("Escape", "Escape", 27);
await sleep(50);
check("Escape closes it and gives the focus back", await browser.run(`return !document.querySelector(".api-play").open && document.activeElement.className === "api-try"`));
await browser.send("Emulation.setScriptExecutionDisabled", { value: true });
await browser.send("Page.navigate", { url: `${home}/docs/api/plain/` });
await sleep(400);
check("without JavaScript there is no trace of it", await browser.run(`return !document.querySelector(".api-try").checkVisibility() && !document.querySelector(".api-play").checkVisibility()`));

for (const server of servers) server.closeAllConnections?.(), server.close();
console.log(failed ? `${failed} failed` : "playground ok");
await finish(failed ? 1 : 0);
