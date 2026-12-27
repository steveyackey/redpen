# Optimization Plan

## Build-time performance

- **Compile templates once:** parse every template into an AST at startup; render pages from the cached `TemplateSet` (no per-page template parsing).
- **Parse content once:** split frontmatter, normalize dates, count words, derive excerpts, and render Markdown + shortcodes + highlighting once per document. Precompute post summaries and tag buckets once, then reuse clones for listings.
- **TOC reuse:** extract `toc` once from rendered HTML during document load; `toc_to_value`/`toc_html` are derived per render/context without re-parsing HTML.
- **Code fence metadata (`code_meta`):** parse `lang title="…"` once per Markdown body before rendering, strip metadata so highlighting sees only the language, and track nth-block alignment with titles; no extra Markdown pass or HTML re-parse per block. Untitled blocks skip frame wrapping entirely.
- **Single-pass output:** render each page into a reusable `std.bytes.Bytes` buffer; write each output file at most once through `Fs.open` + `Fs.write_all` (no temp file or fsync), and not at all when the file already has the same content.
- **Manifest prune:** the writer records each output relative path as it writes (no directory walk) and emits one deterministic `.redpen-manifest.json` JSON array. The next build reads the prior manifest once and deletes only prior paths not written this build (files only; unknown files are never scanned or touched), so pruning cost is O(prior outputs) and does not slow down the write path.
- **Topics and archive contexts:** compute `posts_by_year` once from the already-sorted post list (single pass grouping) and topic-to-post-index sets once from `topics` config + precomputed tag buckets; home, `list_posts` pages, archive, and topic routes reuse those values instead of rescanning posts per template.
- **Homepage in search/llms:** include the home `Doc` once in the existing page list ordering (home first) so `search-index.json` and the llms writers reuse the same loop with no duplicate work; synthetic home pages are skipped.
- **Avoid O(N²) work:** summaries/tag indexes computed once; index pages reuse precomputed `Value` summaries. Tag buckets store post indices, not cloned `Doc`s.
- **Pagination:** `paginate` is pure arithmetic over item counts; page slices index into the already-sorted post list, so paginated routes add only render/write cost, not re-sorting.
- **Related & series:** compute related indices per post with a shared-tag count over precomputed tag buckets (`related_count` default 3) and series groups with one pass + sort by `series_order`/date/slug; avoid re-scanning all posts inside templates.
- **Docs navigation:** derive sections once from all docs source paths (including virtual sections without `index.md`); sort sections (root, `section_order` from section index/first doc/default 1000, slug) and pages (`index.md` first, `order`, title) once; resolve section index-or-first-visible URLs once; reuse the section list for `docs_nav`/`docs_sections`, `prev_doc`/`next_doc`, sitemap, llms bundles, and search order.
- **Markdown link rewriting (HTML only):** `rewrite_md_links` runs once per rendered HTML page during build, scanning only `href` values for `.md` suffixes; it never touches Markdown mirrors, llms bundles, or `search-index.json` text. Keep it linear in HTML length and avoid regex backtracking.
- **Search index:** `search_index_json` builds one compact JSON array by streaming entries in deterministic order (posts newest first, pages, docs nav order), reusing already-computed metadata/TOC titles and raw Markdown bodies; JSON-escape via shared helpers. One write at the output root; skipped when `search_index: false`. `redpen search` reads sources/index once and ranks in memory; no build step.
- **llms outputs:** `llms.txt`, `llms-full.txt`, `llms-small.txt` (home page included when `content/pages/index.md` exists), and per-section `_llms-txt/docs*.txt` reuse precomputed summaries and raw bodies (no re-rendering); abridged `llms-small.txt` omits bodies by design, keeping token/size cost low. Drafts are filtered once up front and never reach any writer.
- **Audit (separate gate):** `redpen audit` scans built HTML once per file, building id/fragment sets and link targets; it is a post-build gate, not on the build hot path.
- **Serve (dev/preview):** `Preview` keeps the loaded site in memory and renders single outputs through the same jobs as a build (`render_output`), caching the text until the next change. An edit parses only changed files; when nothing but body text changed, `swap_body` puts the document in place and skips deriving listings, tags, and navigation (0.5 ms instead of 100 ms with 10,000 posts). While a page is open, templates, stylesheets, and recently viewed documents are checked every 50 ms, and the whole tree at an interval of 40 times the cost of a scan. Scans are single-threaded because parallel `lstat` used six times the CPU for the same wall time.
- **Zero/minimal clones on hot paths:** keep strings/values borrowed where possible; list copies are bounded by template needs. Follow `traps.md` clone-elimination guidance (`get_view`, `keys_view`, moving last uses).
- **Static assets:** recursive copy with directory setup only once per directory; consider `Fs.copy_file` for large binaries.
- **Optional minification / CSS inlining:** default theme embeds a small critical CSS; inline CSS avoids an extra render-blocking request and benefits Lighthouse.
- **Parallelism:** `load_collection_with` parses files and `run_jobs` renders outputs with `std.tasks.par_map_dynamic`. Each job fills its own `SiteOutput`; merging in job order keeps output deterministic. Concurrent writers are capped at 4 on macOS (`MAX_WRITERS`), where the file system slows down with more.
- **Borrowed template data:** `Env` holds views of page and site values and `Frame` holds views of loop items, so `{% for %}`, `{% if %}` and `{{ }}` over plain paths copy nothing. Only `set`, filters and include arguments own values. Listings that no template mentions (`TemplateSet.mentions`) are not built.
- **Incremental builds (later):** content-hash cache keyed by template + site + document fingerprints; skip unchanged outputs. Not required yet; design output writer as the seam.

## Runtime / Lighthouse performance

- **Zero JavaScript on content pages**; no client framework, no hydration. Only opt-in `/search/` (`search_ui: true`) adds one small inline script, and it still renders a static catalog without JS.
- **Inline tiny critical CSS** in `<head>` (`theme/static/style.css` embedded or linked); system font stack; no web fonts.
- **Semantic accessible HTML5:** `lang`, viewport, single `<h1>`, landmarks (`header`/`main`/`footer`), skip link, visible focus styles, color contrast, `prefers-color-scheme` dark mode, reduced motion respected (no animation needed), `aria-current` docs sidebar, `rel="prev"`/`rel="next"` pager, CSS-only `<details>` for mobile sidebar/TOC.
- **SEO/agent metadata:** charset, viewport, title, meta description, canonical, Open Graph, Twitter card, article published/modified time, tags, RSS autodiscovery, `<link rel="alternate" type="text/markdown">`, JSON-LD (`BlogPosting`, `WebSite`, docs `TechArticle` + `BreadcrumbList`).
- **Fast delivery:** stable URLs with trailing slash, `Cache-Control` guidance in `_headers`, `application/json` for `search-index.json`, `text/markdown; charset=utf-8` for mirrors, precompressed assets optional (deferred until deploy tooling), no third-party requests.
- **Images:** optional optimization pipeline (`scripts/optimize-images.sh` + `redpen optimize-images`) using ImageMagick/libwebp/libavif/oxipng/pngquant to produce AVIF/WebP/fallback; templates expose image fields; use explicit `width`/`height` and `loading="lazy"` for non-LCP images (the `figure` shortcode defaults to lazy/async).

## Images: external tools now, pure Blood later

- **Now (bootstrap):** dev shell ships ImageMagick, libwebp (`cwebp`), libavif (`avifenc`), `oxipng`, `pngquant`, `jpegoptim`; `scripts/optimize-images.sh` and `redpen optimize-images` generate AVIF/WebP/optimized fallbacks.
- **Later iteration (decided):** move image optimization **into pure Blood**: use `pkg/image` (decode/resize/encode PNG/JPEG/WebP/GIF/BMP/QOI in Blood), add pure-Blood encoders for AVIF (and WebP if needed), implement responsive variant generation and hashing in the build/CLI so image optimization needs no external binaries and works identically in tests, sandboxed Nix builds, and the future local editor. Keep external tools only as an optional fast path if benchmarks justify it. No C/native image dependencies or git submodules.

## Benchmarks and targets

- `scripts/bench.sh` is the end-to-end harness. It generates deterministic `blog`, `docs` and `cards` (shortcode) sites with the real theme, times clean builds, and prints the median and range.
  - Compare with a git ref: `scripts/bench.sh --base-ref main`. Compare two binaries: `--base OLD --bin NEW`. Samples are interleaved, and the output trees are compared, so a speedup that changes the site shows as `differs`.
  - `--sizes "100 400 1600"`, `--profiles "blog docs"`, `--samples 7`, `--json`.
- `blood bench` runs the micro-benchmarks in `src/micro_bench.blood`; `blood bench --compare REF` compares them.
- Review results (Apple arm64, medians of 3 samples, output identical), before → after the clone and quadratic-scan removal: blog 1600 posts 27.4 s → 0.68 s; docs 1600 pages 31.8 s → 6.8 s; 1600 cards on one page 114 ms → 6.7 ms.
- A full docs sidebar on every page makes output quadratic in page count, so `docs_sidebar: auto` collapses other sections past 400 docs. `paginator.window` does the same for long listings.
- `blood build --release --lto full` cut CPU time by about 18% and build time by about 4% at 40,000 pages. The release workflow does not use it: on Linux it needs `ld.lld`.
- `redpen bench [N]` generates N synthetic posts in memory / temp dir and reports: posts/sec, ms/page, total bytes, output files, cold build time.
- Targets to assert in tests (hardware-dependent, generous ceilings for CI):
  - 100 synthetic posts build in < 2 s in `blood test --release` (native dev build in tests may be slower; use ratio/page ceiling).
  - per-page overhead stays roughly linear; 2× posts should not exceed ~3× time.
  - output HTML has zero executable `<script>` tags (default theme; `/search/` only when `search_ui: true`), one CSS block, meta/canonical/JSON-LD present.
  - Markdown mirrors, feed, sitemap, llms files, and search-index written with expected contents.
- Track release build `blood build` / `nix build` sizes and cold-build timings in README.
- New v2/v3 code paths (`links.rewrite_md_links`, `search_index_json`, TOC extraction, pagination, `code_meta` fence-title parsing, manifest prune, topics/`posts_by_year`) should stay linear in content/output size; add focused unit timing or size sanity where cheap, not brittle wall-clock assertions.

## Agentic SEO / Markdown delivery

- `/llms.txt` (llmstxt.org format: H1, blockquote summary, Posts/Docs/Pages/Feeds & tools sections with links and descriptions), `/llms-full.txt` (all content markdown), `/llms-small.txt` (abridged digest without full bodies), per-section `/_llms-txt/docs*.txt` bundles.
- `/search-index.json` deterministic JSON (posts newest, pages with home first, docs nav order) with TOC `headings`, `section`, and raw Markdown `text`; drafts/hidden docs excluded.
- Markdown mirrors next to HTML (`.../index.md`) and `<link rel="alternate" type="text/markdown">`; HTML-only `.md` link rewriting keeps mirrors/llms/search links valid for agents. Home page `index.md` is included in search and llms outputs.
- `.redpen-manifest.json` gives hosts/agents the exact output path list; rebuilds prune stale generated files without touching unknown files.
- `_headers` sets markdown content type explicitly per mirror for Cloudflare Pages/Netlify and lists `search-index.json` as JSON; `_redirects` emits 301s for frontmatter `aliases` (including docs).
- `robots.txt` allows `*` plus explicit AI crawler user agents (configurable `allow_ai_crawlers`).
- JSON-LD, RSS 2.0 with `content:encoded`, categories, absolute URLs, RFC 822 dates.
- `redpen audit` validates the built agent outputs (mirror/llms/search-index sanity, links/fragments, scripts) as a repeatable gate.

## Safety / robustness

- Autoescape all template output; `Value.Raw`/`safe` explicit only.
- Markdown uses `pkg/md` safe defaults (raw HTML escaped, URL scheme allowlist); `raw_html: true`/`allow_raw_html: true` is an explicit opt-in for trusted content only (never a default weakening). Shortcode attributes are escaped; `figure` `src`, `link-card`/`card` `href`, and other URL attributes allow relative/http/https only. Code fence titles are escaped.
- Manifest pruning deletes files only within the previous manifest, rejects unsafe/escaping paths, ignores missing entries, and never removes unknown files (for example `CNAME`).
- Template inheritance/include depth is bounded; nested block shortcodes are depth-limited.
- Search page JS renders with `textContent` and never injects `innerHTML`; `/search/` is the only page permitted executable script.
- Safe relative path normalization rejects `..` segments for any user-supplied paths.
- YAML/JSON/XML/HTML escaping tested with adversarial payloads.
