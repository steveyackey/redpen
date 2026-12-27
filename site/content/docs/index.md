---
title: "Documentation"
description: "Guides and reference for redpen, a static site generator written in Blood: docs, blogs, zero-JavaScript pages, and agent-readable output."
order: 1
---

**redpen** turns Markdown, YAML frontmatter, and HTML templates into a static site: HTML pages, docs navigation, RSS, a sitemap, JSON-LD, and plain-text output for software agents. It is a single [Blood](https://github.com/steveyackey/blood) binary. No JavaScript runtime, no Node toolchain, no third-party requests.

## What you get

- **Zero JavaScript on content pages.** The default theme inlines CSS, so a page is one request plus the favicon. The only script exception is the optional `/search/` page when `search_ui: true`.
- **Docs mode.** Folders become sections, `index.md` files become landing pages, and the sidebar, breadcrumbs, table of contents, and previous/next pager are generated from frontmatter.
- **Blogs.** Posts, tags, topics, pagination, archives, related posts, and series go through the same build pipeline as docs.
- **Agent-readable outputs.** Every content page has a Markdown mirror, and every build writes `llms.txt`, `llms-full.txt`, `llms-small.txt`, per-section docs bundles, and `search-index.json`.
- **Deterministic builds.** No build timestamps or random ordering. Rebuilds prune stale generated files using `.redpen-manifest.json` and leave unknown files such as `CNAME` alone.

## How these docs are organized

| Section | What it covers |
| --- | --- |
| [Start](start/index.md) | Installing redpen, building your first site, and the mental model |
| [Guides](guides/index.md) | Writing, shortcodes, templates, docs sites, blogs, search, output surfaces, theming, deployment, migration, and performance |
| [Reference](reference/index.md) | Every CLI command, frontmatter field, `site.yaml` key, template construct, context value, output path, and audit check |

For a working site, start with the [Quickstart](start/quickstart.md). To decide how to structure a project, read [How redpen works](start/concepts.md).

## For agents and tools

This site publishes the same content in several forms:

| Surface | Where |
| --- | --- |
| Site index | [/llms.txt](/llms.txt) |
| Full Markdown corpus | [/llms-full.txt](/llms-full.txt) |
| Abridged digest | [/llms-small.txt](/llms-small.txt) |
| Structured search entries | [/search-index.json](/search-index.json) |
| Browser search | [/search/](/search/) |
| Raw page Markdown | Any page's `Read as Markdown` link, or append `index.md` to its URL |

{{< callout type="tip" title="Links inside Markdown mirrors stay as Markdown" >}}
Docs pages are written with relative `.md` links such as `[Install](start/install.md)`. Built HTML rewrites them to page URLs; Markdown mirrors, `llms*.txt`, and the search index keep the original `.md` links.
{{< /callout >}}
