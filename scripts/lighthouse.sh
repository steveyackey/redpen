#!/usr/bin/env bash
# Lighthouse scores of use-redpen.dev (from source), both examples and a new site.
#
#   scripts/lighthouse.sh                every page: accessibility, best practices and SEO must be 100
#   scripts/lighthouse.sh --quick        the main pages only
#
# Also measures performance on the main pages: the median of 3 runs, at least 97, because
# it varies with the machine. Mobile and desktop, light and dark. Needs Node, Chrome and,
# for the first run, network access to fetch Lighthouse. Not part of scripts/check.sh.
#
# REDPEN=path/to/redpen uses that binary; LIGHTHOUSE=path/to/lighthouse skips npx.
# KEEP=dir keeps the reports.
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
quick=0
case "${1:-}" in "") ;; --quick) quick=1 ;; *) sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;; esac

work="$(mktemp -d "${TMPDIR:-/tmp}/redpen-lighthouse.XXXXXX")"
pids=()
trap 'for p in "${pids[@]}"; do kill "$p" 2>/dev/null || true; done; rm -rf "$work"' EXIT

redpen="${REDPEN:-$work/redpen}"
[ -n "${REDPEN:-}" ] || (cd "$repo" && nix develop -c blood build redpen.main -o "$redpen" >/dev/null)

"$redpen" new "$work/new" >/dev/null
cp -R "$work/new" "$work/new-script"
sed -i.bak 's/^page_script: false/page_script: true/' "$work/new-script/site.yaml"
sites=()
for site in "site:$repo/site" "blog:$repo/examples/blog" "docs:$repo/examples/docs" "new:$work/new" "new-script:$work/new-script"; do
  name="${site%%:*}"
  port="$(node -e 'const s = require("node:net").createServer().listen(0, "127.0.0.1", () => { console.log(s.address().port); s.close(); })')"
  "$redpen" serve "${site#*:}" -o "$work/out/$name" -p "$port" >/dev/null &
  pids+=($!)
  sites+=("$name=$port")
done
sleep 2
for pid in "${pids[@]}"; do kill -0 "$pid" 2>/dev/null || { echo "error: a preview server did not start" >&2; exit 1; }; done

node - "$work" "$quick" "${KEEP:-$work/reports}" "${sites[@]}" <<'JS'
const { execFile } = require("node:child_process");
const { mkdirSync, readFileSync, readdirSync } = require("node:fs");
const [work, quick, reports, ...sites] = process.argv.slice(2);
const VERSION = "13.9.1";
const MAIN = ["", "docs/", "docs/reference/cli/", "docs/guides/editor/", "docs/guides/getting-started/", "blog/", "blog/hello-world/", "blog/markdown-kitchen-sink/", "search/"];
mkdirSync(reports, { recursive: true });

const jobs = [];
for (const site of sites) {
  const [name, port] = site.split("=");
  const pages = readdirSync(work + "/out/" + name, { recursive: true }).filter((f) => /(^|\/)index\.html$/.test(f)).map((f) => f.slice(0, -10)).sort();
  for (const page of pages) {
    const main = MAIN.includes(page);
    if (quick === "1" && !main) continue;
    for (const form of ["mobile", "desktop"]) {
      for (const scheme of ["light", "dark"]) jobs.push({ name, port, page, form, scheme, run: 0, only: "accessibility,best-practices,seo" });
      if (main) for (let run = 1; run <= 3; run++) jobs.push({ name, port, page, form, scheme: "light", run, only: "performance" });
    }
  }
}

const scores = new Map();
const failures = [];
const left = new Set();
const measure = (job, again = true) => new Promise((done) => {
  const out = `${reports}/${job.name}_${job.page.replaceAll("/", "_")}.${job.form}.${job.scheme}.${job.run}.json`;
  const args = [`http://127.0.0.1:${job.port}/${job.page}`, "--quiet", "--output=json", "--output-path=" + out, "--only-categories=" + job.only,
    "--chrome-flags=--headless=new --blink-settings=preferredColorScheme=" + (job.scheme === "dark" ? 0 : 1)];
  if (job.form === "desktop") args.push("--preset=desktop");
  const own = process.env.LIGHTHOUSE;
  execFile(own || "npx", own ? args : ["--yes", "lighthouse@" + VERSION, ...args], (error) => {
    const where = `${job.name} /${job.page} ${job.form} ${job.scheme}`;
    // Chrome sometimes ends without a report. That is not a score, so the run gets a second try.
    if (error && again) return measure(job, false).then(done);
    if (error) { failures.push(where + ": " + error.message.split("\n")[0]); return done(); }
    const report = JSON.parse(readFileSync(out, "utf8"));
    for (const [id, category] of Object.entries(report.categories)) {
      const key = where + " " + id;
      if (!scores.has(key)) scores.set(key, []);
      scores.get(key).push(Math.round(category.score * 100));
      if (id !== "performance" && category.score < 1) {
        const why = category.auditRefs.filter((r) => r.weight > 0 && report.audits[r.id].score !== null && report.audits[r.id].score < 1);
        // A page that asks search engines to leave it out is meant to; every other SEO rule still counts.
        const html = readFileSync(`${work}/out/${job.name}/${job.page}index.html`, "utf8");
        if (id === "seo" && why.length === 1 && why[0].id === "is-crawlable" && /<meta name="?robots"? content="?[^">]*noindex/.test(html)) { scores.get(key).pop(); left.add(job.name + " /" + job.page); continue; }
        failures.push(`${key}: ${Math.round(category.score * 100)} (${why.map((r) => r.id + " " + (report.audits[r.id].details?.items ?? []).slice(0, 3).map((i) => i.node?.selector ?? "").join(", ")).join("; ")})`);
      }
    }
    done();
  });
});

(async () => {
  const lane = async (list) => { for (let job; (job = list.shift());) await measure(job); };
  const checks = jobs.filter((j) => j.run === 0);
  await Promise.all(Array.from({ length: 5 }, () => lane(checks)));
  // One at a time: parallel runs would slow each other down.
  await lane(jobs.filter((j) => j.run > 0));
  let lowest = 100;
  for (const [key, list] of scores) {
    if (!key.endsWith("performance")) continue;
    const median = list.sort((a, b) => a - b)[list.length >> 1];
    lowest = Math.min(lowest, median);
    if (median < 97) failures.push(`${key}: ${median}`);
  }
  console.log(`${jobs.length} runs, ${scores.size} scores, lowest median performance ${lowest}`);
  if (left.size) console.log("not for search engines, by their own noindex: " + [...left].join(", "));
  if (failures.length) { console.error(failures.join("\n")); process.exit(1); }
  console.log("Lighthouse ok: 100 for accessibility, best practices and SEO");
})();
JS
