---
title: "How redpen works"
description: "The build pipeline from Markdown, templates, and site.yaml to HTML, Markdown mirrors, feeds, and agent-readable indexes."
order: 4
sidebar_label: "Concepts"
updated: "2026-12-31"
---

redpen is a file-to-file site generator. It reads a site directory, parses every source document once, renders each page through a template, writes derived outputs, and exits. Knowing the pipeline helps when you debug a URL, a template variable, or a stale file.

## Inputs

| Input | Location | Role |
| --- | --- | --- |
| Site config | `site.yaml` | Title, base URL, directories, docs mode, search, output toggles |
| Posts | `content/posts/` | Blog posts at `/<blog_path>/<slug>/` |
| Pages | `content/pages/` | Standalone pages, in Markdown or [HTML](../guides/writing.md#pages-in-html); `index.md` becomes `/` |
| Docs | `content/docs/` | Docs tree at `/<docs_path>/` when it contains Markdown |
| Templates | `templates/` | `.html` files loaded recursively, names relative to the folder |
| Static files | `static/` | Copied verbatim to the output root. An HTML file is a page as you wrote it: `static/launch/index.html` is at `/launch/`, without the theme, and in no menu, sitemap, or search |

## The build pipeline

```text
 site.yaml        content/**/*.md        templates/**/*.html
     │                   │                        │
     ▼                   ▼                        ▼
 load_config     parse frontmatter        parse templates once
     │          render Markdown + shortcodes       │
     │          highlight code + extract TOC       │
     │                   │                        │
     └────────────┬──────┴────────────┬───────────┘
                  ▼                   ▼
          derived data          render each page
   summaries, tags, topics,   (cached template AST + context)
   related/series, docs nav            │
                  │                    ▼
                  │            HTML pages
                  │            Markdown mirrors
                  ▼            feeds, sitemap, robots
          writer + manifest ──► llms*.txt, docs bundles
                               search-index.json, _headers
                               _redirects, static copy
                                       │
                                       ▼
                          prune stale files via previous
                          .redpen-manifest.json, then write
                          the new manifest
```

1. **Load config.** `site.yaml` is optional; missing keys fall back to defaults. Unknown keys are preserved and exposed as `site.<key>`.
2. **Load content.** Each Markdown file is split into YAML frontmatter and a body. The body is rendered once with GitHub-flavored Markdown, shortcodes, build-time syntax highlighting, heading anchors, and TOC extraction. Relative `.md` links become the address of the page, in the HTML and in the Markdown copies.
3. **Derive site data.** Posts are sorted newest first; summaries, tag buckets, topic groups, `posts_by_year`, related posts, series lists, and docs sections/navigation are computed once and reused by templates and output writers.
4. **Render pages.** Templates are parsed once into a cached AST. Each page renders with a context of `site`, `page`, and page-specific keys such as `posts`, `docs_nav`, or `paginator`.
5. **Write outputs.** Each generated file is written once, and not at all when the file on disk already has the same content.
6. **Prune and record.** Paths from the previous `.redpen-manifest.json` that were not written this time are deleted. Unknown files are never touched. The new manifest is written last.

## URLs and collections

| Source | URL | Default template |
| --- | --- | --- |
| `content/posts/hello.md` | `/blog/hello/` | `post.html` |
| `content/pages/about.md` | `/about/` | `page.html` |
| `content/pages/guides/setup.md` | `/guides/setup/` | `page.html` |
| `content/pages/index.md` | `/` | `index.html` |
| `content/docs/index.md` | `/docs/` | `docs.html` if present, else `doc.html` |
| `content/docs/guides/index.md` | `/docs/guides/` | `doc.html` |
| `content/docs/guides/install.md` | `/docs/guides/install/` | `doc.html` |

Frontmatter `slug`, `url`/`permalink`, and `template`/`layout` override the computed values. `blog_path: ""` disables the blog index and serves posts at `/<slug>/`; `feed_path: ""` disables RSS.

## Templates and context

Templates are HTML files with `{{ expression }}` output, `{% if %}` and `{% for %}` control flow, includes, and `extends`/`block` inheritance. Output is HTML-escaped by default. Values marked trusted (`page.content`, `page.toc_html`, or an explicit `| safe`) print as HTML.

The context always contains `site` and `page`. Lists such as `posts`, `tags`, `topics`, `docs_nav`, and `related` appear only where they apply. Missing variables resolve to `Null` and render as empty rather than failing the build. See [Templates](../guides/templates.md) and the [template context reference](../reference/template-context.md).

## Derived outputs

One source tree produces several output families:

| Family | Examples | Toggle |
| --- | --- | --- |
| HTML | Pages, posts, docs, tag/topic pages, search page, `404.html` | Per collection/template |
| Markdown mirrors | `/blog/hello/index.md`, `/docs/guides/install/index.md` | `markdown_mirrors` |
| Feeds and crawlers | `feed.xml`, `sitemap.xml`, `robots.txt` | `feed_path`, `sitemap`, `robots` |
| Agent outputs | `llms.txt`, `llms-full.txt`, `llms-small.txt`, `/_llms-txt/docs*.txt`, `search-index.json` | `llms`, `search_index` |
| Host files | `_headers`, `_redirects` (aliases only) | `headers_file` |
| Build bookkeeping | `.redpen-manifest.json`, static files | Always / `static_dir` |

## Invariants

- **JavaScript is opt-in.** Pages are plain HTML and CSS plus `<script type="application/ld+json">` data. `page_script: true` adds one deferred script for instant search and copy buttons, and `search_ui: true` adds `/search/` with a small inline script and a full server-rendered list. `playground: true` on a page about an API adds one for ["Try it"](../guides/api-docs.md#let-readers-try-it). `redpen audit` rejects any other script unless you [allow it by name](../reference/audit.md#allow-your-own-scripts).
- **Raw HTML is escaped by default.** For content you trust, you can enable it in a document with frontmatter `raw_html: true`, or for the whole site with `allow_raw_html: true`. Prefer shortcodes or template markup.
- **Drafts are excluded everywhere.** A `draft: true` document does not appear in HTML, listings, feeds, sitemap, search, llms outputs, or redirects unless `--drafts` is passed or `drafts: true` is configured. With [`publish_at`](../guides/scheduling.md) it is a draft until that time.
- **Output is deterministic.** No build timestamps or random orderings are embedded. Only the time of a scheduled post makes a later build differ. Template and tag ordering is stable.
- **Rebuilds prune stale generated files.** A file recorded in the previous manifest that is no longer produced is deleted on the next build. Unknown files such as `CNAME` are preserved.

{{< callout type="info" title="Full rebuilds, safe pruning" >}}
Every build renders all content, and then writes only the files that changed. The manifest makes sure that removed or renamed content leaves no stale HTML, tags, mirrors, or bundles behind.
{{< /callout >}}

## Where redpen stops

- **Hosting:** `redpen serve` is for previews. Publish the output directory on any static host.
- **Images:** they are shrunk when you add them in `redpen edit` or run `redpen optimize-images`. The build offers browsers the smaller copies it finds, and [makes smaller ones for phones](../guides/performance.md#smaller-images-for-phones).
- **Navigation:** pages are ordinary links, and the browser loads each one.

## Next

- [Writing content](../guides/writing.md)
- [Templates](../guides/templates.md)
- [Docs sites](../guides/docs-sites.md)
- [Generated outputs reference](../reference/outputs.md)
