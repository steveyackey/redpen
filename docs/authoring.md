# Authoring sites with redpen v3

This guide covers writing and organizing content for redpen v3: docs sites, sections and ordering, TOC, shortcodes, titled code fences, opt-in raw HTML, tags/topics/archive pages, pagination, related posts/series, search, links, drafts, manifest pruning, and verification. For the machine-readable outputs (llms files, mirrors, JSON CLI), see [`agent-guide.md`](agent-guide.md). For exact module behavior see [`architecture.md`](architecture.md) and `src/*.blood`; the current contract is [`roadmap-v3.md`](roadmap-v3.md).

## Quick commands

```sh
redpen new my-site                         # scaffold site (search_ui: true, AGENTS.md, CLAUDE.md, starter docs)
redpen new post "Hello" my-site            # content/posts/hello.md
redpen new page "About" my-site            # content/pages/about.md
redpen new doc "Install" --section guides --order 10 my-site
redpen new section "Guides" --order 20 my-site  # content/docs/guides/index.md
redpen build my-site                       # render to my-site/public
redpen serve my-site -p 8080               # live preview; pages reload on save
redpen edit my-site                        # write in the browser, on the real page
redpen serve my-site --drafts -p 8080      # local preview including drafts (never for production)
redpen audit my-site                       # audit existing output
redpen search "install" my-site --json     # search content without building
```

From this repository, run the CLI as `blood run -- <args>` (or `nix run . -- <args>` / `./result/bin/redpen`). Build the checked-in examples with:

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

- **Sections are directories.** Section = parent directory of the doc relative to `docs_dir`. Root (`""`) is the overview section, order 0, title "Overview". `guides` derives title "Guides"; `guides/advanced` derives "Advanced" with slug `guides/advanced`. Sections are derived from every doc source folder, **including folders without an `index.md`** (virtual sections).
- **Section landing pages.** A `section/index.md` is the section landing page and appears first in its section. Root `index.md` is the docs index and uses `docs.html` when present. Without `content/docs/index.md`, `/docs/` is generated from `docs_title` and `docs_description`.
  With a virtual section (no `index.md`), no `/docs/<section>/` route is built; section cards, breadcrumbs, and `docs_nav` link the section's first visible doc instead. The section title is `section_title` from a section `index.md` when present, else Title Case of the last slug segment. The section order is `section_order` from the section `index.md`, else the first doc in the section that sets `section_order`, else 1000. Add a section `index.md` (use `hidden: true` for ordering/custom title without a visible overview) when you want a `/docs/<section>/` route or a custom `section_title`.
- **Defaults.** Docs pages use `doc.html` and expose `page.is_doc: true`, `page.doc_section`, `page.doc_section_title`, `page.order`, `page.breadcrumbs`, and TOC fields.
- **Navigation context.** `docs_nav` (and `docs_sections` on the docs index) is a list of sections `{title, slug, url, collapsed, pages: [{title, label, url, description, order, current}]}`. `prev_doc` / `next_doc` follow flattened sidebar order; hidden pages are excluded. The docs index gets `docs` (count).
- **Site context.** `site.has_docs`, `site.docs_url`, `site.docs_title`.
- **Outputs.** Docs routes go into the sitemap, `llms.txt` (`## Docs` + per-section bundles), `llms-full.txt`, `llms-small.txt`, `search-index.json`, Markdown mirrors, and `_redirects` aliases. Docs pages emit `TechArticle` + `BreadcrumbList` JSON-LD in the theme.

### Config keys

| Key | Default | Purpose |
| --- | --- | --- |
| `docs_dir` | `content/docs` | Docs collection root |
| `docs_path` | `docs` | URL prefix (`/docs/...`) |
| `docs_versions` | none | Versions of the docs, the current one first; older ones are in `<docs_dir>-versions/<name>/` |
| `languages` | none | Languages of the site, the main one first; translations are in `content/translations/<code>/` |
| `docs_title` | `Docs` | Docs index title / site label |
| `docs_sidebar` | `auto` | `full` lists every page in every sidebar; `section` lists only the current section's pages and links the others; `auto` is `full` up to 60 visible docs, then `section` if the templates use `section.collapsed` |
| `docs_description` | `Documentation` | Docs index fallback description |
| `edit_url` | none | Where the repository of the site is edited. Docs pages link to their file there |
| `blog_title` | `Blog` | Synthetic blog index title |
| `toc` | `true` | Build TOC from `h2` through `h6` headings |
| `search_index` | `true` | Emit `/search-index.json` |
| `search_ui` | `false` (true in scaffold/examples) | Emit `/search/` page |
| `page_script` | `false` | Search panel on every page, copy buttons, and the author's own link to edit a page (one deferred script) |
| `allowed_scripts` | `[]` | Script files that `redpen audit` accepts besides redpen's own: `/js/tabs.js` or `https://` addresses |
| `fingerprint` | not set | Pages load static files with a version (`/style.css?v=HASH`); `true` loads them under content-hashed names in `/_assets/`, `false` by plain addresses |
| `phone_images` | `true` | Make smaller copies of wide images for phones, in the output only |
| `posts_per_page` | `10` | Blog/tag page size (`0` disables splitting) |
| `paginate_tags` | `true` | Paginate tag and category pages too |
| `tags_path` | `tags` | Where tag pages are |
| `categories_path` | empty | Where category pages are; empty makes none |
| `related_count` | `3` | Related posts per post page |
| `allow_raw_html` | `false` | Allow raw HTML in all Markdown for this build (trusted content only; prefer per-page `raw_html: true` or shortcodes) |
| `formulas` | `false` | `$x$` and `$$x$$` in Markdown are TeX, drawn as MathML |
| `diagrams` | `false` | Code in the language `mermaid` is drawn as SVG |
| `topics` | `[]` | Topic groups `{slug, name, tags: [str]}`; adds `topics` context and `/topics/` + `/topics/<slug>/` routes when templates exist |

### Frontmatter for docs pages

```yaml
---
title: "Install"                    # required; the page <h1>
description: "How to install redpen"   # required for good meta/llms
order: 10                           # u64; pages within a section (default 1000)
sidebar_label: "Install now"        # nav label; falls back to title
hidden: true                        # or sidebar: false: builds the route but omits from sidebar, llms index, search index, sitemap
section_title: "Guides"             # section index.md: override derived section title
section_order: 20                   # section index.md (or first doc setting it): order sections (root is always first)
toc: false                          # disable TOC on this page (config toc defaults true)
llms: false                         # omit from llms outputs
search: false                       # omit from search-index.json and /search/
raw_html: true                      # opt-in raw HTML for this trusted doc (default false; or site allow_raw_html: true)
draft: true                         # excluded from every output unless --drafts (local preview) / config drafts
publish_at: 2027-03-01 09:00 -05:00 # with draft: true: published from this time on, with this date
aliases: ["/old-install/"]          # 301 rules in _redirects
---
```

Ordering rules:

- **Sections:** root section first (order 0), then sections by `section_order` (from the section `index.md`, else the first doc in the section that sets `section_order`, else 1000), then alphabetically by section slug.
- **Pages within a section:** section `index.md` first (when present), then `order` ascending (default 1000), then title.
- **Hidden pages:** `hidden: true` or `sidebar: false` still builds the URL and mirror, but is omitted from `docs_nav`, the docs/llms index, `search-index.json`, and the sitemap. `prev_doc`/`next_doc` skip hidden pages.
- **Drafts:** excluded from production builds and every generated output; use `--drafts` only for local preview.

### Docs content checklist

- Start body headings at `##`; the frontmatter `title` is the page's only `<h1>`.
- Give every page a real `description` (used in meta, cards, `llms.txt`, `llms-small.txt`, search results).
- Write relative `.md` links: `[Install](../guides/install.md#verify)`. Rendered HTML and Markdown mirrors/llms get the page URL instead.
- Keep navigation editorial with `order`, `section_order`, `section_title`, and `sidebar_label` rather than moving files only for sort order.
- Put task steps first, options in tables, and code fences with language tags (add `title="file.toml"` for a styled code frame).
- Exercise the built output with `redpen audit` and `redpen serve` before finishing. Rebuilds prune stale generated files via `.redpen-manifest.json`; unknown files (for example `CNAME`) are preserved. On a site without posts, set `blog_path: ""` (the default menu then leaves out Blog and Tags) and rebuild: the old `/tags/` pages go.

## TOC

- Config `toc: true` by default; frontmatter `toc: false` disables per page.
- Headings `h2` through `h6` with `id` anchor attributes become `page.toc`: a list of `{level, id, title, url}` where `url` is `<page_url>#<id>` (fallback id slug derived from title when heading has no id; entities decoded). `h1` is not included.
- `page.toc_html` is trusted HTML `<nav class="toc" aria-label="On this page">…` (empty string when no entries); `page.has_toc` is a bool.
- Theme templates include `partials/toc.html`, which renders `page.toc_html | safe` when `page.has_toc`. Use `{{ page.toc_html | safe }}` (already trusted) rather than rebuilding the nav by hand.

## Shortcodes

Shortcodes work in Markdown bodies outside fenced code blocks. In Markdown mirrors and llms bundles the tags are left out: the text inside stays, titles become bold lines, and links and images become Markdown. Search `text` is the same without the addresses. Unknown shortcodes stay literal/escaped; attributes are HTML-escaped; nested block shortcodes are depth-limited.

```markdown
{{< callout type="warning" title="Careful" >}}
Markdown body inside the callout, including lists and code.
{{< /callout >}}

{{< figure src="/images/diagram.png" alt="Build pipeline" caption="Figure 1: build flow" width="800" height="450" loading="lazy" >}}

{{< details summary="Show the config" >}}
Hidden Markdown body.
{{< /details >}}

Press {{< kbd >}}Ctrl+K{{< /kbd >}} to open search.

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

- `callout`: `type` in `note|tip|info|warning|caution|important|danger`, optional `title`; renders `<aside class="callout callout-<type>" role="note">` with optional `<p class="callout-title">`.
- `figure`: `src` (required; relative/http/https only; `javascript:` and other schemes are rejected), `alt`, optional `caption`, `width`, `height`, `loading` (`eager|lazy`, default `lazy` with `decoding="async"`).
- `details`: `summary`; renders `<details class="details"><summary>…</summary>` plus rendered body.
- `kbd`: inline text inside `<kbd>` (escaped).
- `link-card`: `href` (relative/http/https only), `title`, optional `description`, `icon`; renders `<a class="link-card" href="…">` with optional icon/title/description spans.
- `card`: `title`, optional `description`, `href`, `icon`; block form renders `<article class="card">` with an optional linked title and rendered Markdown body (self-closing form allowed).
- `cards`: block wrapper rendering `<div class="cards">` around recursively rendered content (nested `card`/`link-card`/other shortcodes).
- `steps`: block wrapper rendering `<div class="steps">` around rendered content (theme styles the ordered list as numbered steps).
- Attributes are HTML-escaped; unknown shortcodes stay literal/escaped; block nesting is depth-limited; fenced code is skipped.

### Components

`templates/components/NAME.html` is the shortcode `NAME`: attributes are variables, the Markdown body is `content`, and an optional `{# … #}` YAML comment at the top (`label`, `description`, `fields`) describes the editor form. See [Your own components](../site/content/docs/guides/components.md).

### Titled code fences

A fenced code block info string can include a title: ```` ```toml title="config.toml" ```` (single quotes, double quotes, or unquoted `title=` accepted). It renders:

```html
<figure class="code-frame"><figcaption class="code-title">config.toml</figcaption><pre>…</pre></figure>
```

The title is HTML-escaped, metadata is stripped before rendering so highlighting still receives the language, and untitled fences render unchanged. Titles are included in the Markdown source/mirrors.

### Tabs and other patterns

`tabs` holds `tab` blocks, each with a `title`; an optional `label` on `tabs` names the group for screen readers. They are radio buttons and CSS, without a script, and `src/tabs.blood` adds their style to pages that have them. Use `steps` around an ordered list for workflows; use `cards`/`link-card` for navigation cards. Starlight's `<Aside>` maps to `callout`, `<Steps>` to `steps`/ordered lists, `<Tabs>`/`<TabItem>` to `tabs`/`tab`, and `<LinkCard>` to `link-card`.

## Markdown limits and migration notes

- **`content/pages/*.html` is a page in HTML**, inside the site's design. See [Pages in HTML](../site/content/docs/guides/writing.md#pages-in-html).
- **Raw HTML is escaped by default; it is opt-in for trusted content.** `pkg/md` safe defaults (`unsafe_html: false`) apply unless frontmatter has `raw_html: true` or `site.yaml` has `allow_raw_html: true` (security warning: only for trusted content, never user-submitted Markdown). Shortcodes/highlighting/TOC still work when unsafe HTML is enabled. Prefer shortcodes or markup in templates (`index.html`, `404.html`, custom templates). HTML anchors (`<a id>`) can become heading anchors (`### accessibility` becomes `#accessibility`).
- **Fence titles are supported** (see above). A bold code label above the fence still works as plain Markdown.
- **Heading slugs follow `pkg/md`.** Punctuation and repeated hyphens can differ from Starlight/GitHub; update migrated `#fragment` links and run `redpen audit`, which reports stale fragments. `## Title {#id}` sets the id.
- **Home page is included in search/llms.** `/` (`content/pages/index.md`, mirror `/index.md`) is indexed first among pages in `search-index.json`/`/search/` and included in `llms.txt`/`llms-full.txt`/`llms-small.txt`. A synthetic home without `index.md` is not indexed.
- **Stale output is pruned safely.** Every build writes `<output>/.redpen-manifest.json`; the next build removes prior manifest paths not written this time (stale posts/tags/templates/pages/mirrors/bundles). Deletion is files-only, rejects unsafe paths, ignores missing files, excludes the manifest, and never touches unknown files (for example `CNAME`).
- **Drafts are excluded everywhere** unless `--drafts` (use for local preview, for example `redpen serve --drafts`) or `drafts: true` in `site.yaml`.
- **"Read as Markdown" mirrors work.** Link rewriting applies to `.md` links inside Markdown content, not template chrome, so the theme's mirror link and `<link rel="alternate">` keep pointing at `…/index.md`. You do not need a `?raw=1` query workaround.

## Blog pages: tags, topics, and archive

- **Tags:** `tags: [A, B]`; optional singular `tag: "C"` is appended when non-empty and not already present (list order kept). Each tag gets `/tags/<slug>/` (+ pagination). Extras like `readTime` and `tagColor` are arbitrary frontmatter exposed as `page.readTime`/`page.tagColor`.
- **Listing pages:** frontmatter `list_posts: true` gives a page `posts` (all published summaries, newest first) and `posts_by_year`. The home page always gets `posts_by_year`.
- **`posts_by_year`:** list of `{year: "<YYYY>", posts: [summaries]}`, years descending, posts newest-first within a year. Archive page:

  ```yaml
  ---
  title: "Archive"
  description: "All posts by year"
  template: "archive.html"
  list_posts: true
  ---
  ```

- **Topics config:** in `site.yaml`, `topics` is a list of `{slug, name, tags: [str]}`. Each topic collects published posts whose tags include any group tag (case-sensitive), preserving post order. Context `topics` is `[{name, slug, url: "/topics/<slug>/", count, tags}]` on home and `list_posts` pages.
- **Topic routes:** when `topics` is configured and templates exist, builds emit `/topics/` (`topics.html`; synthetic `page`, `topics`) and `/topics/<slug>/` (`topic.html`; synthetic `page` with the topic's name/description, `topic` map `{name, slug, url, count}`, `tags`, filtered `posts`). Routes are added to the sitemap; drafts are excluded. The `redpen new` scaffold does not add `topics` by default.

## Pagination, related posts, and series

- `posts_per_page` (default 10) splits `/blog/` into `/blog/`, `/blog/page/2/`, …; with `paginate_tags: true` (default), `/tags/<slug>/` paginates to `/tags/<slug>/page/N/`. `0` (or zero items) yields a single slice.
- Paginated templates receive the page's `posts` subset and `paginator`: `{page, total_pages, total_items, per_page, first_url, last_url, prev_url, next_url, window: [{page, url, current} or {gap: true}], pages: [{page, url, current}]}` (`prev_url`/`next_url` are `""` when absent). `window` is the short list to show: every page up to 9, else the first, the last, two either side of the current page, and one `gap` entry per skipped run. `pages` links every page; it is left out when the templates use `paginator.window` and never `paginator.pages`.
- Paginated pages are emitted and appear in the sitemap. Include `partials/pagination.html` on `blog.html` and `tag.html`. `list_posts: true` pages receive all published `posts` (not paginated) plus `posts_by_year`.
- Related posts: `related` on a post is a list of summaries that share tags with the current post (score = shared tag count > 0), excluding the current URL, sorted score desc, date desc, slug asc, capped by `related_count` (default 3).
- Series: give posts frontmatter `series: "my-series"` and optional `series_order: 2` (u64, default `1000000`). Post pages get `series` (all posts in the non-empty series sorted by `series_order`, date asc, slug asc), `series_name`, and `has_series`.

## Search setup

1. Leave `search_index: true` (default) to emit `/search-index.json`. Entries: `{title, url, permalink, kind, section, lang, description, excerpt, tags, date, reading_time, headings, heading_ids, text}` in deterministic order (posts newest first, then pages, with the home page first when `content/pages/index.md` exists, then docs nav order); `text` is the Markdown body without shortcode tags; `headings` is the TOC titles list. Drafts and hidden docs are excluded.
2. Optionally set `search_ui: true` to emit `/search/` from `templates/search.html` (or the scaffold/theme template). It server-renders a static catalog of all indexed entries (works with JS disabled) and adds one small inline vanilla-JS script that reads `/search-index.json`, filters as you type or `?q=`, and renders results with `textContent`. Header/footer link "Search" when enabled. Add `page_script: true` for a search panel on every page and copy buttons on code blocks.
3. On any page, set `search: false` to omit it from the index and `/search/`; `hidden: true`/`sidebar: false` omissions also apply.
4. Use `redpen search <query> [DIR] [--json] [--kind post|page|doc] [--tag TAG] [--limit N]` for agent/local queries without building. Ranking: title > headings > tags > description > body.

## Markdown links

Write links to other Markdown sources as relative `.md` links (`./install.md`, `../guides/setup.md#verify`, `/docs/guides/install.md`). In rendered Markdown content only, each `.md` `href` (with optional `#fragment`) is rewritten to the page URL (directory-style trailing slash, `./`/`../` resolved against the current page URL, fragment preserved). A link that doesn't lead to the address of one of the site's Markdown files is read as a path between the files instead: `../pages/visit.md` in a post is `/visit/`. External `http(s)://`, `mailto:`, and `javascript:` links are left alone. Template links, including the "Read as Markdown" mirror link and `<link rel="alternate" type="text/markdown">`, are not rewritten. Markdown mirrors and `llms*.txt` get the same page URLs, also for links with a query and files next to the page, with the path of `base_url` in front. `search-index.json` `text` keeps links as written.

## Agent-facing outputs

- `/llms.txt`: index with `## Posts`, `## Docs` (per-section bundles + pages), `## Pages` (including the home page when `index.md` exists), and `## Feeds & tools` (RSS, sitemap, `llms-full.txt`, `llms-small.txt`, `search-index.json`). A section with nothing in it is left out. Drafts/hidden docs excluded.
- `/llms-full.txt`: full Markdown bodies of posts, pages (including home), docs.
- `/llms-small.txt`: abridged digest: H1, blockquote summary, and heading + canonical URL + description/excerpt per post/page (including home)/doc (no full bodies).
- `/_llms-txt/docs*.txt`: per-section docs bundles: nested `guides/advanced` becomes `/_llms-txt/docs-guides-advanced.txt`, root docs section is `/_llms-txt/docs.txt`.
- `<url>/index.md`: Markdown mirror next to every page, advertised with `<link rel="alternate" type="text/markdown">`.
- `/search-index.json`: structured search entries.

## Verification

```sh
scripts/check.sh                           # sync checks + blood check/test/lint + example build/audit
blood run -- build examples/blog && blood run -- audit examples/blog
blood run -- build examples/docs && blood run -- audit examples/docs
scripts/sync-theme.sh --check
scripts/sync-skill.sh --check
blood run -- serve examples/docs -p 8080   # browse / check head, TOC anchors, docs sidebar, pager, /search/
```

`redpen audit` checks every HTML file: one `<h1>`, meta description, canonical (except 404), parseable JSON-LD, no executable `<script>` except JSON-LD (and the `/search/` script with `search_ui: true` and the page script with `page_script: true`, "Try it" on the pages of an API with `playground: true`, and the files in `allowed_scripts`), existing internal `href`/`src`/`srcset` targets, existing `#fragment` ids, and no duplicate ids. For HTML files from `static/`, only links and fragments. It also warns about accessibility, metadata, and the sitemap; `--strict` turns warnings into failures.

## Theme sync

`theme/` is canonical; edit `theme/static/style.css` (not the generated `theme/templates/partials/styles.html`) and templates. `scripts/sync-theme.sh` regenerates `partials/styles.html` and copies `theme/templates` + `theme/static` into `examples/blog` and `examples/docs`, and writes `src/theme_embed.blood`, the copy that `redpen new` uses. `scripts/sync-theme.sh --check` exits 1 on drift; run it in the verification loop.

## Style notes

- Lead with the task; put options in tables (type, default, behavior, example).
- Use callouts for warnings/tips; use `<details>` for optional deep dives; use `kbd` shortcode for key combos.
- Set `updated:` when the content of a page really changes; it is the sitemap date. Never invent one.
- `robots: "noindex"` keeps a page out of search results and the sitemap.
- Describe images with meaningful `alt` text (empty for decoration); builds fill in `width`/`height` for files in `static/`.
- Raw HTML in Markdown is escaped by default; use shortcodes or template markup instead, reserve `raw_html`/`allow_raw_html` for trusted content, keep mirrors/llms bundles plain Markdown, and add `title="file"` to code fences that benefit from a caption.
