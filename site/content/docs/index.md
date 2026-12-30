---
title: "Documentation"
description: "Guides and reference for redpen, a static site generator written in Blood: docs, blogs, a visual editor, search, and agent-friendly output."
order: 1
updated: "2026-12-27"
---

**redpen** turns Markdown, YAML frontmatter, and HTML templates into a static site: HTML pages, docs navigation, RSS, a sitemap, JSON-LD, and plain-text output for software agents. It is a single program written in [Blood](https://github.com/anomalyco/blood).

## What you get

- Pages are plain HTML and CSS. The default theme has light and dark mode, and a few lines in `site.yaml` [change its look](guides/theming.md).
- JavaScript is opt-in. Set `page_script: true` for instant search and copy buttons; this site has it enabled. See [Search](guides/search.md#search-on-every-page).
- `redpen edit` opens a [visual editor](guides/editor.md) in your browser. You write on the page itself, and it saves Markdown.
- Folders under `content/docs/` become sections, and `index.md` files become their landing pages. The sidebar, breadcrumbs, table of contents, and previous/next links are generated from frontmatter.
- Blog posts go through the same build and get tags, topics, pagination, archives, related posts, and series.
- Every content page has a Markdown mirror, and every build writes `llms.txt`, `llms-full.txt`, `llms-small.txt`, per-section docs bundles, and `search-index.json`.
- The same input always produces the same output, byte for byte. A rebuild deletes files it no longer generates and leaves unknown files such as `CNAME` alone.

## How these docs are organized

| Section | What it covers |
| --- | --- |
| [Get started](start/index.md) | Installing redpen, building and publishing your first site, and how a build works |
| [Guides](guides/index.md) | The visual editor, writing, shortcodes, components, templates, docs sites, blogs, search, SEO, theming, deployment, migration, and performance |
| [Reference](reference/index.md) | Every CLI command, frontmatter field, `site.yaml` key, template construct, context value, output path, and audit check |

For a working site, start with the [Quickstart](start/quickstart.md). To decide how to structure a project, read [How redpen works](start/concepts.md).

## For agents and tools

This site publishes the same content in several forms:

| Format | Where |
| --- | --- |
| Site index | [/llms.txt](/llms.txt) |
| Full Markdown corpus | [/llms-full.txt](/llms-full.txt) |
| Abridged digest | [/llms-small.txt](/llms-small.txt) |
| Structured search entries | [/search-index.json](/search-index.json) |
| Browser search | [/search/](/search/) |
| Raw page Markdown | The Markdown link at the bottom of any page, or append `index.md` to its URL |

{{< callout type="tip" title="Links work in the HTML and in the Markdown copies" >}}
Docs pages are written with relative `.md` links such as `[Install](start/install.md)`. The HTML, the Markdown mirrors, and `llms*.txt` get the address of the page instead. The search index keeps the text as written.
{{< /callout >}}
