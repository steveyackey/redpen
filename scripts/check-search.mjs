#!/usr/bin/env node
// Checks that the browser (client/search.js) and `redpen search` rank alike:
// for every page title and a list of common queries, on one built site.
//
// Usage: node scripts/check-search.mjs SITE_DIR BUILT_DIR redpen [args...]
// SEARCH_LANGUAGE=de checks the pages of another language than the main one.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const [site, out, command, ...args] = process.argv.slice(2);
const language = process.env.SEARCH_LANGUAGE, top = language ? "/" + language : "";
const code = readFileSync(new URL("../client/search.js", import.meta.url), "utf8");
const { prepare, search, headingFor } = new Function(code + "\nreturn { prepare, search, headingFor };")();
const pages = JSON.parse(readFileSync(out + top + "/search-index.json", "utf8")).map(prepare);

const titles = pages.map((page) => page.item.title);
const queries = [
  "install", "editor", "Visual Editor", "images", "optimize", "deploy", "shortcode", "callouts", "drafts", "tag",
  "table of contents", "custom domain", "site config", "raw-html", "e", "instal", "deploy nosuchword", "nosuchword", "search-index.json",
  "instlal", "shrotcodes", "templete", "deplyo guide", "confguration", "zzzzzz qqqqqqqq",
  ...titles, ...titles.map((title) => title.toUpperCase()),
  // Each title with two letters swapped, or one lost.
  ...titles.map((title) => title.replace(/(\w{2})(\w)(\w)/, "$1$3$2")), ...titles.map((title) => title.replace(/(\w{3})\w/, "$1")),
];
const show = (hits) => hits.map((hit) => hit.score + " " + hit.url).join("\n");
let failures = 0;

for (const query of queries) {
  const cli = JSON.parse(execFileSync(command, [...args, "search", "--json", "--limit", "1000", ...(language ? ["--language", language] : []), query, site], { encoding: "utf8" })).results;
  const { hits, terms, phrase } = search(pages, query);
  const browser = hits.map(({ item, score }) => {
    const id = item.heading_ids[headingFor(item, terms, phrase)];
    return { score, url: top + item.url + (id ? "#" + id : "") };
  });
  const expected = show(cli.map((hit) => ({ score: hit.score, url: hit.url + (hit.anchor ? "#" + hit.anchor : "") })));
  if (show(browser) !== expected) {
    failures++;
    console.error(`"${query}" ranks differently\n--- browser\n${show(browser)}\n--- redpen search\n${expected}`);
  }
}
for (const title of titles) {
  for (const query of [title, title.toUpperCase(), title.toLowerCase()]) {
    const first = search(pages, query).hits[0]?.item.title;
    if (first?.toLowerCase() !== title.toLowerCase()) {
      failures++;
      console.error(`"${query}" puts "${first}" first`);
    }
  }
}
if (failures) process.exit(1);
console.log(`Search order matches for ${queries.length} queries.`);
