---
title: "SEO and agents"
description: "How redpen publishes for search engines and AI agents: JSON-LD, sitemap, llms.txt, Markdown mirrors, search-index.json, and redpen search."
sidebar_label: "Agents & outputs"
order: 5
tags: [Agents, SEO, Search]
---

A static site is already easy for machines to read: every page is HTML at a stable URL. redpen adds structured formats on top so search engines, feed readers, language models, and command-line agents do not have to scrape or guess.

## For agents

Agents work best with plain text, stable URLs, and an index of what exists. Start with these four surfaces:

| Surface | URL | Use it for |
| --- | --- | --- |
| Site index | `/llms.txt` | A compact list of posts, docs, pages, and feeds |
| Full text | `/llms-full.txt` | Every published page as raw Markdown in one file |
| Abridged digest | `/llms-small.txt` | Titles, URLs, and descriptions without full bodies |
| Search index | `/search-index.json` | Structured records for local or browser search |

Every content page also has a Markdown mirror at its own URL with `.md` appended (for example `/docs/guides/writing/index.md`), and a `Read as Markdown` link in the footer. Hidden pages and drafts are left out of all of these surfaces.

## llms.txt files

`llms.txt` follows the llmstxt.org convention: an H1 title, a blockquote summary, and sections for posts, docs, pages, and feeds. Each docs section also gets a bundle of its full Markdown at `/_llms-txt/docs-<section-slug>.txt`.

```text
# redpen Docs

> Guides and reference for redpen, a fast, accessible, zero-JavaScript static site generator written in Blood.

## Docs

- [Getting started](https://example.com/docs/start/): Install redpen, scaffold a site, and build it.
- Section bundle: https://example.com/_llms-txt/docs-start.txt

## Feeds & tools

- [RSS feed](https://example.com/feed.xml)
- [Sitemap](https://example.com/sitemap.xml)
- [Full text](https://example.com/llms-full.txt)
- [Abridged](https://example.com/llms-small.txt)
- [Search index](https://example.com/search-index.json)
```

{{< callout type="info" title="Absolute URLs in bundles" >}}
Links inside `llms.txt` and the per-section bundles use `site.yaml`'s `base_url`, so an agent given only the file can still resolve every URL. Markdown mirrors keep relative `.md` links so they work inside a cloned repository.
{{< /callout >}}

## Markdown mirrors and link rewriting

Each page has a mirror with frontmatter stripped: a heading, the description, and the raw Markdown body. Links written as relative `.md` paths such as `[Shortcodes](shortcodes.md)` stay as `.md` in mirrors and bundles. In built HTML, redpen rewrites them to the rendered page URL (`/docs/guides/shortcodes/`) and keeps any `#fragment`.

This happens only in HTML. The rendered page, the mirror, `llms*.txt`, and the search index stay consistent without duplicating content.

## The search index

When `search_index: true` (the default), the build writes `/search-index.json`: a compact array ordered with posts newest first, then pages, then docs in navigation order. Each entry carries metadata and the raw Markdown body:

```json
{
  "title": "Writing content",
  "url": "/docs/guides/writing/",
  "permalink": "https://example.com/docs/guides/writing/",
  "kind": "doc",
  "section": "guides",
  "description": "Frontmatter, docs sections, ordering, hidden pages, cross-links, and code blocks in redpen.",
  "excerpt": "Content is plain Markdown with a YAML frontmatter block.",
  "tags": [],
  "date": "",
  "reading_time": 4,
  "headings": ["Frontmatter basics", "Dates and tags"],
  "text": "Content is plain Markdown with a YAML frontmatter block..."
}
```

### Querying from the CLI

`redpen search` searches content directly without a build. Results rank title matches above tags, headings, descriptions, and body text:

```bash
redpen search "shortcodes callout" examples/docs
redpen search "frontmatter" examples/docs --kind doc --limit 5
redpen search "search-index" examples/docs --json
```

`--kind` accepts `post`, `page`, or `doc`, `--tag` filters by tag, and `--json` returns a stable object with `query`, `count`, and `results`. An empty result set exits 0.

### The optional /search/ page

Set `search_ui: true` to emit `/search/`. The page is server-rendered with a complete catalog of indexed entries, so it works with JavaScript disabled. A small inline script then loads `/search-index.json`, filters as you type or from `?q=`, and renders results with `document.createElement` and `textContent` so untrusted text can never become markup.

{{< callout type="warning" title="Search is the only script exception" >}}
Every other page stays zero-JavaScript. `redpen audit` fails if any HTML file other than `/search/index.html` (when `search_ui` is enabled) contains an executable script. JSON-LD data scripts are always allowed.
{{< /callout >}}

`search_ui` defaults to `false` in the library and in `site.yaml`; set it explicitly when you want the page:

```yaml
search_index: true
search_ui: true
```

## Structured data and metadata

Every page includes canonical URLs, meta descriptions, Open Graph and Twitter tags, and JSON-LD:

- Posts emit `BlogPosting` with dates, author, word count, tags, and image when present.
- Docs pages emit `TechArticle` plus a `BreadcrumbList`.
- Other pages emit `WebSite`.

JSON-LD values are JSON-escaped and have `<` replaced with `\u003c`, so a title containing `</script>` cannot break out of the data block. Pages with `draft: true` are excluded; `404.html` is marked `noindex` and has no canonical URL.

## Sitemap, robots, and feeds

- `/sitemap.xml` lists every published post, page, docs route, tag index, and paginated page.
- `/robots.txt` allows all crawlers and explicitly allows AI crawlers when `allow_ai_crawlers: true`.
- `/feed.xml` is RSS 2.0 with full content, categories, and absolute URLs for posts.
- `_headers` sets `Content-Type: text/markdown; charset=utf-8` for mirrors and marks `search-index.json` as JSON for Cloudflare Pages and Netlify.
- `_redirects` contains 301 rules for frontmatter `aliases`.

## Audit the built site

`redpen audit` checks the output directory for broken internal links and fragments, missing assets, duplicate IDs, exactly one `<h1>` per page, meta descriptions and canonicals, valid JSON-LD, and stray executable scripts:

```bash
redpen build examples/docs
redpen audit examples/docs
```

Use `--json` for a machine-readable report. The audit exits non-zero when it finds a problem, which makes it safe to run before every deploy.

{{< details summary="What the audit checks" >}}
The audit walks every `.html` file and verifies: one `<h1>`, a meta description, a canonical link (except 404), parseable JSON-LD, no executable `<script>` except JSON-LD and the allowed search page script, internal `href`/`src`/`srcset` targets that exist, `#fragment` targets that match an `id` or `name` in the target page, and no duplicate `id` attributes. It also checks basic mirror, llms, and search-index coverage.
{{< /details >}}

## Practical checklist

1. Give every page a real `description`.
2. Use relative `.md` links between content pages.
3. Run `redpen build`, `redpen audit`, and `redpen search` before publishing.
4. Keep hidden pages out of navigation, search, llms files, and the sitemap by marking them `hidden: true`.
5. Enable `search_ui` only when you want the `/search/` page and its small script.
