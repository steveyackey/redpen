# Content

## Files, addresses, and outputs

- Posts: `content/posts/*.md` → `/blog/<slug>/` (or `/<blog_path>/<slug>/`), template `post.html`.
- Pages: `content/pages/*.md` → `/<stem>/` (nested directories keep their path), template `page.html`.
- `content/pages/index.md` → `/` and is rendered with `index.html` unless its frontmatter `template`/`layout` overrides it. Without `index.md`, the home page uses `site.title` + `site.description` and an empty `page.content` (a synthetic home without `index.md` is not indexed).
- Docs: `content/docs/**/*.md` → `/docs/...` (or `/<docs_path>/...`), template `doc.html`; see **Docs sites** below.
- Outputs: `public/index.html`, `public/<url>/index.html`, Markdown mirrors at `public/<url>/index.md`, `public/blog/index.html` (+ `page/N/` when paginated), `public/tags/index.html`, `public/tags/<slug>/index.html` (+ `page/N/`), optional `public/topics/index.html` + `public/topics/<slug>/index.html`, `public/docs/...`, `public/404.html`, `public/feed.xml`, `public/sitemap.xml`, `public/robots.txt`, `public/llms.txt`, `public/llms-full.txt`, `public/llms-small.txt`, `public/_llms-txt/docs*.txt`, `public/search-index.json`, optional `public/search/index.html`, `public/_headers`, optional `public/_redirects`, plus everything from `static/`. `.redpen-manifest.json` records written output paths and drives stale-file pruning on the next build.
- Drafts (`draft: true`) are excluded from every output unless `drafts: true` in `site.yaml` or `--drafts` is passed.
- Two pages with the same output path (or a URL outside the output directory) fail the build; change one `url`.
- Posts are sorted newest first by `date` (including its time), then slug. Tag pages are sorted alphabetically by tag name.

## Frontmatter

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
template: "post.html"               # or layout:; default post.html / page.html / doc.html
draft: false
aliases: ["/old-path/"]             # 301 redirects emitted to _redirects
image: "/images/card.png"           # path from the site root or URL; og:image / twitter:image / JSON-LD image
image_alt: "What the card shows"    # og:image:alt
robots: "noindex"                   # robots meta tag; noindex also leaves the sitemap
series: "zero-js"                   # optional post series name
series_order: 2                     # optional u64; series ordering (default 1000000)
tag: "AI"                           # optional singular tag; appended to tags if non-empty and not already present
readTime: 4                         # arbitrary extra exposed as page.readTime
tagColor: "#6b5bd2"                 # arbitrary extra exposed as page.tagColor
raw_html: true                      # opt-in raw HTML for THIS trusted document (default false)
list_posts: true                    # page gets `posts` + `posts_by_year` (e.g. archive pages)
---
```

Docs frontmatter additions:

```yaml
order: 10                           # u64; page order within section (default 1000)
sidebar_label: "Install"            # nav label; falls back to title
hidden: true                        # or sidebar: false: builds route, omits from sidebar/llms index/search/sitemap
section_title: "Guides"             # section index.md: override derived section title
section_order: 20                   # section index.md or first doc in section: section order (root is always first)
toc: false                          # disable TOC for this page (config toc defaults true)
llms: false                         # omit from llms outputs
search: false                       # omit from search-index.json and /search/
raw_html: true                      # opt-in raw HTML for this trusted doc (or site allow_raw_html: true)
```

Arbitrary extra frontmatter keys are merged into `page` and usable as `page.<key>` (`readTime`, `tagColor`, etc.). Body headings should start at `##` (the frontmatter title is the page `<h1>`). Use GitHub-flavored Markdown: tables, task lists, strikethrough, autolinks, fenced code with language classes, and heading anchors. Raw HTML in Markdown is escaped by default; for trusted content prefer shortcodes `{{< kbd >}}`, `{{< figure >}}`, `{{< callout >}}`, `{{< details >}}`, `{{< link-card >}}`, `{{< card >}}`, `{{< cards >}}`, `{{< steps >}}`, `{{< tabs >}}` or template markup, or opt in with `raw_html: true` / `allow_raw_html: true`. Fenced code titles use ` ```toml title="file.toml" ` and render a styled `.code-frame`. Write `<!-- more -->` to mark the end of the excerpt source.

The home page (`content/pages/index.md` → `/`, mirror `/index.md`) is **included** in `search-index.json` (first in page order), `/search/`, and `llms.txt`/`llms-full.txt`/`llms-small.txt`. A synthetic home (no `index.md`) is not indexed. Every build writes `.redpen-manifest.json` and prunes stale generated files from the previous build; unknown files (e.g. `CNAME`) are preserved.

## Docs sites

1. **Create pages/sections:** put Markdown under `content/docs/`, e.g. `content/docs/index.md`, `content/docs/guides/index.md`, `content/docs/guides/install.md`, `content/docs/guides/advanced/tuning.md`; or use `redpen new doc "Title" --section guides --order 10` and `redpen new section "Guides" --order 20`.
2. **URLs:** root `index.md` → `/docs/`; `section/index.md` → `/docs/<section>/` (section landing page, first in its section); `section/page.md` → `/docs/<section>/<page>/`; nested dirs keep their path.
3. **Order and labels:** sections sort root first (order 0, title "Overview"), then `section_order` (from the section `index.md`, else the first doc in the section that sets `section_order`, else 1000), then slug alphabetically; pages sort section index first, then `order` (default 1000), then title. Use `sidebar_label` for a short nav name, `section_title` to rename a section, and `hidden: true` / `sidebar: false` for unlisted pages (route still builds; excluded from sidebar, llms index, search index, sitemap, pager). Sections are **derived from every doc folder even without `index.md`** (virtual sections): the title is `section_title` from a section `index.md`, else Title Case of the last slug segment; section cards/breadcrumbs/nav link the section `index.md` URL if present, else the first visible doc URL. Add a section `index.md` (a hidden one works) when you want `/docs/<section>/` or a custom `section_title`; `docs_nav`, `prev_doc`/`next_doc`, and ordering work without it.
4. **Index page:** `/docs/` uses `templates/docs.html` if present, else `doc.html`; if `content/docs/index.md` is missing, a synthetic index uses `docs_title`/`docs_description`. Docs index context has `docs_nav` (same as `docs_sections`) and `docs` count; docs pages get `breadcrumbs` (`Docs → section → page`), `prev_doc`, `next_doc`, `doc_section`, `doc_section_title`, `is_doc`, `order`.
5. **TOC:** headings `h2`–`h6` become `page.toc` (`{level, id, title, url}`), `page.toc_html` (trusted `<nav class="toc">`), `page.has_toc`. Include `partials/toc.html` in `post.html`/`page.html`; the theme's `doc.html` prints `page.toc_html` inside `<details class="toc-box">` under the title. Disable globally with `toc: false` or per page with frontmatter `toc: false`.
6. **Links:** write relative `.md` links (`[Install](../guides/install.md#verify)`). HTML output rewrites `.md` hrefs in the rendered Markdown body to page URLs (trailing slash, `../`/`./` resolved, fragment kept); template links (including "Read as Markdown" mirror links and `<link rel="alternate">`) are not rewritten. Markdown mirrors and `llms*.txt` get the same page addresses, also for files next to the page; search `text` keeps links as written. External `http(s)://` and `mailto:` links are untouched; of a `javascript:` link only its text stays.

## Shortcodes

Use them outside fenced code in Markdown bodies:

- `{{< callout type="note|tip|info|warning|danger" title="…" >}}Markdown{{< /callout >}}` → `<aside class="callout callout-…" role="note">`
- `{{< figure src="/images/x.png" alt="…" caption="…" width="800" height="600" loading="lazy|eager" >}}` → `<figure class="figure">` (`src` relative/http/https only; lazy + decoding async by default)
- `{{< details summary="…" >}}Markdown{{< /details >}}` → `<details class="details">`
- `{{< kbd >}}Ctrl+K{{< /kbd >}}` → `<kbd>`
- `{{< link-card href="…" title="…" description="…" icon="…" >}}` → `<a class="link-card" href="…">` (optional icon/title/description spans; `href` relative/http/https only)
- `{{< card title="…" description="…" href="…" icon="…" >}}Markdown body{{< /card >}}` → `<article class="card">` (optional linked title, rendered body; self-closing allowed)
- `{{< cards >}}…{{< /cards >}}` → `<div class="cards">` around recursively rendered body (nested `card`/`link-card`/other shortcodes)
- `{{< steps >}}1. Step one\n2. Step two{{< /steps >}}` → `<div class="steps">` around rendered body (theme styles ordered-list steps)

Unknown shortcodes stay literal/escaped; attributes are HTML-escaped; `href`/`src` allow relative/http/https only; nesting is depth-limited; fenced code is skipped. Mirrors/llms leave out the tags of shortcodes and components and keep what a reader sees (text inside, titles as bold lines, links and images as Markdown); search `text` is the same without addresses. For a component they follow the HTML of its template. A component `link` field with a `javascript:`, `vbscript:`, or `data:` address is left empty, and `check` and `audit` fail and name it.

**Tabs:** `{{< tabs label="System" >}}{{< tab title="NixOS" >}}…{{< /tab >}}…{{< /tabs >}}`, each tag on its own line. No script is needed. Style `.tabs`, `.tab > label`, and `.tab-panel` to change them; use `steps` around an ordered list; use `cards`/`link-card` for navigation cards.

## Custom components

`templates/components/NAME.html` is the shortcode `NAME`. Attributes are variables, the Markdown between the tags is `content`; nothing else is passed in. An optional comment at the top describes the editor form:

```html
{#
label: Pricing card
fields:
  plan: text
  featured: {type: toggle, label: Highlight it}
  period: [month, year]
#}
<section class="card"><h3>{{ plan }}</h3>{{ content }}</section>
```

Field types: `text`, `lines`, `toggle`, `image`, `link`, `number`, `color`, or a list of choices. Put styles in the stylesheet; no scripts.

## Blog: tags, archive, topics

- **Singular `tag`:** frontmatter `tag: "AI"` is appended to `tags` when non-empty and not already present; `tags` order is preserved. Each tag gets `/tags/<slug>/` (+ pagination). Extras like `readTime` and `tagColor` are arbitrary frontmatter exposed as `page.readTime`/`page.tagColor`.
- **`list_posts: true` pages:** any page with that frontmatter receives `posts` (all published summaries, newest first) and `posts_by_year`.
- **`posts_by_year`:** list of `{year: "<YYYY>", posts: [summaries]}`, years descending, posts newest-first within each year. Home always receives `posts_by_year`. Archive page pattern:

  ```yaml
  ---
  title: "Archive"
  description: "All posts by year"
  template: "archive.html"
  list_posts: true
  ---
  ```
- **`topics` config:** in `site.yaml`, a list of `{slug, name, tags: [str]}` groups. Each topic collects published posts whose tags include any group tag (case-sensitive), preserving post order. Context `topics` (on home and `list_posts` pages) is `[{name, slug, url: "/topics/<slug>/", count, tags}]`.
- **Topic routes:** when `topics` is configured and theme templates exist, builds emit `/topics/` (`topics.html`; synthetic `page`, `topics`) and `/topics/<slug>/` (`topic.html`; synthetic `page` with the topic's name as title, `topic` map `{name, slug, url, count, tags}`, filtered `posts`). Added to sitemap; drafts excluded. `redpen new` scaffolds do not add `topics` by default.

## Pagination, related posts, and series

- Config `posts_per_page` (default 10; `0` disables splitting), `paginate_tags` (default true), `related_count` (default 3).
- Blog: page 1 `/blog/`, page N `/blog/page/N/`; tags: `/tags/<slug>/`, `/tags/<slug>/page/N/`. Paginated pages are emitted, appear in the sitemap, and receive the page's `posts` subset plus `paginator`.
- Post context: `related` (summaries scored by shared tags, score > 0, sorted score desc/date desc/slug asc, capped by `related_count`), `series` (same non-empty `series`, sorted `series_order` asc/date asc/slug asc), `series_name`, `has_series`. Use `series` + `series_order` frontmatter. Pages with `list_posts: true` get all `posts` plus `posts_by_year`.

## Images

1. Put original PNG/JPEG files in `static/images/` (or any folder under `static/`).
2. Run `redpen optimize-images [SITE_DIR]` (`--dry-run` first; `--max-width 1600`, `--quality 82` by default). It changes files in place, so make sure the originals are committed or the user agrees.
3. Reference images normally: `![Alt](/images/hero.png)` or the `figure` shortcode, which is lazy by default. Builds add `width` and `height` from the file (not for AVIF, an SVG without a size in pixels, or an image with a class or style of its own). Do not write `<picture>` by hand.

- **Phone photos** are turned upright, scaled to the width limit, and saved as JPEG. Location and camera details are removed; the colour profile is kept.
- **PNG files** wider than the limit are scaled. Each PNG also gets a lossless `.webp` copy next to it when that is smaller.
- A file is only rewritten when that helps, so a second run changes nothing. SVG, GIF, WebP, and AVIF files are left alone.

`redpen build` and `redpen serve` find `.avif` and `.webp` files next to an image (`hero.png`, `hero.webp`) and wrap plain `<img>` tags in a `<picture>` that offers them when they are smaller. You keep writing `![Alt](/images/hero.png)`. redpen writes JPEG, PNG, and lossless WebP itself; it does not write AVIF or lossy WebP, but it uses such files if you add them.
