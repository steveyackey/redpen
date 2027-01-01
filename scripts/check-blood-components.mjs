// Runs the blood-web half of the guide on components written in Blood: it copies its files, compiles them, builds and
// audits a site, makes every mistake that the guide says stops the build, and uses a component in a browser.
// It also compares the code in the guide with the files in site/blood/.
// It needs `blood`, `wasm-ld`, the network (for blood-web), and Chrome, so it is not part of scripts/check.sh.
//
//   node scripts/check-blood-components.mjs path/to/redpen
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { blocks, copyFiles, inGuide } from "./blood-guide.mjs";
import { freePort, openBrowser, sleep, workspace } from "./browser.mjs";

const redpen = resolve(process.argv[2] ?? "redpen");

const space = workspace("blood-components", 5);
const site = join(space.work, "site");
const problems = [];
const expect = (what, is, should) => { if (JSON.stringify(is) !== JSON.stringify(should)) problems.push(`${what}\n    is:     ${JSON.stringify(is)}\n    should: ${JSON.stringify(should)}`); };
const write = (path, text) => { mkdirSync(dirname(join(site, path)), { recursive: true }); writeFileSync(join(site, path), text); };
const read = (path) => readFileSync(join(site, path), "utf8");
const build = () => { const { status, stderr } = spawnSync(redpen, ["build", "--hooks"], { cwd: site, encoding: "utf8" }); return { status, stderr }; };
const good = (what) => { const { status, stderr } = build(); if (status !== 0) throw new Error(`${what}:\n${stderr}`); };
const page = (body) => `---\ntitle: "Price"\ndescription: "What it costs."\n---\n\n${body}\n`;
/** The build stops, says `words`, and leaves the last output as it was. */
const stops = (what, body, words) => {
  const before = read("public/price/index.html");
  // Beside a good one, so that the template has something to choose from.
  write("content/pages/price.md", page(`${tag}\n\n${body}`));
  const { status, stderr } = build();
  expect(`${what}: exit code`, status, 1);
  expect(`${what}: what it says`, stderr.includes(words) || stderr, true);
  expect(`${what}: the last output`, read("public/price/index.html") === before, true);
};
const tag = inGuide("content/pages/examples.md").match(/^\{\{< estimate .*>\}\}$/m)[0];
const totals = () => [...read("public/price/index.html").matchAll(/estimate-total">([^<]*)/g)].map((found) => found[1]);

try {
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  copyFiles(site);
  const plain = (text) => text.replaceAll(/^ +/gm, "");
  for (const [title, text] of blocks) {
    const path = title.replace(/^in /, "");
    if (path.startsWith("templates/")) expect(`the guide shows ${title} as it is`, title === path ? read(path) === text : plain(read(path)).includes(plain(text)), true);
  }
  // Without the other half, as the guide says.
  write("workspace.blood", read("workspace.blood").replace(/, "templates\/blood-ui\/\w+"/g, ""));
  for (const path of ["templates/blood-ui", "templates/components/switches.html", "templates/components/particles.html"]) rmSync(join(site, path), { recursive: true });
  write("static/style.css", read("static/style.css") + inGuide("static/style.css"));
  const settings = read("site.yaml") + "\n" + inGuide("site.yaml").replace(/.*blood_ui.*\n/, "");
  write("site.yaml", settings);
  execFileSync("blood", ["pkg", "lock"], { cwd: site, stdio: "inherit" });

  // ---- As in the guide ------------------------------------------------------------
  const both = page(`${tag}\n\n{{< estimate people='250' price=6 yearly="true" >}}\n\n\`\`\`markdown\n{{< estimate nothing="1" >}}\n{{< estimate people="many" >}}\n\`\`\`\n\n\`\`\`\`\n\`\`\`\n\`\`\`\`\n\nIn a line: \`{{< estimate nothing="1" >}}\`\n\n{{< estimate\tpeople="1"\n  price="1" >}}`);
  write("content/pages/price.md", both);
  good("the site of the guide");
  expect("the numbers in the HTML", totals(), ["$96 a month", "$15000 a year", "$1 a month"]);
  const copy = read("public/price/index.md");
  expect("the numbers in the Markdown copy", /12 people/.test(copy) && /250 people/.test(copy), true);
  expect("audit", spawnSync(redpen, ["audit"], { cwd: site, encoding: "utf8" }).status, 0);
  expect("a page without one", /islands/.test(read("public/index.html")), false);
  const made = () => Object.fromEntries(readdirSync(join(site, "static/islands")).concat("../../templates/components/estimate.html").map((name) => [name, readFileSync(join(site, "static/islands", name), "base64")]));
  const first = made();
  good("a second build");
  expect("a second build writes the same", JSON.stringify(made()) === JSON.stringify(first), true);

  // ---- What the guide says stops the build -------------------------------------------
  stops("an unknown field", '{{< estimate color="red" >}}', "page `price.md`: component estimate: template `estimate has no such field. It has: people, price, yearly`");
  stops("a value that doesn't fit", '{{< estimate people="many" >}}', "page `price.md`: component estimate: template `estimate has a value that does not fit: people=many, price=8");
  for (const wrong of ['people="12" yearly', 'people="12" /', 'people="12', 'people="1",price="2"', "yearly\tpeople=\"1\"", "people=", 'people:="1"', '"people"="1"', ', people="1"']) stops(`a tag that redpen can't read: ${wrong}`, `{{< estimate ${wrong} >}}`, "content/pages/price.md: redpen can't read a tag of `estimate`");
  stops("a tag without its end", '{{< estimate people="1" >}', "without >}} at its end");
  // The kit doesn't know this entity, and redpen does.
  stops("a tag that was not found", '{{< estimate people="&#57;" >}}', "estimate with these fields, which templates/islands has not drawn");
  for (const [text, words] of [["static_dir: assets", "`static_dir: static`"], ["static_dir:\n  assets", "`static_dir: …`"], ['"base_url": https://example.com', "`base_url: …`"], ["base_url:\n  https://example.com/shop", "`base_url: …`"], ["base_url: https://example.com\nbase_url: https://example.com/shop", "`base_url: …`"]]) {
    write("site.yaml", settings.replace(/^(base_url|static_dir):.*$/gm, "") + text + "\n" + (text.includes("base_url") ? "" : "base_url: https://example.com\n"));
    const { status, stderr } = build();
    expect(text, [status, stderr.includes(words) || stderr], [1, true]);
  }
  write("site.yaml", settings);
  write("content/pages/price.md", both);
  const estimate = read("templates/islands/estimate.blood");
  write("templates/islands/estimate.blood", estimate.replace("s.people * s.price", "s.people * s.prize"));
  const broken = build();
  expect("a mistake in the code", [broken.status, /estimate\.blood:\d+/.test(broken.stderr) || broken.stderr], [1, true]);
  write("templates/islands/estimate.blood", estimate);

  // ---- In a browser, under a path ------------------------------------------------------
  for (const address of ["base_url: https://example.com/shop", 'base_url: "https://example.com/shop/" # live', "url: 'https://example.com/shop'", "base_url: https://example.com/shop\t# live", "nav:\n  - title: Price\n    url: /price/\nurl: https://example.com/shop"]) {
    write("site.yaml", settings.replace(/^base_url:.*$/m, address));
    good(address);
    expect(address, /data-bw-src="\/shop\/islands\/islands\.\w+\.wasm"/.test(read("public/price/index.html")), true);
  }
  write("site.yaml", settings);
  good("the site again");
  const port = await freePort();
  // The finished files, as the preview loads the page again when a hook has run.
  space.start(redpen, ["serve", site, "-o", join(space.work, "out"), "--hooks", "-p", String(port)]);
  for (let i = 0; i < 100 && !await fetch(`http://127.0.0.1:${port}/`).catch(() => null); i++) await sleep(50);
  const { send, run } = await openBrowser(space);
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/price/` });
  const until = async (what, body) => { for (let i = 0; i < 100; i++) { if (await run(body).catch(() => false)) return; await sleep(50); } problems.push(`this never happened: ${what}`); };
  await until("the page is there", 'return document.readyState === "complete" && document.querySelector(".estimate")');
  await until("the component is live", 'return document.querySelectorAll(".estimate").length === document.querySelectorAll("[data-bw-hydrated]").length');
  await run('document.querySelector("[aria-label=\\"One person more\\"]").click(); return 1');
  await until("one person more", 'return document.querySelector(".estimate-total").textContent === "$104 a month"');
  await run('document.querySelector(".estimate input").click(); return 1');
  await until("paid yearly", 'return document.querySelector(".estimate-total").textContent === "$1040 a year"');
  expect("the other one", await run('return document.querySelectorAll(".estimate-total")[1].textContent'), "$15000 a year");

  // ---- Another component, with text -------------------------------------------------------
  const main = read("templates/islands/main.blood");
  write("templates/islands/quiz.blood", `namespace islands

@derive(Eq, Show, Default, web.Wire, std.Json)
pub struct QuizProps { pub question: str = "Ready?" }

@derive(Eq, Show, Default, web.Wire)
pub struct QuizState { pub question: str = "" }

@derive(Eq, Show)
pub enum QuizMsg { Show }

pub fn quiz() -> web.App<QuizState, QuizMsg, QuizProps> { web.App.from("quiz", quiz_start, quiz_draw, quiz_on) }
priv fn quiz_start(move p: QuizProps) -> QuizState { QuizState { question: p.question.clone() } }
priv fn quiz_on(mut _s: QuizState, move _m: QuizMsg, mut _c: web.Cmds<QuizMsg>) {}
priv fn quiz_draw(s: QuizState, mut v: web.View<QuizMsg>) { v.cls_text("p", "quiz", s.question) }
`);
  write("templates/islands/main.blood", main.replace("m.mount(estimate())", "m.mount(estimate())\n    m.mount(quiz())").replace("own team.\")", "own team.\")\n    kit.add(quiz, \"A question.\")"));
  const awkward = [
    [`question="{% endraw %} {{ x }} | c's \\"`, "{% endraw %} {{ x }} | c&#39;s \\"],
    [`question='Is it "a" & b?'`, "Is it &quot;a&quot; &amp; b?"],
    ['question="&quot;1 &lt; 2&quot; &amp;amp; ü"', "&quot;1 &lt; 2&quot; &amp;amp; ü"],
    ["", "Ready?"],
  ];
  write("content/pages/price.md", page([tag, ...awkward.map(([fields]) => `{{< quiz ${fields} >}}`)].join("\n\n")));
  good("text with quotes, backslashes, and braces");
  expect("text with quotes, backslashes, and braces", [...read("public/price/index.html").matchAll(/class="quiz">([^<]*)/g)].map((found) => found[1]), awkward.map(([, html]) => html));
  write("static/islands/game.wasm", "mine");
  expect("one file of code", readdirSync(join(site, "static/islands")).filter((name) => name.startsWith("islands.")).length, 1);

  // ---- What is somebody's own, and what is left over -----------------------------------------
  write("templates/islands/main.blood", main);
  write("content/pages/price.md", both);
  write("templates/components/own.html", "<b>Mine</b>\n");
  write("templates/components/copy.html", read("templates/components/quiz.html"));
  good("without the second component");
  expect("the component that is gone, and one's own", [existsSync(join(site, "templates/components/quiz.html")), read("templates/components/own.html"), existsSync(join(site, "templates/components/copy.html")), read("static/islands/game.wasm")], [false, "<b>Mine</b>\n", true, "mine"]);
  write("templates/components/estimate.html", "<b>Mine</b>\n");
  stops("a name that is taken", tag, "templates/components/estimate.html is a component of your own");
  expect("the component with the same name", read("templates/components/estimate.html"), "<b>Mine</b>\n");
  rmSync(join(site, "templates/components/estimate.html"));
  good("after the last mistake");
} catch (error) {
  problems.push(error.message);
}

if (problems.length) console.error(problems.map((problem) => `- ${problem}`).join("\n"));
else console.log("blood components ok: the files of the guide work, and what is wrong stops the build");
await space.finish(problems.length ? 1 : 0);
