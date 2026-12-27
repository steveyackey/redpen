---
title: "Guides"
description: "Task guides for writing content, building docs and blogs, styling templates, and publishing for people and agents."
section_title: "Guides"
section_order: 2
order: 1
---

What comes after the first build. Each page covers one part of a real site: writing Markdown, shaping templates, configuring docs and blogs, and publishing the output.

## Guides in this section

| Guide | What it covers |
| --- | --- |
| [Writing content](writing.md) | Frontmatter, Markdown, excerpts, drafts, raw HTML opt-in, links, tags, series |
| [Shortcodes](shortcodes.md) | Callouts, figures, details, keyboard keys, link cards, cards, steps, titled code fences |
| [Templates](templates.md) | Template syntax, inheritance, includes, default theme layout, JSON-LD escaping |
| [Docs sites](docs-sites.md) | Folders as sections, ordering, sidebar, breadcrumbs, TOC, prev/next pager |
| [Blogs](blogs.md) | Posts, pagination, tags, topics, archives, related posts, series |
| [Search](search.md) | Search index, optional `/search/` page, CLI search, scoring |
| [SEO and agents](seo-and-agents.md) | RSS, sitemap, robots, JSON-LD, `llms*.txt`, mirrors, `_headers`, `_redirects` |
| [Theming](theming.md) | Theme structure, CSS tokens, inline styles, sync script |
| [Deploying](deploying.md) | Static hosting, Cloudflare Pages workflow, Nix builds, redirects, updates |
| [Migrating from Starlight](migrating-from-starlight.md) | Mapping Astro/Starlight concepts to redpen, checklist |
| [Performance](performance.md) | Build model, benchmarks, zero-JS runtime, CSS, images |

## How to read a guide

Each guide leads with the task, then lists options, defaults, and examples you can copy. For exhaustive lists, use the [Reference](../reference/index.md):

- [CLI reference](../reference/cli.md): commands, flags, exit codes.
- [Frontmatter reference](../reference/frontmatter.md): every content field.
- [Site configuration](../reference/site-config.md): every `site.yaml` key.
- [Template syntax](../reference/template-syntax.md) and [template context](../reference/template-context.md).
- [Generated outputs](../reference/outputs.md): every path a build writes.
- [Audit](../reference/audit.md): what the built-site gate checks.

{{< callout type="tip" title="Every page has a Markdown mirror" >}}
The `Read as Markdown` link on each docs page points to the raw `.md` copy. Links written as relative `.md` paths stay as Markdown in mirrors and `llms*.txt`, and are rewritten to page URLs only in built HTML.
{{< /callout >}}
