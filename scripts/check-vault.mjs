// Paste a note from Obsidian into the visual editor, in headless Chrome with the real clipboard: private comments stay
// out, links lead to the pages of this site, pictures get their place, and what can't be found is said.
// Usage: node scripts/check-vault.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./browser.mjs";
import { editorCheck } from "./editor-check.mjs";

const { redpen, work, failures, send, run, size, reach, open, until, expect, click, button, settled, end } = await editorCheck("vault", 3);

const site = path.join(work, "site"), file = path.join(site, "content/pages/sheet.md");
const MOD = process.platform === "darwin" ? 4 : 2;
const chord = async (letter, command) => { for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: letter, code: "Key" + letter.toUpperCase(), windowsVirtualKeyCode: letter.toUpperCase().charCodeAt(0), modifiers: MOD, commands: type === "keyDown" ? [command] : [] }); };
const body = () => fs.readFileSync(file, "utf8").replace(/^---\n[^]*?\n---\n/, "").trim();
const saved = async (what, test) => { for (let i = 0; i < 80; i++) { if (test(body())) return; await sleep(50); } throw new Error("this never happened: " + what + "\n" + body()); };
const said = () => run('const all = [...document.querySelectorAll("#toasts .toast")].map((one) => one.textContent); return all.join("\\n")');

/** Put a text on the clipboard as another program would, and paste it over the word "here". */
const paste = async (types, between) => {
  await run("inside.reset()");
  const START = "---\ntitle: Sheet\n---\n\nhere\n\nEnd\n";
  for (let i = 0; i < 100 && (await run("return !inside.idle()") || fs.readFileSync(file, "utf8") !== START); i++) await sleep(20);
  expect("Undo leads back to the start", fs.readFileSync(file, "utf8"), START);
  await until("the page is as at the start", 'return document.querySelector("#page").contentDocument.querySelector("[data-rp-root]")?.textContent.replace(/\\s+/g, "") === "hereEnd"');
  await settled("content/pages/sheet.md");
  await run(`document.querySelector("#toasts").replaceChildren();
    const box = document.createElement("textarea"); box.id = "other"; box.value = "x"; document.body.append(box); box.focus(); box.select();
    box.addEventListener("copy", (event) => { event.preventDefault(); event.stopPropagation(); for (const [type, data] of Object.entries(${JSON.stringify(types)})) event.clipboardData.setData(type, data); });`);
  await chord("c", "copy");
  await run(`document.querySelector("#other").remove();
    const d = document.querySelector("#page").contentDocument, p = d.querySelector("[data-rp-root] p");
    p.closest('[contenteditable="true"]').focus(); d.getSelection().selectAllChildren(p);`);
  await chord("v", "paste");
  await between?.();
  await saved("the text is pasted", (text) => !text.startsWith("here"));
  return body().replace(/\n*End$/, "");
};

try {
  await size(1280, 800);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  fs.writeFileSync(path.join(site, "content/pages/tea.md"), "---\ntitle: Making Tea\n---\n\n## First the kettle\n\n### Then pour\n\n## What's new?\n\n## foo_bar\n\n## Über uns\n\nWords\n");
  for (const one of ["one", "two"]) fs.writeFileSync(path.join(site, `content/pages/${one}.md`), "---\ntitle: Same\n---\n\nWords\n");
  fs.mkdirSync(path.join(site, "static/images"), { recursive: true });
  const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  fs.writeFileSync(path.join(site, "static/images/cup.png"), pixel);
  fs.writeFileSync(file, "---\ntitle: Sheet\n---\n\nhere\n\nEnd\n");
  await reach(["idle: () => !app.dirty", "back: () => undo()", "reset: () => { while (past.length > 1) undo(); }"]);
  await open(site, "content/pages/sheet.md");

  // ---- Comments ------------------------------------------------------------------
  const secret = "Open %%ask Ann first%% words.\n\n%%\nA whole secret\n\nparagraph\n%%\n\nLast `%%shown%%` words.\n\n```\n%% code\n[[Making Tea]] %%\n```";
  expect("comments stay out, and code stays", await paste({ "text/plain": secret }), "Open words.\n\nLast `%%shown%%` words.\n\n```\n%% code\n[[Making Tea]] %%\n```");
  expect("what is said about comments", await said(), "Left out 2 private comments.");
  expect("one without an end", await paste({ "text/plain": "Words\n\n%% the end was not copied" }), "Words\n\n%% the end was not copied");
  expect("what is said about it", await said(), "“%%” is still in the text. If it marks a private comment, take that out.");

  // ---- Links ---------------------------------------------------------------------
  const links = "[[making tea]], [[Notes/Making Tea|how]], [[tea#First the kettle]], [[Nowhere]], and [[Same]].";
  expect("links", await paste({ "text/plain": links }), "[making tea](/making-tea/), [how](/making-tea/), [tea, First the kettle](/making-tea/#first-the-kettle), [[Nowhere]], and [[Same]].".replaceAll("/making-tea/", "/tea/"));
  expect("what is said about links", await said(), "No page here is called “Nowhere”, so that is not a link. More than one page is called “Same”, so that is not a link.");
  // Obsidian copies its own HTML too, where the links lead into its vault.
  expect("the HTML of the app is not used", await paste({ "text/plain": "See [[Making Tea]] %%x%% now", "text/html": '<p>See <a class="internal-link" href="Making Tea">Making Tea</a> now</p>' }), "See [Making Tea](/tea/) now");
  expect("a web page about such links", await paste({ "text/plain": "Write [[Making Tea]] and bold", "text/html": "<p>Write [[Making Tea]] and <b>bold</b></p>" }), "Write [[Making Tea]] and **bold**");

  // The builder names headings in its own way, and only it knows how.
  expect("headings of all kinds", await paste({ "text/plain": "[[tea#What's new?|a]] [[tea#foo_bar|b]] [[tea#Über uns|c]] [[tea#First the kettle#Then pour|d]] [[tea#Gone|e]]" }), "[a](/tea/#whats-new) [b](/tea/#foo_bar) [c](/tea/#ber-uns) [d](/tea/#then-pour) [e](/tea/)");
  expect("what is said about a heading", await said(), "No heading there is called “Gone”.");

  // ---- What the first review found -----------------------------------------------
  const HIDES = "“%%” is still in the text. If it marks a private comment, take that out.", ONE = "Left out 1 private comment.";
  for (const [what, typed, wanted, message] of [
    ["a fence in the middle of a line", "Use ``` to start.\n\nA %%secret%% b", "Use ``` to start.\n\nA b", ONE],
    ["a backtick in two items", "- a ` tick\n- %%secret%%\n- b ` tick", "- a ` tick\n- b ` tick", ONE],
    ["a longer end of a fence", "```\ncode\n````\n\n%%secret%% after", "```\ncode\n````\n\nafter", ONE],
    ["backticks that are not code", "a \\` b %%secret%% c \\` d", "a \\` b c \\` d", ONE],
    ["a fence in code", "```js\nconst f = '```'; // %%shown%%\n```\n\nAfter **it**", null, ""],
    ["a callout in code", "```\n> [!note] hi\n> [[Making Tea]]\n```\n\nAfter **it**", null, ""],
    ["long tildes", "~~~~\n~~~\n%%shown%%\n~~~~\n\nAfter **it**", null, ""],
    ["code by its indent", "Text\n\n    a %%shown%% b\n\nAfter **it**", null, ""],
    ["an item with only a comment", "Text\n- %%secret%%", "Text", ONE],
    ["a comment over several blocks", "Before %%one\n\n- two\n- three\n\nfour%% after", "Before\n\nafter", ONE],
    ["bold in a comment", "Before %%a **b** [[Making Tea]] c%% after", "Before after", ONE],
    ["a comment in bold", "Before **%%secret%% loud** after", "Before **loud** after", ONE],
    ["an open comment in brackets", "Words (%%secret open", "Words (%%secret open", HIDES],
    ["a comment right after a word", "At noon%%ask Ann!%% in the hall. %% private %% End", "At noon in the hall. End", ONE.replace("1 private comment", "2 private comments")],
    ["a mark that can't be the end", "Words%%secret%%s here %%two%%", "Words%%secret%%s here %%two%%", HIDES],
    ["an open comment after a word", "Words%% secret open", "Words%% secret open", HIDES],
    ["a cut in a shell", "echo ${file%%.*} and ${path%%/*}", "echo ${file%%.\\*} and ${path%%/\\*}", HIDES],
    ["Japanese", "詳細は[[Making Tea]]を見て。公開%%秘密%%です![[cup.png]]", "詳細は[Making Tea](/tea/)を見て。公開です![Cup](/images/cup.png)", ONE],
    ["a picture right after a word", "Look![[cup.png]] and", "Look![Cup](/images/cup.png) and", ""],
    ["code in the words of a link", "[[Making Tea|the `brew` **command**]]", "[the `brew` **command**](/tea/)", ""],
    ["a heading in the same text", "See [[#Later part]]\n\n## Later part", "See [Later part](#later-part)\n\n## Later part", ""],
    ["a footnote that is a comment", "Text[^1] end\n\n[^1]: %%secret%%", "Text end", ONE],
    ["a comment with the number of a footnote", "Text %%see[^1]%% end\n\n[^1]: secret source", "Text end", ONE],
    ["a comment between two line breaks", "A  \n%%secret%%  \nB", "A\\\nB", ONE],
    ["a comment that ends in an inner item", "- one %%two\n- three\n  - secret%% four", "- one\n- four", ONE],
    ["an item with two lists and only a comment", "- %%secret%%\n  - a\n  1. public\n  2. more\n- z", "- a\n- public\n- more\n- z", ONE],
    ["the description of a picture", "![Cup %%secret%%](/images/cup.png) **it**", null, HIDES],
    ["the title of a link", '[l](/tea/ "%%secret%%")', null, HIDES],
    ["the title of a callout", '{{< callout type="note" title="T %%secret%% U" >}}\nIn\n{{< /callout >}}', null, HIDES],
    ["an address for links", 'See [x]\n\n[x]: http://e.example "%%secret%%"', null, HIDES],
    ["a comment in a table", "| A | B |\n| --- | --- |\n| one %%secret%% | [[Making Tea\\|two]] |", "| A | B |\n| --- | --- |\n| one | [two](/tea/) |", ONE],
    ["a test in a shell", "if [[ -f notes.txt ]]; then echo yes; fi", "if [[ -f notes.txt ]]; then echo yes; fi", ""],
    ["a list in a list", "df[['a']]", "df[['a']]", ""],
    ["percent signs", "Use 100%% of it and 50%% of that", "Use 100%% of it and 50%% of that", HIDES],
    ["a loop in a batch file", "for %%i in (1) do echo %%i", "for %%i in (1) do echo %%i", HIDES],
  ]) {
    expect(what, await paste({ "text/plain": typed }), wanted ?? typed);
    expect("what is said: " + what, await said(), message);
  }
  const about = "<p>Comments in <b>Mermaid</b>:</p><pre><code>%% this is a comment\nflowchart LR</code></pre>";
  expect("a web page with such marks in code", await paste({ "text/plain": "Comments in Mermaid:\n\n%% this is a comment\nflowchart LR", "text/html": about }), "Comments in **Mermaid**:\n\n```\n%% this is a comment\nflowchart LR\n```");
  expect("nothing is said about it", await said(), "");
  expect("the HTML of a note that shows a mark in code", await paste({ "text/plain": "Use `[[x]]` and [[Making Tea]] %%secret%% now", "text/html": '<p>Use <code>[[x]]</code> and <a class="internal-link" href="Making Tea">Making Tea</a>  now</p>' }), "Use `[[x]]` and [Making Tea](/tea/) now");

  // ---- A title -------------------------------------------------------------------
  await paste({ "text/plain": "Words %%secret%% [[Making Tea]]" });
  await run('document.querySelector("#toasts").replaceChildren(); const d = document.querySelector("#page").contentDocument, t = d.querySelector("[data-rp-field=title]"); t.focus(); d.getSelection().selectAllChildren(t);');
  await chord("v", "paste");
  for (let i = 0; i < 80 && !fs.readFileSync(file, "utf8").includes("title: Words Making Tea\n"); i++) await sleep(50);
  expect("the title", /^title: .*$/m.exec(fs.readFileSync(file, "utf8"))[0], "title: Words Making Tea");
  expect("what is said about the title", await said(), ONE);

  // ---- Pictures ------------------------------------------------------------------
  expect("a picture that is here", await paste({ "text/plain": "Look\n\n![[Cup.png|300]]\n\nthere" }), "Look\n\n![Cup](/images/cup.png)\n\nthere");
  expect("nothing is said about it", await said(), "");
  expect("one that is not here", await paste({ "text/plain": "Look\n\n![[att/My pot.png|A green pot]]\n\nthere" }), "Look\n\n![A green pot](/images/My%20pot.png)\n\nthere");
  expect("what is said about it", await said(), "Still in your notes: “My pot.png”.Add the picture");
  const named = () => /My(%20| )pot\.png/.test(execFileSync(redpen, ["check", site], { encoding: "utf8" }));
  expect("redpen check names it", named(), true);
  // The window for files can't be used here, so the field gets its file from the page.
  await run(`const real = HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click = function () { if (this.type !== "file") return real.call(this); HTMLInputElement.prototype.click = real; const all = new DataTransfer(); all.items.add(new File([Uint8Array.from(atob("${pixel.toString("base64")}"), (c) => c.charCodeAt(0))], "My pot.png", { type: "image/png" })); this.files = all.files; this.dispatchEvent(new Event("change")); };`);
  await click(button("Add the picture"));
  await saved("the picture has its place", (text) => /Look\n\n!\[A green pot\]\(\/images\/my-pot[^)]*\)\n\nthere/i.test(text) && !text.includes("%20"));
  expect("redpen check has nothing to say any more", named(), false);

  expect("a name with brackets", await paste({ "text/plain": "Look\n\n![[a) b.png]]\n\nthere" }), "Look\n\n![A) b](</images/a)%20b.png>)\n\nthere");

  // ---- A paste that fails ----------------------------------------------------------
  await run('const was = window.fetch; window.fetch = (...all) => { if (!String(all[0]?.url ?? all[0]).includes("render")) return was(...all); window.fetch = was; return Promise.reject(new TypeError("offline")); };');
  await paste({ "text/plain": "A %%secret%% b" }, () => until("the failure is said", 'return document.querySelector("#toasts").textContent.includes("Nothing was pasted")').then(said).then((text) => { expect("only the failure is said", /comment/.test(text), false); return click(button("Try again")); }));
  expect("the second try", body(), "A b\n\nEnd");

  // ---- Undo ----------------------------------------------------------------------
  await paste({ "text/plain": "A [[Making Tea]] %%x%%" });
  await run("inside.back()");
  await saved("one Undo takes it back", (text) => text === "here\n\nEnd");
} catch (error) {
  failures.push(String(error.stack ?? error));
  failures.push("the page: " + await run('return document.querySelector("#notice").textContent + document.querySelector("#toasts").textContent + "\\n" + document.querySelector("#page").contentDocument.querySelector("[data-rp-root]")?.innerHTML').catch(() => ""));
}
await end("A note from Obsidian keeps its comments private, its links, and the places of its pictures.");
