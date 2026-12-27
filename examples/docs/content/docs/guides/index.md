---
title: "Guides"
description: "How to write content, shape templates, use shortcodes, and publish outputs that work for people and agents."
section_title: "Guides"
section_order: 2
order: 1
---

These guides go beyond the first build. Each page focuses on one part of a real site: authoring Markdown, changing templates, adding shortcodes, and exposing content to search engines and AI agents.

## Guides in this section

- **[Writing content](writing.md)** — frontmatter, headings, docs sections, ordering, hidden pages, links, and code blocks.
- **[Templates and theme](templates.md)** — template syntax, filters, includes, inheritance, and the default theme's partials.
- **[Shortcodes](shortcodes.md)** — titled code fences, callouts, figures, collapsible details, link cards, cards, steps, and keyboard keys.
- **[SEO and agents](seo-and-agents.md)** — JSON-LD, sitemap, RSS, `llms.txt`, Markdown mirrors, the search index, and `redpen search`.

{{< figure src="/images/build-pipeline.svg" alt="Diagram: Markdown content, HTML templates, and site.yaml feed into redpen build, which outputs HTML pages, RSS, sitemap, llms.txt, Markdown mirrors, and search-index.json." caption="One source tree, many outputs. Every build writes the HTML site and the agent-facing files from the same content." width="720" height="260" loading="lazy" >}}

{{< callout type="note" title="Every guide has a Markdown mirror" >}}
The `Read as Markdown` link at the bottom of each page points to a raw `.md` copy. Links written as relative `.md` paths stay as Markdown in mirrors and `llms*.txt`, and are rewritten to page URLs only in built HTML.
{{< /callout >}}

## How to read a guide

Each guide starts with the task and the result you should expect. Tables list options with their defaults. Code blocks show exact commands or frontmatter you can copy.

{{< details summary="Looking for the command-line flags?" >}}
The [CLI reference](../reference/cli.md) lists every command and option in one table. The [frontmatter reference](../reference/frontmatter.md) does the same for content metadata.
{{< /details >}}
