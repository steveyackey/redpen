---
title: "redpen Docs"
description: "Documentation for redpen, a fast, accessible, zero-JavaScript static site generator written in Blood."
---

**redpen** turns Markdown, YAML frontmatter, and HTML templates into a fast static site with a docs mode, RSS, sitemap, JSON-LD, `llms.txt`, Markdown mirrors, a search index, and no executable JavaScript on content pages.

This example site is the documentation you are reading. It is built from the same `theme/` templates and `scripts/sync-theme.sh` workflow that ship with the repository.

## Start here

- **[Documentation](docs/index.md)** — the full docs landing page with every section and page.
- **[Quickstart](docs/start/quickstart.md)** — create a site, write a page, build it, and preview it locally.
- **[Install](docs/start/install.md)** — build from the Nix flake, the dev shell, or source.
- **[Writing content](docs/guides/writing.md)** — frontmatter, docs sections, callouts, and relative links.
- **[Templates and theme](docs/guides/templates.md)** — template syntax, filters, includes, and the default theme.
- **[Shortcodes](docs/guides/shortcodes.md)** — titled code fences, callouts, figures, details, link cards, cards, steps, and keyboard keys in Markdown.
- **[SEO and agents](docs/guides/seo-and-agents.md)** — `llms.txt`, Markdown mirrors, `search-index.json`, and `redpen search`.
- **[CLI reference](docs/reference/cli.md)** — every command and flag.

## For agents and tools

- [Search the site](/search/) — server-rendered catalog with optional type-to-filter.
- [llms.txt](/llms.txt) — a compact index of pages and feeds for language models.
- [search-index.json](/search-index.json) — the machine-readable search index.
