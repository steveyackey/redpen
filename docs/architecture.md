# Architecture

## Goals

- **Fast:** fast cold builds, plain HTML output, tiny inline CSS, one self-contained binary.
- **Flexible:** YAML config and frontmatter, custom templates/layouts/partials, arbitrary frontmatter fields exposed to templates, configurable content/template/static/output directories, optional features, docs mode with editorial navigation and virtual sections, blog parity (tags/topics/archive/`list_posts`), safe manifest-based pruning, opt-in raw HTML for trusted content.
- **Agent-friendly:** deterministic output, clear errors, `--json` CLI results, inspectable build plan, `llms.txt` (including home page), `llms-full.txt`, `llms-small.txt`, per-section docs bundles, `search-index.json`, `redpen search`, Markdown mirrors, RSS, sitemap, robots.txt, explicit AI crawler allowances, HTML-only `.md` link rewriting, `.redpen-manifest.json`.
- **Good default theme:** accessible, responsive, dark-mode-aware, and plain HTML and CSS; JavaScript is opt-in (`search_ui: true` for `/search/`, `page_script: true` for the page script).
- **Fast iteration:** `bloodtest` for reachability-based test selection, `blood test`, `blood check`, seeded tests, reproducible benchmark, built-site `redpen audit`, in-process `redpen serve` preview.
- **Editor-ready:** the site builder is a library; the CLI is a thin wrapper. A local visual editor can consume the same content model and build plan later.
- **No git submodules:** all dependencies are Blood packages via `package.blood` / `package.lock` or Nix flake inputs.

## Layers

1. **Value & utilities:** `src/value.blood`, `src/slug.blood`, `src/text.blood` (ASCII/search/escaping helpers), `src/dates.blood` (the one date parser, shared by frontmatter and the `date` filter)
   - Dynamic `Value` tree (Null, Bool, Int, UInt, Float, Str, Raw, List, Map) with ordered maps; `Raw` marks trusted HTML.
   - YAML to `Value` conversion, JSON serialization, HTML/XML/URL escaping, slugs, path normalization, safe relative paths.
2. **Expression & template engine:** `src/expr.blood` (parser, evaluator), `src/filters.blood`, `src/template.blood`
   - Expressions are parsed once into an AST (`Expr`) and evaluated against a `Map<str, Value>` context. v2 adds arithmetic (`+ - * / %`, unary minus, parentheses), `~` text concatenation, `in` membership, `expr[index]` indexing, map literals via `items`/filters, and filters `date`, `slugify`, `sort`/`sort_by`, `limit`, `slice`, `where`, `unique`, `items` (existing filters remain).
   - Templates are lexed and parsed once into a `Template` AST, then reused from a `TemplateSet` cache for every page. For loops support lists and maps (`for key, value in map`, insertion order), `loop.*`, and `{% else %}`; includes accept `with key=expr` arguments and optional `only`; inheritance uses `extends` + `block`. Inheritance/include depth is capped (64). Errors remain `TemplateError`, with line info where practical.
   - Missing variables resolve to `Null` and render empty (no strict mode); unknown filters are template errors.
3. **Content model, TOC, shortcodes, code meta:** `src/content.blood`, `src/code_meta.blood`, `src/toc.blood`, `src/shortcodes.blood`, `src/highlight.blood`
   - YAML frontmatter extraction, date normalization (ISO, RFC 3339, RFC 822, human), word count, reading time, excerpts, markdown rendering through `pkg/md` GFM with heading anchors, plus pure-Blood syntax highlighting for language-tagged fences.
   - `render_markdown_with(body, unsafe_html, templates)` adds custom components and selects `md.Options.unsafe_html`; `render_markdown(body)` stays escaped (`false`). Raw HTML is opt-in per document (`raw_html: true`) or build (`allow_raw_html: true`, trusted content only). `load_collection_with`/`load_docs_with` accept the flag; `load_collection`/`load_docs` delegate with `false`. Shortcodes, highlighting, and TOC still run for unsafe-HTML documents.
   - Singular frontmatter `tag` merges into `Doc.tags` (appended if non-empty/not present; `tags` order preserved); `tagColor`/`readTime` remain extras on `page.*`.
   - `Doc` holds source path, URL, output path, markdown mirror path, metadata, rendered HTML, `toc: Vec<TocEntry>`, and `kind` (`.Post`/`.Page`/`.Doc`).
   - `load_docs(root, docs_dir, docs_path, excerpt_len)` maps `content/docs/**/*.md` to `/<docs_path>/...` directory URLs (root `index.md` becomes `/<docs_path>/`, section `index.md` becomes `/<docs_path>/<section>/`), default template `doc.html`, `kind: .Doc`, honoring `url`/`slug`, `draft`, `toc`, `aliases`, `tags`, `order`, `sidebar_label`, `hidden`/`sidebar`, `section_title`/`section_order`, `llms`, `search`.
   - `src/code_meta.blood`: parses fenced code info `lang title="…"` (single/double/unquoted `title=`), strips metadata before Markdown rendering and highlighting, and produces `<figure class="code-frame"><figcaption class="code-title">escaped title</figcaption><pre>…</pre></figure>` frames, tying each title to its own block with a marker line rather than by position; untitled fences unchanged. Titles are HTML-escaped and UTF-8 safe.
   - `src/toc.blood`: `toc_from_html` extracts `h2` through `h6` with `id` (decoding entities, fallback slug from title); `toc_to_value` produces `{level, id, title, url}` with `<page_url>#<id>`; `toc_html` renders trusted `<nav class="toc" aria-label="On this page">` (empty when no entries).
   - `src/shortcodes.blood`: preprocesses Markdown source and postprocesses rendered HTML (called from `render_markdown`, depth-limited for nested blocks, skipping fenced code). Supports `callout` (note/tip/info/warning/danger, optional title), `figure` (src/alt/caption/width/height/loading; relative/http/https only; lazy + async decoding by default), `details` (summary), `kbd`, plus `link-card` (`<a class="link-card">`), `card` (`<article class="card">`, block or self-closing), `cards` (`<div class="cards">` recursive wrapper), and `steps` (`<div class="steps">` wrapper); attributes escaped, `href`/`src` relative/http/https only, unknown shortcodes left literal/escaped. Applies to rendered HTML only; raw Markdown mirrors/llms/search text stay as written.
4. **Build helpers:** `src/pagination.blood`, `src/related.blood`, `src/search.blood`, `src/links.blood`
   - `pagination`: `paginate(base_url, total_items, per_page)` returns a `PageSlice` list (page 1 = base URL, page N = `<base>page/N/`, one slice when `per_page == 0` or zero items) and the `paginator` map `{page, total_pages, total_items, per_page, first_url, last_url, prev_url, next_url, window, pages:[{page, url, current}]}`.
   - `related`: `related_indices` (shared-tag score > 0, exclude current, score desc, then date desc, then slug asc, limit `related_count`), `series_name`, `series_indices` (same non-empty series sorted `series_order` asc, then date asc, then slug asc).
   - `search`: `search_index_json(posts, pages, docs, base_url)` emits compact deterministic JSON entries `{title, url, permalink, kind, section, lang, description, excerpt, tags, date, reading_time, headings, heading_ids, text}` ordered posts newest first, then pages (home page first when `content/pages/index.md` exists), then docs nav order; raw Markdown `text`; excludes drafts, hidden docs, and `search: false`.
   - `links`: `rewrite_md_links(html, page_url)` rewrites relative/root-relative `.md` `href`s (optionally with `#fragment`) to directory-style page URLs, resolving `./`/`../` against `page_url` and preserving fragments; ignores `http(s)://`, `mailto:`, `javascript:`. Applied only to rendered Markdown body HTML when building `page.content` (`doc_page_value_with_toc`), never to template chrome such as mirror links or `<link rel="alternate">`, and never to Markdown mirrors/llms/search `text`.
   - Blog parity data (`src/taxonomy.blood`): `posts_by_year` groups published posts `{year, posts}` (year desc, posts newest-first) for home and `list_posts: true` pages; `topics` config groups `{slug, name, tags}` collect posts matching any tag (case-sensitive, post order kept) into `{name, slug, url, count, tags}`; `list_posts` pages also receive all published `posts`. `/topics/` (`topics.html`) and `/topics/<slug>/` (`topic.html`) render when topics and templates exist.
5. **Site build pipeline:** `src/build.blood` (`load_site` derives a `SiteBuild`, then `run_jobs` runs one job per output on all cores; each job has its own `SiteOutput`, and they are merged in job order, so results never depend on timing), `src/config.blood`, `src/page_values.blood` (template values), `src/docs_nav.blood`, `src/taxonomy.blood`, `src/feeds.blood` (RSS, sitemap, robots, headers, redirects), `src/llms.blood`, `src/output.blood` (writer, validation, manifest)
   - Everything is loaded and validated before the output directory is touched: a URL that escapes it, or two documents (or a document and a generated page) with the same output path, fail the build instead of losing a page.
   - `load_config` (site.yaml, including `allow_raw_html` and `topics`), then `load_templates`, then `load_collection_with` (posts/pages) and `load_docs_with` (when `docs_dir` has Markdown, with `allow_raw_html`), then filter drafts, then sort posts, then derive summaries/tags/related/series, `posts_by_year`, topic groups, then build docs sections/nav/pager from all source folders (virtual sections without `index.md` fall back to derived title/order and first visible doc URLs), then render pages (including `list_posts` pages and archive), blog index + pagination, tag pages + pagination, topic index + topic pages, docs index/section/docs pages, search page, 404, then emit feeds, sitemap (including docs, topic, and paginated routes), robots, `llms.txt` (home included), `llms-full.txt`, `llms-small.txt`, per-section `_llms-txt/docs*.txt` bundles, `search-index.json` (home first among pages), Markdown mirrors, `_headers`, `_redirects`, then copy `static/`.
   - **Manifest prune:** the writer records every output relative path written this build (HTML, mirrors, feeds, sitemap, robots, llms files, bundles, search index/page, headers, redirects, static files) and writes deterministic `.redpen-manifest.json` (manifest itself excluded). Before/with the build it reads the previous manifest and deletes prior paths not written this build: files only, unsafe paths rejected, missing paths ignored, unknown files (for example `CNAME`) never touched. Drafts are filtered before any route/output generation, so they never appear in HTML, listings, RSS, sitemap, search, llms, or `_redirects`.
   - Output writer creates parent directories and writes each file once with a direct `open` + `write_all` (no per-file fsync, no temp files).
6. **Built-site audit & preview:** `src/audit.blood`, `src/serve.blood`
   - `audit_site(out_root, allow_search_script)` inspects every `.html` file for one `<h1>`, meta description, canonical (except 404), parseable JSON-LD, no executable `<script>` except `application/ld+json` (plus `search/index.html` when allowed), internal `href`/`src`/`srcset` targets, `#fragment` ids, duplicate `id`s, and mirror/llms/search-index sanity; returns `{ok, files, links_checked, problems}`.
   - `src/preview.blood` holds a site in memory (`Preview`): a route table from output path to build job, rendering on request, and refresh from changed files. `serve` is the HTTP layer over it (`std.sys.Net`, in-process): clean URLs, static files from the static directory, `404.html` with 404, `HEAD`, correct `Content-Type` (Markdown as `text/markdown; charset=utf-8`), and server-sent events at `/_redpen/events`. The reload script is added to responses only, never to built output. With `-o`, `serve` builds once and serves those files unchanged. Requests are answered one at a time; connections are polled, so an idle one does not block the rest.
7. **CLI:** `src/main.blood` + `src/cli.blood` (dispatch, shared helpers) + `src/cli_site.blood` (build/serve/edit/check/audit) + `src/cli_images.blood` (optimize-images) + `src/cli_content.blood` (new/list/remove/search) + `src/cli_inspect.blood` + `src/scaffold.blood` (text in `src/scaffold_assets.blood`) + `src/skill.blood` + `src/bench.blood` + `src/update.blood`
   - `redpen build [DIR] [-o OUT] [--drafts] [--json]`
   - `redpen serve [DIR] [-o/--out OUT] [-p/--port 8080] [--drafts] [--json]`
   - `redpen check [DIR] [--json]`, `redpen audit [DIR] [-o OUT] [--strict] [--json]`, `redpen search <query> [DIR] [--json] [--kind …] [--tag …] [--limit N]`
   - `redpen new DIR` (starter site incl. docs section + `AGENTS.md`/`CLAUDE.md` + search page), `redpen new post|page|doc "Title" …`, `redpen new section "Title"`, `redpen list`, `redpen remove`, `redpen inspect [--json]`, `redpen bench [N]`, `redpen optimize-images [DIR]`, `redpen help`.
   - `redpen edit [DIR] [-p PORT] [--host [ADDR]] [--allowed-hosts NAMES] [--no-open] [--json]` (`src/cli_listen.blood` plans the address, token, and printed links)
8. **Visual editor:** `src/editor.blood` (HTTP API over the live `Preview`), `src/edit_blocks.blood` (maps each rendered block to its source lines), `src/editor_labels.blood` (site-wide tag and category changes), `editor/` (browser side, embedded as `src/editor_embed.blood` by `scripts/sync-editor.sh`)
   - The page being edited is the site's own page. A save replaces only the source lines of changed blocks and is refused when the file changed since it was opened.
   - The API answers loopback `Host`/`Origin` only and needs the `X-Redpen-Edit: 1` header, so other websites cannot reach it.
9. **Components and images:** `src/components.blood` (`templates/components/NAME.html` as shortcodes, with a field description for the editor), `src/images.blood` (`<picture>` around images with smaller copies), `src/optimize.blood` (turn, scale, recompress)

Module file names reflect the v2/v3 contracts (`roadmap-v2.md`, `roadmap-v3.md`); see `src/` for the exact current layout.

## Template context

- `site`: all `site.yaml` fields plus `title`, `description`, `base_url`, `url`, `author`, `language`, `blog_path`, `blog_title`, `docs_path`, `feed_url`, `has_docs`, `docs_url`, `docs_title`, `search_index`, `search_ui`, `toc`, `allow_raw_html`, `topics`.
- `page`: typed fields plus arbitrary frontmatter fields: `title`, `description`, `slug`, `url`, `permalink`, `content` (trusted HTML), `excerpt`, `date`, `date_iso`, `date_rfc3339`, `date_rfc822`, `date_human`, `updated`, `reading_time`, `word_count`, `draft`, `kind`, `is_post`, `tags`, `tag_links`, `categories`, `markdown_url`, `source`, `toc`, `toc_html`, `has_toc`; docs pages add `is_doc`, `doc_section`, `doc_section_title`, `order`, `breadcrumbs`. Extras like `readTime`/`tagColor` stay available as `page.<key>`.
- `posts`: list of post summaries on home/blog/tag pages (paginated subset where applicable) and on `list_posts: true` pages (all published); `paginator` on paginated blog/tag pages.
- `posts_by_year`: `{year, posts}` list on home, `list_posts: true`, and archive pages.
- `topics`: `{name, slug, url, count, tags}` list on home, `list_posts: true`, and `/topics/`; `topic` + `tags` + filtered `posts` on `/topics/<slug>/`.
- Post pages: `related`, `series`, `series_name`, `has_series`, `newer`/`older`.
- Docs: `docs_nav` / `docs_sections` `{title, slug, url, collapsed, pages:[{title, label, url, description, order, current}]}`, `prev_doc`, `next_doc`, `docs` count on the docs index. Virtual sections (no `index.md`) derive title/order and point `url` at the first visible doc.
- `tags` / `tag`: tags index entries and current tag map (`name`, `slug`, `url`, `count`).
- Search page: server-rendered static catalog of indexed entries (plus the single inline script reading `/search-index.json`); includes the home page when `content/pages/index.md` exists.

## Roadmap notes

- **Contract:** current v3 behavior is specified in [`roadmap-v3.md`](roadmap-v3.md); [`roadmap-v2.md`](roadmap-v2.md) is historical.
- **Image pipeline:** external image tools in the dev shell/scripts now; a later iteration moves resize/encode/variant generation to pure Blood (`pkg/image` plus pure-Blood codecs) so builds are dependency-free and testable with `MemFs`/in-memory images.
- **Local visual editor:** reuse the library build plan, content model, and JSON inspect output; preview through `Preview`, which already renders unsaved text and reports changes.
- **Incremental builds:** content-addressed manifest keyed by templates, site config, assets, and document hashes. `.redpen-manifest.json` is the output-path manifest seam; the next extension can add content hashes to skip unchanged renders.

## Data contract for the visual editor

- `build_site` is pure planning + writing; an `inspect`/plan API returns the route graph, content metadata, tag graph, docs nav/sections, and output manifest as JSON.
- Frontmatter is round-trippable via YAML data; content edits are ordinary `.md` files.
- No hidden global state beyond `std.sys.Fs`; tests run on `std.sys.MemFs`.
- `Preview` (`src/preview.blood`) is the editor's engine:
  - `Preview.open(root, drafts)`, then `Preview.render(mut p, "blog/hello/index.html")` for any output, byte-identical to a build.
  - `Preview.source_of(p, output)` maps a page to its Markdown file; `serve` sends it as `X-Redpen-Source`.
  - `preview_set_text(mut p, "content/posts/hello.md", text)` shows unsaved text (also for files that do not exist yet) and `preview_clear_text` goes back to disk. Neither writes. Follow with `refresh_touched`, or `refresh` when a file is added or removed.
  - `refresh` returns `Unchanged`, `Styles`, or `Pages`; `version` counts changes and `error` holds the current build error.
- `answer` in `src/serve.blood` calls `check_access` before it looks at a route, so a new route is covered. A route that writes must also ask for the `X-Redpen-Edit` header, as `editor_reply` does.

## Who may reach the server

`src/access.blood` decides about every request from its head, before the body is read. `edit` writes files, so it is the one that needs protection; `serve` only keeps the host check.

| Threat | Answer |
| --- | --- |
| A website makes the browser send requests to the editor | `Origin` must be this server. The API also needs `X-Redpen-Edit`, which other websites cannot send. The cookie is `SameSite=Strict` |
| A website points its own name at `127.0.0.1` (DNS rebinding) | `Host` must be a loopback name, an IP address, or a name in `--allowed-hosts`. Allowing every name is not possible |
| Someone else in the network, or on the same forwarding service | Beyond loopback, or once a name is allowed, every route needs a session. So does a loopback request with a trace of a forwarder (`X-Forwarded-*`, `Forwarded`, `Via`, and similar) |
| A stranger's page under a shared suffix such as `.app.github.dev` | `Origin` must equal `Host`. When the forwarder writes `localhost` there, it must equal `X-Forwarded-Host` or an exact allowed name |
| Guessing the token | 128 random bits, or at least 16 characters chosen by the user. Hashes are compared in constant time. With a chosen token, ten wrong tries pause new sign-ins for a minute; someone in the network can cause that pause on purpose, but open sessions go on |
| The token leaks | The link trades it for a cookie and leads to an address without it. The cookie is `Secure` when the forwarder sends `X-Forwarded-Proto: https`. It is never in program arguments, JSON output, or error pages. A new start makes a new token and session |
| Slow or broken clients | One loop collects requests and sends replies as each connection is ready. A head may have 64 KiB, a body 64 MiB with a session and 64 KiB without. Of 200 connections, the oldest one without a session makes room for a new one. A stranger's request must arrive within 10 seconds. Replies waiting for their clients may take 256 MiB together |

Not covered: someone who signed in can change everything the editor can, including HTML and scripts where the site allows them. redpen does not encrypt traffic. A forwarder that says `localhost` and leaves no trace cannot be told from a local browser unless `--allowed-hosts` is given.
