---
title: "Quickstart"
description: "Create a new site, add a post and a docs page, build the output, and preview it locally."
order: 3
---

This walkthrough builds a small site from scratch. You can run it inside this repository's dev shell or with a built `redpen` binary on your `PATH`.

## 1. Scaffold a site

Create a starter site with `redpen new`:

```bash
redpen new my-site
cd my-site
```

The scaffold writes `site.yaml`, a sample post, an about page, templates, and static assets. The generated site builds on its own; you can replace the templates with the default theme later.

## 2. Build the site

```bash
redpen build
```

Output is written to `public/`. Open `public/index.html` in a browser, or preview the site over HTTP:

```bash
redpen serve -p 8080
```

`redpen serve` builds the site and serves clean URLs such as `/blog/hello-world/` from the configured output directory.

{{< callout type="tip" title="Drafts while previewing" >}}
Pass `--drafts` to `redpen build` or `redpen serve` to include content with `draft: true`. Drafts are excluded from normal builds, feeds, the sitemap, and search.
{{< /callout >}}

## 3. Add a post

```bash
redpen new post "Hello, Docs" --tags docs,redpen --description "A first post about documentation."
```

Posts live in `content/posts/` and are published at `/blog/<slug>/`. Use `redpen new post --draft "Work in progress"` to create a draft.

## 4. Add a docs section and page

Docs live in `content/docs/`. Create a section with an index page, then add a page to it:

```bash
redpen new section "Guides" --order 1
redpen new doc "Writing pages" --section guides --order 2
```

The section index becomes `/docs/guides/` and the page becomes `/docs/guides/writing-pages/`. The docs sidebar, breadcrumbs, table of contents, and previous/next pager are generated from the folder structure and frontmatter.

## 5. Audit the result

The built-site audit checks internal links, fragments, assets, headings, metadata, JSON-LD, and stray executable scripts:

```bash
redpen audit
```

{{< callout type="info" title="What gets generated" >}}
Alongside HTML, a build emits `feed.xml`, `sitemap.xml`, `robots.txt`, `llms.txt`, `llms-full.txt`, `llms-small.txt`, Markdown mirrors, `search-index.json`, `_headers`, and `_redirects` when the matching features are enabled.
{{< /callout >}}

## Next steps

- [Writing content](../guides/writing.md) explains frontmatter, docs ordering, links, and shortcodes.
- [Templates and theme](../guides/templates.md) covers the template language and theme partials.
- [CLI reference](../reference/cli.md) lists every command and flag.

Press {{< kbd >}}Ctrl+C{{< /kbd >}} to stop `redpen serve` when you are done.
