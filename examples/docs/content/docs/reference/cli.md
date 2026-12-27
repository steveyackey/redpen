---
title: "CLI reference"
description: "Every ssg command: build, new, list, inspect, check, audit, serve, search, bench, optimize-images, and help."
order: 2
---

The `ssg` binary is a thin wrapper around the build library. Every command accepts a site directory; most support `--json` for scripting. Run `ssg help` or `ssg <command> --help` for the short version.

## Commands at a glance

| Command | Purpose |
| --- | --- |
| `ssg build [DIR]` | Render the site into the output directory |
| `ssg serve [DIR]` | Build and preview over HTTP |
| `ssg new DIR` | Scaffold a new starter site |
| `ssg new post\|page\|doc\|section` | Create a content file with frontmatter |
| `ssg list [DIR]` | List posts, pages, and docs |
| `ssg inspect [DIR]` | Show config, routes, and content as JSON or text |
| `ssg check [DIR]` | Validate configuration and content without building |
| `ssg audit [DIR]` | Audit an existing build output |
| `ssg search <QUERY> [DIR]` | Search content from the command line |
| `ssg remove [DIR]` | Remove a content file (asks for confirmation) |
| `ssg bench [N]` | Measure synthetic builds |
| `ssg optimize-images [DIR]` | Resize and convert images in `static/` |

## build

Render Markdown, templates, feeds, and agent-facing files into `public/`.

```bash
ssg build [DIR] [-o OUT] [--drafts] [--json]
```

| Option | Effect |
| --- | --- |
| `-o OUT`, `--out OUT` | Override `output_dir` from `site.yaml` |
| `--drafts` | Include documents with `draft: true` |
| `--json` | Print build statistics as JSON |

In `--json` mode the result includes the number of pages, posts, docs, tags, files, bytes written, and elapsed time.

## serve

Build the site and serve it over HTTP on loopback. Clean directory URLs resolve to `index.html`, unknown paths return `404.html` with status 404, and content types are set for HTML, CSS, JSON, Markdown, XML, text, images, and fonts.

```bash
ssg serve [DIR] [-o OUT] [-p PORT] [--drafts] [--json]
```

| Option | Default | Effect |
| --- | --- | --- |
| `-o OUT`, `--out OUT` | configured output dir | Build into `OUT` before serving |
| `-p PORT`, `--port PORT` | `8080` | Port to listen on |
| `--drafts` | off | Include drafts in the preview build |

Stop the server with {{< kbd >}}Ctrl+C{{< /kbd >}}.

## new

Create a starter site or a single content file.

```bash
ssg new DIR
ssg new post "Title" [--draft] [--description TEXT] [--tags a,b] [DIR]
ssg new page "Title" [--draft] [--description TEXT] [DIR]
ssg new doc "Title" [--draft] [--section SEC] [--order N] [--description TEXT] [DIR]
ssg new section "Title" [--order N] [DIR]
```

- `ssg new post` writes to `content/posts/`.
- `ssg new page` writes to `content/pages/`.
- `ssg new doc` writes to `content/docs/` (or `content/docs/<section>/` with `--section`).
- `ssg new section` creates `content/docs/<slug>/index.md`.
- Titles are slugified for filenames. `--json` returns the created path, URL, kind, and title.

## list

List content documents found in the site, including docs and their sections.

```bash
ssg list [DIR] [--json]
```

## inspect

Show the resolved configuration, docs navigation, routes, and generated outputs. Useful for debugging URLs and checking what a build will write.

```bash
ssg inspect [DIR] [--json]
```

## check

Validate the site's configuration and content: YAML parsing, frontmatter, required templates, and docs ordering. `check` does not write output.

```bash
ssg check [DIR] [--json]
```

## audit

Audit an existing build output directory. The audit exits non-zero when it finds a problem.

```bash
ssg audit [DIR] [-o OUT] [--json]
```

The report contains `ok`, `files`, `links_checked`, and a list of problems. See [SEO and agents](../guides/seo-and-agents.md) for what is checked.

## search

Search posts, pages, and docs from the command line. No build is required; results are ranked with title matches first, then tags, headings, description, and body text.

```bash
ssg search <QUERY> [DIR] [--json] [--kind post|page|doc] [--tag TAG] [--limit N]
```

```bash
ssg search "shortcodes" examples/docs --kind doc --limit 3
ssg search "frontmatter" examples/docs --json
```

An empty result set exits `0`. `--json` prints `{query, count, results}` where each result has `title`, `url`, `kind`, `score`, and an excerpt.

## remove

Remove a content document. `remove` asks for confirmation unless the build is non-interactive; use it carefully and keep content under version control.

## bench

Run synthetic builds to measure throughput. `N` is the number of generated posts (default from the command).

```bash
ssg bench [N] [--json]
```

## optimize-images

Resize and convert raster images in `static/` (or a given directory) to WebP and AVIF and optimize the originals in place. Requires the optional image tools from the dev shell.

```bash
scripts/optimize-images.sh --dry-run examples/docs/static
scripts/optimize-images.sh --max-width 1200 examples/blog/static/images
```

## help

Print usage or help for one command:

```bash
ssg help
ssg build --help
```

{{< callout type="note" title="Machine-readable output" >}}
Commands that support `--json` print a single JSON document on stdout. Errors are printed as JSON on stderr with exit code `1`, while usage mistakes exit with code `2`. This makes the CLI safe to call from scripts and agents.
{{< /callout >}}

## See also

- [Frontmatter reference](frontmatter.md) for every content field.
- [Templates and theme](../guides/templates.md) for the template context keys.
