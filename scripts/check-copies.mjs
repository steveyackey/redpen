#!/usr/bin/env node
// Checks that every link to the site itself in every Markdown copy, in the llms files, and in the
// docs bundles of built sites leads to a file that is there.
//
// Usage: node scripts/check-copies.mjs BUILT_DIR...
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

let bad = 0;
for (const out of process.argv.slice(2)) {
  const files = readdirSync(out, { recursive: true }).filter((f) => f.endsWith(".md") || /llms[\w-]*\.txt$/.test(f)).map((f) => f.replaceAll("\\", "/"));
  let links = 0;
  for (const file of files) {
    let fence = "";
    const lines = readFileSync(path.join(out, file), "utf8").split("\n").filter((line) => {
      // Only a line of nothing but the mark ends the code; "```js" inside it is part of it.
      if (fence) {
        if (/^[\s>]*(`{3,}|~{3,})\s*$/.exec(line)?.[1].startsWith(fence)) fence = "";
        return false;
      }
      fence = /^[\s>]*(?:(?:[-*+]|\d+[.)])\s+)*(`{3,}(?!.*`)|~{3,})/.exec(line)?.[1] ?? "";
      return !fence;
    });
    // Inline code ends in its own paragraph, so a stray ` cannot hide the pages after it.
    const text = lines.join("\n").split(/\n[\s>]*\n/).map((part) => part.replace(/(?<!`)(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g, "")).join("\n\n");
    const found = [...text.matchAll(/\]\(\s*<([^>\n]*)>|\]\(\s*([^\s)]+)/g), ...text.matchAll(/^ {0,3}\[[^\]^][^\]]*\]:\s*<?([^\s>]+)>?\s*(?:"[^"]*")?$/gm)].map((m) => m[1] ?? m[2]);
    for (const link of found) {
      if (/^(#|\/\/|[a-z][a-z0-9+.-]*:)/i.test(link)) continue;
      links += 1;
      const page = decodeURIComponent(link.replace(/[?#].*$/, "").replace(/\\(.)/g, "$1"));
      let at = page.startsWith("/") ? path.join(out, page) : path.join(out, path.dirname(file), page);
      if (existsSync(at) && statSync(at).isDirectory()) at = path.join(at, "index.html");
      if (page.startsWith("/") && existsSync(at)) continue;
      bad += 1;
      console.error(`${out}: ${file}: ${link} ${page.startsWith("/") ? "leads nowhere" : "is relative, so it leads elsewhere from the llms files"}`);
    }
  }
  console.log(`${path.basename(out)}: ${links} links in ${files.length} copies`);
  if (!files.length) { bad += 1; console.error(out + ": no copies found"); }
}
process.exit(bad ? 1 : 0);
