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
const paste = async (types) => {
  for (let i = 0; i < 100 && await run("return !inside.idle()"); i++) await sleep(20);
  await sleep(60);
  fs.writeFileSync(file, "---\ntitle: Sheet\n---\n\nhere\n\nEnd\n");
  await sleep(60);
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
  await saved("the text is pasted", (text) => !text.startsWith("here"));
  return body().replace(/\n*End$/, "");
};

try {
  await size(1280, 800);
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  fs.writeFileSync(path.join(site, "content/pages/tea.md"), "---\ntitle: Making Tea\n---\n\n## First the kettle\n\nWords\n");
  for (const one of ["one", "two"]) fs.writeFileSync(path.join(site, `content/pages/${one}.md`), "---\ntitle: Same\n---\n\nWords\n");
  fs.mkdirSync(path.join(site, "static/images"), { recursive: true });
  const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  fs.writeFileSync(path.join(site, "static/images/cup.png"), pixel);
  fs.writeFileSync(file, "---\ntitle: Sheet\n---\n\nhere\n\nEnd\n");
  await reach(["idle: () => !app.dirty", "back: () => undo()"]);
  await open(site, "content/pages/sheet.md");

  // ---- Comments ------------------------------------------------------------------
  const secret = "Open %%ask Ann first%% words.\n\n%%\nA whole secret\n\nparagraph\n%%\n\nLast `%%shown%%` words.\n\n```\n%% code\n[[Making Tea]] %%\n```";
  expect("comments stay out, and code stays", await paste({ "text/plain": secret }), "Open words.\n\nLast `%%shown%%` words.\n\n```\n%% code\n[[Making Tea]] %%\n```");
  expect("what is said about comments", await said(), "Left out 2 private comments.");
  expect("one without an end", await paste({ "text/plain": "Words\n\n%% the end was not copied" }), "Words\n\n%% the end was not copied");
  expect("what is said about it", await said(), "A comment begins with %% and does not end, so it is still in the text.");

  // ---- Links ---------------------------------------------------------------------
  const links = "[[making tea]], [[Notes/Making Tea|how]], [[tea#First the kettle]], [[Nowhere]], and [[Same]].";
  expect("links", await paste({ "text/plain": links }), "[making tea](/making-tea/), [how](/making-tea/), [tea, First the kettle](/making-tea/#first-the-kettle), Nowhere, and Same.".replaceAll("/making-tea/", "/tea/"));
  expect("what is said about links", await said(), "No page here is called “Nowhere”, so there is no link. More than one page is called “Same”, so there is no link.");
  // Obsidian copies its own HTML too, where the links lead into its vault.
  expect("the HTML of the app is not used", await paste({ "text/plain": "See [[Making Tea]] %%x%% now", "text/html": '<p>See <a class="internal-link" href="Making Tea">Making Tea</a> now</p>' }), "See [Making Tea](/tea/) now");
  expect("a web page about such links", await paste({ "text/plain": "Write [[Making Tea]] and bold", "text/html": "<p>Write [[Making Tea]] and <b>bold</b></p>" }), "Write [[Making Tea]] and **bold**");

  // ---- Callouts ------------------------------------------------------------------
  expect("a callout", await paste({ "text/plain": "> [!faq]- Why tea?\n> Because **it**\n>\n> is warm\n\nAfter" }), '{{< callout type="info" title="Why tea?" >}}\nBecause **it**\n\nis warm\n{{< /callout >}}\n\nAfter');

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

  // ---- Undo ----------------------------------------------------------------------
  await paste({ "text/plain": "A [[Making Tea]] %%x%%" });
  await run("inside.back()");
  await saved("one Undo takes it back", (text) => text === "here\n\nEnd");
} catch (error) {
  failures.push(String(error.stack ?? error));
  failures.push("the page: " + await run('return document.querySelector("#notice").textContent + document.querySelector("#toasts").textContent + "\\n" + document.querySelector("#page").contentDocument.querySelector("[data-rp-root]")?.innerHTML').catch(() => ""));
}
await end("A note from Obsidian keeps its comments private, its links, its callouts, and the places of its pictures.");
