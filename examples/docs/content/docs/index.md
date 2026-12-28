---
title: "redpen Documentation"
description: "Guides, tutorials, and reference for building fast, accessible, agent-friendly sites with redpen."
order: 1
---

**redpen** is a small static site generator written in Blood. It reads Markdown with YAML frontmatter, renders it through HTML templates, and writes a complete static site: HTML pages, RSS, a sitemap, `robots.txt`, JSON-LD, `llms.txt`, `llms-small.txt`, Markdown mirrors, `search-index.json`, `_headers`, and `_redirects`.

The docs are split into three sections. Start with the quickstart if you want a working site in a minute, read the guides when you want to shape content and templates, and keep the reference open while you build.

## What you get

- **Zero JavaScript on content pages.** CSS is inlined from `partials/styles.html`, so a page is one request plus the favicon. The only exception is the optional `/search/` page when `search_ui: true`.
- **Docs mode.** Folders become sections, `index.md` files become section landing pages, and the sidebar, breadcrumbs, table of contents, and previous/next pager are generated for you.
- **Agent-friendly outputs.** Every page has a Markdown mirror, and the site publishes structured indexes that people and tools can both read.
- **Deterministic builds.** No timestamps, random orderings, or environment paths are embedded in output.

## How these docs are organized

| Section | What it covers |
| --- | --- |
| [Get started](start/index.md) | Installing redpen, creating a site, and building it |
| [Guides](guides/index.md) | Writing content, templates, shortcodes, and agent-facing outputs |
| [Reference](reference/index.md) | CLI commands and frontmatter fields |

> **Tip:** Every page has a `Read as Markdown` link in the footer and a `.md` mirror at the same URL. Agents can skip the HTML entirely.

## Reading the docs as an agent

The site ships three complementary surfaces: human-readable HTML, per-page Markdown mirrors, and bundle files. See [SEO and agents](guides/seo-and-agents.md) for the full list, or fetch [llms.txt](/llms.txt) and [search-index.json](/search-index.json) directly.
