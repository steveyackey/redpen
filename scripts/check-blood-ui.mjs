// Runs the files that the guide on Blood UI tells people to copy: it compiles them, builds and audits a site, makes
// the mistakes that the guide says stop the build, adds SerumUI, and uses the blocks in a browser.
// It needs `blood`, `wasm-ld`, the network (for SerumUI), and Chrome, so it is not part of scripts/check.sh.
//
//   node scripts/check-blood-ui.mjs path/to/redpen
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { freePort, openBrowser, sleep, workspace } from "./browser.mjs";

const redpen = resolve(process.argv[2] ?? "redpen");
const guide = readFileSync(new URL("../site/content/docs/guides/blood-ui.md", import.meta.url), "utf8");
const inGuide = (title) => {
  const [, indent, text] = guide.match(new RegExp("^( *)```\\w+ title=\"" + title.replaceAll(".", "\\.") + "\"\\n([^]*?)\\n *```$", "m")) ?? [];
  if (!text) throw new Error(`the guide has no ${title}`);
  return text.replaceAll(new RegExp(`^${indent}`, "gm"), "") + "\n";
};

const space = workspace("blood-ui", 5);
const site = join(space.work, "site");
const problems = [];
const expect = (what, is, should) => { if (JSON.stringify(is) !== JSON.stringify(should)) problems.push(`${what}\n    is:     ${JSON.stringify(is)}\n    should: ${JSON.stringify(should)}`); };
const write = (path, text) => { mkdirSync(dirname(join(site, path)), { recursive: true }); writeFileSync(join(site, path), text); };
const read = (path) => readFileSync(join(site, path), "utf8");
const build = () => spawnSync(redpen, ["build", "--hooks"], { cwd: site, encoding: "utf8" });
const good = (what) => { const { status, stderr } = build(); if (status !== 0) throw new Error(`${what}:\n${stderr}`); };
const made = () => readdirSync(join(site, "static/blood-ui")).map((name) => [name, readFileSync(join(site, "static/blood-ui", name), "base64")]);
/** With `text` in the file `path`, the build stops, says `words`, and leaves the last output and the files of the hook as they were. */
const stops = (what, path, text, words) => {
  const before = read(path), page = read("public/settings/index.html"), files = JSON.stringify(made());
  write(path, text);
  const { status, stderr } = build();
  expect(what, [status, stderr.includes(words) || stderr, read("public/settings/index.html") === page, JSON.stringify(made()) === files], [1, true, true, true]);
  write(path, before);
};
const lock = () => execFileSync("blood", ["pkg", "lock"], { cwd: site, stdio: ["ignore", "ignore", "inherit"] });

try {
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  const blocks = "templates/blood-ui/blocks";
  for (const path of ["workspace.blood", "templates/components/switches.html", "templates/blood-ui/frame.html", "templates/blood-ui/blood-ui.js", ...["package", "main", "switches", "frame"].map((name) => `${blocks}/${name}.blood`), ...["package", "main"].map((name) => `templates/blood-ui/build/${name}.blood`)]) write(path, inGuide(path));
  const settings = read("site.yaml") + "\n" + inGuide("site.yaml");
  write("site.yaml", settings);
  const head = '---\ntitle: "Settings"\ndescription: "What can be on or off."\n---\n\n';
  write("content/pages/settings.md", head + inGuide("content/pages/settings.md"));
  lock();

  // ---- As in the guide ------------------------------------------------------------
  good("the site of the guide");
  const words = "Drafts and the weekly summary can be on or off.";
  for (const path of ["public/settings/index.html", "public/settings/index.md", "public/search-index.json"]) expect(`the text in ${path}`, read(path).includes(words), true);
  // The default `_headers` forbids frames from an address.
  expect("the frame is part of the page", [/<iframe[^>]* srcdoc="/.test(read("public/settings/index.html")), /<iframe[^>]* src="/.test(read("public/settings/index.html"))], [true, false]);
  expect("audit", spawnSync(redpen, ["audit"], { cwd: site, encoding: "utf8" }).status, 0);
  expect("a page without a block", /blood-ui/.test(read("public/index.html")), false);
  const size = () => readdirSync(join(site, "static/blood-ui")).reduce((sum, name) => sum + gzipSync(readFileSync(join(site, "static/blood-ui", name))).length, 0);
  const one = size();
  const times = () => readdirSync(join(site, "static/blood-ui")).map((name) => statSync(join(site, "static/blood-ui", name)).mtimeMs);
  const first = times();
  good("a second build");
  expect("a second build writes nothing", times(), first);

  // ---- What the guide says stops the build -------------------------------------------
  const component = "templates/components/switches.html", kit = "templates/blood-ui/build/main.blood";
  stops("a block that is not there", component, read(component).replace('block="switches"', 'block="swiches"'), "page `settings.md`: component switches: template `a block that is not in templates/blood-ui/blocks/main.blood. It has: switches`");
  stops("a component without a block", component, read(component).replace('block="switches", ', ""), "a block that is not in");
  stops("another way to write it", component, `{% include 'partials/blood-ui.html' with block = 'nope', title="No", height=9 %}\n`, "a block that is not in");
  stops("a mistake in the code", `${blocks}/switches.blood`, read(`${blocks}/switches.blood`).replace("m.drafts = !m.drafts", "m.draft = !m.drafts"), "switches.blood:");
  stops("another window.js", kit, read(kit).replace("e.open_surface(", "e.open_window("), "This version of Blood has another window.js");
  stops("another host.js", kit, read(kit).replace("\"import { load, renderer } from './render.js'\"", "\"import { load } from './render.js'\""), "This version of Blood has another host.js");
  for (const [text, says] of [["static_dir: assets", "`static_dir: static`"], ["'templates_dir' : \"theme\" # mine", "`templates_dir: templates`"], ["static_dir:\n  assets", "`static_dir: static`"], ["base_url:\n  https://example.com/shop", "`base_url: https://"]]) {
    stops(text, "site.yaml", settings.replace(/^(base_url|static_dir|templates_dir):.*$/gm, "") + text + "\n", says);
  }
  const own = (what, path, bytes, says) => {
    const before = readFileSync(join(site, path));
    writeFileSync(join(site, path), bytes);
    const { status, stderr } = build();
    expect(what, [status, stderr.includes(says) || stderr, readFileSync(join(site, path)).equals(bytes)], [1, true, true]);
    writeFileSync(join(site, path), before);
  };
  own("a partial of one's own that is not UTF-8", "templates/partials/blood-ui.html", Buffer.from([0x63, 0xe9]), "is not text");
  own("a script of one's own", "static/blood-ui/blood-ui.js", Buffer.from("mine"), "static/blood-ui has files of your own");
  good("after the mistakes");
  rmSync(join(site, "static/blood-ui/blocks.wasm"));
  good("with a file that is missing");
  expect("it is made again", existsSync(join(site, "static/blood-ui/blocks.wasm")), true);
  stops("a partial of one's own", "templates/partials/blood-ui.html", "mine", "templates/partials/blood-ui.html is a file of your own");

  // ---- With SerumUI, under a path ------------------------------------------------------
  write(`${blocks}/package.blood`, read(`${blocks}/package.blood`).replace("    deps: [\n", `    deps: [\n${inGuide("in deps of package.blood")}`));
  write(`${blocks}/main.blood`, read(`${blocks}/main.blood`).replace(/\n\}/, `\n${inGuide("in main.blood")}}`));
  for (const path of [`${blocks}/particles.blood`, "templates/components/particles.html"]) write(path, inGuide(path));
  write("templates/components/odd.html", `{% include "partials/blood-ui.html" with block="switches", title="\\"A\\" & b's <i>", height=100 %}\n`);
  write("content/pages/settings.md", `${read("content/pages/settings.md")}\n{{< particles >}}{{< /particles >}}\n\n{{< odd >}}{{< /odd >}}\n`);
  lock();
  for (const address of ["base_url: 'https://example.com/shop' # live", "nav:\n  - title: Settings\n    url: /settings/\nurl: https://example.com/shop/"]) {
    write("site.yaml", settings.replace(/^base_url:.*$/m, address));
    good(address);
    expect(address, read("public/settings/index.html").includes("src='/shop/blood-ui/host.js'"), true);
  }
  const both = size();
  console.log(`compressed: ${Math.round(one / 1000)} KB with one block, ${Math.round(both / 1000)} KB with SerumUI's particles`);
  expect("what the browser loads stays below 400 KB", both < 400_000, true);

  const port = await freePort();
  space.start(redpen, ["serve", site, "-o", join(space.work, "out"), "--hooks", "-p", String(port)]);
  for (let i = 0; i < 100 && !await fetch(`http://127.0.0.1:${port}/shop/`).catch(() => null); i++) await sleep(50);
  const { send, run } = await openBrowser(space);
  const until = async (what, body) => { for (let i = 0; i < 200; i++) { if (await run(body).catch(() => false)) return; await sleep(50); } problems.push(`this never happened: ${what}`); };
  const frame = (at) => `const block = document.querySelectorAll(".blood-ui iframe")[${at}]; const inside = block.contentDocument;`;
  const is = (at, name) => `${frame(at)} return [...inside.querySelectorAll("button")].find((button) => button.getAttribute("aria-label") === "${name}").getAttribute("aria-checked")`;
  const pointer = async (at, x, y) => {
    const box = await run(`${frame(at)} block.scrollIntoView({ block: "center" }); const box = block.getBoundingClientRect(); return [box.x, box.y, box.width]`);
    for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: box[0] + (x < 0 ? box[2] + x : x), y: box[1] + y, button: "left", clickCount: 1 });
  };
  const picture = async (at) => {
    const [x, y, width, height] = await run(`${frame(at)} block.scrollIntoView({ block: "center" }); const box = block.getBoundingClientRect(); return [box.x + scrollX, box.y + scrollY, box.width, box.height]`);
    return (await send("Page.captureScreenshot", { clip: { x, y, width, height, scale: 1 } })).data;
  };
  const still = (value) => send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value }] });

  await still("no-preference");
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/shop/settings/` });
  await until("the switches are there", `${is(0, "Show drafts")} === "true"`);
  await pointer(0, -40, 25);
  await until("a click on the first switch", `${is(0, "Show drafts")} === "false"`);
  expect("the second switch", await run(is(0, "Weekly summary")), "false");
  await until("the other block with the same switches keeps its own", `${is(2, "Show drafts")} === "true"`);
  expect("a name with signs", await run(`${frame(2)} return [block.title, inside.title, inside.getElementById("surface").getAttribute("aria-label")]`), Array(3).fill('"A" & b\'s <i>'));
  await run(`${frame(1)} block.scrollIntoView({ block: "center" }); return 1`);
  await until("the particles are there", `${frame(1)} return inside.querySelectorAll("#access button").length === 5 && inside.querySelectorAll("canvas").length === 5`);
  // The kit draws the triangles on the canvas without an id. Alone, it has to show something.
  const canvases = (shown) => run(`${frame(1)} for (const canvas of inside.querySelectorAll("canvas")) canvas.style.opacity = ${shown}; return 1`);
  await still("reduce");
  await canvases("canvas.id ? 0 : 1");
  const triangles = await picture(1);
  await canvases("0");
  expect("the triangles are drawn", await picture(1) !== triangles, true);
  await canvases("1");
  await still("no-preference");
  const moment = await picture(1);
  await sleep(300);
  expect("the particles move", await picture(1) !== moment, true);

  await still("reduce");
  await send("Page.reload");
  await sleep(300);
  await run(`${frame(1)} block.scrollIntoView({ block: "center" }); return 1`);
  await until("the particles are there, without motion", `${frame(1)} return inside.querySelectorAll("#access button").length === 5 && inside.querySelectorAll("canvas").length === 5`);
  await sleep(500);
  const rest = await picture(1);
  await sleep(300);
  expect("the particles rest for readers who want less motion", await picture(1) === rest, true);
} catch (error) {
  problems.push(error.message);
}

if (problems.length) console.error(problems.map((problem) => `- ${problem}`).join("\n"));
else console.log("Blood UI ok: the files of the guide work, and what is wrong stops the build");
await space.finish(problems.length ? 1 : 0);
