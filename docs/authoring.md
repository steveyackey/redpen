# Authoring sites with ssg v2

This guide covers writing and organizing content for ssg v2: docs sites, sections and ordering, TOC, shortcodes, pagination, related posts/series, search, links, and verification. For the machine-readable surface (llms files, mirrors, JSON CLI), see [`agent-guide.md`](agent-guide.md). For exact module behavior see [`architecture.md`](architecture.md) and `src/*.blood`.

## Quick commands

```sh
ssg new my-site                         # scaffold site (search_ui: true, AGENTS.md, CLAUDE.md, starter docs)
ssg new post "Hello" my-site            # content/posts/hello.md
ssg new page "About" my-site            # content/pages/about.md
ssg new doc "Install" --section guides --order 10 my-site
ssg new section "Guides" --order 20 my-site  # content/docs/guides/index.md
ssg build my-site                       # render to my-site/public
ssg serve my-site -p 8080               # build + preview over HTTP
ssg audit my-site                       # audit existing output
ssg search "install" my-site --json     # search content without building
```

From this repository, run the CLI as `blood run -- <args>` (or `nix run . -- <args>` / `./result/bin/ssg`). Build the checked-in examples with:

```sh
blood run -- build examples/blog
blood run -- build examples/docs
blood run -- audit examples/blog
blood run -- audit examples/docs
scripts/sync-theme.sh --check
```

## Docs site structure

Docs mode activates when `docs_dir` (default `content/docs`) exists and contains Markdown. URLs live under `/<docs_path>/` (default `docs`):

| Source | URL | Template |
| --- | --- | --- |
| `content/docs/index.md` | `/docs/` | `docs.html` if present, else `doc.html` (synthetic page if missing) |
| `content/docs/guides/index.md` | `/docs/guides/` | `doc.html` (or frontmatter `template`) |
| `content/docs/guides/install.md` | `/docs/guides/install/` | `doc.html` |
| `content/docs/guides/advanced/tuning.md` | `/docs/guides/advanced/tuning/` | `doc.html` |

- **Sections are directories.** Section = parent directory of the doc relative to `docs_dir`. Root (`""`) is the overview section; `guides` derives title "Guides"; `guides/advanced` derives "Advanced" with slug `guides/advanced`.
- **Section landing pages.** A `section/index.md` is the section landing page and appears first in its section. Root `index.md` is the docs index and uses `docs.html` when present. Without `content/docs/index.md`, `/docs/` is generated from `docs_title` and `docs_description`.
  Give each section an `index.md`. `section_title` and `section_order` are read **only** from the section's `index.md`; use a hidden `index.md` (`hidden: true`) when a section needs ordering or a custom title without a visible overview. Without `index.md`, `/docs/<section>/` is not built and section cards/breadcrumbs fall back to the section's first visible page.
- **Defaults.** Docs pages use `doc.html` and expose `page.is_doc: true`, `page.doc_section`, `page.doc_section_title`, `page.order`, `page.breadcrumbs`, and TOC fields.
- **Navigation context.** `docs_nav` (and `docs_sections` on the docs index) is a list of sections `{title, slug, url, pages: [{title, label, url, description, order, current}]}`. `prev_doc` / `next_doc` follow flattened sidebar order; hidden pages are excluded. The docs index gets `docs` (count).
- **Site context.** `site.has_docs`, `site.docs_url`, `site.docs_title`.
- **Outputs.** Docs routes go into the sitemap, `llms.txt` (`## Docs` + per-section bundles), `llms-full.txt`, `llms-small.txt`, `search-index.json`, Markdown mirrors, and `_redirects` aliases. Docs pages emit `TechArticle` + `BreadcrumbList` JSON-LD in the theme.

### Config keys

| Key | Default | Purpose |
| --- | --- | --- |
| `docs_dir` | `content/docs` | Docs collection root |
| `docs_path` | `docs` | URL prefix (`/docs/...`) |
| `docs_title` | `Docs` | Docs index title / site label |
| `docs_description` | `Documentation` | Docs index fallback description |
| `blog_title` | `Blog` | Synthetic blog index title |
| `toc` | `true` | Build TOC from `h2`–`h6` headings |
| `search_index` | `true` | Emit `/search-index.json` |
| `search_ui` | `false` (true in scaffold/examples) | Emit `/search/` page |
| `posts_per_page` | `10` | Blog/tag page size (`0` disables splitting) |
| `paginate_tags` | `true` | Paginate tag pages too |
| `related_count` | `3` | Related posts per post page |

### Frontmatter for docs pages

```yaml
---
title: "Install"                    # required; the page <h1>
description: "How to install ssg"   # required for good meta/llms
order: 10                           # u64; pages within a section, and sections when on a section index (default 1000)
sidebar_label: "Install now"        # nav label; falls back to title
hidden: true                        # or sidebar: false: builds the route but omits from sidebar, llms index, search index, sitemap
section_title: "Guides"             # section index.md only: override derived section title
section_order: 20                   # section index.md only: order sections (root is always first)
toc: false                          # disable TOC on this page (config toc defaults true)
llms: false                         # omit from llms outputs
search: false                       # omit from search-index.json and /search/
draft: true                         # excluded unless --drafts / config drafts
aliases: ["/old-install/"]          # 301 rules in _redirects
---
```

Ordering rules:

- **Sections:** root section first, then sections by `section_order` (when present on a section `index.md`), then alphabetically by section slug.
- **Pages within a section:** section `index.md` first (when present), then `order` ascending (default 1000), then title.
- **Hidden pages:** `hidden: true` or `sidebar: false` still builds the URL and mirror, but is omitted from `docs_nav`, the docs/llms index, `search-index.json`, and the sitemap. `prev_doc`/`next_doc` skip hidden pages.

### Docs content checklist

- Start body headings at `##`; the frontmatter `title` is the page's only `<h1>`.
- Give every page a real `description` (used in meta, cards, `llms.txt`, `llms-small.txt`, search results).
- Write relative `.md` links: `[Install](../guides/install.md#verify)`. Rendered HTML rewrites them to page URLs; Markdown mirrors/llms keep `.md` links.
- Keep navigation editorial with `order`, `section_order`, `section_title`, and `sidebar_label` rather than moving files just for sort order.
- Put task steps first, options in tables, and code fences with language tags.
- Exercise the built output with `ssg audit` and `ssg serve` before finishing; build into a clean output directory when templates/content were removed (`ssg build` does not prune stale files).

## TOC

- Config `toc: true` by default; frontmatter `toc: false` disables per page.
- Headings `h2`–`h6` with `id` anchor attributes become `page.toc`: a list of `{level, id, title, url}` where `url` is `<page_url>#<id>` (fallback id slug derived from title when heading has no id; entities decoded). `h1` is not included.
- `page.toc_html` is trusted HTML `<nav class="toc" aria-label="On this page">…` (empty string when no entries); `page.has_toc` is a bool.
- Theme templates include `partials/toc.html`, which renders `page.toc_html | safe` when `page.has_toc`. Use `{{ page.toc_html | safe }}` (already trusted) rather than rebuilding the nav by hand.

## Shortcodes

Shortcodes work in Markdown bodies outside fenced code blocks. They expand in rendered HTML only; Markdown mirrors, llms bundles, and search `text` keep the raw source as written. Unknown shortcodes stay literal/escaped; attributes are HTML-escaped; nested block shortcodes are depth-limited.

```markdown
{{< callout type="warning" title="Careful" >}}
Markdown body inside the callout, including lists and code.
{{< /callout >}}

{{< figure src="/images/diagram.png" alt="Build pipeline" caption="Figure 1: build flow" width="800" height="450" loading="lazy" >}}

{{< details summary="Show the config" >}}
Hidden Markdown body.
{{< /details >}}

Press {{< kbd >}}Ctrl+K{{< /kbd >}} to open search.
```

- `callout`: `type` in `note|tip|info|warning|danger`, optional `title`; renders `<aside class="callout callout-<type>" role="note">` with optional `<p class="callout-title">`.
- `figure`: `src` (required; relative/http/https only — `javascript:` etc. rejected), `alt`, optional `caption`, `width`, `height`, `loading` (`eager|lazy`, default `lazy` with `decoding="async"`).
- `details`: `summary`; renders `<details class="details"><summary>…</summary>` plus rendered body.
- `kbd`: inline text inside `<kbd>` (escaped).

## Markdown limits and migration notes

- **Raw HTML in Markdown is escaped, not rendered.** `pkg/md` uses safe defaults (`unsafe_html: false`) and there is no config opt-in. `<kbd>`, `<div>`, `<a id>`, `<picture>`, etc. appear as text. Use the `kbd`/`figure`/`callout`/`details` shortcodes, Markdown, or markup in templates instead (`index.html`, `404.html`, custom templates). HTML anchors (`<a id>`) become heading anchors (`### accessibility` → `#accessibility`).
- **No fence titles/captions.** An info string such as ` ```toml title="config.toml" ` keeps only the language; put a bold code label line above the fence instead.
- **No Tabs/Steps/LinkCard components.** Without JavaScript, render tabs as headings or bold labels (all content visible), steps as ordered lists, and link cards as Markdown links or a template partial. Starlight's `<Aside>` maps to the `callout` shortcode.
- **Heading slugs follow `pkg/md`.** Punctuation and repeated hyphens can differ from Starlight/GitHub; update migrated `#fragment` links and run `ssg audit`, which reports stale fragments.
- **Home page is excluded from search/llms.** `/` (`content/pages/index.md`, mirror `/index.md`) is rendered and mirrored, but omitted from `search-index.json`, `/search/`, and `llms*.txt`. Put core overview content in `content/docs/index.md` or a separate page.
- **Stale output is not pruned.** `ssg build` writes/overwrites files but does not delete outputs for removed content or templates. Delete `public/` (or build with `-o` to a fresh directory) after removals. On a docs-only site, remove `templates/tags.html` (its presence emits an empty `/tags/` page).
- **"Read as Markdown" mirrors work.** Link rewriting applies only to `.md` links inside rendered Markdown content, not template chrome, so the theme's mirror link and `<link rel="alternate">` keep pointing at `…/index.md`. You do not need a `?raw=1` query workaround.

## Pagination, related posts, and series

- `posts_per_page` (default 10) splits `/blog/` into `/blog/`, `/blog/page/2/`, …; with `paginate_tags: true` (default), `/tags/<slug>/` paginates to `/tags/<slug>/page/N/`. `0` (or zero items) yields a single slice.
- Paginated templates receive the page's `posts` subset and `paginator`: `{page, total_pages, total_items, per_page, first_url, last_url, prev_url, next_url, pages: [{page, url, current}]}` (`prev_url`/`next_url` are `""` when absent).
- Paginated pages are emitted and appear in the sitemap. Include `partials/pagination.html` on `blog.html` and `tag.html`.
- Related posts: `related` on a post is a list of summaries that share tags with the current post (score = shared tag count > 0), excluding the current URL, sorted score desc, date desc, slug asc, capped by `related_count` (default 3).
- Series: give posts frontmatter `series: "my-series"` and optional `series_order: 2` (u64, default `1000000`). Post pages get `series` (all posts in the non-empty series sorted by `series_order`, date asc, slug asc), `series_name`, and `has_series`.

## Search setup

1. Leave `search_index: true` (default) to emit `/search-index.json`. Entries: `{title, url, permalink, kind, section, lang, description, excerpt, tags, date, reading_time, headings, text}` in deterministic order (posts newest first, then pages, then docs nav order); `text` is the raw Markdown body; `headings` is the TOC titles list.
2. Optionally set `search_ui: true` to emit `/search/` from `templates/search.html` (or the scaffold/theme template). It server-renders a static catalog of all indexed entries (works with JS disabled) and adds one small inline vanilla-JS enhancement that reads `/search-index.json`, filters as you type or `?q=`, and renders results with `textContent`. It is the only page allowed executable JS; header/footer link "Search" when enabled.
3. On any page, set `search: false` to omit it from the index and `/search/`; `hidden: true`/`sidebar: false` omissions also apply.
4. Use `ssg search <query> [DIR] [--json] [--kind post|page|doc] [--tag TAG] [--limit N]` for agent/local queries without building. Ranking: title > tags > headings > description > body.

## Markdown links

Write links to other Markdown sources as relative `.md` links (`./install.md`, `../guides/setup.md#verify`, `/docs/guides/install.md`). In rendered Markdown content only, each `.md` `href` (with optional `#fragment`) is rewritten to the page URL (directory-style trailing slash, `./`/`../` resolved against the current page URL, fragment preserved). External `http(s)://`, `mailto:`, and `javascript:` links are left alone. Template links — including the "Read as Markdown" mirror link and `<link rel="alternate" type="text/markdown">` — are not rewritten. Markdown mirrors, `llms*.txt`, and `search-index.json` `text` keep the original `.md` links.

## Agent-facing outputs

- `/llms.txt` — index with `## Posts`, `## Docs` (per-section bundles + pages), `## Pages`, and `## Feeds & tools` (RSS, sitemap, `llms-full.txt`, `llms-small.txt`, `search-index.json`).
- `/llms-full.txt` — full Markdown bodies of posts, pages, docs.
- `/llms-small.txt` — abridged digest: H1, blockquote summary, and heading + canonical URL + description/excerpt per post/page/doc (no full bodies).
- `/_llms-txt/docs*.txt` — per-section docs bundles: nested `guides/advanced` → `/_llms-txt/docs-guides-advanced.txt`, root docs section → `/_llms-txt/docs.txt`.
- `<url>/index.md` — Markdown mirror next to every page, advertised with `<link rel="alternate" type="text/markdown">`.
- `/search-index.json` — structured search entries.

## Verification

```sh
scripts/check.sh                           # sync checks + blood check/test/lint + example build/audit
blood run -- build examples/blog && blood run -- audit examples/blog
blood run -- build examples/docs && blood run -- audit examples/docs
scripts/sync-theme.sh --check
scripts/sync-skill.sh --check
blood run -- serve examples/docs -p 8080   # browse / check head, TOC anchors, docs sidebar, pager, /search/
```

`ssg audit` checks every HTML file: one `<h1>`, meta description, canonical (except 404), parseable JSON-LD, no executable `<script>` except JSON-LD (and the `/search/` enhancement only when `search_ui: true`), existing internal `href`/`src`/`srcset` targets, existing `#fragment` ids, no duplicate ids, plus mirror/llms/search-index sanity.

## Theme sync

`theme/` is canonical; edit `theme/static/style.css` (not the generated `theme/templates/partials/styles.html`) and templates. `scripts/sync-theme.sh` regenerates `partials/styles.html` and copies `theme/templates` + `theme/static` into `examples/blog` and `examples/docs`. `scripts/sync-theme.sh --check` exits 1 on drift; run it in the verification loop.

## Style notes

- Lead with the task; put options in tables (type, default, behavior, example).
- Use callouts for warnings/tips; use `<details>` for optional deep dives; use `kbd` shortcode for key combos.
- Describe images with meaningful `alt` text; include `width`/`height` on figures.
- Raw HTML in Markdown is escaped; use shortcodes or template markup instead, and keep mirrors/llms bundles plain Markdown.
