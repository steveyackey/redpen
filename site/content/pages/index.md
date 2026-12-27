---
title: "redpen"
description: "A static site generator for docs and blogs, written in Blood."
---

**redpen** is a static site generator: Markdown in, plain HTML out. Point it at a folder of Markdown, YAML, and HTML templates and it writes a docs site or blog, plus text files that software agents can read without scraping.

- **Zero JavaScript on content pages.** Semantic HTML and CSS. No framework, no hydration, no third-party requests. Only the optional `/search/` page has a script, and it still works with JavaScript disabled.
- **Docs and blogs in one tool.** Folder sections, sidebar labels, breadcrumbs, table of contents, previous/next pager, tags, topics, archives, pagination, related posts, and series.
- **Readable by humans and agents.** Every content page has a Markdown mirror, and every build writes `llms.txt`, `llms-full.txt`, `llms-small.txt`, per-section docs bundles, and `search-index.json`.
- **Deterministic builds.** A single native binary parses each template once, writes each file once, and prunes stale output using `.redpen-manifest.json`.

```sh title="terminal"
redpen new my-site
cd my-site
redpen build
redpen serve -p 8080
```

Start with the [Quickstart](../docs/start/quickstart.md), install the [CLI](../docs/start/install.md), or browse the full [documentation](../docs/index.md). The source lives on [GitHub](https://github.com/steveyackey/redpen).
