# Testing Strategy

## Layers

1. **Unit tests (pure):**
   - `value` / YAML: ordered maps, scalar resolution, JSON escaping, list coercions.
   - `slug`: slugify edge cases, Unicode, URLs, path safety, HTML/XML escaping.
   - `expr`: precedence (including arithmetic `+ - * / %`, unary minus, parentheses), short-circuit, comparisons, `~` concatenation, `in` membership, indexing, filters (existing + `date`, `slugify`, `sort`/`sort_by`, `limit`, `slice`, `where`, `unique`, `items`), quoting, parse errors.
   - `template`: autoescape, raw/safe, inheritance/blocks (child overrides parent), includes, includes with `with` args and `only`, list/map loops and `loop.*`, `if/elif/else`, `set`, whitespace trimming, missing variables, syntax errors (unclosed tags, unknown tag, unknown filter), nesting depth cap.
   - `toc`: `h2` through `h6` extraction, `id` decoding/fallback slugs, `toc_to_value` URLs, `toc_html` shape/empty, `toc: false` disabling.
   - `shortcodes`: callout types/title/body markdown, figure attrs/default lazy/caption/URL rejection, details, kbd escaping, `link-card`/`card`/`cards`/`steps` attributes/body/nesting/URL allowlist, unknown literal, fenced-code exemption, nesting depth limit; raw Markdown unaffected.
   - `optimize` / `images`: EXIF turns, metadata removal, kept colour profile, format choice, idempotent runs, `<picture>` wrapping.
   - `editor`: block-to-source mapping, saving, conflicts, trash, moves with redirects, site-wide label changes, request checks.
   - `code_meta`: fence `title=` parsing (single/double/unquoted), metadata stripping for highlighting, nth-block alignment with/without titles, escaping of titles, untitled blocks unchanged.
   - `pagination`: page 1/N URLs, `page/N/`, tag base URLs, `per_page == 0`/zero items, `prev_url`/`next_url` empty edges, `paginator` map shape.
   - `related` / series: shared-tag scoring/ordering/limit/exclusion, series order by `series_order`/date/slug, empty series.
   - `search`: deterministic entry order (home first among pages), entry keys/types, raw `text`, hidden/`search: false`/draft exclusion, JSON escaping.
   - `links`: relative/root-relative `.md` rewrite, `./`/`../` resolution, `#fragment` preservation, externals/mailto/javascript untouched, non-HTML outputs unaffected.
   - `content`: frontmatter split (LF/CRLF, missing delimiter), dates (ISO, RFC3339, RFC822, human), word count, excerpts, titles, URL/output/mirror path rules, sort order, drafts, docs URL/section mapping, singular `tag` merge (empty/duplicate/ordering), `raw_html`/`allow_raw_html` opt-in, extras (`readTime`/`tagColor`).
   - `audit`: passing and failing fixtures (broken link, missing fragment, duplicate id, `<script>`, missing `<h1>`, missing canonical/description, invalid JSON-LD, wrong search-script allowance). These are tests of the gates, so a broken gate is caught.
2. **Integration tests on `std.sys.MemFs`:**
   - Build a complete fixture site (site.yaml, templates, posts, pages, tags, static files, aliases) and assert every output path and key contents.
   - Assertions: HTML titles/meta/canonical/JSON-LD, zero scripts (except allowed search page), RSS XML escaping and absolute URLs, sitemap entries (including paginated, docs, and topic routes), robots, `llms.txt`/`llms-full.txt`/`llms-small.txt` (home included when `index.md` exists), per-section `_llms-txt/docs*.txt` bundles, Markdown mirrors, `search-index.json` (home first), `_headers`/`_redirects`, `.redpen-manifest.json`, 404, tags index/tag pages, pagination pages and `paginator` context, related/series context, static copy, draft exclusion from every output (HTML, home/blog/tag/topic, RSS, sitemap, search, llms/bundles, `_redirects`), include-drafts override, error cases for malformed frontmatter/template.
   - Manifest prune integration: prior manifest stale paths removed, current outputs kept, missing prior entries ignored, unsafe paths rejected, unknown files (`CNAME`) preserved, manifest itself excluded and deterministic; stale tag/post/template output disappears on rebuild (MemFs + TempDir).
   - Blog parity integration: `list_posts: true` page gets `posts` + `posts_by_year`; home gets `posts_by_year`; `posts_by_year` year-desc/post-newest ordering; `topics` config filtering (case-sensitive, post order preserved, counts), `/topics/` and `/topics/<slug>/` rendering with `topics.html`/`topic.html`, sitemap inclusion, drafts excluded, no routes when config/templates absent.
   - Docs integration: `examples/blog`-like fixture plus docs fixture with ≥2 sections, root/section indexes, virtual sections without `index.md` (derived title, `section_order` from first doc or default 1000, first-visible-doc card/breadcrumb/nav URLs), ordering (`order`, `section_order`, `section_title`), `sidebar_label`, hidden exclusion, breadcrumbs, `prev_doc`/`next_doc`, docs index `docs.html`/synthetic, docs sitemap/llms/search/mirrors/`_redirects`, `TechArticle` + `BreadcrumbList` JSON-LD, `site.has_docs`/`docs_url`/`docs_title`, TOC fields.
   - Shortcode + link integration: HTML expands all shortcodes (including new cards/steps and titled code frames) and rewrites `.md` links; mirrors/llms get the same addresses, and `scripts/check-copies.mjs` checks that each of them leads to a file; search `text` keeps links as written.
   - XSS/SEO security tests: `<script>` in title/tags/body/attributes is escaped where needed; shortcode attributes and `figure`/`link-card`/`card` URLs escaped/allowlisted; feed XML escapes `& < >`; markdown raw HTML escaped by default and only rendered with explicit `raw_html`/`allow_raw_html` opt-in; search page static catalog escapes entries.
   - `src/regression_tests.blood` holds one test per fixed bug; each was seen failing before its fix. Add one with every bug fix.
3. **Seeded/property-style tests:** Blood `(seed: u64)` tests / `--seeds` for slug idempotency, escape round-trips, and safe path rejection; optionally `pkg/verify` properties if added as test dep.
4. **CLI tests:** run `redpen` commands with `std.sys.Stdio.Capture`, `std.sys.Env.Test`, and `MemFs`/TempDir for `build`, `serve` (local loopback requests where feasible), `search` (human/`--json`/filters/empty exit 0/errors exit 1), `audit` (pass/fail + `--json`), `new` (site/post/page/doc/section flags), `list`, `inspect --json` (docs/config/routes/sidebar), `check`, `bench`, `--json` error output; exit codes 0/1/2.
5. **Performance checks:** `scripts/bench.sh` for end-to-end builds and A/B comparison, `blood bench` for the hot-path micro-benchmarks in `src/micro_bench.blood` (see `optimization.md`); `redpen bench` smoke test; regression ceiling on synthetic build; assert linear-ish scaling and output file counts. Also run `blood test --release`.
6. **Built-site gates (examples, audit, sync, e2e):**
   - `scripts/check.sh`: fast gate: `scripts/sync-skill.sh --check`, `scripts/sync-theme.sh --check`, `scripts/sync-editor.sh --check`, `scripts/sync-history.sh --check`, `blood check`, `blood test`, `blood lint`, then fresh `examples/blog` + `examples/docs` builds and `redpen audit` in temp dirs (`--quick` skips examples; re-execs via `nix develop` if needed). Run `scripts/sync-skill.sh` after editing the skill and `scripts/sync-theme.sh` after theme edits.
   - `scripts/sync-skill.sh --check` (fails on `src/skill_embed.blood` drift; also `checks.skill-sync` in flake)
   - `blood check`
   - `blood lint`
   - `blood test` and `blood test --release`
   - `bloodtest` inside `nix develop` (reachability-based fast iteration)
   - `nix flake check -L` and `nix build && nix run`
   - `scripts/sync-theme.sh --check` (fails on theme/example drift; also `checks.theme-sync` in flake)
   - Build `examples/blog` and `examples/docs`; run `redpen audit` on each (one `<h1>`, meta description, canonical except 404, JSON-LD parses, zero executable scripts except the ones redpen writes, internal `href`/`src`/`srcset` targets exist, `#fragment` ids exist, no duplicate ids)
   - Docs/blog acceptance assertions: TOC anchors resolve, pagination links work, docs sidebar/pager links work, search page works with JS disabled and the inline script loads without console errors, hidden docs absent from sidebar/llms/search/sitemap
   - agent-browser e2e + refreshed screenshots for blog and docs under `docs/screenshots/` (archive/topics pages, titled code frames, cards/steps, docs sidebar/TOC/pager, search page)
   - Preview: `src/preview_tests.blood` compares every output of an in-place update with a fresh load after each kind of edit, and with the files a build writes. Extend `pv_site` when adding an output or a source type.
   - `redpen serve` smoke check: start in background, fetch `/`, a docs page, a `.md` mirror (`text/markdown; charset=utf-8`), `/search-index.json`, `/llms.txt`, and a missing path (404); stop the server. `redpen serve --drafts` is preview-only.
   - Draft coverage: builds without `--drafts` contain no draft route/content in any output; `--drafts` builds include them only for local preview.

## Release checks

- `node scripts/check-editor.mjs path/to/redpen` opens the visual editor in headless Chrome at window widths from 320 to 1280 px, with the page list and the details open and closed. The page must keep its room and every control in the bar must be clickable. Run it after changing `editor/app.css`; it takes a few seconds and is not part of `scripts/check.sh`.
- `node scripts/check-editing.mjs path/to/redpen` works in the editor with real clicks and keys, on a small and a larger site: Back and Forward, the page list, search, filters, moving a page and undoing it, arranging docs with the mouse, keys, and menus, searching text, changing several pages, writing while a change is on its way, and the trash. Run it after changing `editor/*.js`.
- `node scripts/check-writing.mjs path/to/redpen` does the same for the text: what a selection takes, the edges and titles of components, typing after new blocks and pictures, leaving the text with the keyboard, and going back and forward through changes to pages. It takes about four minutes.
- `node scripts/check-pasting.mjs path/to/redpen` copies, cuts, and pastes with the real clipboard: every selection between 34 places in all kinds of blocks, over itself and back, deleted, and typed over; the same in nested lists and items with paragraphs; 15 of them into each of 20 places; components and raw HTML; a server that takes its time; pages in different folders; dragged text; and what Google Docs, Google Sheets, Word, Safari, VS Code, and web pages put on the clipboard. Words are also deleted at the start, in the middle, and at the end of lines, inside and beside formatting, and the spaces around them must stay when typing goes on at once, after Enter, after moving away and back, and after Undo and Redo. No letter may be lost, words outside the selection keep their order and depth, no leftover tag, mark, or hard space may appear, and typing goes on where the caret is. `ONLY=pairs,nested,more,places,items,marks,lost,drag,others,pages,words,titles` runs some of its parts; all of them take about four minutes. Run it after changing `editor/paste.js`, `editor/canvas.js`, or `editor/markdown.js`.
- `node scripts/check-design.mjs path/to/redpen` measures the rules in [`design.md`](design.md) on the site, both examples, a new site, and the editor, from 320 to 1280 px, in light and dark mode. Run it after changing a stylesheet or template. `scripts/check.sh` runs only its `styles` part, which needs no browser.
- `node scripts/check-subfolder.mjs path/to/redpen` publishes the site, both examples, and examples with older themes under a path, and opens them on a server that has nothing else: every address, search, the previews of `serve` and `edit`, and 3,000 random pages compared with how Chrome reads them. Run it after changing `src/site_path.blood`, `src/serve.blood`, or how addresses are written.
- `scripts/lighthouse.sh` runs Lighthouse on every page of `site/`, both examples, and a new site, on mobile and desktop, in light and dark mode. Accessibility, best practices, and SEO must be 100 (a page with its own `noindex` may miss that single SEO point); performance is the median of three runs. It needs Node, Lighthouse, and Chrome, takes a long time, and is not part of `scripts/check.sh`. Run it on an idle machine.
- `scripts/hero/shoot.sh` scaffolds a demo site with the current redpen, takes real screenshots of the editor and a finished page, and writes `site/static/hero/` and `site/static/redpen-share-2.jpg`. Run it when the editor changes its look, and check the result by eye.
- `scripts/check-versions.sh` verifies `package.blood`, `flake.nix`, and `src/cli.blood` versions agree (run in `scripts/check.sh`).
- `scripts/set-version.sh` is tested by setting a temporary version and restoring it; semantic-release config is dry-run validated.
- Release workflow builds portable binaries for Linux x86_64/arm64 and macOS arm64, checks they do not link `/nix/store`, and runs `scripts/smoke.sh` with the macOS one on a Mac when GitHub has one free.
- `.github/workflows/windows.yml` runs on pull requests and pushes to `main`: the test suite, both example sites, `site/`, and a new site compared byte for byte with a Linux build, `scripts/smoke.sh`, and `scripts/test-install.ps1` in both PowerShells. The program then runs on Windows on ARM.
- `scripts/smoke.sh BIN` serves and edits a site over HTTP with a built program, on any system.
- Windows path rules take the system as an argument (`safe_rel_path_on`, `sanitize_request_path_on`), so `src/windows_tests.blood` checks them everywhere.

## Determinism and hygiene

- Fixed dates/fixtures; no network in tests (loopback-only `redpen serve` tests excepted); no wall-clock timestamps embedded in output.
- Tests use `std.sys.MemFs` or `std.r#test.TempDir` and never write to the repo.
- Avoid `let mut` (old syntax), use `priv fn` for test helpers when appropriate, avoid assertless tests, keep big tests split into focused cases.
- Every module has sibling `*_tests.blood`; tests are fast and parallelizable.
- Fixture sites for gates live in test-owned temp dirs / MemFs; examples (`examples/blog`, `examples/docs`) are verified by building + auditing them separately. Generated outputs under `public/` and `examples/*/public/` are never hand-edited or committed as fixtures.
