---
title: "Start"
description: "Install redpen, create a site, build it, and learn how content and templates become output."
section_title: "Start"
section_order: 1
order: 1
sidebar_label: "Overview"
---

From an empty directory to a built, audited site. redpen is a single binary: no Node.js, bundler, or client-side framework.

## What you need

- A terminal and a text editor. Content is Markdown; templates are plain HTML.
- One way to install redpen: a prebuilt binary for Linux x86_64, Linux arm64, or macOS arm64, or Nix with flakes enabled. Building from source requires Blood 0.0.25.

## Start here

1. **[Install redpen](install.md)** with the release installer, the Nix flake, or from source.
2. **[Follow the quickstart](quickstart.md)** to scaffold a site, build it, preview it locally, and run the audit.
3. **[Read the concepts](concepts.md)** to understand how sources become pages, mirrors, feeds, and indexes.

## The shape of a site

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

`redpen build` reads those folders, writes `public/`, and exits. No server state, no lockfile to reconcile.

{{< callout type="note" title="Scaffold first if you want examples to edit" >}}
`redpen new my-site` writes a complete starter with a post, an about page, a two-page docs section, buildable templates, `static/style.css`, `AGENTS.md`, and `CLAUDE.md`. See the [Quickstart](quickstart.md).
{{< /callout >}}

## Next steps

- [Install redpen](install.md)
- [Quickstart](quickstart.md)
- [How redpen works](concepts.md)
- [Writing content](../guides/writing.md)
