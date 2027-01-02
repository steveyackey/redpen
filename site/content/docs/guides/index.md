---
title: "Guides"
description: "Task guides for writing content, building docs and blogs, styling templates, and publishing for people and agents."
section_title: "Guides"
section_order: 2
section_icon: book
section_hint: "How to do one thing at a time"
order: 1
updated: "2027-01-02"
---

These guides cover the work after your first build: writing Markdown, editing templates, setting up docs and blogs, and publishing the output.

## Guides in this section

| Guide | What it covers |
| --- | --- |
| [Writing content](writing.md) | Frontmatter, Markdown, excerpts, drafts, raw HTML opt-in, links, tags, series |
| [Visual editor](editor.md) | Writing on the page, images, tags and categories, keyboard shortcuts, port forwarding, editing from a phone, sign-in |
| [Shortcodes](shortcodes.md) | Callouts, figures, details, tabs, keyboard keys, link cards, cards, steps, titled code fences |
| [Your own components](components.md) | Templates as shortcodes, fields, editor forms |
| [Blood components](blood-components.md) | Experimental: interactive parts with blood-web, and animations with Blood UI or a library such as SerumUI |
| [Templates](templates.md) | Template syntax, inheritance, includes, default theme layout, JSON-LD escaping |
| [Docs sites](docs-sites.md) | Folders as sections, ordering, sidebar, breadcrumbs, TOC, prev/next pager |
| [API docs](api-docs.md) | Pages for each endpoint of an API, from its OpenAPI file |
| [Code docs](code-docs.md) | Pages from the comments in Go, .NET, and TypeScript code |
| [Docs versions](versions.md) | The docs of older releases beside the current ones |
| [Translations](translations.md) | A site in several languages, one page at a time |
| [Blogs](blogs.md) | Posts, pagination, tags, topics, archives, related posts, series |
| [Search](search.md) | Search index, `/search/` page, search box on every page, CLI search, ranking |
| [SEO and agents](seo-and-agents.md) | Search engines, AI crawlers, share images, RSS, sitemap, robots, JSON-LD, `llms*.txt`, mirrors, `_headers`, `_redirects` |
| [Email and social media](sharing.md) | New posts by email, on Mastodon, Bluesky, and LinkedIn, from the feed |
| [Theming](theming.md) | Theme structure, CSS tokens, inline styles, sync script |
| [Hooks](hooks.md) | Your own programs before and after a build: Tailwind, pages from code, diagrams, PDFs |
| [Scheduled posts](scheduling.md) | Posts that go online by themselves, with Cloudflare or GitHub Actions |
| [Updating](updating.md) | redpen and your site in one step, with a question first and a way back |
| [Deploying](deploying.md) | Cloudflare, GitHub Pages, Netlify, Vercel, GitLab, your own server, redirects |
| [Migrating from Starlight](migrating-from-starlight.md) | Mapping Astro/Starlight concepts to redpen, checklist |
| [Performance](performance.md) | Build model, benchmarks, what pages load, caching, CSS, images |

## When you need every option

Guides explain a task with examples you can copy. The [Reference](../reference/index.md) lists every flag, field, and key:

- [CLI reference](../reference/cli.md): commands, flags, exit codes.
- [Frontmatter reference](../reference/frontmatter.md): every content field.
- [Site configuration](../reference/site-config.md): every `site.yaml` key.
- [Template syntax](../reference/template-syntax.md) and [template context](../reference/template-context.md).
- [Generated outputs](../reference/outputs.md): every path a build writes.
- [Audit](../reference/audit.md): what the built-site gate checks.

{{< callout type="tip" title="Every page has a Markdown mirror" >}}
The Markdown link at the bottom of each page points to the raw `.md` copy. Links written as relative `.md` paths become the address of the page, in the HTML and in the copies.
{{< /callout >}}
