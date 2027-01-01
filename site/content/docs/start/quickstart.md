---
title: "Quickstart"
description: "Create a redpen site, preview it, write pages, check the result, and publish it."
order: 3
updated: "2026-12-30"
---

Build a small site from scratch. First install redpen on macOS 15 or later, or Linux:

```sh title="terminal"
curl -fsSL https://use-redpen.dev/install.sh | sh
```

With Nix, run `nix profile install github:steveyackey/redpen` instead. On Windows, run `irm https://use-redpen.dev/install.ps1 | iex` in PowerShell. There is also a [Docker image](install.md#with-docker). [Install redpen](install.md) has the details, and what to do if your shell cannot find `redpen`.

## Start with a coding agent

To have a coding agent do these steps with you, give it this prompt:

```text title="prompt"
Install redpen with the steps at https://use-redpen.dev/docs/start/install/index.md. Run `redpen skill print` and read what it says. Then ask me what kind of site I want, and build it with me.
```

`redpen skill print` prints the instructions for agents that come with redpen. Once the site exists, `redpen skill install` keeps them in it, so the next agent has them too.

To do it yourself, go on here.

## 1. Scaffold a site

```sh title="terminal"
redpen new my-site
cd my-site
```

`redpen new` refuses to scaffold into a non-empty directory. The site has 46 files:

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
├── templates/          # the default theme: a template for each kind of page,
│                       # and small parts in partials/
└── static/
    ├── style.css
    └── favicon.svg
```

The scaffold enables `search_ui: true`, loads its styles from `static/style.css`, and includes `AGENTS.md` plus a `CLAUDE.md` that imports it.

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

`redpen serve` renders pages from memory at `http://127.0.0.1:8080/` and writes nothing to disk. Save a file and the open page updates. Clean URLs such as `/blog/hello-world/` work as they will in production, and missing paths return `404.html` with status 404.

To write in the browser instead, run `redpen edit`. See [Visual editor](../guides/editor.md).

{{< callout type="note" title="serve does not create public/" >}}
Run `redpen build` to write the files you deploy. To preview drafts, run `redpen serve --drafts`. Stop the server with {{< kbd >}}Ctrl+C{{< /kbd >}}.
{{< /callout >}}

## 4. Create content

```sh title="terminal"
redpen new post "Release Notes" --description "What shipped in this release." --tags release,redpen
redpen new page "Contact" --description "How to reach the project."
redpen new doc "Tuning" --section guides --order 20 --description "Adjust build and output settings."
redpen new section "Reference" --order 30 --description "Every command and setting."
```

| Command | Writes | URL |
| --- | --- | --- |
| `redpen new post "Title"` | `content/posts/<slug>.md` | `/blog/<slug>/` |
| `redpen new page "Title"` | `content/pages/<slug>.md` | `/<slug>/` |
| `redpen new doc "Title" --section guides` | `content/docs/guides/<slug>.md` | `/docs/guides/<slug>/` |
| `redpen new section "Reference" --order 30` | `content/docs/reference/index.md` | `/docs/reference/` |

Titles are slugified for filenames and URLs. The generated files include frontmatter and a placeholder body for you to edit. A new document gets today's date in your time zone, and an existing file is never overwritten.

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

## 7. Publish

First set the address of your site in `site.yaml`. Links in feeds, the sitemap, and social cards start with it:

```yaml title="site.yaml"
base_url: "https://www.example.com"
```

Then, build again and upload the `public/` folder to a static host:

```sh title="terminal"
redpen build
redpen audit
```

For a first try, you can drag the folder into the browser: [Cloudflare Pages](https://developers.cloudflare.com/pages/get-started/direct-upload/) and [Netlify](https://docs.netlify.com/deploy/create-deploys/) both accept uploads. To have every push to Git update the site, follow [Deploying](../guides/deploying.md): it has the files to copy for Cloudflare, GitHub Pages, Netlify, Vercel, and GitLab.

## Next steps

- [How redpen works](concepts.md) explains the build pipeline and output model.
- [Writing content](../guides/writing.md) covers Markdown, frontmatter, links, and excerpts.
- [Docs sites](../guides/docs-sites.md) covers sections, ordering, sidebar, TOC, and pager.
- [Deploying](../guides/deploying.md) covers hosts, your own domain, and redirects.
- [CLI reference](../reference/cli.md) lists every command and flag.
