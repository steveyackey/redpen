// Putting a site online from the visual editor, in headless Chrome with real clicks, real Git, and a folder as the
// remote: the question in the terminal, a draft, somebody else who was faster, the same text on both sides, and a
// push that is refused. Usage: node scripts/check-publish.mjs path/to/redpen   (CHROME=path/to/chrome for another)
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { freePort, sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, run, size, press, open, stop, until, expect, click, row, button, settled, end } = await editorCheck("publish", 2);
const site = path.join(work, "site"), other = path.join(work, "other"), online = path.join(work, "online.git");
fs.writeFileSync(path.join(work, "gitconfig"), "[user]\n\tname = T\n\temail = t@t.example\n[init]\n\tdefaultBranch = main\n[commit]\n\tgpgsign = false\n");
Object.assign(process.env, { GIT_CONFIG_GLOBAL: path.join(work, "gitconfig"), GIT_CONFIG_NOSYSTEM: "1", XDG_CONFIG_HOME: path.join(work, "settings") });
// The editor's own files, to see that none is left.
const temporary = path.join(work, "tmp");
fs.mkdirSync(temporary);
process.env.TMPDIR = temporary;
const git = (dir, ...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
const post = (title, body, more = "") => `---\ntitle: ${title}\ndate: 2026-01-01\n${more}---\n\n${body}\n`;
const file = (name) => path.join(site, "content/posts", name);
const text = () => run('return document.querySelector("#dialog").open ? document.querySelector("#dialog").innerText : ""');
const says = (words, what = words) => until(what, `return document.querySelector("#dialog").open && document.querySelector("#dialog").innerText.includes(${JSON.stringify(words)})`, 15000);
const toast = (words) => until("the message " + words, `return document.querySelector("#toasts").textContent.includes(${JSON.stringify(words)})`, 15000);
const rows = () => run('return [...document.querySelectorAll("#dialog .rows li")].map((one) => one.innerText.replace(/\\n+/g, " | "))');
const publish = 'document.querySelector("#publish")';
const close = () => click('document.querySelector("#dialog [aria-label=Close]")');

/** Answer the question in a terminal. Returns what stood there. */
async function answer(word) {
  const child = spawn("script", ["-qec", `'${redpen}' edit '${site}' --allow-publish --no-open -p ${await freePort()}`, "/dev/null"], { stdio: ["pipe", "pipe", "ignore"] });
  let out = "";
  child.stdout.on("data", (data) => { out += data; if (out.includes("[y/N]") && word) { child.stdin.write(word + "\n"); word = ""; } });
  for (let i = 0; i < 100 && !out.includes("editing "); i++) await sleep(50);
  child.kill();
  return out;
}

try {
  await size(1280, 800);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  // Where the site is online. It is built only when this says so, and lets others read it only then.
  const hosted = path.join(work, "hosted");
  let readable = false, trouble = 0, hangs = false;
  const host = http.createServer((ask, reply) => {
    if (hangs) return;
    const wanted = path.join(hosted, new URL(ask.url, "http://x").pathname), there = fs.existsSync(wanted) && fs.statSync(wanted).isFile();
    reply.writeHead(trouble-- > 0 ? 503 : there ? 200 : 404, readable && there ? { "Access-Control-Allow-Origin": "*" } : {});
    reply.end(there ? fs.readFileSync(wanted) : "no");
  });
  await new Promise((done) => host.listen(0, "127.0.0.1", done));
  host.unref();
  const address = `http://127.0.0.1:${host.address().port}`;
  fs.writeFileSync(path.join(site, "site.yaml"), fs.readFileSync(path.join(site, "site.yaml"), "utf8").replace("https://example.com", address));
  fs.writeFileSync(file("one.md"), post("One", "First.\n\nSecond."));
  fs.writeFileSync(file("idea.md"), post("Idea", "Not yet.", "draft: true\n"));
  git(work, "init", "--quiet", "--bare", online);
  git(site, "init", "--quiet");
  git(site, "add", "--all");
  git(site, "commit", "--quiet", "--message", "start");
  git(site, "remote", "add", "origin", online);
  git(site, "push", "--quiet", "--set-upstream", "origin", "main");
  git(work, "clone", "--quiet", online, other);

  // ---- Nobody allowed it ------------------------------------------------------------------------------
  await open(site, "content/posts/one.md");
  await settled("content/posts/one.md");
  await sleep(300);
  expect("no button for a page that is published", await run(`return ${publish}.hidden`), true);

  // ---- The branch, which shows without an approval ------------------------------------------------------
  const branch = (name, about) => until("the branch " + name, `const b = document.querySelector("#branch"); return b.checkVisibility() && b.textContent === ${JSON.stringify(name)} && b.title.includes(${JSON.stringify(about ?? "Git branch: " + name)})`);
  await branch("main");
  expect("no message about the branch at the start", await run('return document.querySelector("#toasts").textContent'), "");
  const long = "feature/" + "a-long-name-".repeat(8) + "x";
  git(site, "switch", "--quiet", "--create", long);
  await branch(long);
  await toast("The site is on the Git branch “" + long + "” now.");
  expect("a long name leaves the button in its place", await run('const r = document.querySelector("#new").getBoundingClientRect(), s = document.querySelector("#sidebar").getBoundingClientRect(), b = document.querySelector("#branch").getBoundingClientRect(); return r.right <= s.right && b.right <= r.left && b.bottom <= document.querySelector("#filter").getBoundingClientRect().top'), true);
  git(site, "switch", "--quiet", "--detach");
  await branch("No branch", "on no branch");
  const told = () => run('return [...document.querySelectorAll("#toasts .toast")].filter((one) => one.textContent.includes("on no branch")).length');
  await until("a message about it", 'return document.querySelector("#toasts").textContent.includes("on no branch")');
  git(site, "commit", "--quiet", "--allow-empty", "--message", "on no branch");
  await branch("No branch", git(site, "rev-parse", "HEAD").slice(0, 7));
  expect("messages for another commit on no branch", await told() <= 1, true);
  // The question after a switch gets lost once.
  await run('window.kept = fetch; window.fetch = (url, ...more) => { if (!String(url).includes("/api/branch")) return kept(url, ...more); window.fetch = kept; return Promise.reject(new Error("lost")); }');
  git(site, "switch", "--quiet", "main");
  await branch("main");
  // Every question gets lost for a while.
  await run('window.fetch = (url, ...more) => String(url).includes("/api/branch") ? Promise.reject(new Error("lost")) : kept(url, ...more)');
  git(site, "switch", "--quiet", long);
  await until("the old name is taken back", 'return document.querySelector("#branch").textContent === "Branch unknown"', 12000);
  await run("window.fetch = kept");
  await until("the new name comes by itself", `return document.querySelector("#branch").textContent === ${JSON.stringify(long)}`, 10000);
  git(site, "switch", "--quiet", "main");
  await branch("main");
  fs.renameSync(path.join(site, ".git"), path.join(work, "moved"));
  await until("nothing outside of a repository", 'return !document.querySelector("#branch").checkVisibility()');
  fs.renameSync(path.join(work, "moved"), path.join(site, ".git"));
  await branch("main");
  git(site, "branch", "--quiet", "--delete", "--force", long);
  await stop();
  const asked = await answer("n");
  expect("the question names the place", [site, "main", online].every((one) => asked.includes(one)), true);
  await open(site, "content/posts/one.md");
  await settled("content/posts/one.md");
  await sleep(300);
  expect("a no is a no", await run(`return ${publish}.hidden`), true);
  await stop();
  await answer("y");

  // ---- A draft goes online ----------------------------------------------------------------------------
  await open(site, "content/posts/idea.md");
  await settled("content/posts/idea.md");
  await until("the button is there", `return !${publish}.hidden`);
  fs.writeFileSync(file("two.md"), post("Two", "Another."));
  fs.writeFileSync(path.join(site, "notes.txt"), "mine");
  await click(publish);
  await says("Put online");
  expect("the list", await rows(), ["Idea | content/posts/idea.md | New on the site", "Two | content/posts/two.md | New"]);
  await press("Escape", "Escape", 27);
  await sleep(300);
  expect("nothing happened yet", [fs.readFileSync(file("idea.md"), "utf8").includes("draft: true"), git(online, "log", "--format=%s", "main")], [true, "start"]);
  await click(publish);
  await says("Put online");
  await click(button("Put online", "#dialog"));
  await toast("It is on its way.");
  expect("what is online", [git(online, "log", "--format=%s", "main"), git(online, "show", "--name-only", "--format=", "main")], ["Update “Idea” and 1 more file\nstart", "content/posts/idea.md\ncontent/posts/two.md"]);
  expect("the page is no draft there", git(online, "show", "main:content/posts/idea.md").includes("draft: true"), false);
  await click(publish);
  await says("Everything is online.");
  await close();

  // ---- Somebody else was faster, while there is unsaved text ----------------------------------------------
  const theirs = (name, body) => { git(other, "pull", "--quiet"); fs.writeFileSync(path.join(other, "content/posts", name), body); git(other, "commit", "--quiet", "--all", "--message", "theirs"); git(other, "push", "--quiet"); };
  theirs("two.md", post("Two", "Theirs."));
  await click(row("One"));
  await settled("content/posts/one.md");
  await run('const doc = document.querySelector("#page").contentDocument; const p = doc.querySelector("[data-rp-root] p"); p.firstChild.data = "First, mine."; p.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" })); return 1');
  await click(publish);
  await says("Put online");
  expect("the text on the screen is saved first", fs.readFileSync(file("one.md"), "utf8").includes("First, mine."), true);
  await click(button("Put online", "#dialog"));
  await says("Somebody else put changes online meanwhile.");
  await says("Put online");
  expect("theirs is named, and mine is in the list", [(await text()).includes("Two"), await rows(), fs.readFileSync(file("two.md"), "utf8").includes("Theirs.")], [true, ["One | content/posts/one.md | Changed"], true]);
  await click(button("Put online", "#dialog"));
  await until("both are online", 'return !document.querySelector("#dialog").open', 15000);
  expect("both are there", [git(online, "show", "main:content/posts/one.md").includes("First, mine."), git(online, "show", "main:content/posts/two.md").includes("Theirs.")], [true, true]);

  // ---- The same text on both sides -------------------------------------------------------------------------
  theirs("one.md", post("One", "First, theirs.\n\nSecond."));
  fs.writeFileSync(file("one.md"), post("One", "First, better.\n\nSecond."));
  await sleep(500);
  await click(publish);
  await says("Put online");
  await click(button("Put online", "#dialog"));
  await says("Somebody else changed the same text as you");
  expect("mine is as it was", fs.readFileSync(file("one.md"), "utf8"), post("One", "First, better.\n\nSecond."));
  await close();
  git(site, "pull", "--quiet", "--no-rebase", "--strategy-option", "ours", "--no-edit");

  // ---- A push that is refused --------------------------------------------------------------------------------
  const guard = path.join(online, "hooks/pre-receive");
  fs.writeFileSync(guard, "#!/bin/sh\nsleep 1\necho Only on Mondays.\nexit 1\n", { mode: 0o755 });
  await sleep(500);
  await click(publish);
  await says("Put online");
  await click(button("Put online", "#dialog"));
  await says("You can go on writing.");
  // The server has time for others while Git works.
  const before = Date.now();
  await run('return (await fetch("/_redpen/api/site", { headers: { "X-Redpen-Edit": "1" } })).status');
  expect("nothing waits for Git", Date.now() - before < 500, true);
  await says("Only on Mondays.");
  expect("it is not said to be online", (await text()).includes("Saved, but not online yet."), true);
  fs.rmSync(guard);
  await click(button("Try again", "#dialog"));
  await says("Put online");
  await click(button("Put online", "#dialog"));
  await until("the next try works", 'return !document.querySelector("#dialog").open', 15000);
  expect("it is online", git(online, "rev-parse", "main"), git(site, "rev-parse", "main"));
  expect("a file outside the site was left alone", git(site, "status", "--porcelain"), "?? notes.txt");

  // ---- The list says one thing, and the file another --------------------------------------------------------------
  fs.writeFileSync(file("two.md"), post("Two", "Seen."));
  await sleep(500);
  await click(publish);
  await says("Put online");
  fs.writeFileSync(file("two.md"), post("Two", "Unseen."));
  await click(button("Put online", "#dialog"));
  await says("Something changed since you saw the list");
  expect("the other text is not online", git(online, "show", "main:content/posts/two.md").includes("Unseen."), false);

  // ---- The editor is closed while a hook of the repository works --------------------------------------------------
  const hook = path.join(site, ".git/hooks/pre-commit");
  fs.writeFileSync(hook, "#!/bin/sh\nsleep 6\n", { mode: 0o755 });
  await says("Put online");
  await click(button("Put online", "#dialog"));
  await sleep(500);
  await stop();
  expect("it is still at work", git(online, "show", "main:content/posts/two.md").includes("Unseen."), false);
  for (let i = 0; i < 200 && !git(online, "show", "main:content/posts/two.md").includes("Unseen."); i++) await sleep(50);
  await sleep(200);
  expect("it ended by itself, and left nothing behind", [git(online, "show", "main:content/posts/two.md").includes("Unseen."), fs.readdirSync(path.join(site, ".git")).filter((name) => name.endsWith(".lock")), git(site, "status", "--porcelain"), fs.readdirSync(temporary)], [true, [], "?? notes.txt", []]);
  fs.rmSync(hook);
  await open(site, "content/posts/one.md");
  await settled("content/posts/one.md");
  await until("the button is there again", `return !${publish}.hidden`);

  // ---- A draft that Git ignores --------------------------------------------------------------------------------
  fs.writeFileSync(path.join(site, ".git/info/exclude"), "secret.md\n");
  fs.writeFileSync(file("secret.md"), post("Secret", "Mine.", "draft: true\n"));
  await sleep(500);
  await click(row("Secret"));
  await settled("content/posts/secret.md");
  await click(publish);
  await says("Git was told to ignore these pages");
  expect("it is not said to go", [await run(`return !!${button("Put online", "#dialog")}`), fs.readFileSync(file("secret.md"), "utf8").includes("draft: true")], [false, true]);
  await close();

  // ---- The editor says when readers can see it ----------------------------------------------------------------------
  const deploy = () => { git(other, "fetch", "--quiet"); git(other, "reset", "--quiet", "--hard", "origin/main"); execFileSync(redpen, ["build", other, "-o", hosted], { stdio: "ignore" }); };
  const clear = () => run('document.querySelector("#toasts").replaceChildren()');
  const put = async (name, title, body, more) => {
    await clear();
    fs.writeFileSync(file(name), post(title, body, more));
    await sleep(500);
    await click(row(title));
    await settled("content/posts/" + name);
    await click(publish);
    await says("Put online");
    await click(button("Put online", "#dialog"));
  };
  const said = () => run('return document.querySelector("#toasts").textContent');
  deploy();
  await put("live.md", "Alive", "One.");
  await toast("The site shows it as soon as it is built");
  // The host doesn't say for a page that isn't there that it may be read, but for the home page it does.
  readable = true;
  await put("fresh.md", "Fresh", "A draft before.", "draft: true\n");
  await toast("The editor tells you when “Fresh” is on the site.");
  await clear();
  await sleep(6000);
  expect("nothing is said before the site is built", await said(), "");
  deploy();
  await until("it is said to be live", 'return document.querySelector("#toasts").textContent.includes("“Fresh” is live.")', 12000);
  expect("the link leads to it", await run('return document.querySelector("#toasts a").href'), address + "/blog/fresh/");
  await click('document.querySelector("#toasts button")');
  expect("the message goes", await said(), "");
  await put("fresh.md", "Fresh", "Changed.");
  await toast("The editor tells you when “Fresh” is on the site.");
  await clear();
  await sleep(6000);
  expect("the old text is not taken for the new one", await said(), "");
  deploy();
  await until("the change is said to be live", 'return document.querySelector("#toasts").textContent.includes("“Fresh” is live.")', 12000);
  await put("fresh.md", "Fresh", "Changed.", "tags: [new]\n");
  await toast("The site shows it as soon as it is built");

  await put("fresh.md", "Fresh", "Changed again.");
  await toast("The editor tells you when “Fresh” is on the site.");
  await run("window.realNow = Date.now; Date.now = () => realNow() + 16 * 60 * 1000");
  await until("after a long time it says that the page is not there", 'return document.querySelector("#toasts").textContent.includes("The site still shows “Fresh” with the same text as before.")', 20000);
  await run("Date.now = realNow");

  // ---- What the editor must not say -----------------------------------------------------------------------------------
  const quiet = async (why) => { await clear(); await sleep(6500); expect(why, await said(), ""); };
  const online2 = "The editor tells you when “Fresh” is on the site.";
  // The host has trouble when it is asked the first time.
  trouble = 1;
  await put("fresh.md", "Fresh", "With trouble.");
  await toast("The site shows it as soon as it is built");
  await quiet("a host with trouble doesn't make the old text the new one");
  // An earlier Publish is built, and this one is not.
  await put("fresh.md", "Fresh", "Earlier.");
  await toast(online2);
  const earlier = git(site, "rev-parse", "HEAD");
  await put("fresh.md", "Fresh", "Later.");
  await toast(online2);
  git(other, "fetch", "--quiet"); git(other, "reset", "--quiet", "--hard", earlier); execFileSync(redpen, ["build", other, "-o", hosted], { stdio: "ignore" });
  await quiet("the text of an earlier Publish is not taken for the last one");
  deploy();
  await until("and then the last one is live", 'return document.querySelector("#toasts").textContent.includes("“Fresh” is live.")', 12000);
  // A new page that never arrives, where the host doesn't let the editor read that it isn't there.
  await put("never.md", "Never", "New.");
  await toast("The editor tells you when “Never” is on the site.");
  await run("Date.now = () => realNow() + 16 * 60 * 1000");
  await until("a new page that doesn't arrive is missed", 'return document.querySelector("#toasts").textContent.includes("“Never” is still not on the site.")', 20000);
  await run("Date.now = realNow");
  // A change that is taken back takes the watching with it.
  await put("fresh.md", "Fresh", "Gone soon.");
  await toast(online2);
  await put("fresh.md", "Fresh", "Later.");
  await toast("The site shows it as soon as it is built");
  await run("Date.now = () => realNow() + 16 * 60 * 1000");
  await quiet("nothing is missing after a change was taken back");
  await run("Date.now = realNow");
  // The open page waits for its time, and another one goes online.
  fs.writeFileSync(file("sometime.md"), post("Sometime", "Not yet.", "draft: true\npublish_at: 2099-01-01 09:00 +00:00\n"));
  await put("fresh.md", "Fresh", "First.");
  await toast(online2);
  await clear();
  await sleep(500);
  await click(row("Sometime"));
  await settled("content/posts/sometime.md");
  fs.writeFileSync(file("fresh.md"), post("Fresh", "Second."));
  await sleep(500);
  await click(publish);
  await says("Put online");
  await click(button("Put online", "#dialog"));
  await toast(online2);
  // A site that doesn't answer holds nothing up.
  hangs = true;
  fs.writeFileSync(file("fresh.md"), post("Fresh", "Third."));
  await sleep(500);
  await click(publish);
  await says("Put online");
  await clear();
  const since = Date.now();
  await click(button("Put online", "#dialog"));
  await toast("It is on its way.");
  expect("a site that hangs doesn't hold up Publish", Date.now() - since < 4000, true);
  hangs = false;

  // ---- A site that doesn't build, and another remote -------------------------------------------------------------
  fs.writeFileSync(file("bad.md"), post("Bad", "x", "template: none.html\n"));
  await sleep(500);
  await click(publish);
  await says("none.html", "the reason why it can't go online");
  expect("there is no way to do it", await run(`return !!${button("Put online", "#dialog")}`), false);
  fs.rmSync(file("bad.md"));
  await close();
  git(site, "remote", "set-url", "origin", other);
  await stop();
  await open(site);
  await until("the start page says so", 'return document.querySelector("#welcome").innerText.includes("The editor can’t put the site online")');
  expect("there is no button", await run(`return ${publish}.hidden`), true);
} catch (error) {
  expect(error.message, await run('return { dialog: document.querySelector("#dialog").innerText, toasts: document.querySelector("#toasts").textContent }').catch(() => null), "");
}
await end("A site can be put online from the editor.");
