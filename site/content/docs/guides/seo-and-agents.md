---
title: "SEO and agents"
description: "How redpen publishes for search engines and AI agents: RSS, sitemap, robots, JSON-LD, llms.txt files, Markdown mirrors, _headers, and _redirects."
order: 8
sidebar_label: "SEO & agents"
---

A static site is already easy for machines to read, because every page is HTML at a stable URL. redpen adds structured formats so that search engines, feed readers, language models, and command-line agents do not have to scrape or guess.

## Outputs at a glance

| Output | Toggle (default) | Purpose |
| --- | --- | --- |
| `feed.xml` | `feed_path: "feed.xml"` | RSS 2.0 feed with full post content |
| `sitemap.xml` | `sitemap: true` | All published routes with `lastmod` where known |
| `robots.txt` | `robots: true` | Crawler rules, AI crawler allowances, sitemap URL |
| `llms.txt` | `llms: true` | Index of posts, docs, pages, and tools |
| `llms-full.txt` | `llms: true` | Full Markdown bodies of every published item |
| `llms-small.txt` | `llms: true` | Abridged digest without full bodies |
| `/_llms-txt/docs*.txt` | `llms: true` | Per-section docs bundles with full Markdown |
| `search-index.json` | `search_index: true` | Structured entries for search and tooling |
| `<url>index.md` | `markdown_mirrors: true` | Raw Markdown mirror beside every content page |
| `_headers` | `headers_file: true` | Security headers and content types for hosting |
| `_redirects` | Always when aliases exist | 301 rules from frontmatter `aliases` |

Exact paths and content details are in the [outputs reference](../reference/outputs.md).

## RSS, sitemap, and robots

### RSS feed

`feed.xml` is RSS 2.0 with channel title, home link, description, language, managing editor (when `author` is set), `atom:link`, `lastBuildDate` (the newest post date), and one item per published post with `title`, `link`, `guid`, `pubDate`, excerpt `description`, full `content:encoded`, and tag `category` elements. URLs are absolute using `base_url`. Set `feed_path: ""` to disable it.

### Sitemap

`sitemap.xml` lists the home page, blog index, posts, standalone pages, docs landing and visible docs (all with `lastmod` from `updated`, else `date`), tag pages, topic routes, paginated pages, and `/search/` when rendered. Drafts and hidden docs are excluded.

### robots.txt

`robots.txt` allows all crawlers and includes the absolute sitemap URL. With `allow_ai_crawlers: true` (default) it adds explicit `Allow: /` blocks for:

`GPTBot`, `OAI-SearchBot`, `ChatGPT-User`, `ClaudeBot`, `Claude-SearchBot`, `PerplexityBot`, `Google-Extended`, `Applebot-Extended`, and `CCBot`.

Set `allow_ai_crawlers: false` to emit only the wildcard rule and sitemap line.

## Metadata and JSON-LD

The default theme's `base.html` emits:

- `<title>` as `Page · Site`, or only `Site` on the home page when titles match.
- Meta description with a site fallback, canonical URL (except `404.html`), theme color, favicon, and RSS autodiscovery.
- A `<link rel="alternate" type="text/markdown">` pointing at the page's Markdown mirror when mirrors are enabled.
- Open Graph (`og:site_name`, `og:title`, `og:description`, `og:type`, `og:url`, optional `og:image`) and Twitter card tags.
- For posts: `article:published_time`, `article:modified_time` when `updated` is set, and one `article:tag` per tag.
- JSON-LD: `BlogPosting` on posts (with dates, URL, author, publisher, language, word count, reading time, keywords, optional image), `TechArticle` + `BreadcrumbList` on docs pages, and `WebSite` on other pages.

Custom themes own their JSON-LD. Whatever template emits it must escape values correctly:

```html
{{ page.title | json | replace("<", "\\u003c") | safe }}
```

{{< callout type="danger" title="JSON-LD is raw text" >}}
HTML entities are not decoded inside `<script type="application/ld+json">`. Emit every value with `| json | replace("<", "\\u003c") | safe` so quotes stay valid JSON and `</script>` can never close the block early. `redpen audit` verifies that every JSON-LD block parses as JSON.
{{< /callout >}}

## Files for language models

### llms.txt

`llms.txt` follows the llmstxt.org convention: an H1 site title, a blockquote description, then sections for Posts, Docs, Pages, and Feeds & tools. Docs entries include a per-section bundle link followed by nested page links.

```text
# redpen

> The fast, agent-friendly static site generator written in Blood.

## Posts

- [Hello, World!](https://use-redpen.dev/blog/hello-world/): Welcome to the site.

## Docs

- [Start docs bundle](https://use-redpen.dev/_llms-txt/docs-start.txt)
  - [Install redpen](https://use-redpen.dev/docs/start/install/): Install from a release binary, Nix, or source.

## Pages

- [redpen](https://use-redpen.dev/): The fast, agent-friendly static site generator written in Blood.

## Feeds & tools

- [Full text (llms-full.txt)](https://use-redpen.dev/llms-full.txt)
- [Abridged digest (llms-small.txt)](https://use-redpen.dev/llms-small.txt)
- [Search index (search-index.json)](https://use-redpen.dev/search-index.json)
```

All links in `llms.txt`, `llms-full.txt`, `llms-small.txt`, and bundles use absolute URLs built from `base_url`.

### llms-full.txt

`llms-full.txt` contains the full raw Markdown body of every published post, page (including the home page when it has a source `index.md`), and docs page, each preceded by its title, canonical URL, and date/tags or description.

### llms-small.txt

`llms-small.txt` is the abridged digest for tight context budgets. For each post, doc, and page it lists a linked heading, description (or excerpt), and no full body. It also depends on `base_url` for canonical links.

### Per-section docs bundles

Each docs section with visible docs gets a full-Markdown bundle under `/_llms-txt/`:

| Docs section | Bundle path |
| --- | --- |
| Root (`""`) | `/_llms-txt/docs.txt` |
| `start` | `/_llms-txt/docs-start.txt` |
| `guides/advanced` | `/_llms-txt/docs-guides-advanced.txt` |

Bundles contain a site/section heading, description, canonical site line, and each doc's title, URL, description, and raw body separated by horizontal rules.

### Exclusions

- Drafts are excluded from every llms output.
- Docs with `hidden: true` or `sidebar: false` are excluded from llms outputs.
- Any document with `llms: false` is excluded from `llms.txt`, `llms-full.txt`, `llms-small.txt`, and bundles.
- The home page is included when `content/pages/index.md` exists; a synthetic home page is not included.
- Docs landing pages and section pages are included in their section's bundle when they are visible.

## Markdown mirrors

With `markdown_mirrors: true` (default), every content page gets a Markdown mirror next to its HTML:

| Page | HTML | Markdown mirror |
| --- | --- | --- |
| Home | `/index.html` | `/index.md` |
| Post | `/blog/hello/index.html` | `/blog/hello/index.md` |
| Page | `/about/index.html` | `/about/index.md` |
| Docs page | `/docs/guides/install/index.html` | `/docs/guides/install/index.md` |
| Docs landing | `/docs/index.html` | `/docs/index.md` when `content/docs/index.md` exists |

- A mirror is the raw Markdown body with frontmatter stripped. Shortcodes, fence `title=` metadata, and relative `.md` links are preserved as written.
- The docs home mirror is the body of `content/docs/index.md`; a synthetic docs landing page has no mirror.
- The home mirror is the body of `content/pages/index.md` when present and non-empty; otherwise it falls back to the site title and description.
- Synthetic routes (`blog.html`, `tags.html`, tag pages, topic pages, `/search/`, `404.html`) have no mirrors.
- The default theme links each mirror with `<link rel="alternate" type="text/markdown">` and a `Read as Markdown` footer link. Hidden docs still get mirrors; drafts do not.

## Markdown link rewriting

Write internal links as relative `.md` paths:

```markdown
See [Shortcodes](shortcodes.md) and the [CLI reference](../reference/cli.md#update).
```

In built HTML only, redpen rewrites relative and root-relative `.md` `href` values to directory-style page URLs, resolving `.`/`../` against the current page and preserving `#fragment`. External URLs, `mailto:`, protocol-relative links, fragment-only links, and links with query strings are left alone. Markdown mirrors, `llms*.txt`, search `text`, and template links are never rewritten.

## Host headers and redirects

### `_headers`

`_headers` uses Cloudflare Pages / Netlify syntax. It contains:

- `/*` security headers: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- Each Markdown mirror with `Content-Type: text/markdown; charset=utf-8`.
- Each docs bundle, `llms.txt`, `llms-full.txt`, and `llms-small.txt` with `Content-Type: text/plain; charset=utf-8`.
- `/search-index.json` with `Content-Type: application/json; charset=utf-8` when `search_index: true`.

Disable the file with `headers_file: false`, for example when your host does not read `_headers`.

### `_redirects`

Frontmatter `aliases` generates 301 rules, written only when at least one alias exists:

```text
/old-install/ /docs/guides/install/ 301
```

Aliases work on posts, pages, and docs. Drafts are excluded. Hosts that support `_redirects` (Cloudflare Pages, Netlify) apply it automatically; configure equivalent redirects elsewhere.

## The audit gate

Run the built-site audit after building and before deploying:

```sh title="terminal"
redpen build
redpen audit
```

`redpen audit` checks every HTML file for one `<h1>`, meta description, canonical URL, parseable JSON-LD, script policy, internal links and `#fragment` targets, duplicate ids, inline event handlers, and `javascript:` URLs. See the [audit reference](../reference/audit.md).

## Checklist

1. Set `base_url` to your absolute origin (no trailing slash).
2. Give every page a real `description`.
3. Link internally with relative `.md` paths.
4. Run `redpen build`, `redpen audit`, and optionally `redpen search` before publishing.
5. Check `/llms.txt`, `/search-index.json`, and a `.md` mirror after deploying.
6. Keep hidden pages out of navigation and discovery with `hidden: true` or `search: false` / `llms: false`.
