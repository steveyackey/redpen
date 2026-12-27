# redpen v2 Roadmap and Contracts

> **Historical contract.** This file records the original v2 integration contract and acceptance gates. Behavior that evolved during implementation (section ordering/fallbacks, link rewriting scope, theme/skill sync checks, CLI flags) is documented in [`../README.md`](../README.md), [`authoring.md`](authoring.md), [`agent-guide.md`](agent-guide.md), and [`architecture.md`](architecture.md), and enforced by tests. v3 additions (raw HTML opt-in, fence titles, new shortcodes, topics/archive, manifest prune, homepage search/llms, virtual docs sections, drafts) are specified in [`roadmap-v3.md`](roadmap-v3.md). Treat current docs and code as authoritative when this contract and current behavior differ.

This is the integration contract for the v2 mega-swarm. Each workstream owns its files; the build pipeline integrates the modules.

## 1. Template engine (`src/expr.blood`, `src/template.blood`)

Existing syntax stays compatible. Add:

- **Arithmetic** `+ - * / %` on numbers (precedence: `%`/`*`/`/` > `+`/`-`), unary minus, parentheses. `~` concatenates values as text.
- **Membership** `x in y`: true when `y` is a List containing `x`, or `y` is a string containing text of `x`.
- **Indexing** `expr[index]`: list index (u64) or map key (str); missing yields `Null`.
- **Map iteration**: `{% for key, value in map_expr %}` yields key/value pairs for a `Value.Map` (ordered insertion order). `{% for x in list %}` unchanged. `{% for x in seq %}` on a map with one variable yields values (or key,value with two).
- **`items` filter**: on a Map returns list of `{key, value}` maps; on a list returns unchanged.
- **New filters**:
  - `date(fmt?)` — parse ISO date / RFC3339 / RFC822 / human text already stored; format with `std.time.format_civil` directives (`%Y`, `%B`, `%d`, `%e`, `%H`, `%M`, `%a`, `%b`, etc.); no arg → `%B %e, %Y`; invalid/empty input returns input text.
  - `slugify` — ASCII lowercase slug (reuse slugify logic; avoid cyclic imports — implement in expr.blood or expose helper from slug.blood).
  - `sort(key?)` — sorts a List; without key sorts by text; with key path sorts by that field text/number ascending; stable.
  - `limit(n)` — first n items of list (or truncate string to n chars).
  - `slice(start, len?)` — list/string slice.
  - `where(key, value?)` — list of maps filtered where field `key` equals `value` (truthy when value omitted).
  - `unique` — de-duplicate list preserving order.
  - `sort_by` optional alias of `sort`.
  - `default`, `length`, `upper`, `lower`, `join`, `reverse`, `first`, `last`, `replace`, `split`, `urlencode`, `json`, `truncate`, `safe`, `raw`, `escape`, `trim` remain.
- **Include with arguments**: `{% include "partials/card.html" with title=page.title, count=3 %}` and optional trailing `only` (`{% include "x.html" with a=b only %}`) renders the partial with a shallow copy of the current context overlaid with the given values (`only` starts from an empty context). Args are full expressions evaluated in caller context. Existing `{% include "x.html" %}` unchanged.
- Errors remain `TemplateError`; add `line` where practical.

## 2. Content, TOC, shortcodes (`src/content.blood`, `src/toc.blood`, `src/shortcodes.blood`)

- `pub struct TocEntry { pub level: u64, pub id: str, pub title: str }`
- `Doc` gains `pub toc: Vec<TocEntry>` (populated from rendered HTML headings `<h2>`..`<h6>` with `id`; decode entities; fallback slug from title if no id). `DocKind` gains `Doc` variant; docs use default template `doc.html`.
- `pub fn load_docs(root: str, docs_dir: str, docs_path: str, excerpt_len: u64) -> Vec<Doc>` (needs Fs, fails IoError/Malformed/yaml.Error) — like `load_collection` but URLs are `/<docs_path>/<rel-without-.md>/` (root index.md → `/<docs_path>/`), default template `doc.html`, `kind: .Doc`; honors frontmatter `url`/`slug` overrides, draft, toc, aliases, tags, order (exposed via extra).
- `src/toc.blood`:
  - `pub fn toc_from_html(html: str) -> Vec<TocEntry>` (h2..h6; also h1? only h2..h6)
  - `pub fn toc_to_value(entries: Vec<TocEntry>, page_url: str) -> Value` → list of maps `{level, id, title, url}` where `url` is `<page_url>#<id>`.
  - `pub fn toc_html(entries: Vec<TocEntry>) -> str` → trusted HTML `<nav class="toc" aria-label="On this page">...` nested or flat with `toc-level-N`; empty string when no entries. `<a href="#id">title</a>`.
- `src/shortcodes.blood`: preprocess Markdown source + postprocess rendered HTML (called by `render_markdown`; depth limit for nested block shortcodes). Syntax outside fenced code:
  - `{{< callout type="note|tip|info|warning|danger" title="..." >}}Markdown body{{< /callout >}}` → `<aside class="callout callout-<type>" role="note">` + optional `<p class="callout-title">…</p>` + rendered body markdown + `</aside>`.
  - `{{< figure src="/images/x.png" alt="..." caption="..." width="800" height="600" loading="eager|lazy" >}}` → `<figure class="figure">` + `<img ... loading="lazy" decoding="async">` (default lazy; width/height if given) + optional `<figcaption>`.
  - `{{< details summary="..." >}}Markdown body{{< /details >}}` → `<details class="details"><summary>…</summary>` + rendered body + `</details>`.
  - `{{< kbd >}}Ctrl+K{{< /kbd >}}` → `<kbd>escaped text</kbd>`.
  - Unknown shortcodes remain literal/escaped; attributes HTML-escaped; URLs in `src` allow relative/http/https only (reject `javascript:` etc).
- `Doc` page context in build exposes `toc`, `toc_html` (raw), `has_toc`; config `toc: true` default, frontmatter `toc: false` disables.

## 3. Pagination (`src/pagination.blood`)

- `pub struct PageLink { pub page: u64, pub url: str }`
- `pub struct PageSlice { pub page: u64, pub total_pages: u64, pub start: u64, pub count: u64, pub url: str, pub paginator: Value }`
- `pub fn paginate(base_url: str, total_items: u64, per_page: u64) -> Vec<PageSlice>`:
  - base URL ends with `/` (e.g. `/blog/`, `/tags/rust/`).
  - page 1 URL = `base_url`; page N>1 = `<base>page/N/` (for `/tags/rust/` → `/tags/rust/page/2/`).
  - `per_page == 0` or `total_items == 0` → one slice covering all/zero items, total_pages 1.
  - `paginator` map: `{page, total_pages, total_items, per_page, first_url, last_url, prev_url, next_url, pages: [{page, url, current}]}` with `prev_url`/`next_url` `""` when absent; first_url = page 1 URL, last_url = last page URL; `current` bool on pages.
- Config: `posts_per_page` default 10, `paginate_tags` default true. Blog page 1 `/blog/`, page N `/blog/page/N/`; tag pages `/tags/<slug>/`, `/tags/<slug>/page/N/`. Paginated pages are emitted, in sitemap (page >1), and templates get `posts` subset + `paginator`.

## 4. Related posts & series (`src/related.blood`)

- `pub fn related_indices(current: Doc, posts: [Doc], limit: u64) -> Vec<u64>` — excluding current URL; score = number of shared tags; only score > 0; sort score desc, date_iso desc, slug asc; take limit.
- `pub fn series_name(d: Doc) -> str` — frontmatter `series` string.
- `pub fn series_indices(current: Doc, posts: [Doc]) -> Vec<u64>` — all posts with same nonempty series; sorted by `series_order` (frontmatter u64, default 1_000_000) asc, date_iso asc, slug asc; empty when no series.
- Build post context: `related` list of summaries, `series` list of summaries (same series), `series_name` str, `has_series` bool. Config `related_count` default 3.

## 5. Search index (`src/search.blood`)

- `pub fn search_index_json(posts: Vec<Doc>, pages: Vec<Doc>, docs: Vec<Doc>, base_url: str) -> str` — compact JSON array, deterministic order (posts newest first, then pages, then docs); entries `{title, url, permalink, kind, description, excerpt, tags, date, reading_time, text}` where `kind` is "post"/"page"/"doc" (doc if template starts with doc/docs or kind is .Doc), `text` is raw markdown body. Escapes JSON via value_json/value helpers. Config `search_index: true` default; write `search-index.json` at output root and list in `llms.txt` Feeds section.

## 6. Docs collection build (`src/build.blood`)

- Config keys: `docs_dir` default `content/docs`, `docs_path` default `docs`, `docs_title` default `Docs`, `docs_description` default `Documentation`, `posts_per_page` default 10, `paginate_tags` default true, `related_count` default 3, `search_index` default true, `toc` default true, `blog_title` default `Blog`.
- If `docs_dir` exists and has markdown: load via `load_docs`; filter drafts; order docs by sections:
  - section = parent directory of doc's source relative to docs dir (`""` root → title `Overview`, slug `""`; nested `guides` → title `Guides`, slug `guides`; nested `guides/advanced` → title `Advanced`, slug `guides/advanced`). `section_title`/`section_order` frontmatter on section `index.md` overrides derived title/order.
  - section ordering: root first, then alphabetical by section slug; pages within section sorted by frontmatter `order` u64 (default 1000) then title.
- Doc page URLs/output/mirror as `load_docs`; default template `doc.html`; render context:
  - `page` normal page value + `is_doc: true`, `doc_section`, `doc_section_title`, `order`, `breadcrumbs: [{title,url}]` (Docs → section if any → page).
  - `docs_nav`: list of sections `{title, slug, url, pages: [{title, url, description, order, current}]}` where `current` true for current page URL.
  - `prev_doc`, `next_doc`: previous/next doc summary in flattened order (or Null).
  - `/docs/` index: template `docs.html` if present; if `content/docs/index.md` exists use as page content/title/description else synthetic (`docs_title`, `docs_description`); output `/docs/index.html`, markdown mirror if index.md exists.
  - Add docs routes to sitemap; docs pages to `llms.txt` (separate `## Docs` section) and `llms-full.txt`; docs aliases to `_redirects`; docs markdown mirrors; docs in `search-index.json`.
  - `site.has_docs` bool, `site.docs_url` (`/<docs_path>/`), `site.docs_title`.
- Post context additions: `toc`/`toc_html`/`has_toc`; `related`; `series`; `series_name`; `has_series`.
- Home/blog/tag context additions: paginator where applicable; blog synthetic title from `blog_title`.
- `page` context additions for all docs/pages: toc fields.
- Config `site` additions: `blog_title`, `docs_path`, `search_index` etc from raw; ensure template can use `site.blog_title`.
- Keep every existing test green; add docs/pagination/related/series/search/toc integration tests in `src/build_tests.blood` or new `src/features_tests.blood` (can spawn separate test agent if needed).

## 7. CLI/scaffold (`src/cli.blood`, `src/cli_tests.blood`, `src/scaffold.blood`, `src/main.blood`)

- `redpen new doc "Title" [--draft] [DIR] [--json]` creates markdown under `docs_dir` (frontmatter title/date/draft/description/order/tags); `redpen list` includes docs (kind `doc`); `redpen inspect --json` includes docs, config docs keys, and docs/paginated routes if feasible; `redpen check` validates docs too; scaffold starter site includes a small docs section? (optional: `redpen new DIR` can include docs templates/pages; at minimum `new doc` works in scaffolded site); README updated.
- Scaffold CSS includes callout/figure/details/toc/pagination styles matching theme.

## 8. Theme & examples (`theme/**`, `examples/blog/**`, `examples/docs/**`, `scripts/optimize-images.sh`)

- Update `theme/templates`:
  - `partials/toc.html` using `{% if page.has_toc %}{{ page.toc_html | safe }}{% endif %}` (or loop `page.toc`); include in `post.html`, `page.html`, `doc.html`.
  - `partials/pagination.html` using `paginator`; include on `blog.html`, `tag.html`.
  - `post.html`: related posts section, series nav, toc.
  - `base.html`: header nav includes Docs link when `site.has_docs`; footer maybe search-index link when enabled.
  - New `docs.html`, `doc.html`, `partials/docs-sidebar.html` using `docs_nav`, `breadcrumbs`, `prev_doc`, `next_doc`.
  - CSS: docs layout (sidebar + content), toc, pagination, callouts, figure, details, kbd, series/related, in light/dark; sync `theme/static/style.css` canonical + `theme/templates/partials/styles.html` minified + example copies.
  - `examples/docs/` complete docsite (site.yaml, content/docs with ≥6 pages in 2+ sections, theme templates copied, static css/favicon, callouts/figures/details/code/TOC). Buildable with `blood run -- build examples/docs`.
- `examples/blog/` remains working; can add toc/related visible.

## 9. Docs & skills (`README.md`, `AGENTS.md`, `.agents/skills/redpen/SKILL.md`, `docs/*`)

- Document new filters/operators/include args, TOC, shortcodes, pagination, docs mode, related/series, search index, CLI new doc/list/inspect, examples/docs, updated tests.
- Keep flake install section; no submodules.

## Addendum after scouting `../scoot` (Astro/Starlight) and sibling projects

Reference notes: `research_notes/v2-docs-site-reference/scoot-astro-docs.md` and `other-projects.md`.

### Docs navigation (editorial control, zero-JS)
- `content/docs/<section>/index.md` maps to `/docs/<section>/` (section landing page, rendered with `doc.html` or its own frontmatter `template`). Root `content/docs/index.md` maps to `/docs/` (rendered with `docs.html` if present, else `doc.html`).
- Frontmatter docs fields: `order` (u64, default 1000; orders pages within a section and sections when set on a section index), `sidebar_label` (nav label override), `sidebar: false` / `hidden: true` (route still built, omitted from sidebar, llms index, search index, sitemap), `section_title` / `section_order` on section `index.md` to override derived section title/order, `toc` bool, `llms` bool, `search` bool.
- Sidebar: root section first, then sections by `section_order` (if any) / alphabetical; pages by `order` then title. `docs_nav` sections include `{title, slug, url, pages:[{title, label, url, description, order, current}]}`; section index pages appear in their section (first) when present. `sidebar_label` falls back to title; `current` bool for active route.
- Docs pages: breadcrumbs Docs → section → page; `prev_doc`/`next_doc` from flattened sidebar order (hidden pages excluded); templates add `aria-current="page"` and `rel="prev"`/`rel="next"` on pager links; docs JSON-LD `TechArticle` + `BreadcrumbList`; heading anchor permalinks (theme CSS can show `#` on hover via heading ids; optional).
- Docs index `docs.html` context: `docs_nav`, `docs_sections` (same list), `docs` count; cards linking sections/pages.
- Mobile sidebar/TOC via `<details>` (no JS).
- Example docs site must exercise: ≥2 sections, root/index page, section `index.md`, TOC headings, callout(s), figure, details, kbd, code highlighting, docs pager, breadcrumbs, hidden page exclusion, Agent docs page describing llms/mirrors/search/CLI.

### Search capability (3 layers)
1. **`/search-index.json`** (always when `search_index: true` default): entries `{title, url, permalink, kind, section, lang, description, excerpt, tags, date, reading_time, headings, text}` where `headings` is TOC titles list, `section` is doc section or "" and `text` raw markdown body. Respect `search: false` / hidden docs. Deterministic order: posts newest, pages, docs nav order.
2. **`redpen search <query> [DIR] [--json] [--kind post|page|doc] [--tag TAG] [--limit N]`**: local CLI search over content (no build needed), deterministic ranking: title match > tags > headings > description > body; multiple query terms AND-ish with score sum; returns `{query, count, results:[{title, url, kind, score, snippet}]}`; human table and `--json`; exit 0 with empty results, errors exit 1.
3. **Optional `/search/` page** when config `search_ui: true` (default false in library; **true in `redpen new` scaffold and examples**): template `search.html` is server-rendered with a static catalog of all indexed entries (works with JS disabled) and one small inline vanilla-JS enhancement that reads `/search-index.json`, filters as you type/query `?q=`, renders safe results (uses textContent, no innerHTML injection). Only `/search/` may have executable JS; all other pages remain zero-JS; audit allows exactly that page when `search_ui` is true. Header/footer link "Search" when enabled. `/search/` in sitemap when enabled? (optional, include).

### Markdown link rewriting (HTML only)
- `src/links.blood`: `pub fn rewrite_md_links(html: str, page_url: str) -> str` rewrites relative or root-relative `href` values ending `.md` (optionally with `#fragment`) to the page URL (directory-style trailing slash, resolving `../`, `./` against current page URL; keep fragment). Runs only on rendered HTML output; raw Markdown mirrors, `llms*.txt`, and search `text` keep original `.md` links. Ignore external `http(s)://`, `mailto:`, `javascript:`.

### Agent surface extras
- `/llms-small.txt`: abridged digest — H1, blockquote summary, and for each post/page/doc a heading + canonical URL + description/excerpt (no full body); deterministic; respect hidden/drafts. Link from `llms.txt`.
- Per-section docs bundles: root section → `/_llms-txt/docs.txt`; nested sections → `/_llms-txt/docs-<section-slug-with-dashes>.txt` (e.g. `guides/advanced` → `docs-guides-advanced.txt`) containing full raw markdown of docs in that section; `llms.txt` "Docs" section links each section bundle and its pages. Also link `/search-index.json` in `llms.txt` Feeds/tools.
- `llms.txt` sections: Posts, Docs (with per-section bundles), Pages, Feeds & tools (RSS, sitemap, llms-full, llms-small, search-index).
- `_headers` lists markdown mirrors and also `search-index.json` with `application/json`; `/search/` allowed script (no CSP header currently).

### `redpen serve` preview server (no extra deps, zero-JS)
- `redpen serve [DIR] [-o/--out OUT] [-p/--port 8080] [--drafts] [--json]` builds the site, then serves the output over HTTP using `std.sys.Net` + `std.sys.Fs` (in-process, no Python needed).
- Serves `/path/` → `path/index.html`, `/path` redirect or serve index, exact files, `404.html` with 404 for missing, `Content-Type` for `.html`, `.css`, `.js`, `.json`, `.xml`, `.txt`, `.md` (`text/markdown; charset=utf-8`), `.svg`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.avif`, `.ico`, `.woff2`; HEAD support; `--port 0`? default 8080; prints URL; graceful on Ctrl+C/SIGINT maybe simple loop limit? Ensure it runs until killed and handles requests one at a time. Agent/e2e can start in background. Add `README`/skill docs and CLI test using a couple of localhost requests if feasible.

### `redpen audit` / built-site gate
- `src/audit.blood`: `pub fn audit_site(out_root: str, allow_search_script: bool) -> AuditReport` (needs Fs) checking every `.html` file: one `<h1>`, meta description, canonical (except 404), JSON-LD parses via `std.json.Value.parse`, no executable `<script>` except `application/ld+json` and (only for `search/index.html` when allowed) the search script, internal `href`/`src`/`srcset` targets exist (ignore external/mailto/tel/#), `#fragment` targets exist as `id`/`name` in target page, no duplicate `id` attributes, markdown mirrors exist for pages? and llms/search-index parse/coverage basics; report `{ok, files, links_checked, problems: Vec<str>}`.
- CLI `redpen audit [DIR] [-o OUT] [--json]`: builds? or audits existing output; simplest audit existing output (use config output_dir or `-o`); `redpen check --built` optional; tests with failing fixture (broken link, `<script>`, missing h1) and passing example.

### CLI / scaffold / authoring extras
- **Skill distribution (embedded in CLI, like Blood's release skill):** canonical skill stays at `.agents/skills/redpen/SKILL.md` with `.claude/skills/redpen` symlink. Generate an embedded copy `src/skill_embed.blood` from it via `scripts/sync-skill.sh` (and `--check` for drift), compiled into the `redpen` binary so the CLI always ships the exact version-matched skill whether run via `nix run`, `nix profile install`, `./result/bin/redpen`, or `blood run`. Add `redpen skill` subcommands: `print` (stdout), `install [--copy|--link] [DIR]` writing `.claude/skills/redpen/SKILL.md` and `.agents/skills/redpen/SKILL.md`, `--force`, `--json`; `redpen new DIR` mentions the skill and emits `AGENTS.md`. Also expose flake `packages.redpen-skill` (copies `.agents/skills/redpen` to `$out/share/skills/redpen/redpen` with passthru `skillDir`) and `checks.skill-sync` (fails if embedded copy differs from canonical) so Nix installs/home-manager skill linking work too.
- `redpen new DIR` scaffold includes `AGENTS.md` + `CLAUDE.md` (`@AGENTS.md`), site-specific content/template docs, search.html when `search_ui: true`, docs starter section, scripts? Keep concise.
- `redpen new doc "Title" [--draft] [--description TEXT] [--tags a,b] [--section SEC] [--order N] [--json] [DIR]`; `redpen new post|page "Title" [--draft] [--description TEXT] [--tags a,b] [--json] [DIR]`; `redpen new section "Title" [--order N] [--description TEXT] [DIR]` creates `content/docs/<slug>/index.md`.
- `redpen list/inspect/check` include docs and new config; inspect JSON includes routes/kind/section/sidebar info; `--help --json` maybe optional.
- `redpen context` / `redpen docs <topic>` optional if time; prioritize serve/search/audit/new doc.
- `scripts/sync-theme.sh`: copies canonical `theme/templates` + `theme/static` into `examples/blog` and `examples/docs`; test or check mode `--check` exits 1 on drift.
- `scripts/sync-skill.sh`: generates `src/skill_embed.blood` from `.agents/skills/redpen/SKILL.md` (escaped Blood string constant); `--check` exits 1 if stale. Run after every skill edit before building.

### Theme polish
- CSS tokens checked for contrast; callouts (`note|tip|info|warning|caution|important|danger`), figure, details, kbd, steps/cards optional; responsive tables, print CSS, heading anchors hover, docs sidebar layout sticky on desktop, `<details>` mobile; search page styles; pagination nav; related/series cards; docs pager; light/dark; keep CSS small-ish (<12 KB minified acceptable).
- AGENTS zero-JS rule updated: only `/search/` may include the small inline search enhancement when `search_ui: true`; JSON-LD allowed everywhere else.

## Acceptance gates

- `blood check`, `blood lint` rc 0, `blood test`, `blood test --release`, `bloodtest`, `nix build`, `nix flake check -L`.
- Build `examples/blog` and `examples/docs`; HTML audit: one h1, JSON-LD parses, zero executable scripts, no broken internal links, TOC anchors resolve, pagination links work, docs sidebar links work.
- agent-browser e2e + refreshed screenshots for blog + docs; screenshots under `docs/screenshots/`.
