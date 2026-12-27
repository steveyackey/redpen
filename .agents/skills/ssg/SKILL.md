---
name: ssg
description: Manage, write content for, theme, build, and troubleshoot this Blood static site generator (ssg) and the sites it produces. Use when a task touches site.yaml, content/posts or content/pages Markdown, templates/*.html, theme/, examples/blog/, scripts/optimize-images.sh, SEO/agentic outputs (RSS, sitemap, llms.txt, Markdown mirrors, JSON-LD, _headers), image optimization, or `ssg` CLI commands (build, new, list, remove, inspect, check, bench, optimize-images).
---

# ssg — Blood static site generator

`ssg` turns Markdown + YAML frontmatter + HTML templates into a fast, zero-JavaScript static site with strong SEO and agent-friendly outputs (RSS, sitemap, `llms.txt`, `llms-full.txt`, Markdown mirrors, JSON-LD, `_headers`, `_redirects`).

- **Generator source:** `src/*.blood` (namespace `ssg`), docs in `docs/architecture.md`, `docs/optimization.md`, `docs/testing.md`.
- **Default theme:** `theme/templates/` + `theme/static/` (inline CSS in `partials/styles.html`, canonical readable CSS in `static/style.css`).
- **Example site:** `examples/blog/` — a full site using the theme; build it to verify theme/content changes.
- **Image pipeline:** `scripts/optimize-images.sh` (also wrapped by `ssg optimize-images`).
- **Language:** Blood 0.0.25. Read the `blood` skill before editing `.blood` files; run everything inside `nix develop -c …`.

## Golden rules

- **Never edit `public/` (or any build output) by hand.** Change content, `site.yaml`, templates, or static files and rebuild.
- **No git submodules.** Dependencies are Blood packages (`package.blood` / `package.lock`) or Nix flake inputs.
- **Keep `theme/` and `examples/blog/` in sync.** `examples/blog/templates/` is a copy of `theme/templates/`; after editing a theme template, copy it over (`cp -R theme/templates/. examples/blog/templates/` and `cp theme/static/favicon.svg theme/static/style.css examples/blog/static/`).
- **`partials/styles.html` is generated from `theme/static/style.css`** (minified inside `<style>…</style>`). Edit `style.css`, then regenerate the partial (see Theming).
- **Zero executable JavaScript** in the default theme. The only `<script>` allowed is `<script type="application/ld+json">` data. No inline event handlers, no `javascript:` URLs.
- **Never weaken autoescaping.** Use `| safe` only for trusted rendered HTML (`page.content`, already `Raw`) or deliberately pre-escaped JSON-LD strings.
- **Do not commit** unless the user asks. Do not delete or rewrite user content, and preserve unknown frontmatter fields.
- **In Blood source:** no `let mut` (use `mut` parameters / `let`), run `blood check` + `blood test` after edits, use `bloodtest` for fast reachability-based runs.

## Running the CLI

From the repo, inside `nix develop`, run the CLI without installing it as `blood run -- <args>` (or `nix run . -- <args>`, or `./result/bin/ssg` after `nix build`):

```sh
nix develop -c blood run -- build examples/blog
nix develop -c blood run -- check examples/blog
nix develop -c blood run -- list examples/blog
nix develop -c blood run -- inspect examples/blog --json
nix develop -c blood run -- bench 100 --json
```

`ssg` commands:

| Command | Purpose |
| --- | --- |
| `ssg build [DIR] [-o OUT] [--drafts] [--json]` | Build a site (default `.`; output defaults to `<DIR>/public`) |
| `ssg check [DIR] [--json]` | Validate config, templates, and content without writing output |
| `ssg new DIR [--json]` | Scaffold a new starter site in `DIR` |
| `ssg new post "Title" [--draft] [DIR] [--json]` | Create `<slug>.md` in `content/posts/` with today's date |
| `ssg new page "Title" [--draft] [DIR] [--json]` | Create `<slug>.md` in `content/pages/` |
| `ssg list [DIR] [--json]` | List posts and pages |
| `ssg remove <slug\|url\|source> [DIR] [--json]` | Remove a content document (confirm before destructive use) |
| `ssg inspect [DIR] [--json]` | Show the site, content metadata, tag graph, and route plan without writing output |
| `ssg bench [N] [--json]` | Synthetic build benchmark (default 200 posts) |
| `ssg optimize-images [DIR] [--json]` | Run `scripts/optimize-images.sh` on `<DIR>/static/images` (or `<DIR>/static`) |
| `ssg version` / `ssg help` | Version / usage text |

Exit codes: `0` success, `1` build/runtime failure, `2` usage error. With `--json`, failures print `{"ok":false,"error":"…"}` on stdout.

When a command is not yet available in the current build, fall back to the library function in `src/build.blood` (`build_site`) or run `scripts/optimize-images.sh` directly.

## Content conventions

- Posts: `content/posts/*.md` → `/blog/<slug>/` (or `/<blog_path>/<slug>/`), template `post.html`.
- Pages: `content/pages/*.md` → `/<stem>/` (nested directories keep their path), template `page.html`.
- `content/pages/index.md` → `/` and is rendered with `index.html` unless its frontmatter `template`/`layout` overrides it. Without `index.md`, the home page uses `site.title` + `site.description` and an empty `page.content`.
- Outputs: `public/index.html`, `public/<url>/index.html`, Markdown mirrors at `public/<url>/index.md`, `public/blog/index.html`, `public/tags/index.html`, `public/tags/<slug>/index.html`, `public/404.html`, `public/feed.xml`, `public/sitemap.xml`, `public/robots.txt`, `public/llms.txt`, `public/llms-full.txt`, `public/_headers`, optional `public/_redirects`, plus everything from `static/`.
- Drafts (`draft: true`) are excluded unless `draft: true` in `site.yaml` or `--drafts` is passed.
- Posts are sorted newest first by `date`, then slug. Tag pages are sorted alphabetically by tag name.

### Frontmatter fields

```yaml
---
title: "Post title"                 # default: title-cased filename
date: "2026-12-10"                  # quote it; ISO, RFC 3339, or RFC 822
updated: "2026-12-18"               # optional; used for article:modified_time + JSON-LD dateModified
description: "One-sentence summary used for meta description, cards, and feeds"
excerpt: "Optional custom excerpt"  # otherwise derived from description or first paragraph
tags: [Performance, Design]         # strings; each becomes /tags/<slug>/
categories: [Engineering]
slug: "custom-slug"                 # default: filename stem
url: "/custom/path/"                # or permalink: overrides the computed URL
template: "post.html"               # or layout:; default post.html / page.html
draft: false
aliases: ["/old-path/"]             # 301 redirects emitted to _redirects
image: "https://example.com/card.png" # absolute URL; adds og:image / twitter:image / JSON-LD image
---
```

Arbitrary extra frontmatter keys are merged into `page` and usable as `page.<key>`. Body headings should start at `##` (the frontmatter title is the page `<h1>`). Use GitHub-flavored Markdown: tables, task lists, strikethrough, autolinks, fenced code with language classes, and heading anchors. Write `<!-- more -->` to mark the end of the excerpt source.

## Template cheat sheet

Templates live in `templates/` (loaded recursively; names are relative paths like `base.html`, `partials/header.html`). Syntax:

- `{{ expr }}` — HTML-escaped output. `{{ expr | safe }}` / `| raw` — unescaped. `Value.Raw` (e.g. `page.content`, `| json` output) prints raw.
- `{# comment #}`; `{% raw %}…{% endraw %}`; whitespace trim `{{-`, `-}}`, `{%-`, `-%}`.
- `{% if expr %}…{% elif expr %}…{% else %}…{% endif %}`
- `{% for post in posts %}…{% else %}…{% endfor %}` — `loop.index` (1-based), `loop.index0`, `loop.first`, `loop.last`, `loop.length`.
- `{% set x = expr %}` — adds `x` to the context for the rest of the render.
- `{% include "partials/post-card.html" %}` — renders in the current context (loop variables are visible).
- `{% extends "base.html" %}` + `{% block content %}…{% endblock %}` — child blocks override parent defaults; content outside blocks in a child is ignored; blocks can be nested.

Expressions: dotted paths (`page.title`, `site.title`, `post.date_human`, `tag.name`, `loop.index`), string/number/bool/`null` literals, `== != < <= > >=`, `and or not`, parentheses, filters. Unknown names resolve to `Null` and print empty; truthiness is empty string/list/map/0/null = false.

Filters: `safe`, `raw`, `escape`, `default(x)`, `length`, `upper`, `lower`, `trim`, `join(sep)`, `reverse`, `first`, `last`, `replace(a, b)`, `split(sep)`, `urlencode`, `json`, `truncate(n)`. Filters bind tighter than comparisons (`posts | length == 1` works; parenthesize when in doubt).

Limitations to remember: **no string concatenation, arithmetic, list literals, or `in` operator** in expressions; build URLs from provided fields (`page.url`, `page.permalink`, `post.url`, `tag_links[].url`) or with `{% if page.permalink %}{{ page.permalink }}{% else %}{{ site.base_url }}{{ page.url }}{% endif %}`. In string literals only `\n \r \t \\ \" \'` are escapes (`"\\u003c"` yields `\u003c`).

### Context

- `site`: every `site.yaml` key plus `title`, `description`, `base_url`, `url`, `author`, `language`, `blog_path`, `feed_url` (absolute, or empty when `feed_path` is empty).
- `page`: frontmatter extras plus `title`, `description`, `slug`, `url` (root-relative, trailing slash), `permalink` (absolute; **absent on synthetic pages**), `content` (trusted HTML, Raw), `excerpt`, `date_iso`, `date_rfc3339`, `date_rfc822`, `date_human`, `updated` (ISO or empty), `reading_time`, `word_count`, `draft`, `kind` (`"post"`/`"page"`), `is_post`, `tags`, `tag_links` (`{name, slug, url}`), `categories`, `markdown_url` (`/blog/<slug>/index.md` or empty), `source`.
- `posts`: post summaries on `index.html`, `blog.html`, `tag.html` — `title`, `description`, `slug`, `url`, `permalink`, `excerpt`, `date_iso`, `date_rfc3339`, `date_human`, `reading_time`, `word_count`, `draft`, `tags`, `tag_links`, `categories`, `kind`.
- `tags` (`tags.html`): list of `{name, slug, url, count}`; `tag` (`tag.html`): the current `{name, slug, url, count}`.
- `newer` / `older` (`post.html`): adjacent post summaries or `Null`.
- Synthetic pages (`blog.html`, `tags.html`, `tag.html`, `404.html`, home without `index.md`) have `title`, `description`, `url`, `content` (Raw empty), `is_post` (false) — no `permalink`/`markdown_url`/`date_*`. Use `| default(...)` for descriptions.

### JSON-LD (and why the chain is long)

`<script type="application/ld+json">` is raw text: HTML entities are **not** decoded inside it. Emit values with:

```html
{{ page.title | json | replace("<", "\\u003c") | safe }}
```

`| json` produces a quoted, JSON-escaped Raw string; `replace` turns `<` into `\u003c` so `</script>` can never break out; `| safe` prints it unescaped. Never write `{{ value }}` (HTML-escaped) or `{{ value | json }}` without the `<` replacement inside JSON-LD. `base.html` emits `BlogPosting` for `page.is_post` and `WebSite` otherwise.

## Theming

- `theme/templates/`: `base.html`, `index.html`, `blog.html`, `post.html`, `page.html`, `tag.html`, `tags.html`, `404.html`, `partials/header.html`, `partials/footer.html`, `partials/post-card.html`, `partials/styles.html`.
- `base.html` owns the document head (title, description, canonical, theme-color, favicon, RSS + Markdown alternates, Open Graph, Twitter card, article meta, JSON-LD), the skip link, header/footer includes, and `<main id="main">`. Each page template provides exactly one `<h1>` inside `{% block content %}`.
- `theme/static/style.css` is the readable canonical stylesheet (~8 KB, system fonts, light/dark via `prefers-color-scheme`, focus-visible, `.post-list`/`.post-card`, `.tags`/`.tag`, `.prose` code/tables/quotes, footer). `partials/styles.html` embeds its minified form inline. Regenerate it after editing `style.css`:

```sh
perl -0pe 's{/\*.*?\*/}{}gs; s/\s+/ /g; s/ *([{};,>]) */$1/g; s/;}/}/g; s/: /:/g; s/^\s+//g' theme/static/style.css > /tmp/ssg-style.min.css
{ printf '<style>'; cat /tmp/ssg-style.min.css; printf '</style>\n'; } > theme/templates/partials/styles.html
cp theme/templates/partials/styles.html examples/blog/templates/partials/styles.html
```

- `theme/static/favicon.svg` is linked as `/favicon.svg`; every site needs `static/favicon.svg` (and `static/style.css` is included in `examples/blog/static/` for users who prefer an external stylesheet).
- New themes/sites can copy `theme/templates` + `theme/static` and edit; keep the partial include `{% include "partials/styles.html" %}` or switch `base.html` to `<link rel="stylesheet" href="/style.css">`.
- Accessibility/SEO checklist for template changes: `<html lang>`, charset, viewport, single `<h1>`, landmarks (`header`/`nav`/`main`/`footer`), skip link, `:focus-visible`, contrast in both schemes, `aria-label` on navs/tag lists, `aria-hidden` on decorative separators, canonical + meta description on every page, `noindex` on 404, no executable JS, no third-party requests.

## SEO and agentic outputs

The builder emits these automatically (toggle in `site.yaml`):

- `feed.xml` — RSS 2.0 with `content:encoded`, categories, absolute URLs, RFC 822 dates.
- `sitemap.xml`, `robots.txt` (allows `*` and, when `allow_ai_crawlers: true`, GPTBot, ClaudeBot, PerplexityBot, Google-Extended, etc.).
- `llms.txt` (llmstxt.org-style index) and `llms-full.txt` (all post/page Markdown).
- Markdown mirror next to every page (`…/index.md`) plus `<link rel="alternate" type="text/markdown">`; the theme links "Read as Markdown".
- `_headers` for Cloudflare Pages/Netlify: security headers, `text/markdown; charset=utf-8` for mirrors, `text/plain` for `llms*.txt`; `_redirects` for frontmatter `aliases`.
- JSON-LD (`BlogPosting` / `WebSite`), Open Graph, Twitter cards, `article:published_time` / `article:modified_time` / `article:tag`.

When adding content, write a real `description` (used in meta, cards, feeds, `llms.txt`), quote dates, and prefer absolute `image` URLs.

## Image optimization workflow

1. Put original PNG/JPEG files in `static/images/` (or any folder under `static/`).
2. Run the pipeline (inside `nix develop`, where ImageMagick, cwebp, avifenc, oxipng, pngquant, jpegoptim are on PATH):

```sh
scripts/optimize-images.sh                      # static/images or static; max width 1600
scripts/optimize-images.sh -w 1200 -q 80 static/images
scripts/optimize-images.sh --no-avif --dry-run static/images
nix develop -c ssg optimize-images [SITE_DIR]  # CLI wrapper: <SITE_DIR>/static/images (or static)
```

`ssg optimize-images` takes the **site root**, resolves `static/images` (falling back to `static`), and runs the script with no extra flags; call the script directly for `--max-width`, `--quality`, `--dry-run`, `--force`, etc.

3. The script resizes originals wider than `--max-width` in place (ImageMagick), losslessly optimizes originals (oxipng for PNG, pngquant fallback; jpegoptim for JPEG), then writes `.webp` (cwebp) and `.avif` (avifenc) next to each source. Derivatives newer than their source are skipped, so re-runs are idempotent; `--force` regenerates. Missing tools are reported and skipped.
4. Reference images responsively in Markdown/HTML, with explicit dimensions and lazy loading for non-LCP images:

```html
<picture>
  <source srcset="/images/hero.avif" type="image/avif">
  <source srcset="/images/hero.webp" type="image/webp">
  <img src="/images/hero.jpg" alt="Describe the image" width="1600" height="900" loading="lazy" decoding="async">
</picture>
```

SVG files are not touched by the script. Always commit/keep the originals; the derivatives are regenerable.

## Configuration (`site.yaml`)

| Key | Default | Notes |
| --- | --- | --- |
| `title`, `description`, `author`, `language` | `"My Site"`, `""`, `""`, `"en"` | Site metadata and `<html lang>` |
| `base_url` (or `url`) | `""` | Absolute site origin, e.g. `https://example.com` (no trailing slash) |
| `posts_dir` / `pages_dir` | `content/posts` / `content/pages` | Markdown collections |
| `templates_dir` / `static_dir` / `output_dir` | `templates` / `static` / `public` | Paths relative to site root |
| `blog_path` | `blog` | URL prefix for posts and the blog index; empty disables the blog index |
| `feed_path` | `feed.xml` | Empty disables the feed |
| `excerpt_length` | `240` | Auto-excerpt length in bytes |
| `drafts` | `false` | Include drafts in builds |
| `sitemap`, `robots`, `llms`, `markdown_mirrors`, `headers_file` | `true` | Toggle generated outputs |
| `allow_ai_crawlers` | `true` | Explicit AI crawler allows in `robots.txt` |

## Testing and verification

```sh
nix develop -c blood check
nix develop -c blood test
nix develop -c bloodtest              # fast reachability-based selection
nix develop -c blood lint
nix develop -c blood test --release
nix develop -c nix flake check -L
nix develop -c ssg build examples/blog
```

After theme/example changes, verify the built example (`examples/blog/public`): every page has one `<h1>`, title/description/canonical, valid JSON-LD (parse each `<script type="application/ld+json">` with `json.loads`), no executable scripts, no broken root-relative links, and that `feed.xml`, `sitemap.xml`, `llms.txt`, `llms-full.txt`, `_headers`, Markdown mirrors, and static files exist. Tests must stay deterministic: no network, no wall-clock timestamps in output, fixed dates.

## File management safety

- Generator logic belongs in `src/` and is owned by generator work; theme/site tasks should not edit `src/*.blood`, `flake.nix`, `package.blood`, `package.lock`, or `docs/*.md` unless the task explicitly says so.
- Treat `.claude/skills/blood` and `.agents/skills/blood` as managed symlinks (dev shell owns them). `.claude/skills/ssg` symlinks to `../../.agents/skills/ssg`.
- When scaffolding a new site, copy templates/static rather than symlinking into this repo.
- Confirm before `ssg remove` or any bulk delete; never delete `static/` originals or user posts to "fix" a build.
- Keep `examples/blog/` a working showcase: build it before finishing and fix broken links rather than removing content.
