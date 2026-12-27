---
title: "Quickstart"
description: "Scaffold a redpen site, build and preview it, create Markdown pages, and run the audit from the terminal."
order: 3
---

Build a small site from scratch. Run the commands with a `redpen` binary on your `PATH` or with `blood run --` inside the repository dev shell. See [Install](install.md) if you do not have the CLI yet.

## 1. Scaffold a site

```sh title="terminal"
redpen new my-site
cd my-site
```

`redpen new` refuses to scaffold into a non-empty directory. The starter contains 24 files:

```text
my-site/
├── site.yaml
├── AGENTS.md
├── CLAUDE.md
├── content/
│   ├── posts/hello-world.md
│   ├── pages/about.md
│   └── docs/
│       ├── index.md
│       └── guides/
│           ├── index.md
│           └── getting-started.md
├── templates/          # base, index, post, page, blog, tag, tags, 404,
│                       # docs, doc, search, and three partials
└── static/
    ├── style.css
    └── favicon.svg
```

The scaffold enables `search_ui: true`, links a small external `static/style.css`, and includes `AGENTS.md` plus a `CLAUDE.md` that imports it.

## 2. Build the site

```sh title="terminal"
redpen build
```

Output goes to `public/` (or `output_dir` in `site.yaml`). Use `-o OUT` or `--out OUT` to write somewhere else:

```sh title="terminal"
redpen build -o dist
```

Alongside HTML, a build writes Markdown mirrors, `feed.xml`, `sitemap.xml`, `robots.txt`, `llms.txt`, `llms-full.txt`, `llms-small.txt`, `search-index.json`, `_headers`, and `.redpen-manifest.json`. `_redirects` appears only when a document declares `aliases`. Use `--drafts` to include documents with `draft: true` in a local build.

## 3. Preview locally

```sh title="terminal"
redpen serve -p 8080
```

`redpen serve` builds the site once and then serves `public/` over HTTP at `http://127.0.0.1:8080/`. Clean URLs such as `/blog/hello-world/` resolve to `index.html`; missing paths return `404.html` with status 404. It serves `.md` mirrors as `text/markdown; charset=utf-8`.

{{< callout type="warning" title="serve is a preview server, not a watcher" >}}
`redpen serve` builds when it starts and then serves the output until you stop it with {{< kbd >}}Ctrl+C{{< /kbd >}}. It does not rebuild on file changes; restart it after editing. For draft previews, run `redpen serve --drafts`.
{{< /callout >}}

## 4. Create content

```sh title="terminal"
redpen new post "Release Notes" --description "What shipped in this release." --tags release,redpen
redpen new page "Contact" --description "How to reach the project."
redpen new doc "Tuning" --section guides --order 20 --description "Adjust build and output settings."
redpen new section "Reference" --order 30
```

| Command | Writes | URL |
| --- | --- | --- |
| `redpen new post "Title"` | `content/posts/<slug>.md` | `/blog/<slug>/` |
| `redpen new page "Title"` | `content/pages/<slug>.md` | `/<slug>/` |
| `redpen new doc "Title" --section guides` | `content/docs/guides/<slug>.md` | `/docs/guides/<slug>/` |
| `redpen new section "Reference" --order 30` | `content/docs/reference/index.md` | `/docs/reference/` |

Titles are slugified for filenames and URLs. The generated files include frontmatter and a placeholder body; edit them freely. A new document is dated with the current local date, and an existing file is never overwritten.

## 5. Inspect and search

```sh title="terminal"
redpen list
redpen inspect --json
redpen search "getting started" --json
```

- `redpen list` shows posts, pages, and docs with their URLs.
- `redpen inspect` prints the resolved config, content, tag graph, and route plan without writing output.
- `redpen search` searches content directly without a build; `--kind`, `--tag`, and `--limit` narrow the results.

## 6. Audit before shipping

```sh title="terminal"
redpen build
redpen check
redpen audit
```

`redpen check` validates configuration, content, and template references without writing files. `redpen audit` inspects the existing output for broken internal links, missing fragments, duplicate `id`s, missing metadata, invalid JSON-LD, and disallowed scripts. It exits non-zero when it finds a problem, so it works as a CI gate.

{{< callout type="tip" title="Drafts stay out of production builds" >}}
A document with `draft: true` is excluded from HTML, listings, RSS, sitemap, search, `llms*.txt`, and redirects unless you pass `--drafts` or set `drafts: true` in `site.yaml`. Use `--drafts` for local preview only.
{{< /callout >}}

## Next steps

- [How redpen works](concepts.md) explains the build pipeline and output model.
- [Writing content](../guides/writing.md) covers Markdown, frontmatter, links, and excerpts.
- [Docs sites](../guides/docs-sites.md) covers sections, ordering, sidebar, TOC, and pager.
- [CLI reference](../reference/cli.md) lists every command and flag.
