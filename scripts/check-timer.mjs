// Runs the files that the guide on scheduled posts tells people to copy: the timer and the build
// script for Cloudflare, and the look of the GitHub workflow. Also the build script in the guide on deploying.
//
//   node scripts/check-timer.mjs path/to/redpen
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const redpen = resolve(process.argv[2] ?? "redpen");
const guide = readFileSync(new URL("../site/content/docs/guides/scheduling.md", import.meta.url), "utf8");
// The build script stands in a list there, indented by three spaces.
const deploying = readFileSync(new URL("../site/content/docs/guides/deploying.md", import.meta.url), "utf8").replace(/^ {3}/gm, "");
const problems = [];
const expect = (what, got, want) => {
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    problems.push(`${what}\n    is:     ${JSON.stringify(got)}\n    should: ${JSON.stringify(want)}`);
  }
};
const file = (title, text = guide) => {
  const found = text.match(new RegExp("```\\w+ title=\"" + title.replaceAll(".", "\\.") + "\"\\n([\\s\\S]*?)\\n```\\n"));
  if (!found) throw new Error(`the guide has no file ${title}`);
  return found[1] + "\n";
};

const dir = mkdtempSync(join(tmpdir(), "redpen-timer."));
try {
  // The timer, with the import as a plain value, since Node wants an attribute that Wrangler doesn't need.
  const START = Date.parse("2027-03-01T14:00:00Z");
  const source = file("worker/timer.js").replace(/^import .*$/m, "const waiting = globalThis.waiting;");
  let copies = 0;
  const load = async (waiting) => {
    globalThis.waiting = waiting;
    const path = join(dir, `timer${copies++}.mjs`);
    writeFileSync(path, source);
    return (await import(pathToFileURL(path))).default;
  };
  let calls = [];
  let status = 200;
  globalThis.fetch = async (url, options) => {
    calls.push([url, options.method]);
    return new Response("", { status });
  };
  // The minutes after START at which a timer that runs every 5 minutes calls the hook.
  const run = async (timer, from, to) => {
    const called = [];
    for (let minute = from; minute < to; minute += 5) {
      calls = [];
      await timer.scheduled({ scheduledTime: START + minute * 60000 }, { DEPLOY_HOOK_URL: "https://hook.example/x" });
      if (calls.length > 0) called.push(minute);
      if (calls.length > 1) problems.push(`${calls.length} calls at once at ${minute}`);
    }
    return called;
  };
  const post = (publish_at) => ({ publish_at, title: "T", url: "/t/", file: "t.md" });

  expect("N4: nothing waits, no build", await run(await load([]), -1440, 1440), []);
  const one = await load([post("2027-03-01T09:00:00-05:00")]);
  expect("N4: no build before the time, N of the day before", await run(one, -1440, 0), []);
  expect("F1, F2: four looks from its time on, then hourly", await run(one, 0, 300), [0, 5, 10, 15, 60, 120, 180, 240]);
  // A time between two runs, and a timer whose runs don't fall on full five minutes.
  const between = await load([post("2027-03-01T09:03:00-05:00")]);
  expect("a time between two looks", await run(between, -10, 90), [5, 10, 15, 20, 65]);
  expect("a timer that runs at :02, :07, …", await run(one, -8, 90), [2, 7, 12, 17, 62]);
  const two = await load([post("2027-03-01T09:00:00-05:00"), post("2027-03-01T09:30:00-05:00")]);
  expect("a second post while the first one's build fails", await run(two, 0, 100), [0, 5, 10, 15, 30, 35, 40, 45, 60, 90]);
  calls = [];
  await one.scheduled({ scheduledTime: START }, { DEPLOY_HOOK_URL: "https://hook.example/x" });
  expect("the call", calls, [["https://hook.example/x", "POST"]]);
  status = 500;
  const failed = await one.scheduled({ scheduledTime: START }, { DEPLOY_HOOK_URL: "x" }).then(() => "", (e) => e.message);
  expect("a hook that fails shows up as a failed run", failed, "The deploy hook answered 500");

  // The build script, on a site with one post that waits and one whose time has come.
  const site = join(dir, "site");
  const home = join(dir, "home");
  const bin = join(dir, "bin");
  mkdirSync(join(home, ".local/bin"), { recursive: true });
  mkdirSync(bin);
  symlinkSync(redpen, join(home, ".local/bin/redpen"));
  // Instead of the download: writes down which version was asked for.
  writeFileSync(join(bin, "curl"), `#!/bin/sh\necho 'printf %s "$REDPEN_VERSION" > "$HOME/version"'\n`, { mode: 0o755 });
  const env = { ...process.env, HOME: home, PATH: `${bin}:${process.env.PATH}` };
  const sh = (command, args, more = {}) =>
    execFileSync(command, args, { cwd: site, env: { ...env, ...more }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  execFileSync(redpen, ["new", site], { encoding: "utf8" });
  const write = (name, text) => writeFileSync(join(site, "content/posts", name), text);
  write("later.md", "---\ntitle: Quince waits\ndraft: true\npublish_at: 2199-01-05 09:00 -05:00\n---\nQuince.\n");
  write("now.md", "---\ntitle: Medlar is out\ndraft: true\npublish_at: 2026-12-31 00:00 +00:00\n---\nMedlar.\n");
  mkdirSync(join(site, "worker"));
  writeFileSync(join(site, "build.sh"), file("build.sh"));
  const version = execFileSync(redpen, ["--version"], { encoding: "utf8" }).match(/\d+\.\d+\.\d+/)[0];
  const yaml = readFileSync(join(site, "site.yaml"), "utf8").replace(/^redpen:.*\n/m, "");
  for (const [line, want] of [["", ""], [`redpen: ${version}\n`, `${version}`], [`redpen: "${version}" # note\n`, `${version}`], [`redpen: '${version}'\n`, `${version}`]]) {
    writeFileSync(join(site, "site.yaml"), line + yaml);
    sh("sh", ["build.sh"]);
    expect(`the version for ${JSON.stringify(line)}`, readFileSync(join(home, "version"), "utf8"), want);
  }
  const list = JSON.parse(readFileSync(join(site, "worker/scheduled.json"), "utf8"));
  expect("the list for the timer", list.waiting.map((p) => p.title), ["Quince waits"]);
  expect("N4: the real list starts no build today", await run(await load(list.waiting), 0, 60), []);
  let pages = "";
  for (const entry of readdirSync(join(site, "public"), { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) pages += entry.name + readFileSync(join(entry.parentPath, entry.name), "latin1");
  }
  expect("N1, N5: no trace of the waiting post", /quince|2199|later\.md/i.test(pages), false);
  expect("A2: the due post is out", /Medlar is out/.test(pages), true);
  // A bad time stops the build when it is pushed.
  write("bad.md", "---\ntitle: Bad\ndraft: true\npublish_at: 2027-01-05\n---\nBad.\n");
  let stopped = false;
  try { sh("sh", ["build.sh"]); } catch { stopped = true; }
  expect("N2: an inexact time stops the build script", stopped, true);
  rmSync(join(site, "content/posts/bad.md"));

  // The build script in the guide on deploying: the same version, a built site, and a stop at a broken link.
  rmSync(join(site, "public"), { recursive: true });
  rmSync(join(home, "version"));
  writeFileSync(join(site, "build.sh"), file("build.sh", deploying));
  sh("sh", ["build.sh"]);
  expect("deploying: the version", readFileSync(join(home, "version"), "utf8"), version);
  expect("deploying: the site is built", readdirSync(join(site, "public")).includes("index.html"), true);
  write("broken.md", "---\ntitle: Broken\ndescription: A link to nothing.\n---\n[Gone](/gone/)\n");
  stopped = false;
  try { sh("sh", ["build.sh"]); } catch { stopped = true; }
  expect("deploying: a broken link stops the build script", stopped, true);
  rmSync(join(site, "content/posts/broken.md"));

  // The look of the GitHub workflow: the same step in both jobs.
  const steps = [...file(".github/workflows/site.yml").matchAll(/- id: list\n\s+run: \|\n((?: {10}.*\n)+)/g)].map((m) => m[1]);
  expect("both jobs of the workflow have the same look", [steps.length, steps[0] === steps[1]], [2, true]);
  const look = () => {
    const output = join(dir, "output");
    writeFileSync(output, "");
    sh("bash", ["-e", "-c", steps[0]], { PATH: `${home}/.local/bin:${env.PATH}`, RUNNER_TEMP: dir, GITHUB_OUTPUT: output });
    return readFileSync(output, "utf8");
  };
  expect("the last time that has passed", Date.parse(look().trim().slice("latest=".length)), Date.parse("2026-12-31T00:00:00Z"));
  rmSync(join(site, "content/posts/now.md"));
  expect("no time has passed", look(), "latest=\n");
} finally {
  rmSync(dir, { recursive: true, force: true });
}

if (problems.length > 0) {
  console.error(`The files in the guides on deploying and scheduled posts have ${problems.length} problem(s):\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log("The files in the guides on deploying and scheduled posts work.");
