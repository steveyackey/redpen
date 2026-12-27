# ssg

A fast, beautiful, zero-JavaScript static site generator written in [Blood](https://github.com/steveyackey/blood).

`ssg` turns Markdown and YAML frontmatter into a complete static site: semantic HTML with a tiny inline stylesheet, RSS, sitemap, `robots.txt`, JSON-LD, Open Graph, and agent-friendly outputs (`llms.txt`, `llms-full.txt`, and Markdown mirrors next to every page). It is designed to be pleasant for people, cheap for servers, legible to software agents, and fast enough that a cold build feels instant.

```sh
nix develop          # Blood compiler, image tools, bloodtest
ssg new my-site      # scaffold a starter site
cd my-site
ssg build            # write public/
```

## Features

- **Zero JavaScript by default.** No client framework, no hydration, no third-party requests. The only `<script>` in the default theme is a JSON-LD data block.
- **Fast by construction.** Templates are parsed once into a cached AST, Markdown is rendered once per document, summaries and tag buckets are reused, and each output file is written exactly once.
- **Markdown + YAML frontmatter.** GitHub-flavored Markdown with heading anchors, tables, task lists, strikethrough, autolinks, and fenced code blocks. Language-tagged code blocks are syntax-highlighted at build time with `pkg/syntax` (zero JavaScript); unsupported languages stay escaped plain text.
- **Flexible templates.** `{{ escaped }}` output, filters, `if`/`elif`/`else`, `for` loops with `loop.*`, `set`, `include`, `extends` + `block` inheritance, raw blocks, whitespace trim markers, and comments.
- **SEO and agentic SEO built in.** Canonical URLs, meta descriptions, Open Graph, Twitter cards, `article:*` metadata, JSON-LD (`BlogPosting` / `WebSite`), RSS 2.0 with full content, sitemap, `robots.txt` with explicit AI crawler allowances, `llms.txt`, `llms-full.txt`, Markdown mirrors with `<link rel="alternate" type="text/markdown">`, `_headers`, and `_redirects`.
- **Accessible, Lighthouse-friendly default theme.** System fonts, inline CSS (no render-blocking request), light/dark via `prefers-color-scheme`, skip link, landmarks, visible focus styles, contrast-checked colors, readable measure, responsive layout.
- **Image pipeline.** `scripts/optimize-images.sh` (and `ssg optimize-images`) resizes originals, optimizes them losslessly, and emits WebP + AVIF derivatives using ImageMagick, libwebp, libavif, oxipng/pngquant, and jpegoptim.
- **Agent-friendly CLI.** Deterministic output, clear errors, `--json` results, `inspect`, `check`, `bench`.
- **Library first.** `build_site` is a plain library function; the CLI is a thin wrapper, ready for a preview server and local visual editor later.
- **No git submodules.** All dependencies are Blood packages (`package.blood` / `package.lock`) or Nix flake inputs.

## Quick start

Requirements: Nix with flakes enabled. Everything else comes from the dev shell.

### Install the CLI from the flake (no clone)

The flake exposes `ssg` as `packages.default`, so you can use or install it straight from GitHub without cloning this repository:

```sh
# Run once without installing
nix run github:steveyackey/ssg -- --help
nix run github:steveyackey/ssg -- new my-site
nix run github:steveyackey/ssg -- build my-site

# Ephemeral shell with `ssg` on PATH
nix shell github:steveyackey/ssg -c ssg --help

# Install permanently into your Nix profile
nix profile install github:steveyackey/ssg
ssg --version
ssg new my-site
ssg build my-site
```

`blood-nix` and all Blood package dependencies are pinned by the flake (`flake.lock` + `pkgCacheHash`), so no local Blood toolchain or `blood pkg` setup is needed. To update later, run `nix profile upgrade` (or reinstall from the flake); inspect installed packages with `nix profile list`.

### Work on ssg from this repository

```sh
nix develop                                   # enter the dev shell (Blood, image tools, bloodtest)

blood run -- new my-site                      # scaffold a site (site.yaml, content/, templates/, static/)
blood run -- build my-site                    # render the site into my-site/public/
blood run -- bench 100                        # synthetic benchmark
blood test                                    # run the test suite
bloodtest                                     # fast, reachability-based test selection
```

In the rest of this README, commands are written as `ssg …`. From this repository you can run them in any of these ways:

```sh
blood run -- build examples/blog              # run the package entry directly (no build step)
nix run . -- build examples/blog              # build and run via the flake
nix build && ./result/bin/ssg build examples/blog   # release binary
# or put the binary on your PATH:
export PATH="$PWD/result/bin:$PATH" && ssg build examples/blog
```

The example blog lives in [`examples/blog/`](examples/blog/):

```sh
blood run -- build examples/blog              # output in examples/blog/public/
python3 -m http.server -d examples/blog/public 8000
```

## CLI reference

Commands accept a site directory `DIR` (default `.`) and print human-readable output, or JSON with `--json`.

```text
Usage: ssg <command> [options]

Commands:
  build [DIR] [-o OUT] [--drafts] [--json]    Build the site
  check [DIR] [--json]                        Validate config, templates and content
  new DIR [--json]                            Create a new starter site
  new post "Title" [--draft] [DIR] [--json]   Create a Markdown post
  new page "Title" [--draft] [DIR] [--json]   Create a Markdown page
  list [DIR] [--json]                         List posts and pages
  remove <slug|url|source> [DIR] [--json]     Remove a content file
  inspect [DIR] [--json]                      Show site, content and route plan
  bench [N] [--json]                          Benchmark a synthetic build (default 200)
  optimize-images [DIR] [--json]              Run scripts/optimize-images.sh
  version | --version                         Print version
  help | -h | --help                          Show this help

Options:
  -o, --out DIR   Write output to DIR instead of site.yaml output_dir
  --drafts        Include draft posts and pages in the build
  --json          Print machine-readable JSON
```

| Command | Description |
| --- | --- |
| `ssg build [DIR] [-o OUT] [--drafts] [--json]` | Build the site rooted at `DIR` (default `.`) into `<DIR>/public` or `OUT`. `--drafts` includes documents with `draft: true`; `--json` prints machine-readable stats (`ok`, `pages`, `posts`, `tags`, `files`, `bytes`, `duration_ns`, `output`). |
| `ssg check [DIR] [--json]` | Validate `site.yaml`, templates, and content without writing output. |
| `ssg new DIR [--json]` | Scaffold a new starter site in `DIR`: `site.yaml`, `content/posts/hello-world.md`, `content/pages/about.md`, templates, `static/style.css`, and `static/favicon.svg`. |
| `ssg new post "Title" [--draft] [DIR] [--json]` | Create `content/posts/<slug>.md` with frontmatter (`title`, today's date, `draft`, `tags: []`, `description: ""`) and a placeholder body. Fails if the file already exists. |
| `ssg new page "Title" [--draft] [DIR] [--json]` | Create `content/pages/<slug>.md` the same way. |
| `ssg list [DIR] [--json]` | List posts and pages with their URLs and metadata. |
| `ssg remove <slug\|url\|source> [DIR] [--json]` | Remove a content document identified by slug, URL, or source path. |
| `ssg inspect [DIR] [--json]` | Print the site, content metadata, tag graph, and route plan without writing output. |
| `ssg bench [N] [--json]` | Generate `N` synthetic posts in a temporary directory and build them; reports duration, posts/sec, files, and bytes. |
| `ssg optimize-images [DIR] [--json]` | Run `scripts/optimize-images.sh` (found in the site, else the repository root) on `<DIR>/static/images`, or `<DIR>/static` when there is no `images/` folder. |
| `ssg version`, `ssg --version` | Print the CLI version. |
| `ssg help`, `ssg -h`, `ssg --help` | Show usage. |

Exit codes: `0` success, `1` build/runtime failure, `2` usage error. Errors are written to stderr; with `--json`, failures are emitted as `{"ok":false,"error":"…"}` on stdout.

## Content and frontmatter

### Where content lives

| Source | URL | Template |
| --- | --- | --- |
| `content/posts/<slug>.md` | `/blog/<slug>/` | `post.html` |
| `content/pages/about.md` | `/about/` | `page.html` |
| `content/pages/guides/setup.md` | `/guides/setup/` | `page.html` |
| `content/pages/index.md` | `/` | `index.html` |

- Posts are sorted newest first by `date`, then by slug. Pages keep filename order.
- `content/pages/index.md` becomes the home page. Its body renders below the hero on `index.html`; without it, the hero uses `site.title` and `site.description`.
- Set `slug` or `url`/`permalink` in frontmatter to override the computed URL.
- Frontmatter `template` (or `layout`) selects a different template, e.g. `template: "post.html"`.
- Drafts (`draft: true`) are skipped unless `site.yaml` has `drafts: true` or the build is invoked with `--drafts`.
- `blog_path: ""` disables the `/blog/` index and serves posts at `/<slug>/`; `feed_path: ""` disables the RSS feed.

### Frontmatter fields

```yaml
---
title: "Designing a Zero-JavaScript Blog"
date: "2026-12-10"                  # quote dates; ISO, RFC 3339, or RFC 822 accepted
updated: "2026-12-18"               # optional; drives article:modified_time and JSON-LD dateModified
description: "One-sentence summary for meta tags, cards, feeds, and llms.txt"
excerpt: "Optional custom teaser"   # otherwise derived from description or the first paragraph
tags: [Performance, Design, Web]    # each tag gets a page at /tags/<slug>/
categories: [Engineering]
slug: "zero-js-blog"                # default: filename stem
url: "/custom/path/"                # or permalink: overrides the computed URL
template: "post.html"               # or layout:; defaults to post.html / page.html
draft: false
aliases: ["/old-zero-js/"]          # 301 redirects written to _redirects
image: "https://example.com/card.png" # absolute URL; used for og:image, twitter:image, JSON-LD image
---
```

- Titles default to a title-cased filename (`hello-world.md` → "Hello World").
- `description` is preferred; `summary` is accepted as an alias.
- Auto-excerpts use the text before `<!-- more -->` if present, otherwise the first paragraph, truncated at `excerpt_length` (default 240 bytes) on a word boundary with `…`.
- Reading time is `ceil(word_count / 200)`; word count splits on whitespace.
- Any extra frontmatter keys (for example `author`, `image`, `series`) are passed through to templates as `page.<key>`.
- Dates are normalized to ISO (`date_iso`), RFC 3339 (`date_rfc3339`), RFC 822 (`date_rfc822`), and a human form (`date_human`, e.g. "December 10, 2026").
- Body headings should start at `##`; the frontmatter title is the page's only `<h1>`.

## Templates

Templates are `.html` files under `templates/`, loaded recursively. Names are relative paths: `base.html`, `partials/header.html`, `post.html`.

### Syntax

```html
{{ page.title }}                          {# HTML-escaped output #}
{{ page.content }}                        {# Value.Raw prints as trusted HTML #}
{{ page.excerpt | truncate(80) }}         {# filters chain with | #}
{% if page.is_post and page.tags %}...{% elif page.draft %}...{% else %}...{% endif %}
{% for post in posts %}...{% else %}No posts yet.{% endfor %}
{% set canonical = page.permalink %}
{% include "partials/post-card.html" %}
{% extends "base.html" %}
{% block content %}...{% endblock %}
{% raw %}{{ not evaluated }}{% endraw %}
{# comments disappear #}
```

- Inside a `for` loop: `loop.index` (1-based), `loop.index0`, `loop.first`, `loop.last`, `loop.length`.
- `include` renders in the current context, so a partial can use the loop variable (`post`).
- With `extends`, only `{% block %}` bodies in the child override the parent; parent content outside blocks renders normally. Blocks can nest.
- Whitespace trim markers: `{{-`, `-}}`, `{%-`, `-%}` trim adjacent whitespace.
- Expressions support dotted paths, string/number/bool/`null` literals, `== != < <= > >=`, `and or not`, parentheses, and filters.
- Missing variables resolve to `Null` and render as empty; empty strings/lists/maps and `0` are falsy.
- There is no string concatenation, arithmetic, list literal, or `in` operator in expressions. Build URLs from the fields provided (`page.url`, `page.permalink`, `post.url`, `tag_links[].url`).

### Filters

| Filter | Example | Result |
| --- | --- | --- |
| `safe`, `raw` | `{{ html \| safe }}` | Mark as trusted HTML (no escaping) |
| `escape` | `{{ text \| escape }}` | HTML-escape a value |
| `default(x)` | `{{ page.description \| default(site.description) }}` | `x` when the value is falsy |
| `length` | `{{ posts \| length }}` | List/map item count or string byte length |
| `upper`, `lower` | `{{ tag.name \| lower }}` | ASCII case conversion |
| `trim` | `{{ value \| trim }}` | Strip surrounding whitespace |
| `join(sep)` | `{{ page.tags \| join(", ") }}` | Join a list with a separator |
| `reverse`, `first`, `last` | `{{ posts \| first }}` | List utilities |
| `replace(a, b)` | `{{ title \| replace(" ", "-") }}` | Replace every occurrence |
| `split(sep)` | `{{ csv \| split(",") }}` | Split a string into a list |
| `urlencode` | `{{ query \| urlencode }}` | Percent-encode for URLs |
| `json` | `{{ page.title \| json }}` | Compact JSON value (Raw) |
| `truncate(n)` | `{{ text \| truncate(100) }}` | Cut to `n` bytes on a character boundary, append `…` |

### Template context

`site` — every key from `site.yaml` plus `title`, `description`, `base_url`, `url`, `author`, `language`, `blog_path`, `feed_url` (absolute URL, or empty).

`page` — frontmatter extras plus:

| Field | Description |
| --- | --- |
| `title`, `description`, `excerpt` | Plain-text metadata |
| `slug`, `url`, `permalink` | Slug, root-relative URL (`/blog/hello/`), absolute URL (absent on synthetic pages) |
| `content` | Trusted rendered HTML (`Raw`) |
| `date_iso`, `date_rfc3339`, `date_rfc822`, `date_human`, `updated` | Normalized dates (`updated` is ISO or empty) |
| `reading_time`, `word_count` | Numbers |
| `draft`, `is_post`, `kind` | `kind` is `"post"` or `"page"` |
| `tags`, `tag_links`, `categories` | `tag_links` items are `{name, slug, url}` |
| `markdown_url` | Markdown mirror path, e.g. `/blog/hello/index.md` (empty when mirrors are off) |
| `source` | Source path relative to the collection directory |

`posts` — post summaries on `index.html`, `blog.html`, and `tag.html` (`title`, `description`, `slug`, `url`, `permalink`, `excerpt`, `date_*`, `reading_time`, `word_count`, `draft`, `tags`, `tag_links`, `categories`, `kind`).

`tags` — on `tags.html`, a list of `{name, slug, url, count}`. `tag` — on `tag.html`, the current tag map.

`newer` / `older` — on `post.html`, the adjacent post summaries or `Null`.

Synthetic pages (`blog.html`, `tags.html`, `tag.html`, `404.html`, and home without `index.md`) only provide `title`, `description`, `url`, `content`, and `is_post`; use `| default(...)` for descriptions and the inline canonical pattern from `theme/templates/base.html`.

### JSON-LD escaping

`<script type="application/ld+json">` is raw text, so HTML entities are not decoded inside it. Emit values with the JSON filter, neutralize `<` so `</script>` can never break out, and mark the result safe:

```html
{{ page.title | json | replace("<", "\\u003c") | safe }}
```

The default theme's `base.html` does this for every field and emits `BlogPosting` on posts and `WebSite` on other pages.

## Theming

The default theme lives in [`theme/`](theme/):

```text
theme/
├── static/
│   ├── style.css        # readable canonical stylesheet (~8 KB)
│   └── favicon.svg
└── templates/
    ├── base.html        # head/SEO/JSON-LD, skip link, header/footer, <main>
    ├── index.html       # hero + optional home content + latest posts
    ├── blog.html        # all posts
    ├── post.html        # article, meta, tags, Markdown link, newer/older nav
    ├── page.html        # standalone page
    ├── tag.html         # posts for one tag
    ├── tags.html        # tag cloud with counts
    ├── 404.html         # friendly not-found page (noindex)
    └── partials/
        ├── header.html
        ├── footer.html
        ├── post-card.html
        └── styles.html  # minified style.css inside <style>
```

### Design notes

- **Zero requests beyond the HTML page** (plus the favicon): CSS is inlined from `partials/styles.html`, so there is no render-blocking stylesheet fetch.
- **System font stack** for body and monospace; no web fonts.
- **Light and dark mode** through `prefers-color-scheme` and CSS custom properties, with contrast-checked colors.
- **Accessibility**: skip link to `#main`, `header`/`nav`/`main`/`footer` landmarks, labeled navigation, one `<h1>` per page, `:focus-visible` outlines, `aria-hidden` on decorative separators, `noindex` on 404.
- **Content styles** for paragraphs, headings, lists, tables (horizontally scrollable), blockquotes, inline code, fenced code blocks, task lists, images, and horizontal rules.
- **No animations** and no JavaScript.

### Using the theme in a site

Copy the theme into your site and edit freely:

```sh
cp -R theme/templates my-site/templates
cp theme/static/favicon.svg theme/static/style.css my-site/static/
```

`examples/blog/` is kept in sync with `theme/`. After editing `theme/templates/*` or `theme/static/style.css`:

```sh
cp -R theme/templates/. examples/blog/templates/
cp theme/static/favicon.svg theme/static/style.css examples/blog/static/
```

`theme/templates/partials/styles.html` is the minified form of `theme/static/style.css`. To regenerate it:

```sh
perl -0pe 's{/\*.*?\*/}{}gs; s/\s+/ /g; s/ *([{};,>]) */$1/g; s/;}/}/g; s/: /:/g; s/^\s+//g' theme/static/style.css > /tmp/ssg-style.min.css
{ printf '<style>'; cat /tmp/ssg-style.min.css; printf '</style>\n'; } > theme/templates/partials/styles.html
cp theme/templates/partials/styles.html examples/blog/templates/partials/styles.html
```

Prefer an external stylesheet? Replace `{% include "partials/styles.html" %}` in `base.html` with `<link rel="stylesheet" href="/style.css">` and keep `static/style.css` (already present in `examples/blog/static/`).

### Starter templates vs. the default theme

`ssg new DIR` scaffolds a self-contained starter site with compact templates that link `/style.css`. The `theme/` directory is the fuller default theme used by `examples/blog/`: it adds partials, inline CSS, skip link, tag cloud, post cards, JSON-LD, `article:*` metadata, and Markdown alternates. You can start from either.

## Configuration (`site.yaml`)

```yaml
title: "Field Notes"
description: "Essays on fast, accessible, agent-friendly static sites."
base_url: "https://example.com"     # absolute origin, no trailing slash (alias: url)
author: "Avery Quinn"
language: "en"

posts_dir: "content/posts"
pages_dir: "content/pages"
templates_dir: "templates"
static_dir: "static"
output_dir: "public"

blog_path: "blog"                   # posts live at /<blog_path>/<slug>/; "" disables the blog index
feed_path: "feed.xml"               # "" disables the RSS feed
excerpt_length: 240

drafts: false                       # include draft: true documents
sitemap: true
robots: true
llms: true
markdown_mirrors: true
headers_file: true
allow_ai_crawlers: true             # explicit Allow: / blocks for major AI crawlers in robots.txt
```

| Key | Default | Notes |
| --- | --- | --- |
| `title` | `"My Site"` | Site name; used in titles, header, feeds, JSON-LD |
| `description` | `""` | Fallback meta description and feed description |
| `base_url` (or `url`) | `""` | Used for canonical URLs, feeds, sitemap, `llms.txt` |
| `author` | `""` | Feed managing editor, JSON-LD author/publisher |
| `language` | `"en"` | `<html lang>` and JSON-LD `inLanguage` |
| `posts_dir`, `pages_dir` | `content/posts`, `content/pages` | Markdown collections |
| `templates_dir`, `static_dir`, `output_dir` | `templates`, `static`, `public` | Paths relative to the site root |
| `blog_path` | `blog` | Prefix for post URLs and the blog index |
| `feed_path` | `feed.xml` | RSS output path relative to `public/` |
| `excerpt_length` | `240` | Auto-excerpt length in bytes |
| `drafts` | `false` | Include drafts in builds |
| `sitemap`, `robots`, `llms`, `markdown_mirrors`, `headers_file` | `true` | Toggle generated outputs |
| `allow_ai_crawlers` | `true` | Explicit AI crawler allowances in `robots.txt` |

Unknown keys are preserved and exposed to templates as `site.<key>`.

## SEO and agentic outputs

Every build produces, alongside the HTML pages:

| Output | What it contains |
| --- | --- |
| `feed.xml` | RSS 2.0: title, link, description, language, managing editor, `atom:link`, `lastBuildDate`, items with `guid`, `pubDate`, `description`, full `content:encoded`, and categories |
| `sitemap.xml` | Home, blog index, posts (with `lastmod`), pages, and tag pages |
| `robots.txt` | `User-agent: *` + `Allow: /`, explicit allows for GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-SearchBot, PerplexityBot, Google-Extended, Applebot-Extended, CCBot (when `allow_ai_crawlers`), and the sitemap URL |
| `llms.txt` | [llmstxt.org](https://llmstxt.org/)-style index: H1, summary blockquote, links to every post and page with descriptions, feed and sitemap links |
| `llms-full.txt` | Site header followed by the full Markdown body of every post and page |
| `<url>/index.md` | Markdown mirror next to every rendered page, advertised with `<link rel="alternate" type="text/markdown">` and the theme's "Read as Markdown" link |
| `_headers` | Security headers (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`), `text/markdown; charset=utf-8` for mirrors, `text/plain` for `llms*.txt` (Cloudflare Pages / Netlify format) |
| `_redirects` | `301` rules from frontmatter `aliases` to the document's canonical URL (written only when aliases exist) |
| `404.html` | Not-found page with `noindex` and a link home |

In HTML, the default theme adds:

- `<title>` as `Page · Site` (or just `Site` on the home page when titles match), meta description with a site fallback, canonical URL, theme-color for light and dark, and a favicon link.
- RSS autodiscovery and Markdown alternate links.
- Open Graph (`og:site_name`, `og:title`, `og:description`, `og:type`, `og:url`, optional `og:image`) and Twitter card tags.
- For posts: `article:published_time`, `article:modified_time` (when `updated` is set), and `article:tag` per tag.
- JSON-LD: `BlogPosting` on posts (headline, description, dates, URL, `mainEntityOfPage`, author, publisher, language, word count, reading time, keywords, optional image) and `WebSite` on other pages (name, description, URL, language, optional author and `mainEntityOfPage`).

All outputs are deterministic: no build timestamps or random ordering.

## Image optimization

Original PNG and JPEG files live in `static/` (for example `static/images/`). Run the pipeline from the dev shell, where all tools are available:

```sh
scripts/optimize-images.sh                       # scans static/images, else static
scripts/optimize-images.sh static/images         # explicit directory
scripts/optimize-images.sh -w 1200 -q 80 static/images
scripts/optimize-images.sh --no-avif --dry-run static/images
scripts/optimize-images.sh --force static/images # regenerate derivatives
ssg optimize-images [SITE_DIR]                   # CLI wrapper: runs the script on <SITE_DIR>/static/images
```

`ssg optimize-images` accepts the site root (not the image directory) and invokes `scripts/optimize-images.sh` with the resolved image directory; use the script directly when you need flags such as `--max-width`, `--quality`, or `--dry-run`.

What it does for each `.png`, `.jpg`, `.jpeg`:

1. **Resize** in place with ImageMagick (`magick`, falling back to `convert`) when the width exceeds `--max-width` (default 1600 px; `0` disables).
2. **Optimize the original** in place: `oxipng` for PNG (falls back to `pngquant --skip-if-larger`), `jpegoptim --strip-all --all-progressive` for JPEG.
3. **Emit derivatives** next to the source: `<name>.webp` with `cwebp` and `<name>.avif` with `avifenc`.

Existing derivatives newer than their source are skipped, so repeated runs are cheap and idempotent. Missing tools are reported and skipped; whatever is available still runs. SVGs are left untouched.

| Option | Default | Meaning |
| --- | --- | --- |
| `-w, --max-width N` | `1600` | Maximum width in pixels |
| `-q, --quality N` | `82` | WebP and resized-JPEG quality |
| `--avif-quality N` | `60` | AVIF quality |
| `--avif-speed N` | `6` | AVIF encoder speed (0 slowest – 10 fastest) |
| `--no-webp`, `--no-avif`, `--no-resize`, `--no-optimize` | off | Skip individual stages |
| `--force` | off | Regenerate derivatives even when current |
| `-n, --dry-run` | off | Print actions without changing files |
| `-h, --help` | | Usage |

Reference the results responsively in Markdown/HTML:

```html
<picture>
  <source srcset="/images/hero.avif" type="image/avif">
  <source srcset="/images/hero.webp" type="image/webp">
  <img src="/images/hero.jpg" alt="Describe the image" width="1600" height="900" loading="lazy" decoding="async">
</picture>
```

Keep originals in `static/`; derivatives are regenerable. Use explicit `width`/`height` and `loading="lazy"` for images below the fold to avoid layout shift.

## Example site

[`examples/blog/`](examples/blog/) is a complete site called **Field Notes** that uses the default theme:

- `site.yaml` — title, description, `base_url: https://example.com`, author, language, output toggles.
- Four posts: a zero-JavaScript design essay, an agent-friendly publishing guide, a Markdown kitchen-sink reference (tables, task lists, code blocks, quotes, image, Unicode), and a Blood tooling write-up.
- Pages: `index.md` (home hero + intro) and `about.md`.
- `templates/` — a copy of `theme/templates/`.
- `static/` — `favicon.svg`, `style.css`, and `images/pipeline.svg`.

```sh
ssg build examples/blog
find examples/blog/public -type f | sort
```

The output includes `index.html`, `blog/index.html`, four post pages, `about/`, `tags/` plus nine tag pages, `404.html`, Markdown mirrors, `feed.xml`, `sitemap.xml`, `robots.txt`, `llms.txt`, `llms-full.txt`, `_headers`, and static assets.

## Project layout

```text
ssg/
├── src/                     # Blood source (namespace ssg)
│   ├── main.blood           # entry point (run(std.os.args()))
│   ├── cli.blood            # CLI commands: build, check, new, list, remove, inspect, optimize-images
│   ├── scaffold.blood       # starter-site scaffolding and `new post` / `new page`
│   ├── bench.blood          # synthetic benchmark for `ssg bench`
│   ├── build.blood          # site build pipeline, feeds, sitemap, llms, headers
│   ├── content.blood        # frontmatter, dates, excerpts, Markdown, collections
│   ├── template.blood       # template lexer/parser/renderer, inheritance, includes
│   ├── expr.blood           # expression parser, evaluator, filters
│   ├── value.blood          # dynamic Value tree, YAML→Value, JSON, escaping helpers
│   ├── slug.blood           # slugs, URLs, paths
│   └── *_tests.blood        # unit and integration tests
├── theme/                   # default theme (templates + static assets)
├── examples/blog/           # complete example site using the theme
├── scripts/optimize-images.sh
├── docs/                    # architecture.md, optimization.md, testing.md
├── .agents/skills/ssg/      # agent skill for working with ssg sites
├── .claude/skills/ssg -> ../../.agents/skills/ssg
├── package.blood, package.lock
├── flake.nix, flake.lock
└── README.md, AGENTS.md
```

## Testing and benchmarks

```sh
nix develop -c blood check
nix develop -c blood test
nix develop -c bloodtest            # fast reachability-based test selection
nix develop -c blood lint
nix develop -c blood test --release
nix develop -c nix flake check -L
nix develop -c blood run -- bench 100
```

- **Unit tests** cover values/YAML, slugs, expressions, filters, template inheritance/includes/escaping, frontmatter, dates, excerpts, sorting, and URL rules.
- **Integration tests** build complete fixture sites on `std.sys.MemFs` and assert every output path and key contents, including XSS/escaping cases.
- **Determinism**: tests use fixed dates and never touch the network or wall clock; `build_site` writes only to the configured output directory.
- **Benchmarks**: `ssg bench [N]` builds `N` synthetic posts in a temporary directory and reports total time, posts/sec, files, and bytes (`--json` for machine-readable output). `blood run -- bench 100` runs the same benchmark through the CLI entry point.

See [`docs/testing.md`](docs/testing.md), [`docs/architecture.md`](docs/architecture.md), and [`docs/optimization.md`](docs/optimization.md) for the full design and test strategy.

## Roadmap

- **Preview server** — `ssg serve` that builds into memory or a temp directory, watches content, and serves with correct `Content-Type` for HTML, Markdown, feeds, and `llms*.txt`.
- **Local visual editor** — `ssg edit`, built on the same content model and build plan (`ssg inspect --json` exposes the route graph, metadata, and tag graph), with round-trippable frontmatter edits.
- **Pagination** — configurable `paginator` for blog and tag indexes.
- **Incremental builds** — content-hash cache keyed by template + site + document fingerprints.
- **Delivery extras** — precompressed assets, optional CSS minification step, automatic image dimensions from static metadata.
- **Optional syntax highlighting** — server-side, zero-JS, escaped and allowlisted.

## Dependencies and no submodules

This repository uses **no git submodules**. Blood package dependencies (`md`, `html`, `yaml`) are declared in `package.blood` and pinned in `package.lock`; Nix inputs (`blood-nix`, `nixpkgs`, `bloodtest`) are pinned in `flake.lock`. Update Blood packages with `blood pkg update`, and Nix inputs with `nix flake update`.

The dev shell links the version-matched Blood agent skill into `.claude/skills/blood` and `.agents/skills/blood` (set `BLOOD_SKILL_INSTALL=0` to skip). The project's own agent guidance lives in `AGENTS.md` and `.agents/skills/ssg/SKILL.md`.
