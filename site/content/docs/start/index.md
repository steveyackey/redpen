---
title: "Get started"
description: "Install redpen, create a site, build it, and learn how content and templates become output."
section_title: "Get started"
section_order: 1
section_icon: bolt
section_hint: "Install redpen and make a site"
order: 1
sidebar_label: "Overview"
updated: "2026-12-27"
---

This section takes you from an empty directory to a published site. redpen is a single binary, so installing it is one download.

## What you need

- A terminal and a text editor. Content is Markdown; templates are plain HTML.
- One way to install redpen: a prebuilt binary for Linux x86_64, Linux arm64, macOS arm64 (15 or later), or Windows x86_64; Nix with flakes enabled; or Docker. Building from source requires Blood 0.0.25.

## Start here

1. **[Install redpen](install.md)** with a single command on macOS, Linux, and Windows, or with Nix, Docker, or from source.
2. **[Follow the quickstart](quickstart.md)** to create a site, preview it, write in it, check it, and publish it.
3. **[Read the concepts](concepts.md)** to understand how sources become pages, mirrors, feeds, and indexes.

## Site layout

```text
my-site/
├── site.yaml        # title, URLs, docs, search, and output toggles
├── content/
│   ├── posts/       # blog posts    -> /blog/<slug>/
│   ├── pages/       # standalone pages -> /<path>/
│   └── docs/        # docs pages     -> /docs/<path>/
├── templates/       # HTML templates and partials
├── static/          # copied verbatim to the output root
└── public/          # generated output (never edit by hand)
```

`redpen build` reads those folders, writes `public/`, and exits.

{{< callout type="note" title="Scaffold first if you want examples to edit" >}}
`redpen new my-site` writes a complete site with a post, an about page, a two-page docs section, templates, `static/style.css`, `AGENTS.md`, and `CLAUDE.md`. See the [Quickstart](quickstart.md).
{{< /callout >}}

After the three pages above, continue with [Writing content](../guides/writing.md).
