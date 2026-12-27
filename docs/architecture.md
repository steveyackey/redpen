# Architecture

## Goals

- **Fastest practical static site generator in Blood:** fast cold builds, zero-JS content output, tiny inline CSS, no runtime dependencies.
- **Flexible:** YAML config and frontmatter, custom templates/layouts/partials, arbitrary frontmatter fields exposed to templates, configurable content/template/static/output directories, optional features, docs mode with editorial navigation.
- **Agent-friendly:** deterministic output, clear errors, `--json` CLI results, inspectable build plan, `llms.txt`, `llms-full.txt`, `llms-small.txt`, per-section docs bundles, `search-index.json`, `ssg search`, Markdown mirrors, RSS, sitemap, robots.txt, explicit AI crawler allowances, HTML-only `.md` link rewriting.
- **Beautiful by default:** accessible, responsive, dark-mode-aware default theme with strong typography and no executable JavaScript on content pages (single opt-in exception: the `/search/` enhancement when `search_ui: true`).
- **Fast iteration:** `bloodtest` for reachability-based test selection, `blood test`, `blood check`, seeded tests, reproducible benchmark, built-site `ssg audit`, in-process `ssg serve` preview.
- **Editor-ready:** the site builder is a library; the CLI is a thin wrapper. A local visual editor can consume the same content model and build plan later.
- **No git submodules:** all dependencies are Blood packages via `package.blood` / `package.lock` or Nix flake inputs.

## Layers

1. **Value & utilities** — `src/value.blood`, `src/slug.blood`
   - Dynamic `Value` tree (Null, Bool, Int, UInt, Float, Str, Raw, List, Map) with ordered maps; `Raw` marks trusted HTML.
   - YAML → `Value`, JSON serialization, HTML/XML/URL escaping, slugs, path normalization, safe relative paths.
2. **Expression & template engine** — `src/expr.blood`, `src/template.blood`
   - Expressions are parsed once into an AST (`Expr`) and evaluated against a `Map<str, Value>` context. v2 adds arithmetic (`+ - * / %`, unary minus, parentheses), `~` text concatenation, `in` membership, `expr[index]` indexing, map literals via `items`/filters, and filters `date`, `slugify`, `sort`/`sort_by`, `limit`, `slice`, `where`, `unique`, `items` (existing filters remain).
   - Templates are lexed and parsed once into a `Template` AST, then reused from a `TemplateSet` cache for every page. For loops support lists and maps (`for key, value in map`, insertion order), `loop.*`, and `{% else %}`; includes accept `with key=expr` arguments and optional `only`; inheritance uses `extends` + `block`. Inheritance/include depth is capped (64). Errors remain `TemplateError`, with line info where practical.
   - Missing variables resolve to `Null` and render empty (no strict mode); unknown filters are template errors.
3. **Content model, TOC, shortcodes** — `src/content.blood`, `src/toc.blood`, `src/shortcodes.blood`, `src/highlight.blood`
   - YAML frontmatter extraction, date normalization (ISO, RFC 3339, RFC 822, human), word count, reading time, excerpts, markdown rendering through `pkg/md` GFM with heading anchors, plus pure-Blood syntax highlighting for language-tagged fences.
   - `Doc` holds source path, URL, output path, markdown mirror path, metadata, rendered HTML, `toc: Vec<TocEntry>`, and `kind` (`.Post`/`.Page`/`.Doc`).
   - `load_docs(root, docs_dir, docs_path, excerpt_len)` maps `content/docs/**/*.md` to `/<docs_path>/...` directory URLs (root `index.md` → `/<docs_path>/`, section `index.md` → `/<docs_path>/<section>/`), default template `doc.html`, `kind: .Doc`, honoring `url`/`slug`, `draft`, `toc`, `aliases`, `tags`, `order`, `sidebar_label`, `hidden`/`sidebar`, `section_title`/`section_order`, `llms`, `search`.
   - `src/toc.blood`: `toc_from_html` extracts `h2`–`h6` with `id` (decoding entities, fallback slug from title); `toc_to_value` produces `{level, id, title, url}` with `<page_url>#<id>`; `toc_html` renders trusted `<nav class="toc" aria-label="On this page">` (empty when no entries).
   - `src/shortcodes.blood`: preprocesses Markdown source and postprocesses rendered HTML (called from `render_markdown`, depth-limited for nested blocks, skipping fenced code). Supports `callout` (note/tip/info/warning/danger, optional title), `figure` (src/alt/caption/width/height/loading; relative/http/https only; lazy + async decoding by default), `details` (summary), `kbd`; attributes escaped, unknown shortcodes left literal/escaped. Applies to rendered HTML only — raw Markdown mirrors/llms/search text stay as written.
4. **Build helpers** — `src/pagination.blood`, `src/related.blood`, `src/search.blood`, `src/links.blood`
   - `pagination`: `paginate(base_url, total_items, per_page)` → `PageSlice` list (page 1 = base URL, page N = `<base>page/N/`, one slice when `per_page == 0` or zero items) and the `paginator` map `{page, total_pages, total_items, per_page, first_url, last_url, prev_url, next_url, pages:[{page, url, current}]}`.
   - `related`: `related_indices` (shared-tag score > 0, exclude current, score desc → date desc → slug asc, limit `related_count`), `series_name`, `series_indices` (same non-empty series sorted `series_order` asc → date asc → slug asc).
   - `search`: `search_index_json(posts, pages, docs, base_url)` emits compact deterministic JSON entries `{title, url, permalink, kind, section, lang, description, excerpt, tags, date, reading_time, headings, text}` ordered posts newest first, then pages, then docs nav order; raw Markdown `text`; excludes drafts, hidden docs, and `search: false`.
   - `links`: `rewrite_md_links(html, page_url)` rewrites relative/root-relative `.md` `href`s (optionally with `#fragment`) to directory-style page URLs, resolving `./`/`../` against `page_url` and preserving fragments; ignores `http(s)://`, `mailto:`, `javascript:`. Applied only to rendered Markdown body HTML when building `page.content` (`doc_page_value_with_toc`), never to template chrome such as mirror links or `<link rel="alternate">`, and never to Markdown mirrors/llms/search `text`.
5. **Site build pipeline** — `src/build.blood`
   - `load_config` (site.yaml) → `load_templates` → `load_collection` (posts/pages) and `load_docs` (when `docs_dir` has Markdown) → filter drafts → sort posts → derive summaries/tags/related/series → build docs sections/nav/pager → render pages, blog index + pagination, tag pages + pagination, docs index/section/docs pages, search page, 404 → emit feeds, sitemap (including docs and paginated routes), robots, `llms.txt`, `llms-full.txt`, `llms-small.txt`, per-section `_llms-txt/docs*.txt` bundles, `search-index.json`, Markdown mirrors, `_headers`, `_redirects` → copy `static/`.
   - Output writer creates parent directories and writes each file once with a direct `open` + `write_all` (no per-file fsync, no temp files).
6. **Built-site audit & preview** — `src/audit.blood`, `src/serve.blood`
   - `audit_site(out_root, allow_search_script)` inspects every `.html` file for one `<h1>`, meta description, canonical (except 404), parseable JSON-LD, no executable `<script>` except `application/ld+json` (plus `search/index.html` when allowed), internal `href`/`src`/`srcset` targets, `#fragment` ids, duplicate `id`s, and mirror/llms/search-index sanity; returns `{ok, files, links_checked, problems}`.
   - `serve` builds the site then serves the output over HTTP with `std.sys.Net` + `std.sys.Fs` (in-process, no external dependency): clean URLs, exact files, `404.html` with 404, `HEAD`, correct `Content-Type` (Markdown as `text/markdown; charset=utf-8`), one request at a time, runs until interrupted.
7. **CLI** — `src/main.blood` + `src/cli.blood` + `src/scaffold.blood` + `src/bench.blood`
   - `ssg build [DIR] [-o OUT] [--drafts] [--json]`
   - `ssg serve [DIR] [-o/--out OUT] [-p/--port 8080] [--drafts] [--json]`
   - `ssg check [DIR] [--json]`, `ssg audit [DIR] [-o OUT] [--json]`, `ssg search <query> [DIR] [--json] [--kind …] [--tag …] [--limit N]`
   - `ssg new DIR` (starter site incl. docs section + `AGENTS.md`/`CLAUDE.md` + search page), `ssg new post|page|doc "Title" …`, `ssg new section "Title"`, `ssg list`, `ssg remove`, `ssg inspect [--json]`, `ssg bench [N]`, `ssg optimize-images [DIR]`, `ssg help`.
   - Future: `ssg edit` local visual editor built on the same library.

Module file names reflect the v2 contract; see `src/` for the exact current layout.

## Template context

- `site`: all `site.yaml` fields plus `title`, `description`, `base_url`, `url`, `author`, `language`, `blog_path`, `blog_title`, `docs_path`, `feed_url`, `has_docs`, `docs_url`, `docs_title`, `search_index`, `search_ui`, `toc`.
- `page`: typed fields plus arbitrary frontmatter fields: `title`, `description`, `slug`, `url`, `permalink`, `content` (trusted HTML), `excerpt`, `date`, `date_iso`, `date_rfc3339`, `date_rfc822`, `date_human`, `updated`, `reading_time`, `word_count`, `draft`, `kind`, `is_post`, `tags`, `tag_links`, `categories`, `markdown_url`, `source`, `toc`, `toc_html`, `has_toc`; docs pages add `is_doc`, `doc_section`, `doc_section_title`, `order`, `breadcrumbs`.
- `posts`: list of post summaries on home/blog/tag pages (paginated subset where applicable); `paginator` on paginated blog/tag pages.
- Post pages: `related`, `series`, `series_name`, `has_series`, `newer`/`older`.
- Docs: `docs_nav` / `docs_sections` `{title, slug, url, pages:[{title, label, url, description, order, current}]}`, `prev_doc`, `next_doc`, `docs` count on the docs index.
- `tags` / `tag`: tags index entries and current tag map (`name`, `slug`, `url`, `count`).
- Search page: server-rendered static catalog of indexed entries (plus the single inline enhancement reading `/search-index.json`).

## Roadmap notes

- **Image pipeline:** external image tools in the dev shell/scripts now; a later iteration moves resize/encode/variant generation to pure Blood (`pkg/image` plus pure-Blood codecs) so builds are dependency-free and testable with `MemFs`/in-memory images.
- **Local visual editor:** reuse the library build plan, content model, and JSON inspect output; generate previews into memory or a temp dir and serve over HTTP.
- **Incremental builds:** content-addressed manifest keyed by templates, site config, assets, and document hashes.
- **Optional agent extras:** `ssg context` / `ssg docs <topic>`, `--help --json`, feed.json, docs versioning/localization.

## Data contract for a future local visual editor

- `build_site` is pure planning + writing; an `inspect`/plan API returns the route graph, content metadata, tag graph, docs nav/sections, and output manifest as JSON.
- Frontmatter is round-trippable via YAML data; content edits are ordinary `.md` files.
- No hidden global state beyond `std.sys.Fs`; tests run on `std.sys.MemFs`.
- Preview server can call the builder into memory/temp and serve with correct `Content-Type` for HTML/Markdown/feeds/JSON.
