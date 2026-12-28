---
title: "redpen"
description: "A static site generator for docs and blogs, written in Blood."
updated: "2026-12-27"
---

**redpen** is a static site generator. Point it at a folder of Markdown, YAML, and HTML templates and it writes a docs site or a blog as plain HTML and CSS.

Each build also writes the content as text for programs: a Markdown copy of every page, `llms.txt`, and `search-index.json`. Pages are plain HTML and CSS, JavaScript is opt-in, and the same input always produces the same output.

```sh title="terminal"
redpen new my-site
cd my-site
redpen build
redpen serve -p 8080
```

Start with the [Quickstart](../docs/start/quickstart.md), install the [CLI](../docs/start/install.md), or browse the full [documentation](../docs/index.md). The source lives on [GitHub](https://github.com/steveyackey/redpen).
