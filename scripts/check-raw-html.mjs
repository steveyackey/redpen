// HTML in Markdown, in the visual editor in headless Chrome: what the page does not show stays in the file, and the
// scripts of a page can't use the editor to write files.
// Usage: node scripts/check-raw-html.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, send, run, size, press, open, until, expect, end, reach } = await editorCheck("raw-html", 2);
const site = path.join(work, "site");
const inPage = 'const doc = document.querySelector("#page").contentDocument, root = doc.querySelector("[data-rp-root]"), view = doc.querySelector("[data-rp-view]");';
const clickBlock = async (at) => {
  const place = await run(`${inPage} const b = root.children[${at}]; b.scrollIntoView({ block: "center", behavior: "instant" }); const a = document.querySelector("#page").getBoundingClientRect(), r = b.getBoundingClientRect(); return { x: a.x + r.x + 15, y: a.y + r.y + r.height / 2 }`);
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...place, button: "left", clickCount: 1 });
  await press("End", "End", 35);
};
const type = async (words, pause = 30) => { for (const letter of words) { await send("Input.insertText", { text: letter }); await sleep(pause); } };

try {
  await size(1440, 900);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  await reach(["openTag"]);

  // ---- What the page does not show stays in the file: ids of headings, and tags without Markdown inside -----
  const ids = path.join(site, "content/docs/ids.md");
  fs.writeFileSync(ids, "---\ntitle: ids.md\nraw_html: true\n---\n\n## Old name {#kept}\n\nA map <iframe src=\"about:blank\"></iframe><script>let a = 1</script> here\n\n> ### Quoted {#deep}\n>\n> Words\n\n## Text \\{#lit}\n");
  await open(site, "content/docs/ids.md");
  await until("the page shows the new text", `${inPage} return root.children[0]?.textContent === "Old name"`);
  for (const at of [0, 1, 2, 3]) { await clickBlock(at); await type(" more"); }
  const wanted = ["## Old name more {#kept}\n", "A map <iframe src=\"about:blank\"></iframe><script>let a = 1</script> here more\n", "> ### Quoted more {#deep}\n", "## Text {#lit} more"];
  for (let i = 0; i < 120 && !wanted.every((part) => fs.readFileSync(ids, "utf8").includes(part)); i++) await sleep(50);
  expect("ids and tags after typing", wanted.filter((part) => !fs.readFileSync(ids, "utf8").includes(part)), []);
  // Text that looks like an id stays text when it ends the heading.
  await press("Backspace", "Backspace", 8);
  for (let i = 0; i < 4; i++) await press("Backspace", "Backspace", 8);
  for (let i = 0; i < 120 && !fs.readFileSync(ids, "utf8").endsWith("## Text \\{#lit}\n"); i++) await sleep(50);
  expect("text that looks like an id", fs.readFileSync(ids, "utf8").split("\n").at(-2), "## Text \\{#lit}");
  expect("a value with both kinds of quotes", await run(`return inside.openTag("box", { title: 'A "b" & it\\'s &amp; >}}' })`), `{{< box title="A &quot;b&quot; & it's &amp;amp; &gt;}}" >}}`);

  // ---- A script of another page can't write files through a frame, or when the page goes there by itself ----
  const evil = path.join(site, "content/docs/evil.md"), host = path.join(site, "content/docs/host.md");
  fs.writeFileSync(evil, "---\ntitle: Evil\nraw_html: true\n---\n\n<script>fetch('/_redpen/api/new', { method: 'POST', headers: { 'X-Redpen-Edit': '1' }, body: JSON.stringify({ kind: 'page', title: 'Pwned' }) })</script>\n");
  fs.mkdirSync(path.join(site, "templates/components"), { recursive: true });
  fs.writeFileSync(path.join(site, "templates/components/lead.html"), "<p>{{ title | safe }}</p>\n");
  const refresh = (attributes) => `<meta ${attributes} content="0;url=/docs/evil/">`;
  for (const way of ['<iframe src="/docs/evil/"></iframe>', refresh('http-equiv="refresh"'), `<div>\n${refresh('x=a=" y=">" http-equiv="refresh"')}\n</div>`, `{{< lead title='${refresh('http-equiv="refresh"')}' >}}`]) {
    fs.writeFileSync(host, `---\ntitle: Host\nraw_html: true\n---\n\nHello\n\n${way}\n`);
    await open(site, "content/docs/host.md").catch(() => {});
    await sleep(1500);
    expect(`no page came from ${way}`, fs.existsSync(path.join(site, "content/pages/pwned.md")), false);
    expect(`the page is still there with ${way}`, await run(`${inPage} return root.innerText.includes("Hello")`), true);
    // Where browsers don't say that a page is for a frame, as over plain http, only this keeps it here.
    expect(`nothing leads away with ${way}`, await run(`${inPage} return root.querySelectorAll('meta[http-equiv]').length`), 0);
  }
} catch (error) {
  expect(error.message, "", null);
}
await end("HTML in pages stays as it is and can't use the editor.");
