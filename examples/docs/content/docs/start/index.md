---
title: "Getting started"
description: "Install redpen, scaffold or create a site, and build your first docs page."
section_title: "Get started"
section_order: 1
order: 1
sidebar_label: "Start overview"
---

This section takes you from an empty directory to a built site in a few commands. Nothing here requires Node.js or a frontend toolchain: redpen is a single Blood program that reads files and writes static output.

## What you need

- **Nix with flakes enabled** for the reproducible build, or a Blood 0.0.25 toolchain to build from source.
- A terminal and a text editor. Any editor works; content is plain Markdown and templates are plain HTML.

## Two ways to begin

1. **[Install redpen](install.md)** with the Nix flake or run the dev shell.
2. **[Follow the quickstart](quickstart.md)** to create a site, add a post and a docs page, build, and preview locally.

{{< callout type="tip" title="Use the docs example as a reference" >}}
This site lives in `examples/docs/` in the redpen repository. Its `site.yaml`, `content/docs/`, and templates show every docs feature in a working project.
{{< /callout >}}

## The mental model

A site is a folder with four things:

```text
my-site/
├── site.yaml        # site title, URLs, docs, and search settings
├── content/
│   ├── posts/       # blog posts → /blog/<slug>/
│   ├── pages/       # standalone pages → /<path>/
│   └── docs/        # docs pages → /docs/<path>/
├── templates/       # HTML templates and partials
└── static/          # copied verbatim to the output root
```

`redpen build` reads those folders, writes HTML and companion files into `public/`, and exits. There is no server state and no lockfile to reconcile.

## Next steps

- [Install redpen](install.md) on your machine.
- [Quickstart](quickstart.md) for the shortest path to a running site.
- [Writing content](../guides/writing.md) when you are ready to add pages.
