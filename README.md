<p align="center"><img src="site/static/pen.svg" width="280" alt="A red fountain pen drawing a red line"></p>

# redpen

redpen is a static site generator for docs, sites, and blogs, with a visual editor, written in [Blood](https://github.com/steveyackey/blood).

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

With Docker, in the directory of your site:

```sh
docker run --rm -it -p 127.0.0.1:8080:8080 -v "${PWD}:/site" ghcr.io/steveyackey/redpen edit
```

Open the link it prints. `new my-site`, `build`, and every other command work the same way.

Then, make a site, write in it, and build it:

```sh
redpen new my-site      # a starter blog and docs site
redpen edit my-site     # write in your browser
redpen build my-site    # HTML in my-site/public, ready to upload
```

On macOS and Linux the installer puts `redpen` in `~/.local/bin`. If your shell cannot find it, run `export PATH="$HOME/.local/bin:$PATH"` and add that line to `~/.zshrc` or `~/.bashrc`. You can [read the script](scripts/install.sh) first. More ways to install, and how to update, are in the [install guide](https://use-redpen.dev/docs/start/install/).

![The editor: page list on the left, the page itself in the middle, its settings on the right](docs/screenshots/editor-light.png)

`redpen edit` opens the site in your browser and lets you write on the real page. See [Visual editor](#visual-editor).

`redpen` turns Markdown and YAML frontmatter into a static site. The output is semantic HTML with a small inline stylesheet, plus RSS, a sitemap, `robots.txt`, JSON-LD, and Open Graph tags. Each build also writes files for software agents: `llms.txt`, `llms-full.txt`, `llms-small.txt`, per-section docs bundles, `search-index.json`, and a Markdown mirror next to every page.

It builds blogs and documentation sites. Docs get sections, a sidebar, a TOC, breadcrumbs, and a previous/next pager. Blogs get pagination, related posts, series, topic groups, and archive pages. The CLI includes local search, the `redpen serve` preview server, and the `redpen audit` check for built output.

## Features

- **JavaScript is opt-in.** Pages are plain HTML and CSS. Turn on instant search and copy buttons when you want them with `page_script: true`: one deferred script, checked by content hash in `redpen audit`. The optional `/search/` page (`search_ui: true`) has a small inline script and also works as a plain list.
- **Fast builds.** Templates are parsed once into a cached AST, Markdown is rendered once per document, summaries and tag buckets are reused, and each output file is written exactly once.
- **Markdown + YAML frontmatter.** GitHub-flavored Markdown with heading anchors, tables, task lists, strikethrough, autolinks, and fenced code blocks. Raw HTML in Markdown is escaped by default; for content you trust, you can enable it with frontmatter `raw_html: true` or site config `allow_raw_html: true` (prefer shortcodes or templates). Language-tagged code blocks are syntax-highlighted at build time with `pkg/syntax`; unsupported languages stay escaped plain text. Fenced blocks can carry a `title="filename"` caption (rendered as a styled `.code-frame`/`.code-title` frame) and a table of contents is extracted from `h2` through `h6` headings.
- **Shortcodes.** `callout` (note/tip/info/warning/danger), `figure`, `details`, and `kbd`, plus `link-card`, `card`, `cards`, and `steps` in Markdown bodies; HTML attributes are escaped and `href`/`src` URLs are limited to relative/http/https.
- **Blog features.** Singular frontmatter `tag` merges into `tags`; arbitrary extras such as `readTime`/`tagColor` are exposed on `page.*`; pages with `list_posts: true` get `posts` and `posts_by_year`; `site.yaml` `topics` groups generate `topics` context plus optional `/topics/` and `/topics/<slug>/` pages; the theme ships an `archive.html` template.
- **Templates.** `{{ escaped }}` output, filters, arithmetic (`+ - * / %`), text concatenation (`~`), membership (`in`), indexing (`expr[index]`), `if`/`elif`/`else`, `for` loops with `loop.*` (lists and maps), `set`, `include` (with `with key=expr` arguments and optional `only`), `extends` + `block` inheritance, raw blocks, whitespace trim markers, and comments. Filters include `date`, `slugify`, `sort`/`sort_by`, `limit`, `slice`, `where`, `unique`, `items`.
- **Docs mode.** Point `docs_dir` at a Markdown tree and get a documentation site: sections derived from folders (including folders without an `index.md`), manual ordering via `order`/`section_order`, nav labels (`sidebar_label`, `section_title`), hidden/unlisted pages, sidebar context (`docs_nav`), breadcrumbs, previous/next doc pager, per-page TOC, docs `TechArticle` + `BreadcrumbList` JSON-LD, docs index, sitemap/llms/mirror/redirect integration. See [docs/authoring.md](docs/authoring.md).
- **Pagination, related posts, and series.** Blog and tag indexes paginate via `posts_per_page` / `paginate_tags` with a `paginator` context; post pages get tag-based `related` posts and `series` navigation.
- **Search.** Deterministic `search-index.json` with structured entries (headings, section, raw Markdown text), `redpen search` for local/agent queries over content without a build, and an optional `/search/` page (`search_ui: true`, on by default in scaffolds and examples). The home page content is indexed too.
- **Safe rebuild pruning.** Every build writes `.redpen-manifest.json` and removes generated files from the previous build that are no longer produced; unknown files (for example `CNAME`) are never touched.
- **SEO and agent outputs.** Canonical URLs, meta descriptions, Open Graph, Twitter cards, `article:*` metadata, JSON-LD (`BlogPosting` / home page `WebSite` / docs `TechArticle` + `BreadcrumbList`), RSS 2.0 with full content, sitemap (including docs and paginated routes), `robots.txt` with separate choices for AI training and AI search crawlers, `llms.txt` (Posts, Docs with per-section bundles, Pages, Feeds & tools), `llms-full.txt`, `llms-small.txt`, per-section docs bundles under `/_llms-txt/`, `search-index.json`, Markdown mirrors with `<link rel="alternate" type="text/markdown">`, HTML-only `.md` link rewriting, `_headers`, and `_redirects`.
- **Accessible default theme.** System fonts, inline CSS, light/dark via `prefers-color-scheme`, skip link, landmarks, visible focus styles, contrast-checked colors, readable measure, responsive layout, docs sidebar/TOC layout, callouts, figures, details, kbd, code frames, link cards/cards, steps, pagination, related/series cards, archive/topics pages.
- **Visual editor.** `redpen edit` opens your site in the browser and lets you write on the real page: formatting, tables, images, components, tags, categories, and docs order. It saves plain Markdown. See [Visual editor](#visual-editor).
- **Your own components.** A template in `templates/components/` becomes a shortcode and a form in the editor. See [Components](#components).
- **Image pipeline.** `redpen optimize-images` turns, scales, and recompresses PNG and JPEG files in pure Blood. Builds offer smaller `.avif`/`.webp` copies through `<picture>`.
- **Authoring and preview CLI.** `redpen new DIR` scaffolds a site with `AGENTS.md`/`CLAUDE.md` (and a starter docs section); `redpen new post|page|doc` and `redpen new section` create content; `redpen serve` previews from memory with hot reload; `redpen audit` checks built HTML for broken links/fragments, duplicate ids, missing SEO tags, JSON-LD validity, and stray executable scripts.
- **Agent-friendly CLI.** Deterministic output, clear errors, `--json` results, `inspect`, `check`, `search`, `audit`, `serve`, `bench`.
- **Library first.** `build_site` is a library function; the CLI, live preview, and editor are thin layers over the same code.
- **Pinned dependencies.** All of them are Blood packages (`package.blood` / `package.lock`) or Nix flake inputs. `scripts/sync-theme.sh` keeps the canonical theme and example sites in sync (`--check` fails on drift).

## Updating

`redpen update` downloads the latest release, checks its SHA-256, and replaces the binary; `redpen update --check` only compares versions. The installer reads `REDPEN_INSTALL_DIR` for another directory and `REDPEN_VERSION` for a fixed version. An install from Nix is updated with `nix profile upgrade`. See [`docs/releasing.md`](docs/releasing.md).

## CLI reference

Commands accept a site directory `DIR` (default `.`) and print human-readable output, or JSON with `--json`.

```text
Usage: redpen <command> [options]

Commands:
  build [DIR] [-o OUT] [--drafts] [--json]      Build the site
  serve [DIR] [-o OUT] [-p PORT] [--host [ADDR]] [--allowed-hosts NAMES] [--drafts] [--json]
                                                Live preview with hot reload (default port 8080)
  edit [DIR] [-p PORT] [--host [ADDR]] [--allowed-hosts NAMES] [--no-open] [--json]
                                                Visual editor for posts, pages, and docs
  check [DIR] [--json]                          Validate config, templates, and content
  audit [DIR] [-o OUT] [--strict] [--json]      Audit built HTML output (links, SEO, scripts)
  search <query> [DIR] [--json] [--kind K] [--tag TAG] [--limit N]
                                                Search content locally (no build needed)
  new DIR [--json]                              Create a new starter site
  new post|page|doc "Title" [--draft] [--description TEXT] [--tags a,b]
      [--section SEC] [--order N] [--json] [DIR]  Create a Markdown document
  new section "Title" [--order N] [DIR]         Create content/docs/<slug>/index.md
  list [DIR] [--json]                           List posts, pages, and docs
  remove <slug|url|source> [DIR] [--json]       Remove a content file
  inspect [DIR] [--json]                        Show site, content, and route plan
  bench [N] [--json]                            Benchmark a synthetic build (default 200)
  optimize-images [DIR] [--max-width N] [--quality N] [-n|--dry-run] [--json]
                                                Shrink PNG and JPEG files in the static directory
  update [--check] [--force] [--json]           Update redpen from the latest GitHub release
  version | --version                           Print version
  help | -h | --help                            Show this help

Options:
  -o, --out DIR   Write output to DIR instead of site.yaml output_dir; `serve` writes only with it
  -p, --port N    Port for `serve` and `edit` (default 8080)
  --host [ADDR]   Let other devices reach `serve` and `edit`: listen on ADDR, or on all addresses
  --allowed-hosts NAMES
                  Also answer to these host names (comma-separated; .example.com covers all below it)
  --drafts        Include draft documents in builds / previews
  --json          Print machine-readable JSON
```

| Command | Description |
| --- | --- |
| `redpen build [DIR] [-o OUT] [--drafts] [--json]` | Build the site rooted at `DIR` (default `.`) into `<DIR>/public` or `OUT`. `--drafts` includes documents with `draft: true` (for local preview; production builds omit drafts from every output); `--json` prints machine-readable stats (`ok`, `pages`, `posts`, `tags`, `files`, `bytes`, `duration_ns`, `output`). Each build records written output paths in `.redpen-manifest.json` and deletes stale generated files from the previous build that were not written this time (files only; unknown files such as `CNAME` are preserved; missing files are ignored). |
| `redpen serve [DIR] [-o/--out OUT] [-p/--port 8080] [--drafts] [--json]` | Preview the site from memory: pages are rendered when requested and nothing is written to disk. Edits to content, templates, static files, and `site.yaml` appear at once, and open pages reload themselves (CSS changes apply without a reload). A source that does not build shows its error in the browser until it is fixed. With `-o OUT`, builds into `OUT` once and serves those files as a host would, without reload. Clean URLs, `404.html` with status 404, `HEAD`, and correct `Content-Type`. Prints the URL and runs until interrupted. |
| `redpen edit [DIR] [-p/--port 8080] [--no-open] [--json]` | Open the visual editor in your browser. Drafts are included. Listens on `127.0.0.1`; `--host` and `--allowed-hosts` open it to other devices, with a sign-in. See [Visual editor](#visual-editor). |
| `redpen check [DIR] [--json]` | Validate `site.yaml`, templates, and content (including docs) without writing output. |
| `redpen audit [DIR] [-o OUT] [--strict] [--json]` | Audit existing built output (in `output_dir` or `OUT`, does not rebuild): every HTML file has one `<h1>`, meta description, canonical (except 404), parseable JSON-LD, no executable `<script>` except the ones redpen writes (`/search/` with `search_ui: true`, the page script with `page_script: true`), existing internal `href`/`src`/`srcset` targets and `#fragment` ids, no duplicate `id`s, plus Markdown mirrors and `llms*`/`search-index.json` sanity. Prints `{ok, files, links_checked, problems}` JSON and exits non-zero when problems are found. |
| `redpen search <query> [DIR] [--json] [--kind post\|page\|doc] [--tag TAG] [--limit N]` | Search site content locally without building. Deterministic ranking: title > headings > tags > description > body; pages with every word come before pages with some, and a query equal to a title puts that page first. The `/search/` page uses the same order. `--kind` and `--tag` filter results, `--limit` caps them. Human output is a table; `--json` returns `{query, count, results:[{title, url, anchor, kind, score, snippet}]}`. Exit 0 even with zero results; errors exit 1. |
| `redpen new DIR [--json]` | Scaffold a new starter site in `DIR`: `site.yaml` (with `search_ui: true`), posts/pages plus a starter docs section, templates (including docs/search templates), `static/style.css` (including styles for code frames, cards/link cards, and steps) + `static/favicon.svg`, and site authoring docs (`AGENTS.md`, `CLAUDE.md` importing it, and content/template notes). |
| `redpen new post\|page\|doc "Title" [--draft] [--description TEXT] [--tags a,b] [--section SEC] [--order N] [--json] [DIR]` | Create `content/posts/<slug>.md`, `content/pages/<slug>.md`, or `content/docs/[<section>/]<slug>.md`. `doc` writes docs frontmatter (`title`, date, `draft`, `description`, `order`, `tags`); `--section` places the doc under a docs section and `--order` sets its sidebar order. Fails if the file already exists. |
| `redpen new section "Title" [--order N] [DIR]` | Create a docs section landing page at `content/docs/<slug>/index.md` (with title/order frontmatter and a placeholder body). |
| `redpen list [DIR] [--json]` | List posts, pages, and docs (kind `doc`) with their URLs and metadata. |
| `redpen remove <slug\|url\|source> [DIR] [--json]` | Remove a post, page, or doc identified by slug, URL (slashes optional), or source path. |
| `redpen inspect [DIR] [--json]` | Print the site, content metadata, config (including docs keys, `allow_raw_html`, and `topics`), tag graph, and route plan (including docs, topics, `list_posts` pages, and paginated routes, kinds/sections/sidebar info) without writing output. |
| `redpen bench [N] [--json]` | Generate `N` synthetic posts in a temporary directory and build them; reports duration, posts/sec, files, and bytes. |
| `redpen optimize-images [DIR] [--max-width N] [--quality N] [-n\|--dry-run] [--json]` | Shrink the PNG and JPEG files in `<DIR>/static/images`, or `<DIR>/static` when there is no `images/` folder. See [Image optimization](#image-optimization). |
| `redpen update [--check] [--force] [--json]` | Update a release-binary install from GitHub Releases (verifies SHA-256; refuses Nix-managed installs). |
| `redpen version`, `redpen --version` | Print the CLI version. |
| `redpen help`, `redpen -h`, `redpen --help` | Show usage. |

Exit codes: `0` success, `1` build/runtime failure, `2` usage error. Errors are written to stderr; with `--json`, failures are emitted as `{"ok":false,"error":"…"}` on stdout.

`redpen context` / `redpen docs <topic>` are optional ideas on the roadmap, not required commands; rely on this README, the skill, and `--help`.

## Visual editor

```sh
redpen edit            # opens http://127.0.0.1:8080/_redpen/edit
redpen edit my-site -p 9000 --no-open
```

You edit posts, pages, and docs on the page as visitors will see it, with your own theme.

- **Write:** type Markdown shortcuts (`#` for a heading, `-` for a list, `>` for a quote, three backticks for code) or press `/` for blocks: headings, lists, tables, code, images, callouts, and your components. Drag blocks to move them. Switch to Markdown at any time.
- **Images:** drop, paste, or choose a file. Large photos are turned upright, scaled, and stripped of location data before they are saved to `static/images/`.
- **Organize:** set the title, description, date, tags, categories, series, address, and docs position in the side panel. Rename, merge, or remove a tag or category across the whole site. Changing the address of a published page adds a redirect from the old one.
- **Safe files:** changes save as you type. Only the blocks you edit are rewritten; the rest of the file, unknown frontmatter included, stays as it was. If the file changed on disk meanwhile, the editor asks. Deleted pages go to `.redpen-trash/` in the site and can be restored.

The editor is never part of the built site. It listens on `127.0.0.1` only. `redpen edit --host` opens it to your phone or another computer in your network, and `--allowed-hosts` to the web address of a forwarded port; both need the sign-in link that redpen prints. See the [editor guide](https://use-redpen.dev/docs/guides/editor/#forward-a-port-from-another-machine).

## Content and frontmatter

### Where content lives

| Source | URL | Template |
| --- | --- | --- |
| `content/posts/<slug>.md` | `/blog/<slug>/` | `post.html` |
| `content/pages/about.md` | `/about/` | `page.html` |
| `content/pages/guides/setup.md` | `/guides/setup/` | `page.html` |
| `content/pages/index.md` | `/` | `index.html` |
| `content/docs/index.md` | `/docs/` (or `/<docs_path>/`) | `docs.html` if present, else `doc.html` |
| `content/docs/guides/index.md` | `/docs/guides/` | `doc.html` |
| `content/docs/guides/install.md` | `/docs/guides/install/` | `doc.html` |
| `content/docs/guides/advanced/tuning.md` | `/docs/guides/advanced/tuning/` | `doc.html` |

- Posts are sorted newest first by `date` (including its time), then by slug. Pages keep filename order.
- Two pages with the same output path, or a URL outside the output directory, fail the build. `redpen check` reports clashes between content files; a clash with a generated page such as `/tags/` is reported by `redpen build`.
- Dots in file names are kept: `node.js.md` becomes `/node.js/`.
- `content/pages/index.md` becomes the home page. Its body renders below the hero on `index.html`; without it, the hero uses `site.title` and `site.description`.
- Set `slug` or `url`/`permalink` in frontmatter to override the computed URL.
- Frontmatter `template` (or `layout`) selects a different template, for example `template: "post.html"`.
- Drafts (`draft: true`) are excluded from production builds unless `site.yaml` has `drafts: true` or the build is invoked with `--drafts`; preview them locally with `redpen serve --drafts`. Excluded drafts do not appear in HTML, home/blog/tag/topic listings, RSS, sitemap, search index/page, `llms*.txt`/bundles, or `_redirects`.
- `blog_path: ""` disables the `/blog/` index and serves posts at `/<slug>/`; `feed_path: ""` disables the RSS feed.
- Docs mode activates when `docs_dir` (default `content/docs`) exists and contains Markdown; see [Docs sites](#docs-sites) and [docs/authoring.md](docs/authoring.md).

### Frontmatter fields

```yaml
---
title: "Designing a Zero-JavaScript Blog"
date: "2026-12-10"                  # quote dates; ISO, RFC 3339, or RFC 822 accepted
updated: "2026-12-18"               # optional; drives article:modified_time and JSON-LD dateModified
description: "One-sentence summary for meta tags, cards, feeds, and llms.txt"
excerpt: "Optional custom teaser"   # otherwise derived from description or the first paragraph
tags: [Performance, Design, Web]    # each tag gets a page at /tags/<slug>/
# robots: "noindex"                 # keep this page out of search results and the sitemap
categories: [Engineering]
slug: "zero-js-blog"                # default: filename stem
url: "/custom/path/"                # or permalink: overrides the computed URL
template: "post.html"               # or layout:; defaults to post.html / page.html
draft: false
aliases: ["/old-zero-js/"]          # 301 redirects written to _redirects
image: "/images/card.png"            # path from the site root or a URL; used for og:image, twitter:image, JSON-LD image
series: "zero-js"                   # optional; groups posts into a series
series_order: 2                     # optional u64; ordering within the series (default 1000000)
tag: "AI"                           # optional singular tag; merged after tags if non-empty and not already present
readTime: 4                         # arbitrary extra; exposed as page.readTime
tagColor: "#6b5bd2"                 # arbitrary extra; exposed as page.tagColor
raw_html: true                      # opt-in raw HTML for THIS trusted document (default false)
list_posts: true                    # page gets `posts` and `posts_by_year` (e.g. archive pages)
---
```

Docs pages (`content/docs/**/*.md`) accept the same core fields plus:

```yaml
order: 10                           # u64; orders pages within a section and sections (default 1000)
sidebar_label: "Install"            # nav label override; falls back to title
hidden: true                        # or sidebar: false; route still builds, omitted from sidebar/llms index/search index/sitemap
section_title: "Guides"             # on a section index.md; overrides derived section title
section_order: 20                   # on a section index.md; orders sections (after root)
toc: false                          # disable the TOC for this page (config toc defaults true)
llms: false                         # omit from llms outputs
search: false                       # omit from search-index.json and the search UI
```

- Titles default to a title-cased filename (`hello-world.md` becomes "Hello World").
- `description` is preferred; `summary` is accepted as an alias.
- Auto-excerpts use the text before `<!-- more -->` if present, otherwise the first paragraph, truncated at `excerpt_length` (default 240 bytes) on a word boundary with `…`.
- Reading time is `ceil(word_count / 200)`; word count splits on whitespace.
- Tags come from `tags` (a list); a singular non-empty `tag` is appended if it is not already present. Empty or blank values are ignored; the list order is preserved.
- Any extra frontmatter keys (for example `author`, `image`, `series`, `readTime`, `tagColor`) are passed through to templates as `page.<key>`.
- Dates are normalized to ISO (`date_iso`), RFC 3339 (`date_rfc3339`), RFC 822 (`date_rfc822`), and a human form (`date_human`, for example "December 10, 2026").
- Body headings should start at `##`; the frontmatter title is the page's only `<h1>`. Headings `h2` through `h6` become the page TOC.
- **Raw HTML in Markdown is escaped by default.** Use shortcodes, Markdown, or markup in templates for normal content. For trusted content only, opt in per document with frontmatter `raw_html: true` or per build with `allow_raw_html: true` in `site.yaml` (security warning: this disables `pkg/md`'s safe HTML filtering; never enable it for untrusted or user-submitted Markdown). Shortcodes, highlighting, and the TOC still run on unsafe-HTML documents.
- **Fenced code titles.** ```` ```toml title="config.toml" ```` (single-, double-, or unquoted `title=`) renders a `<figure class="code-frame"><figcaption class="code-title">…</figcaption><pre>…</pre></figure>` frame; the syntax highlighting still uses the language (the metadata is stripped first). Untitled code blocks are unchanged.
- **Heading slugs** follow `pkg/md`, which can differ from Starlight/GitHub slugs (punctuation and repeated hyphens); after migrating content run `redpen audit`, which catches stale `#fragment` links.
- The home page (`content/pages/index.md`, served at `/`) is rendered, mirrored at `/index.md`, and **included** in `search-index.json`/`/search/` (first in page order) and `llms.txt`/`llms-full.txt`/`llms-small.txt`. A home page synthesized from `site.title`/`site.description` (no `index.md`) is not indexed.
- **Safe rebuild pruning.** Every build records generated output paths in `<output>/.redpen-manifest.json` (deterministic JSON array). The next build removes prior manifest paths that were not written this time, such as stale posts, tags, mirrors, feeds, bundles, and pages from deleted content/templates. Deletion is files-only, ignores missing files, rejects unsafe paths, excludes the manifest itself, and never touches unknown files (for example `CNAME`). A docs-only site no longer needs manual `/tags/` cleanup: remove `templates/tags.html` and rebuild, and the old tag page is pruned.

### Docs sites

Docs mode builds a documentation site from `content/docs/` (config `docs_dir`), served under `/<docs_path>/` (default `docs`). See [`docs/authoring.md`](docs/authoring.md) for a full walkthrough and [`examples/docs/`](examples/docs/) for a working site.

- **Sections come from folders.** A doc's section is its parent directory relative to `docs_dir`: root (`""`, title "Overview", slug `""`, order 0), `guides` is titled "Guides", nested `guides/advanced` is titled "Advanced" (slug `guides/advanced`). Sections are derived from every doc source folder, even when the folder has no `index.md` (virtual sections).
- **Section landing pages.** `content/docs/<section>/index.md` maps to `/docs/<section>/` and appears first in its section; root `content/docs/index.md` maps to `/docs/` and uses template `docs.html` if present (otherwise `doc.html`). Without a root `index.md`, `/docs/` is synthetic using `docs_title` and `docs_description`.
- **Virtual sections without `index.md`.** A section without `index.md` still appears in navigation with a derived title (Title Case of the last slug segment, or `section_title` from the section's `index.md` when present) and an order (`section_order` from the section's `index.md`, else the first doc in the section that sets `section_order`, else 1000). No `/docs/<section>/` route is built; section cards, breadcrumbs, and sidebar links use the section's first visible doc URL. Add a section `index.md` (a hidden one is fine) when you want `/docs/<section>/` or a custom `section_title`/`section_order`.
- **Ordering.** Root section first, then sections by `section_order`, then alphabetically by section slug. Pages within a section sort by `order` (default 1000), then title. Section index pages appear first in their section; `docs_nav`, `prev_doc`/`next_doc`, cards, and breadcrumbs all work with or without section index pages.
- **Navigation.** `docs_nav` lists `{title, slug, url, collapsed, pages:[{title, label, url, description, order, current}]}`; hidden/sidebar-false pages are omitted and `current` marks the active page. `prev_doc` / `next_doc` follow flattened sidebar order (hidden pages excluded).
- **Page context.** Docs pages get `page.is_doc: true`, `page.doc_section`, `page.doc_section_title`, `page.order`, `page.breadcrumbs` (`[{title,url}]`: Docs, then the section if any, then the page), `page.toc`, `page.toc_html`, `page.has_toc`. The `/docs/` index gets `docs_nav`, `docs_sections` (same list), and `docs` (count).
- **Site context.** `site.has_docs`, `site.docs_url` (`/<docs_path>/`), `site.docs_title`.
- **SEO and outputs.** Docs routes are added to the sitemap, `llms.txt` (`## Docs` with per-section bundles), `llms-full.txt`, `llms-small.txt`, `search-index.json`, Markdown mirrors, and `_redirects` (aliases). The theme emits `TechArticle` + `BreadcrumbList` JSON-LD for docs pages. Default template is `doc.html`.
- **Frontmatter controls.** `order`, `sidebar_label`, `hidden: true` / `sidebar: false`, `section_title`, `section_order`, `toc`, `llms`, `search`, `draft`, `url`/`slug`, `aliases`, `tags`/`tag`, `template`.

### Shortcodes

Markdown bodies support block and inline shortcodes outside fenced code blocks (rendered into HTML only; raw Markdown mirrors, llms bundles, and search `text` keep the source as written):

```markdown
{{< callout type="tip" title="Pro tip" >}}
Markdown body inside a callout.
{{< /callout >}}

{{< figure src="/images/diagram.png" alt="Architecture" caption="How it fits" width="800" height="450" loading="lazy" >}}

{{< details summary="More detail" >}}
Markdown body hidden until expanded.
{{< /details >}}

Press {{< kbd >}}Ctrl+K{{< /kbd >}} to search.

{{< link-card href="/docs/" title="Documentation" description="Guides and reference" icon="book" >}}

{{< cards >}}
{{< card title="Install" description="Get redpen on your machine" href="/docs/guides/install/" icon="download" >}}
Markdown body for the card.
{{< /card >}}
{{< link-card href="/blog/" title="Blog" description="Field notes" >}}
{{< /cards >}}

{{< steps >}}
1. Install the CLI.
2. Scaffold a site.
3. Run `redpen build`.
{{< /steps >}}
```

- `callout`: `type` is `note`, `tip`, `info`, `warning`, or `danger`; optional `title`; renders `<aside class="callout callout-<type>" role="note">` with rendered Markdown body.
- `figure`: `src`, `alt`, optional `caption`, `width`, `height`, `loading` (`lazy` default, or `eager`); renders `<figure class="figure">` with `loading="lazy" decoding="async"` by default. `src` allows relative/http/https URLs only (no `javascript:` etc.).
- `details`: `summary`; renders `<details class="details">` with rendered Markdown body.
- `kbd`: renders `<kbd>` with escaped inline text.
- `link-card`: `href`, `title`, optional `description`, `icon`; renders `<a class="link-card" href="…">` with optional icon/title/description spans. `href` allows relative/http/https only.
- `card`: `title`, optional `description`, `href`, `icon`; block form `{{< card … >}}…{{< /card >}}` (self-closing allowed) renders `<article class="card">` with an optional linked title and rendered Markdown body.
- `cards`: block wrapper rendering `<div class="cards">` around recursively rendered content (nested `card`, `link-card`, or other shortcodes).
- `steps`: block wrapper rendering `<div class="steps">` around rendered content; the theme styles the ordered list inside as numbered steps.
- Attributes are HTML-escaped; unknown shortcodes stay literal/escaped; nested block shortcodes are depth-limited; fenced code is skipped.
- **Tabs:** there is no tabs shortcode (tabs need script or hidden content). Render alternatives as `details` disclosures or visible headings/bold labels; use `steps` around an ordered list for multi-step guides; use `cards`/`link-card` for navigation. Raw HTML in Markdown bodies is escaped unless you opt in with `raw_html`/`allow_raw_html` for trusted content.

### Components

Put a template in `templates/components/` and use it as a shortcode. `templates/components/pricing.html`:

```html
{#
label: Pricing card
description: A plan with a price
fields:
  plan: text
  price: text
  featured: {type: toggle, label: Highlight it}
  period: [month, year]
#}
<section class="card{% if featured %} is-featured{% endif %}">
  <h3>{{ plan }}</h3>
  <p>{{ price }} per {{ period }}</p>
  {{ content }}
</section>
```

```markdown
{{< pricing plan="Team" price="$20" period="month" featured="true" >}}
Everything in **Free**, plus shared drafts.
{{< /pricing >}}
```

- Attributes are variables, and the Markdown between the tags is `content`. Leave `content` out for a component without a body.
- The comment at the top is optional. Without it, the editor reads the fields from the template. Field types: `text`, `lines`, `toggle`, `image`, `link`, `number`, `color`, or a list of choices.
- Components can be used inside a sentence and inside each other. One named like a built-in shortcode replaces it.
- `redpen check` and the build stop on a template error in a component and name the template or the page that uses it.

### Pagination, related posts, and series

- **Pagination** (`posts_per_page` default 10, `paginate_tags` default true): blog page 1 is `/blog/`, page N is `/blog/page/N/`; tag pages are `/tags/<slug>/` and `/tags/<slug>/page/N/`. Paginated pages are emitted, listed in the sitemap, and receive the page's `posts` subset plus `paginator`.
- `paginator` is a map: `{page, total_pages, total_items, per_page, first_url, last_url, prev_url, next_url, window: [{page, url, current} or {gap: true}], pages: [{page, url, current}]}`. `prev_url`/`next_url` are `""` when absent. `window` is the short list to show: every page up to 9, else the first, the last, two either side of the current page, and one `gap` entry per skipped run. `pages` links every page; it is left out when the templates use `paginator.window` and never `paginator.pages`.
- **Related posts** (`related_count` default 3): `related` on a post is a list of summaries scored by shared tags (score > 0), excluding the current post, ordered by score desc, date desc, slug asc.
- **Series:** frontmatter `series` (string) and `series_order` (u64, default `1000000`) give a post `series` (all posts in the same non-empty series sorted by `series_order`, date asc, slug asc), `series_name` (string), and `has_series` (bool).

### Blog parity: tags, topics, archive, and listing pages

- **Tags:** `tags: [A, B]` plus optional singular `tag: "C"` (appended to `tags` when non-empty and not already present). Each tag gets `/tags/<slug>/` and paginated `/tags/<slug>/page/N/`. Arbitrary extras such as `readTime` and `tagColor` are available as `page.readTime` / `page.tagColor`.
- **Listing pages (`list_posts: true`):** any page with frontmatter `list_posts: true` receives `posts` (all published post summaries, newest first) in addition to `posts_by_year`. The home page receives `posts_by_year` automatically.
- **`posts_by_year`:** a list of `{year: "<YYYY>", posts: [summaries]}`, years sorted descending, posts newest-first within each year. Use it with the theme's `archive.html`:

  ```yaml
  ---
  title: "Archive"
  description: "All posts by year"
  template: "archive.html"
  list_posts: true
  ---
  ```
- **Topics:** configure groups in `site.yaml`:

  ```yaml
  topics:
    - slug: "systems"
      name: "Systems"
      tags: ["Performance", "Blood"]
    - slug: "design"
      name: "Design"
      tags: ["Design", "Accessibility"]
  ```

  Each topic collects published posts whose tags include **any** configured group tag (case-sensitive), preserving post order. The `topics` context (available on the home page and `list_posts` pages) is a list of `{name, slug, url, count, tags}` where `url` is `/topics/<slug>/`.
- **Topic routes:** when `topics` is configured and the templates exist, builds emit `/topics/` (`topics.html`; context: synthetic `page` titled from the topics index, `topics`) and `/topics/<slug>/` (`topic.html`; context: synthetic `page` with the topic's name/description, `topic` map `{name, slug, url, count}`, `tags`, and filtered `posts` summaries). Both route families are added to the sitemap. Drafts are excluded.
- Topics config is optional and examples' `redpen new` scaffold does not add it by default.

## Templates

Templates are `.html` files under `templates/`, loaded recursively. Names are relative paths: `base.html`, `partials/header.html`, `post.html`.

### Syntax

```html
{{ page.title }}                          {# HTML-escaped output #}
{{ page.content }}                        {# Value.Raw prints as trusted HTML #}
{{ page.excerpt | truncate(80) }}         {# filters chain with | #}
{{ page.date_iso | date("%B %e, %Y") }}   {# new in v2: date formatting #}
{{ site.base_url ~ page.url }}            {# new in v2: ~ concatenates as text #}
{% if "blood" in page.tags %}...{% endif %}
{% if page.is_post and page.tags %}...{% elif page.draft %}...{% else %}...{% endif %}
{% for post in posts %}...{% else %}No posts yet.{% endfor %}
{% for key, value in site %}{{ key }}={{ value }}{% endfor %}
{{ docs_nav[0].title }}                   {# indexing: list index or map key #}
{% set canonical = page.permalink %}
{% include "partials/post-card.html" %}
{% include "partials/card.html" with title=page.title, count=3 %}
{% include "partials/meta.html" with page=page only %}
{% extends "base.html" %}
{% block content %}...{% endblock %}
{% raw %}{{ not evaluated }}{% endraw %}
{# comments disappear #}
```

- **Operators:** arithmetic `+ - * / %` on numbers (with parentheses and unary minus; `%`, `*`, `/` bind tighter than `+`, `-`), `~` concatenates values as text, `x in y` tests list membership or substring containment (text of `x` in string `y`), and `expr[index]` indexes a list (`u64`) or map (`str`), and a missing entry yields `Null`.
- **Map loops:** `{% for key, value in map_expr %}` iterates a map in insertion order; `{% for x in map_expr %}` yields values; `{% for x in list %}` is unchanged.
- Inside a `for` loop: `loop.index` (1-based), `loop.index0`, `loop.first`, `loop.last`, `loop.length`. Loops have no `break`/`continue`; use `limit`/`slice`/`where` to shape data first.
- `include` renders in the current context, so a partial can use the loop variable (`post`). `with key=expr, …` overlays argument expressions (evaluated in the caller context) on a shallow copy of the current context; a trailing `only` renders with only the given arguments (empty base context).
- With `extends`, only `{% block %}` bodies in the child override the parent; parent content outside blocks renders normally. Blocks can nest.
- Whitespace trim markers: `{{-`, `-}}`, `{%-`, `-%}` trim adjacent whitespace.
- Expressions support dotted paths, string/number/bool/`null` literals, `== != < <= > >=`, `and or not`, parentheses, and filters.
- Missing variables resolve to `Null` and render as empty; empty strings/lists/maps and `0` are falsy. There is no strict/undefined-variable mode: typos render empty rather than failing, so check `blood check` and rendered output. Unknown filters are template errors. Template inheritance/include nesting is capped (depth 64).
- Parenthesize when mixing operators, filters, and comparisons; filters bind tightly.
- Build URLs from the fields provided (`page.url`, `page.permalink`, `post.url`, `tag_links[].url`) or `~`; template expressions have no list/dict literals.

### Filters

| Filter | Example | Result |
| --- | --- | --- |
| `safe`, `raw` | `{{ html \| safe }}` | Mark as trusted HTML (no escaping) |
| `escape` | `{{ text \| escape }}` | HTML-escape a value |
| `default(x)` | `{{ page.description \| default(site.description) }}` | `x` when the value is falsy |
| `length` | `{{ posts \| length }}` | List/map item count or string byte length |
| `upper`, `lower` | `{{ tag.name \| lower }}` | ASCII case conversion |
| `trim` | `{{ value \| trim }}` | Strip surrounding whitespace |
| `join(sep)` | `{{ page.tags \| join(", ") }}` | Join a list with a separator |
| `reverse`, `first`, `last` | `{{ posts \| first }}` | List utilities |
| `replace(a, b)` | `{{ title \| replace(" ", "-") }}` | Replace every occurrence |
| `split(sep)` | `{{ csv \| split(",") }}` | Split a string into a list |
| `urlencode` | `{{ query \| urlencode }}` | Percent-encode for URLs |
| `json` | `{{ page.title \| json }}` | Compact JSON value (Raw) |
| `truncate(n)` | `{{ text \| truncate(100) }}` | Cut to `n` bytes on a character boundary, append `…` |
| `date(fmt?)` | `{{ page.date_iso \| date("%B %e, %Y") }}` | Parse a date and format with `std.time.format_civil` directives (`%Y`, `%B`, `%d`, `%e`, `%H`, `%M`, `%a`, `%b`, …). No argument uses `%B %e, %Y`; invalid/empty input returns the input text |
| `slugify` | `{{ page.title \| slugify }}` | ASCII lowercase slug |
| `sort(key?)`, `sort_by(key?)` | `{{ posts \| sort("title") }}` | Sort a list ascending, stable. Without a key compares text; with a key path compares that field as text/number |
| `limit(n)` | `{{ posts \| limit(5) }}` | First `n` list items, or first `n` characters of a string |
| `slice(start, len?)` | `{{ posts \| slice(1, 3) }}` | List/string slice |
| `where(key, value?)` | `{{ posts \| where("draft") }}` | List of maps whose field `key` equals `value` (or is truthy when `value` is omitted) |
| `unique` | `{{ tags \| unique }}` | De-duplicate a list, preserving order |
| `items` | `{{ map \| items }}` | Converts a map to a list of `{key, value}` maps; a list is returned unchanged |

### Template context

`site`: every key from `site.yaml` plus `title`, `description`, `base_url`, `url`, `author`, `language`, `blog_path`, `blog_title`, `docs_path`, `feed_url` (absolute URL, or empty), `has_docs` (bool), `docs_url` (`/<docs_path>/`), `docs_title`, `search_index` (bool), `search_ui` (bool), `toc` (bool), `allow_raw_html` (bool), `topics` (list when configured).

`page`: frontmatter extras plus:

| Field | Description |
| --- | --- |
| `title`, `description`, `excerpt` | Plain-text metadata |
| `slug`, `url`, `permalink` | Slug, root-relative URL (`/blog/hello/`), absolute URL |
| `content` | Trusted rendered HTML (`Raw`) |
| `date_iso`, `date_rfc3339`, `date_rfc822`, `date_human`, `updated` | Normalized dates (`updated` is ISO or empty) |
| `reading_time`, `word_count` | Numbers |
| `draft`, `is_post`, `kind` | `kind` is `"post"`, `"page"`, or `"doc"` |
| `tags`, `tag_links`, `categories` | `tag_links` items are `{name, slug, url}` |
| `markdown_url` | Markdown mirror path, for example `/blog/hello/index.md` or `/docs/guides/install/index.md` (empty when mirrors are off) |
| `source` | Source path relative to the collection directory |
| `toc`, `toc_html`, `has_toc` | On docs, posts, and pages: `toc` is a list of `{level, id, title, url}` (`url` is `<page_url>#<id>`), `toc_html` is trusted `<nav class="toc" aria-label="On this page">` HTML (empty without headings), `has_toc` is a bool. Controlled by config `toc` (default true) and frontmatter `toc: false` |
| `is_doc`, `doc_section`, `doc_section_title`, `order`, `breadcrumbs` | Docs pages only: bool, section slug, section title, frontmatter order, `[{title, url, permalink}]` trail (Docs, then the section if any, then the page) |

`posts`: post summaries on `index.html`, `blog.html`, `tag.html`, and any page with `list_posts: true` (the paginated subset when pagination applies on blog/tag pages; all published posts on `list_posts` pages): `title`, `description`, `slug`, `url`, `permalink`, `excerpt`, `date_*`, `reading_time`, `word_count`, `draft`, `tags`, `tag_links`, `categories`, `kind`.

`topics`: list of `{name, slug, url, count, tags}` on the home page, `list_posts: true` pages, and `/topics/` (`topics.html`). `posts_by_year`: list of `{year, posts: [summaries]}` on the home page, `list_posts: true` pages, and archive pages. `topic`: on `/topics/<slug>/` (`topic.html`): `{name, slug, url, count}`, plus `tags` (the group's configured tags) and `posts` (filtered summaries).

`paginator`: on paginated blog/tag pages (and home when applicable): `{page, total_pages, total_items, per_page, first_url, last_url, prev_url, next_url, window: [{page, url, current} or {gap: true}], pages: [{page, url, current}]}`. See [Pagination](#pagination-related-posts-and-series).

`related`, `series`, `series_name`, `has_series`: on `post.html`: `related` and `series` are lists of post summaries, `series_name` is a string, `has_series` a bool.

Docs pages also receive:

- `docs_nav` (and `docs_sections` on the docs index): sections `{title, slug, url, collapsed, pages: [{title, label, url, description, order, current}]}`, in sidebar order; hidden pages excluded; `current` true for the active URL.
- `prev_doc` / `next_doc`: previous/next doc summary in flattened sidebar order, or `Null`.
- On the docs index (`/docs/`): `docs` is the doc count.

`tags`: on `tags.html`, a list of `{name, slug, url, count}`. `tag`: on `tag.html`, the current tag map.

`newer` / `older`: on `post.html`, the adjacent post summaries or `Null`.

Synthetic pages (`blog.html`, `tags.html`, `tag.html`, `topics.html`, `topic.html`, `404.html`, and home without `index.md`) only provide `title`, `description`, `url`, `content`, and `is_post`; use `| default(...)` for descriptions and the inline canonical pattern from `theme/templates/base.html`. The synthetic blog page uses `blog_title` for its title; topic pages use the topic's name/description.

The optional `archive.html`, `topics.html`, and `topic.html` templates render only when present (archive pages via frontmatter `template: archive.html` plus `list_posts: true`).

The optional `search.html` template is server-rendered with a static catalog of all indexed entries and may include the single allowed inline search script. See [Search](#search) and `src/build.blood` for its exact context keys when authoring a custom template.

### JSON-LD escaping

`<script type="application/ld+json">` is raw text, so HTML entities are not decoded inside it. Emit values with the JSON filter, neutralize `<` so `</script>` can never break out, and mark the result safe:

```html
{{ page.title | json | replace("<", "\\u003c") | safe }}
```

The default theme's `base.html` does this for every field and emits `BlogPosting` on posts, `TechArticle` + `BreadcrumbList` on docs, and `WebSite` on the home page.

## Theming

The default theme lives in [`theme/`](theme/):

```text
theme/
├── static/
│   ├── style.css        # readable canonical stylesheet
│   └── favicon.svg
└── templates/
    ├── base.html        # head/SEO/JSON-LD, skip link, header/footer, <main>
    ├── index.html       # hero + optional home content + latest posts
    ├── blog.html        # all posts + pagination partial
    ├── post.html        # article, meta, tags, Markdown link, TOC, related, series, newer/older
    ├── page.html        # standalone page (with TOC partial)
    ├── doc.html         # docs page: sidebar, breadcrumbs, TOC, prev/next pager
    ├── docs.html        # docs landing page: sections/pages cards
    ├── archive.html     # optional /archive/ style page using posts_by_year
    ├── topics.html      # optional /topics/ index using topics
    ├── topic.html       # optional /topics/<slug>/ page using topic + posts
    ├── search.html      # optional /search/ page (static catalog + small inline script)
    ├── tag.html         # posts for one tag + pagination partial
    ├── tags.html        # tag cloud with counts
    ├── 404.html         # friendly not-found page (noindex)
    └── partials/
        ├── header.html
        ├── footer.html
        ├── post-card.html
        ├── toc.html          # uses page.has_toc / page.toc_html
        ├── pagination.html   # uses paginator
        ├── docs-sidebar.html # uses docs_nav, aria-current
        └── styles.html       # minified style.css inside <style>
```

### Design notes

- **One request per page** (plus the favicon): CSS is inlined from `partials/styles.html`, so there is no render-blocking stylesheet fetch.
- **System font stack** for body and monospace.
- **Light and dark mode** through `prefers-color-scheme` and CSS custom properties, with contrast-checked colors.
- **Accessibility**: skip link to `#main`, `header`/`nav`/`main`/`footer` landmarks, labeled navigation, one `<h1>` per page, `:focus-visible` outlines, `aria-hidden` on decorative separators, `aria-current="page"` in docs sidebars, `rel="prev"`/`rel="next"` on pager links, `noindex` on 404.
- **Content styles** for paragraphs, headings, lists, tables (horizontally scrollable), blockquotes, inline code, fenced code blocks, task lists, images, horizontal rules, plus callouts, figures, details, kbd, titled code frames (`.code-frame`/`.code-title`), link cards (`.link-card`), card grids (`.cards`/`.card`), steps (`.steps`), docs sidebar/TOC layout, pagination, related/series cards, archive/topics pages, and the search page.
- **JavaScript is opt-in**: `page_script: true` adds one deferred script to pages, and `search_ui: true` adds a small inline script to `/search/`. JSON-LD data is always there.

### Using the theme in a site

Copy the theme into your site and edit it:

```sh
cp -R theme/templates my-site/templates
cp theme/static/favicon.svg theme/static/style.css my-site/static/
```

`theme/` is canonical; `examples/blog/` and `examples/docs/` are kept in sync with it (templates, `static/style.css`, `static/favicon.svg`). After editing the theme (CSS or templates):

```sh
scripts/sync-theme.sh              # regenerate partials/styles.html and copy theme/templates + theme/static into examples/blog and examples/docs
scripts/sync-theme.sh --check      # verify no drift; exits 1 on drift
```

`theme/templates/partials/styles.html` is the minified form of `theme/static/style.css`; edit `style.css` (not the generated partial) and let `scripts/sync-theme.sh` regenerate it.

Prefer an external stylesheet? Replace `{% include "partials/styles.html" %}` in `base.html` with `<link rel="stylesheet" href="/style.css">` and keep `static/style.css` (already present in `examples/blog/static/`).

### Starter templates vs. the default theme

`redpen new DIR` scaffolds a self-contained starter site with compact templates that link `/style.css` (styled for code frames, link cards/cards, and steps), plus `search.html` when `search_ui: true`, docs starter templates/pages, and site authoring notes (`AGENTS.md`, `CLAUDE.md`). The `theme/` directory is the fuller default theme used by `examples/blog/` and `examples/docs/`: it adds partials, inline CSS, skip link, tag cloud, post cards, JSON-LD, `article:*` metadata, Markdown alternates, docs sidebar/pager, TOC, pagination, related/series, archive/topics templates, and shortcode styles. You can start from either.

## Configuration (`site.yaml`)

```yaml
title: "Field Notes"
description: "Essays on fast, accessible, agent-friendly static sites."
base_url: "https://example.com"     # absolute origin, no trailing slash (alias: url)
author: "Avery Quinn"
language: "en"

posts_dir: "content/posts"
pages_dir: "content/pages"
templates_dir: "templates"
static_dir: "static"
output_dir: "public"

blog_path: "blog"                   # posts live at /<blog_path>/<slug>/; "" disables the blog index
feed_path: "feed.xml"               # "" disables the RSS feed
excerpt_length: 240

drafts: false                       # include draft: true documents
sitemap: true
robots: true
llms: true
markdown_mirrors: true
headers_file: true
allow_ai_crawlers: true             # false disallows AI crawlers in robots.txt
# allow_ai_training: false          # only the ones that collect training text
# allow_ai_search: false            # only the ones that find pages for AI answers

# v2: docs, pagination, related/series, search, TOC
docs_dir: "content/docs"            # docs collection root; docs mode activates when it has Markdown
docs_path: "docs"                   # URL prefix for docs pages (/docs/...)
docs_title: "Docs"                  # docs index/section title
docs_sidebar: "auto"                # auto, full, or section
docs_description: "Documentation"   # docs index fallback description
blog_title: "Blog"                  # synthetic blog index title
posts_per_page: 10                  # blog/tag page size (0 or missing items → one page)
paginate_tags: true                 # paginate /tags/<slug>/ pages too
related_count: 3                    # related posts shown on post pages
toc: true                           # generate TOC from h2–h6 headings (frontmatter toc: false disables per page)
search_index: true                  # emit /search-index.json
search_ui: false                    # emit /search/ page with small inline script (true in scaffold/examples)
page_script: false                  # instant search on every page and copy buttons
fingerprint: false                  # content-hashed names for CSS, icons, and images

# v3: safe defaults + blog parity
allow_raw_html: false               # true enables raw HTML in ALL Markdown for this build (trusted content only!)
topics:                             # optional topic groups; generates `topics` context + /topics/ routes
  - slug: "systems"
    name: "Systems"
    tags: ["Performance", "Blood"]
  - slug: "design"
    name: "Design"
    tags: ["Design", "Accessibility"]
```

| Key | Default | Notes |
| --- | --- | --- |
| `title` | `"My Site"` | Site name; used in titles, header, feeds, JSON-LD |
| `description` | `""` | Fallback meta description and feed description |
| `base_url` (or `url`) | `""` | Used for canonical URLs, feeds, sitemap, `llms.txt` |
| `author` | `""` | Feed managing editor, JSON-LD author/publisher |
| `language` | `"en"` | `<html lang>` and JSON-LD `inLanguage` |
| `posts_dir`, `pages_dir` | `content/posts`, `content/pages` | Markdown collections |
| `docs_dir` | `content/docs` | Docs collection root; docs mode is active when it exists with Markdown |
| `templates_dir`, `static_dir`, `output_dir` | `templates`, `static`, `public` | Paths relative to the site root |
| `blog_path` | `blog` | Prefix for post URLs and the blog index |
| `blog_title` | `Blog` | Title for the synthetic blog index page |
| `docs_path` | `docs` | URL prefix for docs pages (`/docs/...`) |
| `docs_title` | `Docs` | Docs index title and site docs label |
| `docs_sidebar` | `auto` | `full` lists every page in every sidebar; `section` lists only the current section's pages and links the others; `auto` is `full` up to 400 visible docs, then `section` if the templates use `section.collapsed` |
| `docs_description` | `Documentation` | Fallback docs index description |
| `feed_path` | `feed.xml` | RSS output path relative to `public/` |
| `excerpt_length` | `240` | Auto-excerpt length in bytes |
| `drafts` | `false` | Include drafts in builds |
| `posts_per_page` | `10` | Blog/tag pagination page size (`0` disables splitting) |
| `paginate_tags` | `true` | Paginate tag pages as well as the blog index |
| `related_count` | `3` | Maximum related posts on a post page |
| `toc` | `true` | Build TOC from rendered headings `h2` through `h6` |
| `search_index` | `true` | Write `/search-index.json` and list it in `llms.txt` |
| `search_ui` | `false` | Emit `/search/`; `true` in `redpen new` scaffolds and examples |
| `page_script` | `false` | One deferred script: search panel on every page and copy buttons on code |
| `fingerprint` | `false` | Pages load CSS, icons, and images from `/_assets/` under content-hashed names, cached for a year |
| `sitemap`, `robots`, `llms`, `markdown_mirrors`, `headers_file` | `true` | Toggle generated outputs |
| `allow_ai_crawlers` | `true` | `false` disallows AI crawlers in `robots.txt`; default of the next two |
| `allow_ai_training`, `allow_ai_search` | `allow_ai_crawlers` | Allow crawlers that collect training text, and crawlers that find pages for AI answers |
| `image`, `image_alt` | `""` | Social card for pages without their own `image`, and its description |
| `allow_raw_html` | `false` | Allow raw HTML in Markdown for every document in this build (security: trusted content only; prefer per-page `raw_html: true` or shortcodes) |
| `topics` | `[]` | Topic groups `{slug, name, tags: [str]}`; adds `topics` context and `/topics/` + `/topics/<slug>/` routes when templates exist |

Unknown keys are preserved and exposed to templates as `site.<key>` (`site.blog_title`, `site.docs_path`, `site.search_index`, etc. are available).

## SEO and agentic outputs

Every build produces, alongside the HTML pages:

| Output | What it contains |
| --- | --- |
| `feed.xml` | RSS 2.0: title, link, description, language, managing editor, `atom:link`, `lastBuildDate`, items with `guid`, `pubDate`, `description`, full `content:encoded`, and categories |
| `sitemap.xml` | Home, blog index, posts, pages, and docs (with `lastmod` from `updated`, else `date`), tag pages, topic routes, and paginated pages, at their canonical addresses; hidden docs, drafts, `robots: "noindex"` pages, and `/search/` excluded. Split into `sitemap-N.xml` past 50,000 addresses or 50 MB |
| `robots.txt` | `User-agent: *` + `Allow: /`, `Allow` or `Disallow` for the AI crawlers of `allow_ai_training` and `allow_ai_search`, and the sitemap URL (when `sitemap: true`) |
| `llms.txt` | [llmstxt.org](https://llmstxt.org/)-style index with `## Posts`, `## Docs` (per-section bundles + pages), `## Pages` (including the home page when `content/pages/index.md` exists), and `## Feeds & tools` (RSS, sitemap, `llms-full.txt`, `llms-small.txt`, `search-index.json`) |
| `llms-full.txt` | Site header followed by the full Markdown body of every post, page (including the home page), and doc |
| `llms-small.txt` | Abridged digest: H1, blockquote summary, then heading + canonical URL + description/excerpt for each post/page (including home)/doc (no full bodies); respects drafts/hidden docs |
| `/_llms-txt/docs*.txt` | Per-section docs bundles with full raw Markdown of docs in that section: nested `guides/advanced` becomes `/_llms-txt/docs-guides-advanced.txt`; the root docs section is `/_llms-txt/docs.txt` |
| `search-index.json` | Compact JSON array (see [Search](#search)); written when `search_index: true` (default) |
| `<url>/index.md` | Markdown mirror next to every rendered page, advertised with `<link rel="alternate" type="text/markdown">` and the theme's "Read as Markdown" link (both point directly at the mirror) |
| `/search/index.html` | Only when `search_ui: true`: server-rendered catalog of indexed entries + one small inline vanilla-JS script reading `/search-index.json` |
| `_headers` | Security headers (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`), `text/markdown; charset=utf-8` and a canonical `Link` for mirrors, `text/plain` for `.txt`, `application/json` for `search-index.json`, one-year caching for `/_assets/` |
| `_redirects` | `301` rules from frontmatter `aliases` (including docs aliases) to the document's canonical URL (written only when aliases exist) |
| `404.html` | Not-found page with `noindex` and a link home |
| `.redpen-manifest.json` | Deterministic JSON array of every output path written by this build; used by the next build to prune stale generated files (unknown files are never deleted) |

Drafts (`draft: true`) are excluded from every generated output (HTML pages, home/blog/tag/topic listings, RSS, sitemap, search index/page, `llms*` and bundles, `_redirects`) unless `--drafts` or `drafts: true` is used for a local preview.

Markdown outputs are raw Markdown: mirrors, `llms*.txt`, and `search-index.json` `text` keep the source as written, including relative `.md` links and shortcode syntax. Rendered Markdown bodies expand shortcodes and rewrite relative/root-relative `.md` `href`s to page URLs (resolving `./`/`../` against the current page URL, preserving `#fragment`); template chrome (including the "Read as Markdown" mirror link) is not rewritten. External `http(s)://`, `mailto:`, and `javascript:` links are untouched. Only rendered Markdown content is rewritten, so mirrors and agents following Markdown keep working `.md` links.

In HTML, the default theme adds:

- `<title>` as `Page · Site` (or only `Site` on the home page when titles match), meta description with a site fallback, canonical URL, theme-color for light and dark mode, and a favicon link.
- RSS autodiscovery and Markdown alternate links.
- Open Graph (`og:site_name`, `og:title`, `og:description`, `og:type`, `og:url`, `og:image`, and `og:image:alt` from `image`/`image_alt` of the page or site) and Twitter card tags.
- For posts: `article:published_time`, `article:modified_time` (when `updated` is set), and `article:tag` per tag.
- JSON-LD: `BlogPosting` on posts (headline, description, dates, URL, `mainEntityOfPage`, author, publisher, language, word count, reading time, keywords, optional image), `TechArticle` + `BreadcrumbList` on docs pages, and `WebSite` on the home page (name, description, URL, language, optional author, and `mainEntityOfPage`).

All outputs are deterministic: no build timestamps or random ordering.

## Search

Search ships in layers; turn on the ones you want:

1. **`/search-index.json`** (when `search_index: true`, default). Compact deterministic JSON array ordered posts newest first, then pages (home page first when `content/pages/index.md` exists), then docs in docs nav order. Entries:
   `{title, url, permalink, kind, section, lang, description, excerpt, tags, date, reading_time, headings, heading_ids, text}`: `kind` is `"post"`, `"page"`, or `"doc"`; `section` is the doc section slug or `""`; `headings` is the TOC titles list and `heading_ids` holds their ids; `text` is the raw Markdown body. Drafts, hidden docs (`hidden: true`/`sidebar: false`), and pages with `search: false` are omitted; the home page is included when it has a source `index.md`. Linked from `llms.txt` (`## Feeds & tools`) and served as `application/json` via `_headers`.
2. **`redpen search <query> [DIR] [--json] [--kind post|page|doc] [--tag TAG] [--limit N]`**: local search over content with no build needed. Deterministic ranking: title > headings > tags > description > body; the same order as the `/search/` page. Human output is a table; `--json` returns `{query, count, results:[{title, url, anchor, kind, score, snippet}]}`. Exit 0 with empty results, 1 on error.
3. **Optional `/search/` page** when `search_ui: true` (default false in the library; `true` in `redpen new` scaffolds and examples). `templates/search.html` renders a static catalog of all indexed entries server-side (readable with JS disabled) plus one small inline vanilla-JS script that reads `/search-index.json`, filters as you type or from `?q=`, and renders results with `textContent` (no `innerHTML` injection). Header/footer link "Search" when enabled; `/search/` is in the sitemap and `_headers`. The home page is included in the catalog when `content/pages/index.md` exists. `redpen audit` permits its script only when `search_ui: true`.
4. **Search on every page** when `page_script: true` (default false): the header Search opens a panel with results as you type, also with `/` and Ctrl/Cmd+K, and code blocks get copy buttons. Pages load one deferred script under 1 KB compressed; the search code and the index load when a reader opens search. The panel uses the native `popover` attribute and a plain form, so it works without JavaScript too. See the [search guide](https://use-redpen.dev/docs/guides/search/#search-on-every-page).

## Preview server (`redpen serve`)

`redpen serve [DIR] [-o/--out OUT] [-p/--port 8080] [--drafts] [--json]` loads the site into memory and renders each page when the browser asks for it. Nothing is written to disk, so previewing a large site takes no space and starts in a fraction of the build time. Responses are the same bytes `redpen build` would write, plus one reload script on HTML pages; built output never contains that script.

- **Hot reload:** content, templates, static files, and `site.yaml` are watched. Open pages reload after an edit, and a CSS file in `static/` is swapped in place. Only changed documents are parsed again, and an edit to body text alone skips rebuilding navigation, tags, and listings.
- **Errors:** when a source does not build, pages show the error with its file and line, and reload once it is fixed. The first load must succeed; otherwise the command exits `1`.
- **Source header:** pages made from Markdown carry `X-Redpen-Source: content/posts/hello.md`, so tools can go from a URL to its file.
- **Finished builds:** `-o OUT` builds into `OUT` once and serves those files as they are, with no script and no reload. Use it to check exactly what will be deployed.
- **Both modes** listen on `127.0.0.1` unless `--host` is given, answer only to local and `--allowed-hosts` names, support `HEAD`, serve `/path/` from `path/index.html`, answer missing paths with `404.html` and status 404, and disable caching. Use `--drafts` to preview drafts.

## Built-site audit (`redpen audit`)

`redpen audit [DIR] [-o OUT] [--strict] [--json]` audits an existing build (it does not rebuild; output defaults to `output_dir` or `OUT`) and reports `{ok, files, links_checked, problems, warnings}` with exit status non-zero when problems exist (`--strict`: or warnings). It checks every `.html` file for:

- exactly one `<h1>`, a meta description, and a canonical URL (except `404.html`);
- parseable JSON-LD;
- no executable `<script>` other than `application/ld+json` (and the `/search/` script for `search/index.html` when `search_ui: true`, and the page script, by exact tag and content, when `page_script: true`);
- internal `href`/`src`/`srcset` targets exist (external/`mailto:`/`tel:`/`#` ignored);
- `#fragment` targets exist as `id`/`name` in the target page (this catches heading-slug drift after migrating content);
- no duplicate `id` attributes;
- Markdown mirrors and `llms*`/`search-index.json` sanity/coverage basics.

It also warns about accessibility and search issues: missing alt attributes, labels, `lang`, or titles, vague link text, repeated titles, relative social image and breadcrumb addresses, and a sitemap that does not match the pages.

Use it as the final gate after building `examples/blog` or `examples/docs`, and after editing theme or templates.

## Image optimization

```sh
redpen optimize-images                      # the site in this directory
redpen optimize-images my-site --dry-run    # only report
redpen optimize-images --max-width 1200 --quality 75
```

It is written in Blood and needs no other programs. It changes files in place, so commit your originals first if you want to keep them.

- **Phone photos** are turned upright, scaled to the width limit, and saved as JPEG. Location and camera details are removed; the colour profile is kept.
- **PNG files** wider than the limit are scaled. Each PNG also gets a lossless `.webp` copy next to it when that is smaller.
- A file is only rewritten when that helps, so a second run changes nothing. SVG, GIF, WebP, and AVIF files are left alone.

| Option | Default | Meaning |
| --- | --- | --- |
| `--max-width N` | `1600` | Scale wider images down to `N` pixels; `0` keeps the size |
| `--quality N` | `82` | JPEG quality, 1 to 100 |
| `-n`, `--dry-run` | off | Report what would change and write nothing |
| `--json` | off | Print `{ok, dir, dry_run, before, after, images}` |

Images added in `redpen edit` go through the same steps, and drawings and screenshots are stored as lossless WebP.

`redpen build` and `redpen serve` find `.avif` and `.webp` files next to an image (`hero.png`, `hero.webp`) and wrap plain `<img>` tags in a `<picture>` that offers them when they are smaller. You keep writing `![Alt](/images/hero.png)`. redpen writes JPEG, PNG, and lossless WebP itself; it does not write AVIF or lossy WebP, but it uses such files if you add them.

## Example sites

[`examples/blog/`](examples/blog/) is a complete blog called **Field Notes** that uses the default theme (with TOC, related posts, pagination, and a search page):

- `site.yaml`: title, description, `base_url: https://example.com`, author, language, output toggles, v2 keys, and `topics` groups.
- Four posts: a zero-JavaScript design essay, an agent-friendly publishing guide, a Markdown kitchen-sink reference (tables, task lists, titled code fences, cards/link-cards/steps, quotes, image, Unicode), and a Blood tooling write-up.
- Pages: `index.md` (home hero + intro), `about.md`, and `archive.md` (`template: archive.html`, `list_posts: true`).
- `templates/`: a copy of `theme/templates/` (including archive/topics/topic, docs, and search templates).
- `static/`: `favicon.svg`, `style.css`, and `images/pipeline.svg`.

[`examples/docs/`](examples/docs/) is a complete documentation site built with docs mode:

- ≥2 sections and ≥6 docs pages, a root/index page, section `index.md` landings, and a hidden page demonstrating sidebar exclusion.
- Exercises TOC headings, callouts, figure, details, kbd, titled code fences, link-card/cards/steps shortcodes, code highlighting, a trusted `raw_html: true` reference page, docs pager, breadcrumbs, docs sidebar, search page, and an Agents docs page describing llms/mirrors/search/CLI.

```sh
redpen build examples/blog
redpen build examples/docs
redpen audit examples/blog
redpen audit examples/docs
scripts/sync-theme.sh --check
find examples/docs/public -type f | sort
```

The blog output includes `index.html`, `blog/index.html` plus paginated pages, four post pages, `about/`, `archive/`, `topics/` plus topic pages, `tags/` plus tag pages, `404.html`, Markdown mirrors, `feed.xml`, `sitemap.xml`, `robots.txt`, `llms.txt`, `llms-small.txt`, `llms-full.txt`, `search-index.json`, `/search/`, `_headers`, `.redpen-manifest.json`, and static assets. The docs output adds `/docs/`, section landings, docs pages, `/_llms-txt/*.txt` section bundles, and docs mirrors.

### Migrating from Astro/Starlight (blog parity)

- **Raw HTML:** default is escaped. Convert `<kbd>`/`<Aside>` to shortcodes (`kbd`, `callout`), or set `raw_html: true` per trusted document (or `allow_raw_html: true` site-wide) and keep the security caveat in mind.
- **Fence titles:** Starlight ` ```toml title="file.toml" ` works directly and renders a styled code frame.
- **Components:** `steps` wraps ordered lists, `cards`/`link-card`/`card` replace LinkCard/card grids, and tabs become `details` disclosures or visible headings/bold labels. `Aside` maps to `callout`.
- **Frontmatter:** singular `tag` is merged into `tags`; extra keys such as `readTime` and `tagColor` are available as `page.*`. Add `list_posts: true` / `template: archive.html` for archive pages and `topics` in `site.yaml` for topic hubs.
- **Sections without `index.md`** work: cards and breadcrumbs link the first visible doc, and `section_order` can be set on a doc; add a hidden section `index.md` when you want a custom `section_title` or `/docs/<section>/` route.
- **Heading slugs** may differ; run `redpen audit` to find stale `#fragment` links. Rebuilds prune stale generated files via `.redpen-manifest.json`, so removed templates/content disappear automatically (unknown files like `CNAME` are kept).

## Docs authoring and agent guides

- [`docs/authoring.md`](docs/authoring.md): how to write docs pages and sections, ordering/labels/hidden pages, TOC, shortcodes, search, links, llms outputs, and verification commands.
- [`docs/agent-guide.md`](docs/agent-guide.md): the machine-readable outputs for agents, including `llms*.txt`, per-section bundles, `search-index.json`, Markdown mirrors, link behavior, `redpen search`/`inspect`/`audit`/`serve`, and JSON outputs.
- [`docs/architecture.md`](docs/architecture.md), [`docs/optimization.md`](docs/optimization.md), [`docs/testing.md`](docs/testing.md): design, performance, and test strategy.
- [`docs/roadmap-v3.md`](docs/roadmap-v3.md): current v3 gap-fill contract (raw HTML opt-in, code fence titles, new shortcodes, topics/archive, manifest prune, homepage search/llms, virtual docs sections, drafts).
- [`docs/cut-the-noise-ablation.md`](docs/cut-the-noise-ablation.md): protocol for the blinded instruction-ablation eval.

## Working on redpen

The dev shell needs Nix with flakes enabled and has everything else.

```sh
nix develop                                   # enter the dev shell (Blood, bloodtest)

blood run -- new my-site                      # scaffold a site (site.yaml, content/, templates/, static/)
blood run -- build my-site                    # render the site into my-site/public/
blood run -- bench 100                        # synthetic benchmark
blood test                                    # run the test suite
bloodtest                                     # fast, reachability-based test selection
```

In the rest of this README, commands are written as `redpen …`. From this repository you can run them in any of these ways:

```sh
blood run -- build examples/blog              # run the package entry directly (no build step)
nix run . -- build examples/blog              # build and run via the flake
nix build && ./result/bin/redpen build examples/blog   # release binary
# or put the binary on your PATH:
export PATH="$PWD/result/bin:$PATH" && redpen build examples/blog
```

The examples live in [`examples/blog/`](examples/blog/) and [`examples/docs/`](examples/docs/):

```sh
blood run -- build examples/blog              # output in examples/blog/public/
blood run -- build examples/docs              # output in examples/docs/public/
blood run -- serve examples/docs -p 8080      # live preview with hot reload
blood run -- audit examples/docs              # audit the existing output
python3 -m http.server -d examples/blog/public 8000
```

## Project layout

```text
redpen/
├── src/                     # Blood source (namespace redpen)
│   ├── main.blood           # entry point (run(std.os.args()))
│   ├── cli.blood            # CLI dispatch and shared helpers; commands in cli_site, cli_content, cli_inspect
│   ├── scaffold.blood       # starter-site scaffolding and `new post|page|doc|section`
│   ├── bench.blood          # synthetic benchmark for `redpen bench`; micro_bench.blood for `blood bench`
│   ├── build.blood          # site build pipeline
│   ├── config.blood         # site.yaml
│   ├── page_values.blood    # template values for pages and listings
│   ├── docs_nav.blood       # docs sections, sidebar, breadcrumbs
│   ├── taxonomy.blood       # tags, topics, yearly archives
│   ├── feeds.blood          # RSS, sitemap, robots.txt, _headers, _redirects
│   ├── llms.blood           # llms.txt variants and docs bundles
│   ├── output.blood         # file writer, output validation, manifest prune
│   ├── content.blood        # frontmatter, excerpts, Markdown, collections
│   ├── dates.blood          # date parsing and formats
│   ├── code_meta.blood      # code fence title metadata frames (`lang title="file"`)
│   ├── toc.blood            # TOC extraction and rendering
│   ├── shortcodes.blood     # callout/figure/details/kbd/link-card/card/cards/steps
│   ├── pagination.blood     # blog/tag pagination and paginator context
│   ├── related.blood        # related posts and series ordering
│   ├── search.blood         # search-index.json generation
│   ├── links.blood          # HTML-only Markdown link rewriting
│   ├── audit.blood          # built-site HTML audit (`redpen audit`)
│   ├── preview.blood        # site held in memory: render on request, pick up edits
│   ├── serve.blood          # HTTP layer and hot reload (`redpen serve`)
│   ├── template.blood       # template lexer/parser/renderer, inheritance, includes
│   ├── expr.blood           # expression parser and evaluator; filters.blood for filters
│   ├── value.blood          # dynamic Value tree, YAML→Value, JSON
│   ├── text.blood           # ASCII, search, and escaping helpers
│   ├── slug.blood           # slugs, URLs, paths
│   ├── highlight.blood      # pure-Blood syntax highlighting
│   └── *_tests.blood        # unit and integration tests
├── theme/                   # default theme (templates + static assets)
├── examples/blog/           # blog showcase using the theme
├── site/                    # official docs site (use-redpen.dev)
├── examples/docs/           # docs showcase exercising docs mode
├── editor/                  # browser side of `redpen edit` (embedded by scripts/sync-editor.sh)
├── scripts/sync-editor.sh   # embed/check editor/ -> src/editor_embed.blood
├── scripts/sync-theme.sh    # sync/check theme -> examples
├── scripts/sync-skill.sh    # embed/check skill -> src/skill_embed.blood
├── scripts/bench.sh         # end-to-end build benchmark, A/B against a git ref or binary
├── scripts/check.sh         # fast gate: sync + versions + check/test/lint + example audit
├── scripts/set-version.sh   # bump package.blood + flake.nix + src/cli.blood (release)
├── scripts/check-versions.sh# fail when version files disagree
├── scripts/install.sh       # binary installer attached to releases
├── scripts/install.ps1      # the same for Windows
├── .github/workflows/release.yml # semantic-release + multi-arch binaries
├── package.json             # release tooling only (semantic-release plugins)
├── docs/                    # architecture.md, optimization.md, testing.md, authoring.md, agent-guide.md, roadmap-v2.md, roadmap-v3.md
├── research_notes/          # reference audits that shaped v2
├── .agents/skills/redpen/      # agent skill for working with redpen sites
├── .claude/skills/redpen -> ../../.agents/skills/redpen
├── package.blood, package.lock
├── flake.nix, flake.lock
└── README.md, AGENTS.md, CLAUDE.md
```

## Testing and benchmarks

```sh
nix develop -c scripts/check.sh     # fast gate: sync checks, check/test/lint, example build + audit
nix develop -c blood check
nix develop -c blood test
nix develop -c bloodtest            # fast reachability-based test selection
nix develop -c blood lint
nix develop -c blood test --release
nix develop -c nix flake check -L
nix develop -c scripts/sync-theme.sh --check
nix develop -c scripts/sync-skill.sh --check
nix develop -c blood run -- build examples/blog
nix develop -c blood run -- build examples/docs
nix develop -c blood run -- audit examples/blog
nix develop -c blood run -- audit examples/docs
nix develop -c blood run -- bench 100
```

- **Unit tests** cover values/YAML, slugs, expressions (including arithmetic, `~`, `in`, indexing, map loops, new filters), template inheritance/includes/includes-with-args/escaping, frontmatter (including singular `tag`, `raw_html`, extras), dates, excerpts, sorting, URL rules, TOC, shortcodes (including `link-card`/`card`/`cards`/`steps`), code fence titles (`code_meta`), pagination, related/series, search index, and link rewriting.
- **Integration tests** build complete fixture sites on `std.sys.MemFs` and assert every output path and key contents, including docs mode (including virtual sections without `index.md`), pagination, related/series, topics/archive/`list_posts`/`posts_by_year`, homepage search/llms inclusion, manifest prune, draft exclusion from every output, raw HTML opt-in, search, llms bundles, shortcodes, link rewriting, and XSS/escaping cases.
- **CLI and audit tests** cover `redpen new doc|section`, `list`/`inspect`/`check` with docs, `redpen search`, `redpen audit` (failing fixtures for broken link, `<script>`, missing `<h1>`, and passing example), and `redpen serve` (local loopback requests, hot reload, and parity between served and built output).
- **Built-site gates** (`scripts/check.sh`) run sync checks, `scripts/check-versions.sh`, `blood check`/`test`/`lint`, then build `examples/blog` and `examples/docs` into fresh temp dirs and run `redpen audit` (one `<h1>`, JSON-LD parses, zero stray scripts, no broken internal links/fragments, no duplicate ids, mirrors/llms/search-index sanity); `scripts/sync-theme.sh --check` and `scripts/sync-skill.sh --check` verify example copies and the embedded skill. `nix flake check -L` runs the sandboxed build/tests plus skill/theme sync checks. `site/` (official docs) is built + audited alongside the examples.
- **Browser e2e** (agent-browser) exercises the built docs and blog (navigation, TOC anchors, search page with and without JS, pagination, docs pager) and refreshes screenshots under `docs/screenshots/`.
- **Determinism**: tests use fixed dates and never touch the network or wall clock; `build_site` writes only to the configured output directory.
- **Benchmarks**: `redpen bench [N]` builds `N` synthetic posts in a temporary directory and reports total time, posts/sec, files, and bytes (`--json` for machine-readable output). `blood run -- bench 100` runs the same benchmark through the CLI entry point.

See [`docs/testing.md`](docs/testing.md), [`docs/architecture.md`](docs/architecture.md), and [`docs/optimization.md`](docs/optimization.md) for the full design and test strategy.

## Official docs site

The official site lives in [`site/`](site/) and builds with redpen itself (black editorial theme, sideways red pen mark, full docs/search/agent outputs). It targets `https://use-redpen.dev`.

```sh
blood run -- build site -o site/public
blood run -- serve site --port 8080
blood run -- audit site -o site/public --json
```

**Cloudflare Pages:** [`.github/workflows/pages.yml`](.github/workflows/pages.yml) builds the site on every push touching `site/**` and deploys `site/public` with Wrangler to Pages project `redpen-docs`. Add repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (and create the Pages project once / attach the custom domain `use-redpen.dev` in Cloudflare). If the secrets are absent the workflow still builds and audits the site and skips deploy with a notice. Generated `_headers` and `_redirects` are deployed as-is.

## Releasing

Pushing Conventional Commits to `main` triggers `.github/workflows/release.yml`: semantic-release computes the SemVer bump, updates `CHANGELOG.md` and version files, commits/tags/pushes, creates the GitHub Release, and builds/attaches Linux x86_64, Linux arm64, and macOS arm64 binaries with checksums and `install.sh` (Cachix cache `redpen`). See [`docs/releasing.md`](docs/releasing.md).

## Roadmap

**v2 (contract in [`docs/roadmap-v2.md`](docs/roadmap-v2.md), kept as the historical integration contract; current behavior is documented above and in [`docs/authoring.md`](docs/authoring.md)):** template arithmetic/`~`/`in`/indexing/map loops/include-with-args/new filters, TOC, shortcodes, pagination, related/series, docs mode (sidebar/order/breadcrumbs/pager/TechArticle JSON-LD), search index + `redpen search` + optional `/search/` UI, `llms-small.txt` + per-section docs bundles, HTML-only `.md` link rewriting, `redpen serve`, `redpen audit`, `new doc`/`new section`, scaffold `AGENTS.md`/`CLAUDE.md`, `scripts/sync-theme.sh`, `examples/docs`. Some items land incrementally; verify exact behavior in `src/*.blood` and commands before relying on edge cases.

**v3 (contract in [`docs/roadmap-v3.md`](docs/roadmap-v3.md)):** opt-in raw HTML (`raw_html`/`allow_raw_html`, trusted content only), fenced code titles (`.code-frame`/`.code-title`), `link-card`/`card`/`cards`/`steps` shortcodes, singular `tag` + arbitrary extras, `list_posts`/`posts_by_year`/`topics` config + `/topics/`/`/topics/<slug>/` routes, theme `archive.html`, manifest-based pruning (`.redpen-manifest.json`, unknown files preserved), homepage included in search/llms, virtual docs sections without `index.md`, and explicit draft exclusion from every output.

Planned next:

- **Local visual editor:** `redpen edit`, built on the in-memory preview behind `redpen serve` (`src/preview.blood`) and the same content model (`redpen inspect --json` exposes the route graph, metadata, and tag graph), with round-trippable frontmatter edits.
- **Incremental builds:** content-hash cache keyed by template + site + document fingerprints.
- **Delivery extras:** precompressed assets, optional CSS minification step, automatic image dimensions from static metadata.
- **Pure-Blood image pipeline:** move resize/encode/variants into Blood (`pkg/image` + pure-Blood codecs) so image optimization needs no external binaries.
- **Optional extras:** `redpen context` / `redpen docs <topic>` embedded version-exact docs, `--help --json`, feed.json, versioned/localized docs.

## Dependencies and no submodules

This repository uses **no git submodules**. Blood package dependencies (`md`, `html`, `yaml`) are declared in `package.blood` and pinned in `package.lock`; Nix inputs (`blood-nix`, `nixpkgs`, `bloodtest`) are pinned in `flake.lock`. Update Blood packages with `blood pkg update`, and Nix inputs with `nix flake update`.

The dev shell links the version-matched Blood agent skill into `.claude/skills/blood` and `.agents/skills/blood` (set `BLOOD_SKILL_INSTALL=0` to skip). The project's own agent guidance lives in `AGENTS.md` and `.agents/skills/redpen/SKILL.md`.

## License

redpen is released under the [MIT License](LICENSE).
