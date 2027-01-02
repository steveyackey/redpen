# Content

Contents:

- Addresses
- Frontmatter
- Docs sites
- Blog: tags, archive, topics
- Pagination, related posts, and series
- Images

## Addresses

- Posts: `content/posts/*.md` → `/blog/<slug>/` (or `/<blog_path>/<slug>/`), template `post.html`.
- Pages: `content/pages/*.md` → `/<stem>/` (nested directories keep their path), template `page.html`.
- A page with a layout of its own can be `content/pages/<stem>.html`: frontmatter, then plain HTML (its own `<style>` too) inside the site's design. No Markdown, shortcodes, or template tags; no `<h1>`, since the `title` is one; headings with an `id` are in the table of contents. Link to it as `<stem>.md`. The editor doesn't show it. An `.html` file isn't published without frontmatter, with a `.md` of the same name, with an address of redpen's own (`blog`, `docs`, `tags`, `topics`, `search`, `404`), or as a whole document, which belongs in `static/`; `check` names it.
- `content/pages/index.md` → `/` and is rendered with `index.html` unless its frontmatter `template`/`layout` overrides it. Without `index.md`, the home page uses `site.title` + `site.description` and an empty `page.content` (a synthetic home without `index.md` is not indexed).
- The standard home page shows, in this order: the hero (its text is the page's `description`; without `hero.actions` it gets buttons to the docs and the blog), `features`, the body, the latest posts, and topics.
- Docs: `content/docs/**/*.md` → `/docs/...` (or `/<docs_path>/...`), template `doc.html`; see **Docs sites** below.
- Next to each page's `index.html` is an `index.md`, its Markdown copy. `static/` is copied as it is. A page written wholly in HTML goes there: `static/launch/index.html` is at `/launch/`, without the theme, and not in the editor, sitemap, or search; `audit` checks only its links. `redpen inspect` lists every route.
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
categories: [Engineering]           # pages only with `categories_path` in site.yaml
slug: "custom-slug"                 # default: filename stem
url: "/custom/path/"                # or permalink: overrides the computed URL
template: "post.html"               # default post.html / page.html / doc.html; layout: works too, if it ends in .html
draft: false
publish_at: 2027-03-01 09:00 -05:00 # with draft: true: published from then on, dated so. Date, time, and UTC offset are needed
aliases: ["/old-path/"]             # 301 redirects emitted to _redirects
image: "/images/card.png"           # path from the site root or URL; og:image / twitter:image / JSON-LD image
image_alt: "What the card shows"    # og:image:alt
seo_title: "Run payroll | Acme"      # the whole <title>, only where search results should say something else than title
robots: "noindex"                   # robots meta tag; noindex also leaves the sitemap
series: "zero-js"                   # optional post series name
series_order: 2                     # optional u64; series ordering (default 1000000)
tag: "AI"                           # optional singular tag; appended to tags if non-empty and not already present
readTime: 4                         # arbitrary extra exposed as page.readTime
tagColor: "#6b5bd2"                 # arbitrary extra exposed as page.tagColor
raw_html: true                      # opt-in raw HTML for THIS trusted document (default false)
author: "Ann Lee"                   # or a list; default site.author. Photo and link come from `authors` in site.yaml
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
toc: false                          # no "On this page" list; works on posts and pages too
llms: false                         # omit from llms outputs
search: false                       # omit from search-index.json and /search/
raw_html: true                      # opt-in raw HTML for this trusted doc (or site allow_raw_html: true)
```

A site can make fields required on posts, or allow only some values: look for `post_fields` in `site.yaml`.

Any other key is there for templates as `page.<key>`, lists and maps too. Text that a template prints, from there or its own, is not in search, the Markdown copies, or `llms*.txt`, so put what readers must find in the body or the `description`. Body headings should start at `##` (the frontmatter title is the page `<h1>`). Use GitHub-flavored Markdown: tables, task lists, strikethrough, autolinks, footnotes (`text[^1]`, and `[^1]: The note.` on a line of its own; the page numbers them in the order of the text, so never renumber the file), fenced code with language classes, and heading anchors. Fenced code takes a title: ```` ```toml title="file.toml" ````. Diagrams in `mermaid` need `diagrams: true`, and math in TeX needs `formulas: true` in `site.yaml`; without it, `$x$` stays as written. For anything that Markdown can't do, use [shortcodes and components](shortcodes.md), not raw HTML. Write `<!-- more -->` to mark the end of the excerpt source.

## Docs sites

1. **Create pages/sections:** put Markdown under `content/docs/`, e.g. `content/docs/index.md`, `content/docs/guides/index.md`, `content/docs/guides/install.md`, `content/docs/guides/advanced/tuning.md`; or use `redpen new doc "Title" --section guides --order 10` and `redpen new section "Guides" --order 20`.
2. **URLs:** root `index.md` → `/docs/`; `section/index.md` → `/docs/<section>/` (section landing page, first in its section); `section/page.md` → `/docs/<section>/<page>/`; nested dirs keep their path.
3. **Order and labels:** sections sort root first (order 0, title "Overview"), then `section_order` (from the section `index.md`, else the first doc in the section that sets `section_order`, else 1000), then slug alphabetically; pages sort section index first, then `order` (default 1000), then title. Use `sidebar_label` for a short nav name, `section_title` to rename a section, and `hidden: true` / `sidebar: false` for unlisted pages (route still builds; excluded from sidebar, llms index, search index, sitemap, pager). Sections are **derived from every doc folder even without `index.md`** (virtual sections): the title is `section_title` from a section `index.md`, else Title Case of the last slug segment; section cards/breadcrumbs/nav link the section `index.md` URL if present, else the first visible doc URL. Add a section `index.md` (a hidden one works) when you want `/docs/<section>/` or a custom `section_title`; `docs_nav`, `prev_doc`/`next_doc`, and ordering work without it.
4. **Index page:** `/docs/` uses `templates/docs.html` if present, else `doc.html`; if `content/docs/index.md` is missing, a synthetic index uses `docs_title`/`docs_description`. Docs index context has `docs_nav` (same as `docs_sections`) and `docs` count; docs pages get `breadcrumbs` (`Docs → section → page`), `prev_doc`, `next_doc`, `doc_section`, `doc_section_title`, `is_doc`, `order`.
5. **TOC:** headings `h2`–`h6` become `page.toc` (`{level, id, title, url}`), `page.toc_html` (trusted `<nav class="toc">`), `page.has_toc`. Include `partials/toc.html` in `post.html`/`page.html`; the theme's `doc.html` prints `page.toc_html` inside `<details class="toc-box">` under the title. Disable globally with `toc: false` or per page with frontmatter `toc: false`.
6. **Links:** write relative `.md` links (`[Install](../guides/install.md#verify)`). HTML output rewrites `.md` hrefs in the rendered Markdown body to page URLs (trailing slash, `../`/`./` resolved, fragment kept). A link that doesn't lead to the address of one of the site's Markdown files is read as a path between the files, so `../pages/visit.md` in a post and links to files with their own `slug` or `url` work. Template links (including "Read as Markdown" mirror links and `<link rel="alternate">`) are not rewritten. Markdown mirrors and `llms*.txt` get the same page addresses, also for files next to the page; search `text` keeps links as written. External `http(s)://` and `mailto:` links are untouched; of a `javascript:` link only its text stays.

## An API

`redpen new api openapi.yaml` makes reference pages from an OpenAPI 3 file: it writes `content/docs/api/index.md`, whose field `openapi` names the file. Never write pages for endpoints by hand, and don't copy the file into the site when it is in the same repository: name it with a relative path.

- To change what a page says, change the file: `summary` is the title, `description` the text, `tags` the groups in the menu, `operationId` the address. When a program writes the file from code, change it there. Leave `operationId`s as they are, because addresses come from them.
- The introduction is the text of the page with `openapi`. More about one endpoint goes on a page of its own, linked from the `description`.
- `x-internal: true` in the file keeps an endpoint, a field, a parameter, or a type out of all pages. Names of internal fields are left out of examples too, but not out of descriptions and `x-codeSamples`: read those.
- `playground: true` beside `openapi` gives each endpoint a "Try it" button, which sends requests from the reader's browser. It also puts "Authorize" at the top of the pages, where readers enter a key once for all endpoints. Ask before you put it on docs of an API where a request can cost money or delete something. "No answer" there nearly always means that the API has to allow the address of the docs (CORS): that is a setting of the API, not of the site.
- `code_languages: [python, go, curl]` beside `openapi` decides which languages the example requests are in, and which is first. Without it, all show: `curl`, `javascript`, `python`, `go`, `rust`, `csharp`, `blood`. For another language, put `x-codeSamples` into the file; they take the place of all examples of that endpoint.
- The start page and each endpoint have a prompt that readers copy for an AI agent: where the file is and how to sign in, never a key. Nothing to set up. Readers get the file itself as it is, so look for real keys in its examples.
- Swagger 2.0 and files split over several are refused, with the command that converts them.
- `redpen list` shows only the page with `openapi`. `redpen search` and `redpen inspect` know the endpoints, and `redpen edit` shows them to look at.
- The editor keeps a copy of the file next to its page. When one is there, and the code has the file too, ask which one counts before you name the other.
- When you move the page with `openapi`, put its old address in `aliases`: the old addresses of the endpoints then lead to the new ones. Links in other pages are yours to change; the editor does both by itself.

## Versions of the docs

"2.0 is out, keep the old docs": first ask whether many readers stay on the old release. If not, "New in 2.0" notes on the pages that changed serve them better than a second copy.

1. `redpen new version 2.0 --from 1.0`. `--from` is what the docs so far are about; ask if you can't tell from the site. After the first time, leave it out.
2. `content/docs/` is now 2.0, at the same addresses. Change it for the new release. The 1.0 docs are in `content/docs-versions/1.0/`, at `/docs/1.0/`.
3. A picture that changes gets a new file name, because all versions show the same `static/`. `--json` lists the shared ones.
4. `redpen check` says when a template of the site's own doesn't show the version menu, and how to add it.

- A correction that holds for both versions has to be made in both files. Ask before you change an old version for anything else.
- Never build a version by hand: the command also keeps the links of the copy in the copy. `redpen search` and the search index have only the current docs; look for old text with `grep` in `content/docs-versions/`.
- In `redpen edit`, the owner chooses the version in the menu above the page list, and what they do stays in it.
- `redpen remove` takes a page of an old version only by its full path or address.

## Translations

A site can be in several languages. `languages: [en, de]` in `site.yaml` lists them, the main one first; it keeps its addresses, and German is at `/de/`.

1. `redpen new translation de` starts a language. Translate the texts in `content/translations/de/site.yaml` (title, menu, footer). Settings other than texts stay in the main `site.yaml`.
2. `redpen new translation de docs/install` copies a page to `content/translations/de/docs/install.md` as a draft. Translate `title`, `description`, `sidebar_label`, and the body, then remove `draft: true`. Keep the file name, `translation_of`, code, and links as they are: a link to an original leads to the translation if there is one.
3. `redpen check` lists docs that are missing, and translations whose original changed. After you brought one up to date, set `translation_of` to the value in the message. Don't set it without reading what changed.

- Docs that are not translated show the original with a note; posts and pages are left out. So translate the pages that matter first, and don't copy pages without translating them.
- When you rename an original, rename its translations in the same way. A translation needs no `order`: it stands where its original does. When you change its text, tell the person which translations are now behind, or update them too.
- `ui` in either `site.yaml` changes a word of the theme, such as `ui: {search: Find}`, and gives the words of a language that redpen has none for; `check` says when it has none.
- `redpen search --language de` and `redpen remove` with the full path work on translations. In `redpen edit`, a person picks the language above the page list, translates with the original beside the page, and chooses **Up to date** when the original changed.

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
2. Run `redpen optimize-images [SITE_DIR]` (`--dry-run` first; `--max-width 1600`, `--quality 82` by default). It changes files in place, so keep copies of the originals, or make sure that the user agrees. Don't commit an original photo to a public repository: it can say where it was taken.
3. Reference images normally: `![Alt](/images/hero.png)` or the `figure` shortcode, which is lazy by default. Builds add `width` and `height` from the file (not for AVIF, an SVG without a size in pixels, or an image with a class or style of its own). They also give phones smaller copies of images wider than 828 pixels, so never make those yourself. Do not write `<picture>` or `srcset` by hand.

- **Phone photos** are turned upright, scaled to the width limit, and saved as JPEG. Location and camera details are removed; the colour profile is kept.
- **PNG files** wider than the limit are scaled. Every PNG loses its location. One that isn't scaled or turned keeps its other text, such as the drawing that draw.io saves in it. Each PNG also gets a lossless `.webp` copy next to it when that is smaller.
- A file is only rewritten when that helps, so a second run changes nothing. SVG, GIF, WebP, and AVIF files are left alone.

`redpen build` and `redpen serve` find `.avif` and `.webp` files next to an image (`hero.png`, `hero.webp`) and wrap plain `<img>` tags in a `<picture>` that offers them when they are smaller. You keep writing `![Alt](/images/hero.png)`. redpen writes JPEG, PNG, and lossless WebP itself; it does not write AVIF or lossy WebP, but it uses such files if you add them.
