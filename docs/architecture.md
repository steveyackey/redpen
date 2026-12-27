# Architecture

## Goals

- **Fastest practical static blog generator in Blood:** fast cold builds, zero-JS default output, tiny inline CSS, no runtime dependencies.
- **Flexible:** YAML config and frontmatter, custom templates/layouts/partials, arbitrary frontmatter fields exposed to templates, configurable content/template/static/output directories, optional features.
- **Agent-friendly:** deterministic output, clear errors, `--json` CLI results, inspectable build plan, `llms.txt`, `llms-full.txt`, Markdown mirrors, RSS, sitemap, robots.txt, explicit AI crawler allowances.
- **Beautiful by default:** accessible, responsive, dark-mode-aware default theme with strong typography and no JavaScript.
- **Fast iteration:** `bloodtest` for reachability-based test selection, `blood test`, `blood check`, seeded tests, reproducible benchmark.
- **Editor-ready:** the site builder is a library; the CLI is a thin wrapper. A local visual editor/preview server can consume the same content model and build plan later.
- **No git submodules:** all dependencies are Blood packages via `package.blood` / `package.lock` or Nix flake inputs.

## Layers

1. **Value & utilities** — `src/value.blood`, `src/slug.blood`
   - Dynamic `Value` tree (Null, Bool, Int, UInt, Float, Str, Raw, List, Map) with ordered maps.
   - YAML → `Value`, JSON serialization, HTML/XML/URL escaping, slugs, path normalization, safe relative paths.
2. **Expression & template engine** — `src/expr.blood`, `src/template.blood`
   - Expressions are parsed once into an AST (`Expr`) and evaluated against a `Map<str, Value>` context.
   - Templates are lexed and parsed once into a `Template` AST, then reused from a `TemplateSet` cache for every page.
   - Features: `{{ escaped }}`, `{{ raw | safe }}` / `Value.Raw`, filters (`safe`, `escape`, `default`, `length`, `upper`, `lower`, `trim`, `join`, `reverse`, `first`, `last`, `replace`, `split`, `urlencode`, `json`, `truncate`), `if`/`elif`/`else`, `for` with `loop.index/index0/first/last/length` and `{% else %}`, `set`, `include`, `extends` + `block` inheritance, `raw` blocks, whitespace trim markers, comments.
3. **Content model** — `src/content.blood`
   - YAML frontmatter extraction, date normalization (ISO, RFC 3339, RFC 822, human), word count, reading time, excerpts, markdown rendering through `pkg/md` GFM with heading anchors.
   - `Doc` holds source path, URL, output path, markdown mirror path, metadata, and rendered HTML.
   - Conventions: `content/posts/*.md` → `/blog/<slug>/`; `content/pages/*.md` → `/<path>/`; `content/pages/index.md` → `/`; frontmatter `slug`, `url`/`permalink`, `template`/`layout`, `draft`, `tags`, `categories`, `aliases`, `date`, `updated`, `description`/`summary`, `excerpt`, arbitrary extra fields.
4. **Site build pipeline** — `src/build.blood`
   - `load_config` (site.yaml) → `load_templates` → `load_collection` (posts/pages) → filter drafts → sort posts → derive summaries/tags → render pages, blog index, tag pages, 404 → emit feeds, sitemap, robots, `llms.txt`, `llms-full.txt`, Markdown mirrors, `_headers`, `_redirects` → copy `static/`.
   - Output writer creates parent directories and writes each file once with a direct `open` + `write_all` (no per-file fsync, no temp files).
5. **CLI** — `src/main.blood` + CLI modules
   - `ssg build [DIR] [-o OUT] [--drafts] [--json]`
   - `ssg new DIR` scaffold a site; `ssg new post "Title"` / `ssg new page "Title"`; `ssg list`, `ssg remove`, `ssg inspect [--json]`, `ssg bench [N]`, `ssg optimize-images [DIR]`, `ssg help`.
   - Future: `ssg serve` preview server and `ssg edit` local visual editor built on the same library.

## Template context

- `site`: all `site.yaml` fields plus `title`, `description`, `base_url`, `url`, `author`, `language`, `blog_path`, `feed_url`.
- `page`: typed fields plus arbitrary frontmatter fields: `title`, `description`, `slug`, `url`, `permalink`, `content` (trusted HTML), `excerpt`, `date`, `date_iso`, `date_rfc3339`, `date_rfc822`, `date_human`, `updated`, `reading_time`, `word_count`, `draft`, `kind`, `is_post`, `tags`, `tag_links`, `categories`, `markdown_url`, `source`.
- `posts`: list of post summaries on home/blog/tag pages.
- `tags` / `tag`: tags index entries and current tag map (`name`, `slug`, `url`, `count`).
- `newer` / `older`: adjacent post summaries on post pages.
- `paginator` (planned): configurable pagination for blog/tag indexes.

## Roadmap notes

- **Image pipeline:** external image tools in the dev shell/scripts first; a later iteration moves resize/encode/variant generation to pure Blood (`pkg/image` plus pure-Blood codecs) so builds are dependency-free and testable with `MemFs`/in-memory images.
- **Local visual editor / preview server:** reuse the library build plan, content model, and JSON inspect output; generate previews into memory or a temp dir and serve over `pkg/http`.
- **Incremental builds:** content-addressed manifest keyed by templates, site config, assets, and document hashes.

## Data contract for a future local visual editor

- `build_site` is pure planning + writing; an `inspect`/plan API will return the route graph, content metadata, tag graph, and output manifest as JSON.
- Frontmatter is round-trippable via YAML data; content edits are ordinary `.md` files.
- No hidden global state beyond `std.sys.Fs`; tests run on `std.sys.MemFs`.
- Preview server can call the builder into memory/temp and serve with correct `Content-Type` for HTML/Markdown/feeds.
