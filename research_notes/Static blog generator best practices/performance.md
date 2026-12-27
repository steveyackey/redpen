# Performance Best Practices for Static Blogs and Static Site Generators (as of late 2026)

Scope note: this note separates **build-time performance** (how fast a generator turns content into files) from **runtime / web performance** (how fast the generated HTML renders for a user). Benchmark numbers are hardware-, version-, template- and content-dependent; treat every single figure below as an order-of-magnitude anchor, not a portable constant. Source quality is flagged where it matters: vendor self-benchmarks, README claims and SEO/AI-content-farm posts are marked as such.

---

## What does "fastest" mean for an SSG? (Build-time vs runtime, and the metrics that define each)

### Takeaway
"Fastest SSG" is two different claims that are measured with different tools and rarely correlated: **(a) build-time performance** — cold/warm/incremental build duration, throughput per page, memory, dev-server rebuild latency, scaling with page count; and **(b) runtime/web performance of the output** — Core Web Vitals (`LCP ≤ 2.5 s`, `INP ≤ 200 ms`, `CLS ≤ 0.1`, at p75), TTFB, page weight, request count, JS bytes, compression and caching. A generator can win (a) and still emit a 2.5 MB, 650 KB-of-JS page; a generator can emit perfect HTML and take 5 s to build 10k pages.

### Cited Findings

**Runtime / web performance definitions**

- Core Web Vitals thresholds: LCP **2.5 s**, INP **200 ms**, CLS **0.1**, each measured at the **75th percentile** of page loads, segmented by mobile and desktop; a page passes only if all three pass at p75 — [web.dev: Web Vitals](https://web.dev/articles/vitals).
- The Core Web Vitals set is stable (LCP, CLS, INP); FID was retired when INP became a stable CWV in 2024; stable metrics are changed no more than once per year — [web.dev: Web Vitals](https://web.dev/articles/vitals).
- Field measurement (CrUX, PageSpeed Insights, Search Console, `web-vitals` JS library) is the ground truth; lab tools (Lighthouse, DevTools) *cannot measure INP* and use TBT as a lab proxy — [web.dev: Web Vitals](https://web.dev/articles/vitals).
- TTFB and FCP are supporting metrics, not Core Web Vitals; good TTFB threshold is **800 ms**, good FCP is **under 1.8 s** — [web.dev: Web Vitals](https://web.dev/articles/vitals); [Web Almanac 2024: Performance](https://almanac.httparchive.org/en/2024/performance).
- INP is the "slowest or near-slowest interaction" over a page visit, so interactivity depends on whether JS runs on the main thread at all — [Web Almanac 2024: Performance](https://almanac.httparchive.org/en/2024/performance).
- Real-world baseline (2024 CrUX): only **43% of mobile** and **54% of desktop** sites had good CWV with INP; **74% mobile / 97% desktop** had good INP; **59% mobile** had good LCP; **42% of mobile pages** had good TTFB — [Web Almanac 2024: Performance](https://almanac.httparchive.org/en/2024/performance).

**Output weight / request baselines (what a "normal" page costs, i.e. what a blog should beat)**

- Median home page, July 2025: **2.86 MB desktop / 2.56 MB mobile**; median inner page **1.87 MB** (home 2.71 MB, inner 1.87 MB blended) — [Web Almanac 2025: Page Weight](https://almanac.httparchive.org/en/2025/page-weight).
- Median mobile home page by type: **HTML 22 KB, CSS 77 KB, fonts 122 KB, JavaScript 632 KB, images 911 KB**; desktop: HTML 22 KB, CSS 82 KB, fonts 139 KB, JS 697 KB, images 1,058 KB — [Web Almanac 2025: Page Weight](https://almanac.httparchive.org/en/2025/page-weight). (The chapter elsewhere cites median home weight as 2,862 KB desktop / 2,559 KB mobile; the two framings differ slightly — use the per-type numbers as the anchor.)
- Median JS on a page: **646 KB mobile / 708 KB desktop** (compressed); 90th percentile ~2 MB; median unused JS ~251 KB mobile / 280 KB desktop — [Web Almanac 2025: Page Weight](https://almanac.httparchive.org/en/2025/page-weight).
- Median page makes **72 requests mobile / 77 desktop** in 2025 (up ~9% YoY); median home page CSS is ~8 files; median home page loads 22 JS files — [Web Almanac 2025: Page Weight](https://almanac.httparchive.org/en/2025/page-weight).
- Heavier pages pass CWV less often: **70%** of desktop home pages under 1 MB passed the CWV assessment vs **38%** of pages ≥5 MB (mobile 57% vs 30%) — [Web Almanac 2025: Page Weight](https://almanac.httparchive.org/en/2025/page-weight).
- Request count matters independent of bytes: "a page with 50 small images (totaling 1 MB) can actually feel slower than a page with one large 2 MB image because of the transmission overhead" — [Web Almanac 2025: Page Weight](https://almanac.httparchive.org/en/2025/page-weight).

**Build-time performance: what is measured**

- Typical SSG benchmark metric is **cold full build wall-clock** (output deleted first) at several page tiers, via `hyperfine` medians — [seite: Static Site Generator Benchmark](https://seite.sh/blog/static-site-generator-benchmark).
- 2026 benchmark tiers used: **100 / 1,000 / 5,000 / 10,000 pages**; small sites are dominated by fixed startup (Zola 22 ms and seite 23 ms at 100 pages; Astro's ~0.8 s startup dominates its small-site numbers) — [seite: Static Site Generator Benchmark](https://seite.sh/blog/static-site-generator-benchmark).
- "For most blogs and docs sites, a thousand pages or fewer, every Rust and Go generator here finishes in about 150 ms or less, and the difference won't change your workflow" — [seite: Static Site Generator Benchmark](https://seite.sh/blog/static-site-generator-benchmark).
- Hugo's own rule of thumb: "around 1 millisecond for each piece of content" — [gohugoio/hugoDocs issue #1681](https://github.com/gohugoio/hugoDocs/issues/1681).
- Incremental/warm builds are a separate axis: Eleventy exposes `--incremental` for "partial incremental builds" in `--watch`/`--serve` and reports per-step timings with `DEBUG=Eleventy:Benchmark*` — [Eleventy: Analyzing Build Performance](https://www.11ty.dev/docs/debug-performance/); [Eleventy: Command Line Usage](https://11ty.dev/docs/usage).
- Dev-loop latency is usually what developers feel most (edit → see change), even though CI cares about cold full builds; both should be reported separately — [Eleventy: Analyzing Build Performance](https://www.11ty.dev/docs/debug-performance/).

### Inferences
- A credible claim of "fastest SSG" must state which axis it means and at what site size. At ≤1,000 pages, all compiled generators are within ~2× and startup time dominates; at 10,000 pages, per-page pipeline and I/O dominate; runtime web performance is mostly a *template/theme* property, not a generator property (the generator only decides defaults like "zero JS" and what it inlines).
- A benchmark suite for a blog-focused SSG should report at minimum: cold build (tiered), warm/incremental single-file rebuild, peak RSS, output bytes per page, JS bytes per page, request count per page (rendered in a headless browser), and Lighthouse lab LCP/CLS/TBT against a local server.

### Gaps
- No single independent, continuously maintained cross-SSG benchmark with reproducible CI was found; the best 2026 numbers are vendor-published (seite) or years-old hobby benchmarks (grego/ssg-bench).
- No source quantified "posts/sec" normalized by template complexity; benchmarks use synthetic minimal templates, so throughput figures do not transfer to real themes.

---

## Published benchmark results (Hugo, Zola, Eleventy, Astro, others), credible methodology and pitfalls

### Takeaway
The most detailed public 2026 cross-SSG benchmark is **seite's own** (Nov 2026, Apple M4 Pro, hyperfine medians, minimal templates): at 10,000 pages, **seite 712 ms, Zola 833 ms, Hugo 1.49 s, Jekyll 2.93 s, Eleventy 4.21 s, Astro 5.32 s**; at 1,000 pages all Rust/Go entries are **83–148 ms**. Its most valuable finding is methodological: the **pipeline around rendering (file writes, read-back, serial I/O)**, not Markdown parsing, was 2/3 of CPU time — and it is also a vendor self-benchmark with explicit caveats.

### Cited Findings

**seite benchmark, 2026-11-05 (seite 0.21.2, vendor-published)**

- Setup: Apple M4 Pro (14 cores), 48 GB RAM, macOS 27.2; hyperfine 2.0.0, 1 warmup, 5 runs, medians; output directory deleted in `--prepare` (not timed); Hugo 0.169.0+extended, Zola 0.23.6, Eleventy 3.1.8 (Node 20.18.2), Jekyll 4.4.1 (Ruby 3.4.1), Astro 5.18.2 — [seite: Static Site Generator Benchmark](https://seite.sh/blog/static-site-generator-benchmark).
- Corpus: generated posts with YAML/TOML frontmatter, 1–3 tags from 20, 3–5 Lorem Ipsum paragraphs, one fenced Rust code block; minimal template (`<h1>` + content; index = `<h1>` + link list) — [seite: Static Site Generator Benchmark](https://seite.sh/blog/static-site-generator-benchmark).
- Results (median cold build): 100 pages — Zola 22 ms, seite 23 ms, Hugo 42 ms, Eleventy 198 ms, Jekyll 219 ms, Astro 833 ms. 1,000 pages — seite 83 ms, Zola 94 ms, Hugo 148 ms, Eleventy 462 ms, Jekyll 484 ms, Astro 1.29 s. 5,000 pages — seite 344 ms, Zola 412 ms, Hugo 640 ms, Jekyll 1.56 s, Eleventy 1.77 s, Astro 3.10 s. 10,000 pages — seite 712 ms, Zola 833 ms, Hugo 1.49 s, Jekyll 2.93 s, Eleventy 4.21 s, Astro 5.32 s — [seite: Static Site Generator Benchmark](https://seite.sh/blog/static-site-generator-benchmark).
- Normalized (computed from the table above): ~**0.07–0.08 ms/page** for seite/Zola and ~**0.15 ms/page** for Hugo at 10k pages; ~**0.42 ms/page** Eleventy, ~**0.53 ms/page** Astro; at 1,000 pages seite/Zola/Hugo are 0.08–0.15 ms/page.
- Run separation: at 10k pages seite's slowest run (719 ms) beat Zola's fastest (828 ms); at 1,000 pages the 14% lead "varies between runs… inside the noise" — authors say **treat anything under ~10% as noise** — [seite: Static Site Generator Benchmark](https://seite.sh/blog/static-site-generator-benchmark).
- Authors' caveats: one non-isolated machine, CPU frequency not pinned; macOS only; **not equal work** (seite syntax-highlights code, checks internal links, writes `.md` copies, generates `llms.txt`, search index, feeds, tag pages; Zola setup had taxonomies off and highlighting off); synthetic content isn't real sites; numbers are not comparable to their older runs on other hardware — [seite: Static Site Generator Benchmark](https://seite.sh/blog/static-site-generator-benchmark).
- Earlier-version profile (seite 0.21.1 at 10k pages): `open` 39%, `read` 10%, `close` 10%, `write` 8%, `malloc` 9% of CPU; ~50,000 files opened for 10,000 pages (~2.5× Zola's file operations); syntax highlighting 7.5% — [seite: Static Site Generator Benchmark](https://seite.sh/blog/static-site-generator-benchmark).
- Stage times at 10k pages, 0.21.1 → 0.21.2: render 489 → 29 ms, `.md` copies 485 → 89 ms, post-process+write 507 → 239 ms, parse/markdown/highlight 158 → 161 ms, indexes/tags 97 → 70 ms — [seite: Static Site Generator Benchmark](https://seite.sh/blog/static-site-generator-benchmark).
- macOS file creation ≈ **60 µs per file**; 20,000 files took **1.2 s on 1 thread and 0.8 s on 14 threads**; in seite's builds 8–14 writer threads were *slower* than 4 — [seite: Static Site Generator Benchmark](https://seite.sh/blog/static-site-generator-benchmark).
- Peak memory at 10k pages: seite 301 MiB, Zola 248 MiB, **Hugo 692 MiB** — [seite: Static Site Generator Benchmark](https://seite.sh/blog/static-site-generator-benchmark).
- With seite's full default theme (33 KB post pages with CSS/SEO/JSON-LD/search script; 425 MB output at 10k pages), 10k-page build went 2.33 s → **963 ms** after the I/O fixes — [seite: Static Site Generator Benchmark](https://seite.sh/blog/static-site-generator-benchmark).

**Hugo (vendor documentation and self-description)**

- Hugo markets itself as "The world's fastest framework for building websites" — [gohugo.io](https://gohugo.io/) — and its docs state "takes around 1 millisecond for each piece of content" — [gohugoio/hugoDocs issue #1681](https://github.com/gohugoio/hugoDocs/issues/1681).
- Hugo builds multiple pages in parallel, so the sum of per-template cumulative durations exceeds wall-clock build time — [Hugo: Performance](https://gohugo.io/troubleshooting/performance/).
- Hugo tooling for build analysis: `hugo build --templateMetrics --templateMetricsHints` (reports cache potential, percent cached) and `debug.Timer` — [Hugo: Performance](https://gohugo.io/troubleshooting/performance/).
- Microsoft Defender Antivirus can increase Hugo build times "by 400% or more" unless `hugo.exe` is excluded from scanning — [Hugo: Performance](https://gohugo.io/troubleshooting/performance/).

**grego/ssg-bench (older, hobby, multi-hardware)**

- Authors open with: "Benchmarking static site generators can hardly be made accurate. They come with different feature sets and scopes. Their performance may depend a lot on disk busyness and other external factors." — [grego/ssg-bench README](https://github.com/grego/ssg-bench/blob/master/README.md).
- Uses each program's **internal reported timing** parsed from output, same theme and content across Blades/Zola/Hugo; 100 iterations; results across four hardware profiles (e.g. Ryzen 9 5900X, NVMe: blades median 0.915 ms, zola 20 ms, hugo 24 ms; i5-2400S + HDD: blades 2.265, zola 54, hugo 48) — [grego/ssg-bench README](https://github.com/grego/ssg-bench/blob/master/README.md). (The README does not state the unit normalization clearly; treat as relative only.)
- Explicit fairness admission: Blades had image galleries enabled (generating nearly twice as many regular pages) because "it makes its architecture inherently more complex" otherwise — [grego/ssg-bench README](https://github.com/grego/ssg-bench/blob/master/README.md).

**Zola**

- Zola's own issue tracker contains historical speed discussions (benchmarks under `site/benches`, Rayon usage in issue #420) — [getzola/zola issue #325](https://github.com/getzola/zola/issues/325); [getzola/zola issue #420](https://github.com/getzola/zola/issues/420). No official, versioned Zola benchmark table was found.
- A 2026 benchmark (seite) had zero Zola segfaults with Zola 0.23.6 (earlier 0.20.0 segfaulted near 8,000 pages) — [seite: Static Site Generator Benchmark](https://seite.sh/blog/static-site-generator-benchmark).

**Eleventy**

- Eleventy's own docs frame build performance as profiling: memoize costly shortcodes/filters, use `--incremental`, use the Fetch utility to cache network calls, and it **warns by default when a filter/shortcode/data-file step takes >8% of total build time** — [Eleventy: Analyzing Build Performance](https://www.11ty.dev/docs/debug-performance/).
- Example Eleventy aggregate benchmark output from its docs (illustrative, not a controlled benchmark): Template Write 2088 ms (27.6%), Template Render 1215 ms (16.1%), Passthrough Copy 924 ms (12.2%), Template Compile 366 ms (0.2 ms/call × 1,526 calls), Template Read 682 ms — [Eleventy: Analyzing Build Performance](https://www.11ty.dev/docs/debug-performance/).
- Eleventy 3.x exposes `--incremental` partial incremental rebuilds (and `--ignore-initial`) — [Eleventy: Command Line Usage](https://11ty.dev/docs/usage).

**Astro**

- Astro is "zero JavaScript, by default" with island architecture: only components explicitly marked with a client directive ship JS — [Astro: Why Astro](https://docs.astro.build/en/concepts/why-astro); [Astro: Islands architecture](https://docs.astro.build/en/concepts/islands/).
- Astro's per-invocation startup (~0.8 s) dominates build time on small sites in the seite benchmark (833 ms at 100 pages) — [seite: Static Site Generator Benchmark](https://seite.sh/blog/static-site-generator-benchmark).

**Other claims found (low trust / unverified — do not cite as fact)**

- Flint README claims "10k-page cold builds in 2.7 s (0.48× Hugo, fastest of 14 SSGs in the same-window matrix); 64 ms dependency-graph incrementals (500-page site, single-file change)" — self-reported in a project README, no independent replication found — [yuebo119/Flint README.en.md](https://github.com/yuebo119/Flint/blob/main/README.en.md).
- A 2026 blog post claims Zola averages 0.97 s at 1,000 articles, Verse 1.63 s, Hugo 1.62 s — single-author, method not inspected; conflicts in magnitude with seite's 94 ms/148 ms at 1,000 pages (likely real themes vs minimal templates) — [melihucar.com: Verse Is Not the Fastest Static Site Generator](https://melihucar.com/articles/verse-is-not-the-fastest).
- A site claiming incremental rebuild times across Astro/Eleventy/Hugo (e.g. "3 min 05 s / 2 min 38 s / 41 s" for no-cache builds) — appears to be an AI-generated content site, no methodology visible — [redpen-production.com](https://ssg-production.com/production-ready-deployment-cicd-workflows/incremental-builds-and-build-caching-for-ssgs/incremental-rebuild-times-across-astro-eleventy-and-hugo). Not used for any claim above.
- Many "Core Web Vitals 2026" posts are SEO aggregators that just restate the web.dev thresholds — cite [web.dev/articles/vitals](https://web.dev/articles/vitals) instead.

### Inferences
- **Pitfalls of SSG benchmarks, distilled:** (1) timing output deletion (seite's earlier harness lost 1.0–1.5 s at 10k pages just deleting files — authors moved deletion to hyperfine `--prepare`); (2) unequal work (highlighting, link checks, feeds, minification, image processing, taxonomies); (3) synthetic content with minimal templates flatters everyone and hides Markdown/template costs; (4) startup-dominated small tiers (Node/JS generators look ~4–20× slower at 100 pages purely from boot); (5) thermal/noisy desktops without pinning — <10% differences are noise; (6) internal timers vs wall clock (internal timers omit process start, file-system cache effects); (7) comparing across machines/versions; (8) single run or arithmetic mean without spread. (Derived from [seite](https://seite.sh/blog/static-site-generator-benchmark) and [grego/ssg-bench](https://github.com/grego/ssg-bench/blob/master/README.md).)
- Zola vs Hugo ordering is not stable across sources: seite 2026 found Zola faster than Hugo at every size on M4 Pro (833 ms vs 1.49 s at 10k), while grego's older multi-machine runs put Hugo and Zola within noise of each other (and Hugo faster on two of four machines). Report both, don't claim a universal winner.
- A fair benchmark for a *blog* SSG should use at least one realistic theme, not only a minimal template — seite's own default-theme run (963 ms at 10k pages vs 712 ms minimal) shows theme overhead is ~35%.

### Gaps
- No independent replication of the seite numbers on Linux or Windows exists (authors say the writer-thread optimization is macOS-only and other platforms are unbenchmarked).
- No published benchmark measures *realistic* blogs (images, responsive image variants, syntax highlighting, tags, feeds, search index) across all major SSGs in 2026.
- Hugo's internal benchmark suite and Zola's `site/benches` were not run here; no citable per-release numbers were found in this research.

---

## Optimizations that make generated blog HTML fastest (runtime)

### Takeaway
A static blog is already TTFB-fast; the remaining wins are **discoverability and priority of the LCP resource**, **zero or near-zero JavaScript**, **no render-blocking CSS/fonts**, **explicit dimensions + font metrics for CLS = 0**, **hashed immutable assets with precompressed (Brotli/Zstd) files**, and **responsive modern-format images**. A text-first blog post with system fonts and one small CSS file can be **~2–4 requests and <50 KB** versus the web median of ~72 requests and ~2.2 MB.

### Cited Findings

**Core Web Vitals — what Chrome team says moves the needle most**

- LCP: the LCP resource must be **discoverable from the initial HTML** (`<img src/srcset>` or `<link rel=preload>`) and **prioritized** (`fetchpriority="high"`); do not use `data-src`, do not lazy-load the LCP image, prefer server-rendered HTML over client-side injection, and preload only when the image is referenced from external CSS/JS — [web.dev: The most effective ways to improve Core Web Vitals](https://web.dev/articles/top-cwv).
- 73% of mobile pages have an image as the LCP element; 35% of mobile pages have an LCP element **not statically discoverable**; 16% lazy-load their LCP image; only 15% use `fetchpriority=high` in 2024 (up from 0.03% in 2022) — [Web Almanac 2024: Performance](https://almanac.httparchive.org/en/2024/performance).
- LCP sub-parts for "good" p75 LCP (CrUX, Jul 2024): TTFB ~600 ms, **resource load delay ~350 ms**, load duration ~160 ms, render delay ~230 ms. For "poor" p75 LCP: TTFB ~2,270 ms, **load delay ~1,290 ms**, load duration ~350 ms, render delay ~360 ms. Load duration (i.e. image bytes) is the **smallest** contributor — [Web Almanac 2024: Performance](https://almanac.httparchive.org/en/2024/performance); corroborated by [web.dev: top-cwv](https://web.dev/articles/top-cwv) ("majority of origins with poor LCP spend less than 10% of their p75 LCP time downloading the LCP image").
- LCP image formats in 2024: JPG 61%, PNG 26%, WebP 7%, AVIF 0.3% of LCP elements — [Web Almanac 2024: Performance](https://almanac.httparchive.org/en/2024/performance).
- INP: avoid unnecessary JavaScript, break up long tasks (>50 ms) by yielding (e.g. `scheduler.yield()`), code-split, keep the DOM small — [web.dev: top-cwv](https://web.dev/articles/top-cwv).
- Instant navigations: make pages **bfcache-eligible** (no `Cache-Control: no-store`, no `unload` listeners) and use **speculative loading / prerendering** so the next page is already rendered, yielding near-zero LCP — [web.dev: top-cwv](https://web.dev/articles/top-cwv).
- Zero-JS by default is the cleanest INP/TBT strategy: Astro ships **no JS unless an island opts in** — [Astro: Why Astro](https://docs.astro.build/en/concepts/why-astro); [Astro: Islands](https://docs.astro.build/en/concepts/islands/). A 2024 data point: Next.js saw a 10-percentage-point drop in sites with good CWV when INP replaced FID (vs 2–5 pts for other stacks), attributed to client-side rendering — [Web Almanac 2024: Performance](https://almanac.httparchive.org/en/2024/performance).
- Pages where >70% of the content is client-side-generated show a marked drop in good LCP (mobile ~60% → ~40%) — [Web Almanac 2024: Performance](https://almanac.httparchive.org/en/2024/performance).

**CSS: inline / critical CSS, render-blocking**

- Inlining font declarations and other critical styling in `<head>` lets the browser discover them without waiting for an external stylesheet; inlining *large* resources (fonts, big CSS) is explicitly not recommended because it delays delivery of the main document — [web.dev: Best practices for fonts](https://web.dev/articles/font-best-practices).
- Critical-CSS inlining "requires additional processes and build tools to ensure … only the critical CSS is inlined … and any additional CSS is delivered in a non-render-blocking fashion" — [web.dev: Best practices for fonts](https://web.dev/articles/font-best-practices).
- Render delay (230 ms good, 360 ms poor at p75) is caused partly by render-blocking stylesheets or synchronous scripts in `<head>` — [Web Almanac 2024: Performance](https://almanac.httparchive.org/en/2024/performance).

**Fonts**

- The fastest font is one that is never requested: use `system-ui` for body text where design allows (zero bytes, zero FOIT/FOUT) — [web.dev: Best practices for fonts](https://web.dev/articles/font-best-practices).
- If using web fonts: **WOFF2 only** (Brotli-compressed; ~30% smaller than WOFF), **subset** (tools: `subfont`, `glyphhanger`; `unicode-range` per subset; check licenses), and avoid loading multiple weights — [web.dev: Best practices for fonts](https://web.dev/articles/font-best-practices).
- `font-display` trade-off: **`optional`** is the most performant (text render delayed ≤100 ms, no swap layout shift, font simply not used if late); **`swap`** shows text immediately (0 ms block, infinite swap) but can shift layout unless delivery is early; `block` delays invisible text 2–3 s. Default without `font-display`: Chromium/Firefox block text up to 3 s, Safari indefinitely — [web.dev: Best practices for fonts](https://web.dev/articles/font-best-practices).
- **Preconnect** to third-party font origins (with `crossorigin` for the font host); **be cautious with `preload`** for fonts because it bypasses `unicode-range` negotiation and competes with other resources — preload only the single most important font when using external stylesheets — [web.dev: Best practices for fonts](https://web.dev/articles/font-best-practices).
- Self-hosted fonts only outperform third parties when served via a **CDN with HTTP/2 or HTTP/3** — [web.dev: Best practices for fonts](https://web.dev/articles/font-best-practices).
- To avoid CLS from font swap, match fallback metrics with `size-adjust` (and metric-override descriptors) — [web.dev: Best practices for fonts](https://web.dev/articles/font-best-practices).

**Caching, compression, transport**

- Content-hashed assets can be served with long `max-age` plus `immutable`, which tells caches the response never changes so revalidation is skipped; apply cache busting together with long max-age — [MDN: Cache-Control](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control).
- Lighthouse's "efficient cache lifetimes" audit expects static resources to have a cache lifetime of **at least 30 days** — [Web Almanac 2025: Page Weight](https://almanac.httparchive.org/en/2025/page-weight).
- Median site could save **~303 KB (desktop) / ~270 KB (mobile)** per home page load by fixing short cache TTLs — [Web Almanac 2025: Page Weight](https://almanac.httparchive.org/en/2025/page-weight).
- Text compression (gzip/Brotli/Zstd) applies to HTML, CSS, JS, JSON, SVG; only **71% (desktop) / 72% (mobile)** of home pages pass Lighthouse's text-compression audit — [Web Almanac 2025: Page Weight](https://almanac.httparchive.org/en/2025/page-weight); codec names per [MDN compression glossaries](https://almanac.httparchive.org/en/2025/page-weight) (MDN links).
- Minification: 61–62% of pages pass Lighthouse minify-CSS and 62–63% minify-JS; minification has no client-side overhead and can be done once at build time — [Web Almanac 2025: Page Weight](https://almanac.httparchive.org/en/2025/page-weight).
- Third-party (secondary, not primary) claims on codecs: Brotli at max quality (11) is viable for **static precompression** because it is done once at build time; blogs report Brotli-11 and Zstd-19 delivering near-identical size, both beating gzip (e.g. figures in the 1.4–3.5% range between levels) — [javedab.com: Precompressing a Static Site](https://javedab.com/en/pub/coding/web/precompressing-a-static-site); Cloudflare states Zstandard compresses "up to 42% faster than Brotli while achieving nearly equivalent data compression" (favouring zstd for dynamic responses) — [Cloudflare: New standards for a faster and more private Internet](https://blog.cloudflare.com/new-standards). Treat the exact percentages as vendor/blog measurements.
- CDNs do not reduce file size by default; they reduce latency by serving from closer edges and many add automatic compression, image resizing/re-encoding and protocol upgrades — [Web Almanac 2025: Page Weight](https://almanac.httparchive.org/en/2025/page-weight). HTTP/3 is the successor to HTTP/2 and is supported by all major browsers (experimental since Sept 2020) and some CDNs — [web.dev: Content delivery networks](https://web.dev/articles/content-delivery-networks).
- Facades (load YouTube/embeds only on interaction) leave bytes unrequested at load; 41% (mobile) to 77% (desktop) of home pages had facade opportunities in 2025 — [Web Almanac 2025: Page Weight](https://almanac.httparchive.org/en/2025/page-weight).

**Images**

- Use `src`/`srcset` in HTML (discoverable), `fetchpriority="high"` for the LCP image, `loading="lazy"` only for below-the-fold images, and reserve layout space with `width`/`height` (CLS) — [web.dev: top-cwv](https://web.dev/articles/top-cwv); [Web Almanac 2024: Performance](https://almanac.httparchive.org/en/2024/performance).
- WebP and AVIF have better compression than JPG/PNG; per-file distributions in 2025 show AVIF files 1–37 KB at the 10th–90th percentile vs JPG 3–278 KB (not a controlled comparison, but directionally large) — [Web Almanac 2025: Page Weight](https://almanac.httparchive.org/en/2025/page-weight).
- 48% of mobile LCP images in 2024 were ≤100 KB; 8% were >1 MB; median wasted bytes on LCP images was 0 KB at the median — image byte optimization is largely solved on median sites, discovery is not — [Web Almanac 2024: Performance](https://almanac.httparchive.org/en/2024/performance).

### Inferences
- For a blog, the highest-ROI generated-HTML features are: (1) emit **zero** `<script>` tags by default; (2) inline a small critical CSS block in `<head>` (or ship one render-blocking stylesheet and nothing else); (3) `font-family: system-ui` by default, with opt-in WOFF2 subset + `font-display: optional` + `<link rel=preload>` only if a brand font is required; (4) every `<img>` gets `width`, `height`, `decoding="async"`, `loading="lazy"` except the first above-fold image which gets `fetchpriority="high"` and no lazy; (5) emit `srcset`/`sizes` with AVIF/WebP/JPEG fallbacks at build time; (6) content-hash CSS/JS filenames and document `Cache-Control: public, max-age=31536000, immutable` for them and short/no-cache for HTML; (7) emit precompressed `.br`/`.zst` siblings at build time; (8) per-page `<link rel="preload">` for the LCP image only where it is not an inline `<img>`.
- The clearest, cheapest benchmark-assertable HTML invariants: **0 external JS requests**, **1–2 CSS requests max**, **0 web-font requests or 1 preloaded WOFF2**, **≤4 total requests for a text post**, **LCP image has `fetchpriority=high` and no `loading=lazy`**, **every `<img>` has dimensions**, **all JS is `defer`/`module` or absent**.

### Gaps
- No authoritative source found that quantifies the benefit of **HTML streaming** for a static site (static files are already delivered in one response; streaming mainly helps server-rendered/dynamic pages).
- No controlled measurement found for HTML minification savings on typical blog pages (the 61–62% adoption figure only says whether sites do it).
- Exact Brotli-vs-gzip byte savings for typical blog HTML is not established by a primary source in this research; third-party blogs report 15–30% but with no reproducible methodology.

---

## Generator implementation techniques that maximize build speed

### Takeaway
Evidence from the 2026 seite profile says build time is dominated by **file-system I/O (open/read/write/close), serial applies, and redundant passes**, not by Markdown or templates. The biggest wins come from **rendering each page in memory once and writing each file exactly once**, **parallel rendering with a small bounded writer pool**, and **caching/reusing repeated template work**. Parallelism helps rendering but *hurts* on kernel-bound file creation past a few threads.

### Cited Findings

**I/O is the bottleneck, not parsing**

- seite 0.21.1 at 10k pages: `open` 39%, `read` 10%, `close` 10%, `write` 8% of CPU, `malloc` 9%; Markdown, Tera rendering and related-post scoring were "small by comparison"; syntax highlighting took 7.5% — [seite](https://seite.sh/blog/static-site-generator-benchmark).
- Each page was read, written, read back, rewritten and a `.md` copy written: ~50,000 file opens for 10,000 pages (~2.5× Zola) — [seite](https://seite.sh/blog/static-site-generator-benchmark).
- Fix 1 — **write each page once**: keep rendered pages in memory until post-processing, then write once. Render stage 489 ms → 29 ms; post-process+write 507 ms → 239 ms — [seite](https://seite.sh/blog/static-site-generator-benchmark).
- Fix 2 — **write generated files in parallel/background** (`.md` copies while home/listings/feeds render; tags rendered in parallel): 485 ms → 89 ms remaining wait; tags 97 → 70 ms — [seite](https://seite.sh/blog/static-site-generator-benchmark).
- Fix 3 — **bounded writer pool** (4 threads on macOS; 8–14 were slower): file creation on macOS costs ~60 µs and 20,000 creates took 1.2 s on 1 thread vs 0.8 s on 14 threads — kernel contention sets the ceiling — [seite](https://seite.sh/blog/static-site-generator-benchmark).
- Net effect: 10k-page build 1.84 s → 712 ms (2.6×); 100-page 34 → 23 ms (1.5×); peak memory rose up to +14% (1,000 pages: 51 → 58 MiB) — [seite](https://seite.sh/blog/static-site-generator-benchmark).
- Author's conclusion: "The profile pointed at work around the build, not the build itself: writing a file, reading it back and writing it again… profile it before you optimize the parser." — [seite](https://seite.sh/blog/static-site-generator-benchmark).

**Parallelism**

- Hugo renders multiple pages concurrently (docs note this makes summed template durations exceed wall-clock time) — [Hugo: Performance](https://gohugo.io/troubleshooting/performance/).
- Zola uses Rayon for parallelism (issue tracker discussion "Review usage of Rayon & improve performance", and `site/benches`) — [getzola/zola issue #420](https://github.com/getzola/zola/issues/420).
- seite renders pages in parallel across all cores; the serial part was the file writes — parallelizing writes helped only ~⅓ due to kernel contention — [seite](https://seite.sh/blog/static-site-generator-benchmark).

**Caching repeated template work**

- Hugo: `partials.IncludeCached` caches repeated partial output; `--templateMetrics --templateMetricsHints` reports "cache potential" (percentage of executions producing identical output) so you know which partials are worth caching. Caveat: cache-potential detection cannot see side effects (logging, `IsHome`-style conditionals) — [Hugo: Performance](https://gohugo.io/troubleshooting/performance/).
- Eleventy: memoize expensive shortcodes and filters (the docs say the most expensive are typically those doing JS/CSS/HTML minification); cache external network requests with the Fetch utility — [Eleventy: Analyzing Build Performance](https://www.11ty.dev/docs/debug-performance/).
- Hugo issue "Reuse minified inline JavaScript, CSS and SVG across pages" discusses avoiding re-minifying repeated fragments across pages — [gohugoio/hugo issue #15793](https://github.com/gohugoio/hugo/issues/15793) (not assessed in detail here).

**Incremental and warm builds**

- Eleventy: `--incremental` rebuilds only affected templates using its dependency graph; also `--watch --incremental`, `--serve --incremental`, `--ignore-initial` — [Eleventy: Command Line Usage](https://11ty.dev/docs/usage); [Eleventy: Analyzing Build Performance](https://www.11ty.dev/docs/debug-performance/).
- Flint (unverified self-claim): "64 ms dependency-graph incrementals (500-page site, single-file change, in-process)" — [Flint README](https://github.com/yuebo119/Flint/blob/main/README.en.md).

**Avoiding silly overheads**

- Virus scanning can add **400%+** to Hugo builds; exclude the binary — [Hugo: Performance](https://gohugo.io/troubleshooting/performance/).
- Eleventy's built-in profiling flags are how you find hot filters/shortcodes/data files; Eleventy warns when any step exceeds **8% of total build time** (so "no step over 8%" is an actionable budget) — [Eleventy: Analyzing Build Performance](https://www.11ty.dev/docs/debug-performance/).

**Zero-copy / arena allocation / regex / precompiled templates / buffered I/O**

- No 2026 source directly measured arena/zero-copy allocation, regex backtracking or template precompilation for SSGs. The closest data point is `malloc` at **9%** of CPU in seite's pre-fix profile — [seite](https://seite.sh/blog/static-site-generator-benchmark) — and Eleventy's Template Compile at 0.2 ms/call vs Render 1.3 ms and Write 6.7 ms [Eleventy docs](https://www.11ty.dev/docs/debug-performance/) (compile is cheap relative to I/O).

### Inferences
- A fast blog generator's hot path should be: read all sources in parallel (or batch-read), parse Markdown into an in-memory model, render templates against pre-parsed/precompiled templates, hold output in memory, apply post-processing (minify, link/image rewriting, code highlighting) to the in-memory string, then write each output file exactly once on a bounded pool of ~= cores/2–4 threads. Flush/close files once; reuse buffers (arena or string interner) for the hot loop; never re-read your own output.
- **Separate the writer pool from the render pool** and cap it low (seite found 4 optimal on macOS, 8–14 worse). On Linux, the same kernel-contention dynamics likely apply but are unmeasured.
- **Do not parallelize generated-artifact writes with the same threads as page writes** unless they can be overlapped without contention (seite overlaps `.md` copies and feed/index generation with page rendering).
- **Avoid doing more work than the user asked for** by default: syntax highlighting, link checking, reading back output, writing duplicate formats (`.md` copies) should be opt-in or moved off the critical path.
- **Keep the writer loop allocation-light**: seite's remaining 712 ms at 10k pages is ~71 µs/page; parse+markdown+highlight is ~16 µs/page, so anything that does per-page regex over the full output (minification, link rewriting) is a likely next bottleneck — profile before assuming.
- Parallel rendering scales until the kernel file-creation path saturates; reducing file count (inline small critical CSS, fewer emitted files) is therefore both a runtime and build-time win.

### Gaps
- No measured evidence in 2026 sources for: SIMD/arena allocation, zero-copy Markdown parsing, regex backtracking costs, or precompiled template bytecode in SSGs — these are plausible but unquantified.
- No public Linux/Windows numbers for writer-thread tuning.
- No measurement of how much build time image processing (resizing/AVIF encoding) takes in a realistic blog generator; it is likely large but no citable figure was found.
- No source quantifies the build-time cost of incremental dependency tracking or cache invalidation; only self-reported claims exist.

---

## Realistic quantitative targets a fast SSG benchmark suite should assert or report

### Takeaway
Anchor targets to the measured frontier (seite/Zola/Hugo on a modern desktop, minimal templates) and to the web's median, then state hardware and methodology. **Build:** 1,000 minimal posts ≤ ~250 ms cold, 10,000 ≤ ~1.5 s, i.e. **≤ ~0.15 ms/page** for a Rust/Go-class engine (the frontier is ~0.07–0.08 ms/page); **memory:** 10k pages ≤ ~700 MiB, target <300 MiB. **Output:** 0 JS bytes/requests by default, HTML ≤ ~25 KB compressed, ≤4 requests for a text post, ≤1 CSS file, ≤1 font, Lighthouse mobile LCP ≤ 2.5 s (target ≤ 1.5 s), CLS ≈ 0, TBT ≈ 0.

### Cited Findings (anchors, all hardware-dependent)

- Measured frontier (M4 Pro, minimal templates, hyperfine median): seite **83 ms @ 1k / 712 ms @ 10k**; Zola **94 ms / 833 ms**; Hugo **148 ms / 1.49 s**; Eleventy **462 ms / 4.21 s**; Jekyll **484 ms / 2.93 s**; Astro **1.29 s / 5.32 s** — [seite](https://seite.sh/blog/static-site-generator-benchmark).
- Per-page at 10k: seite **0.071 ms**, Zola **0.083 ms**, Hugo **0.149 ms**, Jekyll 0.29 ms, Eleventy 0.42 ms, Astro 0.53 ms (computed from seite's table).
- With a real default theme, 10k pages took **963 ms** (33 KB post pages, 425 MB output) — i.e. a realistic theme adds ~35% — [seite](https://seite.sh/blog/static-site-generator-benchmark).
- Hugo's own rule of thumb: ~**1 ms per piece of content** — [gohugoio/hugoDocs issue #1681](https://github.com/gohugoio/hugoDocs/issues/1681).
- Startup floor: 100-page build takes **22–42 ms** for Zola/seite/Hugo; **~200 ms** for Eleventy/Jekyll; **~0.8 s** for Astro — [seite](https://seite.sh/blog/static-site-generator-benchmark).
- Memory at 10k pages: **248 MiB Zola, 301 MiB seite, 692 MiB Hugo** — [seite](https://seite.sh/blog/static-site-generator-benchmark).
- Noise: differences under **10%** should be treated as noise on a non-isolated machine — [seite](https://seite.sh/blog/static-site-generator-benchmark).
- Web targets: CWV good = LCP ≤2.5 s, INP ≤200 ms, CLS ≤0.1 at p75 — [web.dev: Web Vitals](https://web.dev/articles/vitals); good TTFB 800 ms, FCP 1.8 s — [Web Almanac 2024](https://almanac.httparchive.org/en/2024/performance); Lighthouse cache lifetime ≥30 days — [Web Almanac 2025](https://almanac.httparchive.org/en/2025/page-weight).
- Web median (to beat): home page 2.56–2.86 MB, ~72–77 requests, 632–697 KB JS, 122–139 KB fonts, 22 KB HTML — [Web Almanac 2025: Page Weight](https://almanac.httparchive.org/en/2025/page-weight).
- Eleventy's 8%-of-build-time per-step warning threshold is a sensible "no single stage dominates" budget — [Eleventy: Analyzing Build Performance](https://www.11ty.dev/docs/debug-performance/).

### Inferences — proposed benchmark-suite targets (my synthesis; thresholds are recommendations, not published standards)

**Build-time assertions (reference machine must be recorded: CPU model, core count, RAM, OS, filesystem, power mode; single process; `hyperfine` ≥5 runs, ≥1 warmup, medians + spread; delete output in `--prepare`)**

| Test | Minimal-template target | Stretch / frontier |
|---|---|---|
| Empty/100-post cold build (startup floor) | ≤ 50 ms (native), ≤ 300 ms (Node-based) | ≤ 25 ms native |
| 1,000 posts cold | ≤ 250 ms (~≤0.25 ms/page) | ≤ 100 ms (seite 83, Zola 94) |
| 10,000 posts cold | ≤ 1.5 s (~≤0.15 ms/page) | ≤ 800 ms (seite 712) |
| Scaling | near-linear: (10k time − startup) / 10 × ~= 1k time | linear within 10% |
| Realistic theme, 10k posts | ≤ 2 s, ≤ 35% over minimal | — |
| Incremental single-file edit, 1,000-post site | ≤ 50 ms (in-process rebuild) | ≤ 20 ms |
| Peak RSS, 10k pages | ≤ 700 MiB | ≤ 300 MiB |
| Per-page cost beyond first 100 | ≤ 0.2 ms/page | ≤ 0.1 ms/page |

**Output-assertion targets (per generated post page; measured on the built output + Lighthouse mobile against local HTTP/2 server)**

| Property | Target | Why |
|---|---|---|
| External JavaScript | 0 requests, 0 bytes by default | Astro/zero-JS; median page ships 646 KB JS |
| Total requests (text post, no image) | ≤ 3 (HTML + CSS + optional font) | median page 72 |
| CSS | 1 file, ≤ 15 KB uncompressed (or ≤ 4 KB inlined critical + deferred rest) | inline critical CSS guidance |
| Web fonts | 0 (system-ui) or 1 WOFF2 subset ≤ ~50 KB with `font-display: optional` | WOFF2, subsetting, optional guidance |
| HTML (compressed) per post | ≤ 25 KB (median web HTML is 22 KB) | Almanac median |
| LCP image | `src`/`srcset` in HTML, `fetchpriority="high"`, no `loading` lazy, ≤ ~100–200 KB, AVIF/WebP | 48% of mobile LCP images ≤100 KB; discovery is the bottleneck |
| Above-the-fold vs below-the-fold images | first image eager + high priority; rest `loading="lazy"` + `decoding="async"` + `width`/`height` | top-cwv, Web Almanac 2024 |
| CLS | 0 (all images dimensioned, font metrics matched via `size-adjust`) | CWV threshold 0.1 |
| Labs: mobile LCP / TBT / CLS (Lighthouse, slow 4G / mid-tier CPU) | LCP ≤ 2.5 s (aim ≤ 1.5 s), TBT 0 ms, CLS 0 | thresholds |
| Static host headers | hashed assets `Cache-Control: public, max-age=31536000, immutable`; HTML `no-cache`; `content-encoding: br` or `zst` emitted at build | MDN, Lighthouse ≥30 d audit |
| Precompressed siblings | every text asset has `.br` (Brotli q11) and optionally `.zst` in output | static precompression |
| Page weight (text post) | ≤ 100 KB total transfer | vs 2.6 MB median |

**Reporting requirements (so results are comparable and honest)**
- State hardware, OS, versions (generator + runtime), content corpus generator seed and template, whether highlighting/taxonomies/feeds/images were enabled, number of runs, warmup, noise threshold, and whether output deletion is timed — modeled on [seite](https://seite.sh/blog/static-site-generator-benchmark)'s "Caveats Before You Quote These Numbers" section.
- Report medians **and** min/max or IQR; never a single run; flag differences <10%.
- Report cold, warm (same machine, output kept), incremental (one file changed), and dev-server rebuild separately; report peak RSS alongside time (seite's in-memory fix cost up to +14% memory for 2.6× speed).
- Report both minimal-template and realistic-theme numbers (theme overhead was ~35% in seite's data).
- Assert on generated HTML invariants (zero JS, dimensions, no lazy LCP, hashed filenames) in the test suite so runtime performance cannot regress silently; use Lighthouse CI for lab metrics.

### Gaps
- These targets are synthesized from one vendor benchmark plus web medians; no published "benchmark standard" for static blog generators exists. Thresholds marked "target" are recommendations for this project, not citable industry standards.
- No data on realistic per-page HTML size for a typical minimal blog theme beyond seite's "33 KB post pages with CSS, SEO head, JSON-LD and search script".
- No public benchmark asserts incremental-build numbers across SSGs, so the 20–50 ms incremental targets are aspirational (only Flint's self-claimed 64 ms exists as an anchor).
- Hardware dependence is severe: all timings scale with CPU single-thread speed, core count, SSD/filesystem, and OS syscall costs; cross-machine comparisons are invalid unless normalized by a reference microbenchmark (none of the sources did this).
