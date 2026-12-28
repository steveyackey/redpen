---
title: "redpen"
description: "redpen is a static site generator for docs, sites, and blogs, written in Blood."
updated: "2026-12-27"
---

**redpen** is a static site generator written in Blood. It can build docs, sites, and blogs from Markdown, YAML, and HTML templates. Your content is generated as plain HTML and CSS. JavaScript is optional within redpen templates, making search capabilities more reactive. Each page is also published in Markdown for easy agent consumption.

## Install

On macOS 15 or later (Apple silicon) and Linux (x86_64 or arm64):

```sh
curl -fsSL https://use-redpen.dev/install.sh | sh
```

With Nix:

```sh
nix profile install github:steveyackey/redpen
```

On 64-bit Windows, in PowerShell:

```powershell
irm https://use-redpen.dev/install.ps1 | iex
```

Then, make a site and open the editor:

```sh
redpen new my-site
redpen edit my-site
```

You can also run it with [Docker](../docs/start/install.md#with-docker). See [Install](../docs/start/install.md) for every option and the [Quickstart](../docs/start/quickstart.md) for the next steps.

## Write on the page itself

`redpen edit` opens your site in the browser. Click any text and type, drop in images, and fill in components with a form. It saves plain Markdown files. See [Visual editor](../docs/guides/editor.md).

## What you can build

- [Docs from folders](../docs/guides/docs-sites.md): the sidebar, breadcrumbs, table of contents, and previous/next links are made for you.
- [Blogs](../docs/guides/blogs.md): tags, topics, archives, pagination, related posts, series, drafts, and RSS.
- [Your own design](../docs/guides/templates.md): a single stylesheet, and HTML templates with inheritance, loops, and filters.
- [Instant search, opt-in](../docs/guides/search.md): a single setting adds search to every page and copy buttons to code.
- [Fast builds](../docs/guides/performance.md): a typical docs site builds in under a second.
- [A check before you publish](../docs/reference/audit.md): `redpen audit` finds broken links, missing assets, duplicate ids, and invalid JSON-LD.

## Text and JSON for agents

Every build also writes `llms.txt`, a Markdown copy of each page, and `search-index.json`, along with RSS, a sitemap, and JSON-LD. See [SEO and agents](../docs/guides/seo-and-agents.md).

## Publish

Publish your static site as a folder that can be uploaded to Cloudflare Pages, GitHub Pages, or any static host. `redpen build my-site` makes the folder. See [Deploying](../docs/guides/deploying.md). The source is on [GitHub](https://github.com/steveyackey/redpen).
