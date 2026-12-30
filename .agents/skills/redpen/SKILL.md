---
name: redpen
description: Manage, write content for, theme, build, preview, and troubleshoot this Blood static site generator (redpen) and the sites it produces, including blogs, docs sites, search, TOC, shortcodes (callout/figure/details/kbd/link-card/card/cards/steps/tabs), custom components, titled code fences, raw HTML opt-in, tags/topics/archive pages, pagination, related/series, manifest-based prune, drafts, serve/audit, and updates/releases. Use when a task touches site.yaml, content/posts, content/pages or content/docs Markdown, templates/*.html, theme/, examples/blog/, examples/docs/, templates/components/, scripts/sync-theme.sh, SEO/agentic outputs (RSS, sitemap, llms.txt, llms-full.txt, llms-small.txt, per-section bundles, search-index.json, Markdown mirrors, JSON-LD, _headers, _redirects, .redpen-manifest.json), image optimization, migrations from Starlight/Astro, or `redpen` CLI commands (build, serve, edit, check, audit, search, new, list, remove, inspect, bench, optimize-images, update) and releases.
---

# redpen — Blood static site generator

`redpen` turns Markdown + YAML frontmatter + HTML templates into a fast static site of plain HTML and CSS (JavaScript is opt-in) with strong SEO and agent-friendly outputs (RSS, sitemap, `llms.txt`, `llms-full.txt`, `llms-small.txt`, per-section docs bundles, `search-index.json`, Markdown mirrors, JSON-LD, `_headers`, `_redirects`).

- **Generator source:** `src/*.blood` (namespace `redpen`), docs in `docs/architecture.md`, `docs/optimization.md`, `docs/testing.md`, `docs/authoring.md`, `docs/agent-guide.md`, `docs/contributing.md`. User docs are in `site/content/docs/`; `README.md` is a short introduction.
- **Default theme:** `theme/templates/` + `theme/static/` (inline CSS in `partials/styles.html`, canonical readable CSS in `static/style.css`).
- **Example sites:** `examples/blog/` (blog) and `examples/docs/` (docs site) — build and audit both to verify theme/content changes.
- **Image pipeline:** `redpen optimize-images` (`src/optimize.blood`, pure Blood; no external tools).
- **Editor:** `redpen edit` (`src/editor*.blood` + `editor/`, embedded by `scripts/sync-editor.sh`).
- **Theme sync:** `scripts/sync-theme.sh` (or `--check`), then `scripts/sync-history.sh` and a line in `src/theme_notes.blood`, so `redpen update-theme` knows the new version.
- **Language:** Blood 0.0.25. Read the `blood` skill before editing `.blood` files; run everything inside `nix develop -c …`.

## Golden rules

- **Never edit `public/` (or any build output) by hand.** Change content, `site.yaml`, templates, or static files and rebuild.
- **Rebuilds prune stale generated files safely.** Every build writes `<output>/.redpen-manifest.json` (all output paths it wrote) and deletes prior manifest paths that were not written this build. Files only; unsafe paths and missing files are ignored; unknown files (e.g. `CNAME`) are never touched. Removing `templates/tags.html` and rebuilding prunes old `/tags/` pages; docs-only sites no longer need manual `/tags/` cleanup.
- **Raw HTML in Markdown is escaped by default.** For trusted content, you can enable it per document with frontmatter `raw_html: true` or per build with `allow_raw_html: true` in `site.yaml` — security warning: this disables safe HTML filtering, so never enable it for untrusted/user Markdown. Prefer shortcodes or template markup. Shortcodes/highlighting/TOC still run when raw HTML is enabled.
- **Fenced code titles work:** ```` ```toml title="config.toml" ```` (single/double/unquoted `title=`) renders a `<figure class="code-frame"><figcaption class="code-title">…</figcaption><pre>…</pre></figure>` frame; the language still highlights. Untitled fences are unchanged.
- **Heading slugs follow `pkg/md`** and may differ from Starlight/GitHub (punctuation, repeated hyphens); `redpen audit` catches stale `#fragment` links after a migration.
- **Drafts (`draft: true`) are excluded from production builds** — HTML, home/blog/tag/topic pages, RSS, sitemap, search index/page, `llms*.txt`/bundles, `_redirects`. Use `--drafts` (`redpen serve --drafts`) only for local preview (or `drafts: true` in `site.yaml`).
- **No git submodules.** Dependencies are Blood packages (`package.blood` / `package.lock`) or Nix flake inputs.
- **Keep `theme/` and the examples in sync.** `examples/blog/` and `examples/docs/` hold copies of `theme/templates/` + `theme/static/`. After editing the theme, run `scripts/sync-theme.sh` (it regenerates `partials/styles.html` and copies into both examples); `scripts/sync-theme.sh --check` must pass.
- **`partials/styles.html` is generated from `theme/static/style.css`** (minified inside `<style>…</style>`). Edit `style.css`, never the generated partial; `scripts/sync-theme.sh` regenerates it.
- **JavaScript is opt-in.** Besides `<script type="application/ld+json">` data, only two scripts are allowed: the inline one on `/search/index.html` (`search_ui: true`) and the page script (`page_script: true`, instant search panel and copy buttons). redpen writes both; `redpen audit` rejects any other, except files the site names in `allowed_scripts` (add one only when the user wants that script). No inline event handlers, no `javascript:` URLs.
- **Never weaken autoescaping.** Use `| safe` only for trusted rendered HTML (`page.content`, `page.toc_html`, already `Raw`) or deliberately pre-escaped JSON-LD strings.
- **Do not commit** unless the user asks. Do not delete or rewrite user content, and preserve unknown frontmatter fields.
- **In Blood source:** no `let mut` (use `mut` parameters / `let`), run `blood check` + `blood test` after edits, use `bloodtest` for fast reachability-based runs.

## Releases & updates

- Pushing Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`; `!`/`BREAKING CHANGE:` for major) to `main` runs `.github/workflows/release.yml`:
  semantic-release bumps SemVer, runs `scripts/set-version.sh` (`package.blood`, `flake.nix`, `src/cli.blood`), updates `CHANGELOG.md`, commits `chore(release): X.Y.Z`, tags `vX.Y.Z`, creates the GitHub Release, and the binary matrix builds Linux x86_64 / Linux arm64 / macOS arm64 tarballs + `.sha256` (portable system-Clang builds, Cachix `redpen`) and uploads them with `install.sh` and `install.ps1`. A separate job adds `redpen-windows-x86_64.zip`.
- **Do not hand-edit** `CHANGELOG.md` or version fields; `scripts/check-versions.sh` (in `scripts/check.sh`) enforces version consistency. Use `scripts/set-version.sh X.Y.Z` only for local tests.
- Prebuilt install: `curl -fsSL https://github.com/steveyackey/redpen/releases/latest/download/install.sh | sh` (installs to `~/.local/bin` or `$REDPEN_INSTALL_DIR`; supports Linux x86_64, Linux arm64, macOS arm64 from macOS 15). Windows x86_64, in PowerShell: `irm https://github.com/steveyackey/redpen/releases/latest/download/install.ps1 | iex` (installs to `%LOCALAPPDATA%\Programs\redpen`).
- Update binaries: `redpen update --check`, `redpen update`, `redpen update --force`, `redpen update --json`. It verifies SHA-256 and replaces the executable; Nix-managed installs are refused — use `nix profile upgrade redpen` / `nix flake update`.
- Update the theme of a site: `redpen update-theme [DIR]` lists templates and styles with a newer version and writes nothing; `--apply` updates those nobody edited (old versions go to `.redpen-trash`). For edited files, show the user `--diff`, or use `-o NEW_DIR` and `git apply NEW_DIR/theme.patch`; never overwrite an edited template. If it says that `style.css` is the user's own or gone and others wait for it, write redpen's version with `-o` and add the missing rules to theirs. If it says that the site does not build now, fix that error first.
- Details: `docs/releasing.md`.

## Running the CLI

From the repo, inside `nix develop`, run the CLI without installing it as `blood run -- <args>` (or `nix run . -- <args>`, or `./result/bin/redpen` after `nix build`):

```sh
nix develop -c blood run -- build examples/blog
nix develop -c blood run -- build examples/docs
nix develop -c blood run -- audit examples/blog
nix develop -c blood run -- check examples/blog
nix develop -c blood run -- search "shortcodes" examples/docs --json
nix develop -c blood run -- serve examples/docs -p 8080
nix develop -c blood run -- list examples/docs
nix develop -c blood run -- inspect examples/docs --json
nix develop -c blood run -- bench 100 --json
```

`redpen` commands:

| Command | Purpose |
| --- | --- |
| `redpen build [DIR] [-o OUT] [--drafts] [--json]` | Build a site (default `.`; output defaults to `<DIR>/public`) |
| `redpen serve [DIR] [-o/--out OUT] [-p/--port 8080] [--drafts] [--json]` | Live preview from memory with hot reload; writes nothing. Edits show on save, build errors show in the browser, `X-Redpen-Source` names the Markdown file. `-o OUT` builds once and serves those exact files instead |
| `redpen edit [DIR] [-p/--port 8080] [--host [ADDR]] [--allowed-hosts NAMES] [--no-open] [--json]` | Visual editor for people, on `127.0.0.1`; saves plain Markdown. Also arranges docs sections and changes several pages at once, with undo. In a sandbox whose port is forwarded to a web address, pass `--allowed-hosts <name>` (or `.suffix`) and give the user the printed sign-in link. Agents should edit the files directly: an open editor picks the change up |
| `redpen check [DIR] [--json]` | Validate config, templates, and content (including docs) without writing output |
| `redpen audit [DIR] [-o OUT] [--strict] [--json]` | Audit existing built HTML output (`--strict` fails on warnings too): one `<h1>`, meta description, canonical (except 404), JSON-LD parses, no stray executable `<script>`, internal links/fragments/duplicate ids; `{ok, files, links_checked, problems, warnings}`; non-zero exit on problems |
| `redpen search <query> [DIR] [--json] [--kind post\|page\|doc] [--tag TAG] [--limit N]` | Search content locally without building; ranking title > headings > tags > description > body; `--json` → `{query, count, results}`; exits 0 on empty |
| `redpen new DIR [--json]` | Scaffold a starter site (`search_ui: true`, starter docs section, `AGENTS.md`, `CLAUDE.md`, authoring notes) |
| `redpen new post\|page\|doc "Title" [--draft] [--description TEXT] [--tags a,b] [--section SEC] [--order N] [--json] [DIR]` | Create a post/page/doc; `doc` writes docs frontmatter and honors `--section`/`--order`. The file gets today's date in the local time zone (`TZ`) |
| `redpen new section "Title" [--order N] [DIR]` | Create `content/docs/<slug>/index.md` |
| `redpen list [DIR] [--json]` | List posts, pages, and docs (`kind: "doc"`) |
| `redpen remove <slug\|url\|source> [DIR] [--json]` | Remove a post, page, or doc (confirm before destructive use) |
| `redpen inspect [DIR] [--json]` | Show the site, config (incl. docs keys), content metadata, tag graph, and route plan (docs/paginated routes) without writing output |
| `redpen bench [N] [--json]` | Synthetic build benchmark (default 200 posts) |
| `redpen optimize-images [DIR] [--max-width N] [--quality N] [-n\|--dry-run] [--json]` | Shrink PNG/JPEG files in `<DIR>/static/images` (or `<DIR>/static`) in place |
| `redpen update-theme [DIR] [--apply] [--diff] [-o OUT] [--all] [--json]` | Show, and with `--apply` update, templates and styles that nobody edited |
| `redpen version` / `redpen help` | Version / usage text |

Exit codes: `0` success, `1` build/runtime failure, `2` usage error. With `--json`, failures print `{"ok":false,"error":"…"}` on stdout. `redpen context`/`redpen docs` are optional roadmap ideas, not required commands.

When a command is not yet available in the current build, fall back to the library function `build_site` in `src/build.blood`.

## Content conventions

- Posts: `content/posts/*.md` → `/blog/<slug>/` (or `/<blog_path>/<slug>/`), template `post.html`.
- Pages: `content/pages/*.md` → `/<stem>/` (nested directories keep their path), template `page.html`.
- `content/pages/index.md` → `/` and is rendered with `index.html` unless its frontmatter `template`/`layout` overrides it. Without `index.md`, the home page uses `site.title` + `site.description` and an empty `page.content` (a synthetic home without `index.md` is not indexed).
- Docs: `content/docs/**/*.md` → `/docs/...` (or `/<docs_path>/...`), template `doc.html`; see **Docs site authoring** below and `docs/authoring.md`.
- Outputs: `public/index.html`, `public/<url>/index.html`, Markdown mirrors at `public/<url>/index.md`, `public/blog/index.html` (+ `page/N/` when paginated), `public/tags/index.html`, `public/tags/<slug>/index.html` (+ `page/N/`), optional `public/topics/index.html` + `public/topics/<slug>/index.html`, `public/docs/...`, `public/404.html`, `public/feed.xml`, `public/sitemap.xml`, `public/robots.txt`, `public/llms.txt`, `public/llms-full.txt`, `public/llms-small.txt`, `public/_llms-txt/docs*.txt`, `public/search-index.json`, optional `public/search/index.html`, `public/_headers`, optional `public/_redirects`, plus everything from `static/`. `.redpen-manifest.json` records written output paths and drives stale-file pruning on the next build.
- Drafts (`draft: true`) are excluded from every output unless `draft: true` in `site.yaml` or `--drafts` is passed.
- Two pages with the same output path (or a URL outside the output directory) fail the build; change one `url`.
- Posts are sorted newest first by `date` (including its time), then slug. Tag pages are sorted alphabetically by tag name.

### Frontmatter fields

```yaml
---
title: "Post title"                 # default: title-cased filename
date: "2026-12-10"                  # quote it; ISO, RFC 3339, or RFC 822
updated: "2026-12-18"               # optional; used for article:modified_time + JSON-LD dateModified
description: "One-sentence summary used for meta description, cards, and feeds"
excerpt: "Optional custom excerpt"  # otherwise derived from description or first paragraph
tags: [Performance, Design]         # strings; each becomes /tags/<slug>/
categories: [Engineering]
slug: "custom-slug"                 # default: filename stem
url: "/custom/path/"                # or permalink: overrides the computed URL
template: "post.html"               # or layout:; default post.html / page.html / doc.html
draft: false
aliases: ["/old-path/"]             # 301 redirects emitted to _redirects
image: "/images/card.png"           # path from the site root or URL; og:image / twitter:image / JSON-LD image
image_alt: "What the card shows"    # og:image:alt
robots: "noindex"                   # robots meta tag; noindex also leaves the sitemap
series: "zero-js"                   # optional post series name
series_order: 2                     # optional u64; series ordering (default 1000000)
tag: "AI"                           # optional singular tag; appended to tags if non-empty and not already present
readTime: 4                         # arbitrary extra exposed as page.readTime
tagColor: "#6b5bd2"                 # arbitrary extra exposed as page.tagColor
raw_html: true                      # opt-in raw HTML for THIS trusted document (default false)
list_posts: true                    # page gets `posts` + `posts_by_year` (e.g. archive pages)
---
```

Docs frontmatter additions:

```yaml
order: 10                           # u64; page order within section (default 1000)
sidebar_label: "Install"            # nav label; falls back to title
hidden: true                        # or sidebar: false: builds route, omits from sidebar/llms index/search/sitemap
section_title: "Guides"             # section index.md: override derived section title
section_order: 20                   # section index.md or first doc in section: section order (root is always first)
toc: false                          # disable TOC for this page (config toc defaults true)
llms: false                         # omit from llms outputs
search: false                       # omit from search-index.json and /search/
raw_html: true                      # opt-in raw HTML for this trusted doc (or site allow_raw_html: true)
```

Arbitrary extra frontmatter keys are merged into `page` and usable as `page.<key>` (`readTime`, `tagColor`, etc.). Body headings should start at `##` (the frontmatter title is the page `<h1>`). Use GitHub-flavored Markdown: tables, task lists, strikethrough, autolinks, fenced code with language classes, and heading anchors. Raw HTML in Markdown is escaped by default (see golden rules); for trusted content prefer shortcodes `{{< kbd >}}`, `{{< figure >}}`, `{{< callout >}}`, `{{< details >}}`, `{{< link-card >}}`, `{{< card >}}`, `{{< cards >}}`, `{{< steps >}}`, `{{< tabs >}}` or template markup, or opt in with `raw_html: true` / `allow_raw_html: true`. Fenced code titles use ` ```toml title="file.toml" ` and render a styled `.code-frame`. Write `<!-- more -->` to mark the end of the excerpt source.

The home page (`content/pages/index.md` → `/`, mirror `/index.md`) is **included** in `search-index.json` (first in page order), `/search/`, and `llms.txt`/`llms-full.txt`/`llms-small.txt`. A synthetic home (no `index.md`) is not indexed. Every build writes `.redpen-manifest.json` and prunes stale generated files from the previous build; unknown files (e.g. `CNAME`) are preserved.

## Docs site authoring (v2 workflow)

1. **Create pages/sections:** put Markdown under `content/docs/`, e.g. `content/docs/index.md`, `content/docs/guides/index.md`, `content/docs/guides/install.md`, `content/docs/guides/advanced/tuning.md`; or use `redpen new doc "Title" --section guides --order 10` and `redpen new section "Guides" --order 20`.
2. **URLs:** root `index.md` → `/docs/`; `section/index.md` → `/docs/<section>/` (section landing page, first in its section); `section/page.md` → `/docs/<section>/<page>/`; nested dirs keep their path.
3. **Order and labels:** sections sort root first (order 0, title "Overview"), then `section_order` (from the section `index.md`, else the first doc in the section that sets `section_order`, else 1000), then slug alphabetically; pages sort section index first, then `order` (default 1000), then title. Use `sidebar_label` for a short nav name, `section_title` to rename a section, and `hidden: true` / `sidebar: false` for unlisted pages (route still builds; excluded from sidebar, llms index, search index, sitemap, pager). Sections are **derived from every doc folder even without `index.md`** (virtual sections): the title is `section_title` from a section `index.md`, else Title Case of the last slug segment; section cards/breadcrumbs/nav link the section `index.md` URL if present, else the first visible doc URL. Add a section `index.md` (a hidden one works) when you want `/docs/<section>/` or a custom `section_title`; `docs_nav`, `prev_doc`/`next_doc`, and ordering work without it.
4. **Index page:** `/docs/` uses `templates/docs.html` if present, else `doc.html`; if `content/docs/index.md` is missing, a synthetic index uses `docs_title`/`docs_description`. Docs index context has `docs_nav` (same as `docs_sections`) and `docs` count; docs pages get `breadcrumbs` (`Docs → section → page`), `prev_doc`, `next_doc`, `doc_section`, `doc_section_title`, `is_doc`, `order`.
5. **TOC:** headings `h2`–`h6` become `page.toc` (`{level, id, title, url}`), `page.toc_html` (trusted `<nav class="toc">`), `page.has_toc`. Include `partials/toc.html` in `post.html`/`page.html`; the theme's `doc.html` prints `page.toc_html` inside `<details class="toc-box">` under the title. Disable globally with `toc: false` or per page with frontmatter `toc: false`.
6. **Shortcodes:** use outside fenced code in Markdown bodies:
   - `{{< callout type="note|tip|info|warning|danger" title="…" >}}Markdown{{< /callout >}}` → `<aside class="callout callout-…" role="note">`
   - `{{< figure src="/images/x.png" alt="…" caption="…" width="800" height="600" loading="lazy|eager" >}}` → `<figure class="figure">` (`src` relative/http/https only; lazy + decoding async by default)
   - `{{< details summary="…" >}}Markdown{{< /details >}}` → `<details class="details">`
   - `{{< kbd >}}Ctrl+K{{< /kbd >}}` → `<kbd>`
   - `{{< link-card href="…" title="…" description="…" icon="…" >}}` → `<a class="link-card" href="…">` (optional icon/title/description spans; `href` relative/http/https only)
   - `{{< card title="…" description="…" href="…" icon="…" >}}Markdown body{{< /card >}}` → `<article class="card">` (optional linked title, rendered body; self-closing allowed)
   - `{{< cards >}}…{{< /cards >}}` → `<div class="cards">` around recursively rendered body (nested `card`/`link-card`/other shortcodes)
   - `{{< steps >}}1. Step one\n2. Step two{{< /steps >}}` → `<div class="steps">` around rendered body (theme styles ordered-list steps)
   Unknown shortcodes stay literal/escaped; attributes are HTML-escaped; `href`/`src` allow relative/http/https only; nesting is depth-limited; fenced code is skipped. Mirrors/llms leave out the tags of shortcodes and components and keep what a reader sees (text inside, titles as bold lines, links and images as Markdown); search `text` is the same without addresses. For a component they follow the HTML of its template. A component `link` field with a `javascript:`, `vbscript:`, or `data:` address is left empty, and `check` and `audit` fail and name it.
   **Tabs:** `{{< tabs label="System" >}}{{< tab title="NixOS" >}}…{{< /tab >}}…{{< /tabs >}}`, each tag on its own line. No script is needed. Style `.tabs`, `.tab > label`, and `.tab-panel` to change them; use `steps` around an ordered list; use `cards`/`link-card` for navigation cards.
7. **Links:** write relative `.md` links (`[Install](../guides/install.md#verify)`). HTML output rewrites `.md` hrefs in the rendered Markdown body to page URLs (trailing slash, `../`/`./` resolved, fragment kept); template links (including "Read as Markdown" mirror links and `<link rel="alternate">`) are not rewritten. Markdown mirrors and `llms*.txt` get the same page addresses, also for files next to the page; search `text` keeps links as written. External `http(s)://`, `mailto:`, `javascript:` untouched.
8. **Theme requirements:** theme provides `doc.html`, `docs.html`, `partials/docs-sidebar.html`, `partials/toc.html`, `partials/pagination.html`, `partials/styles.html`, plus `search.html`. `base.html` header links Docs when `site.has_docs`; footer links Search when enabled. `docs.html` extends `doc.html` and fills its `doc_extra` block with the section cards. Docs pages emit `TechArticle` + `BreadcrumbList` JSON-LD (escaped like all JSON-LD).

See `examples/docs/` for a complete showcase (≥2 sections, root + section indexes, TOC, callout, figure, details, kbd, titled fences, link-card/cards/steps, raw HTML opt-in page, code, pager, breadcrumbs, hidden page, Agents page). See `examples/blog/` for topics config, `archive.html` page via `list_posts: true`, and new shortcodes.

## Blog parity and v3 features

- **Singular `tag`:** frontmatter `tag: "AI"` is appended to `tags` when non-empty and not already present; `tags` order is preserved. Each tag gets `/tags/<slug>/` (+ pagination). Extras like `readTime` and `tagColor` are arbitrary frontmatter exposed as `page.readTime`/`page.tagColor`.
- **`list_posts: true` pages:** any page with that frontmatter receives `posts` (all published summaries, newest first) and `posts_by_year`.
- **`posts_by_year`:** list of `{year: "<YYYY>", posts: [summaries]}`, years descending, posts newest-first within each year. Home always receives `posts_by_year`. Archive page pattern:

  ```yaml
  ---
  title: "Archive"
  description: "All posts by year"
  template: "archive.html"
  list_posts: true
  ---
  ```
- **`topics` config:** in `site.yaml`, a list of `{slug, name, tags: [str]}` groups. Each topic collects published posts whose tags include any group tag (case-sensitive), preserving post order. Context `topics` (on home and `list_posts` pages) is `[{name, slug, url: "/topics/<slug>/", count, tags}]`.
- **Topic routes:** when `topics` is configured and theme templates exist, builds emit `/topics/` (`topics.html`; synthetic `page`, `topics`) and `/topics/<slug>/` (`topic.html`; synthetic `page` with topic name/description, `topic` map `{name, slug, url, count}`, `tags`, filtered `posts`). Added to sitemap; drafts excluded. `redpen new` scaffolds do not add `topics` by default.
- **Theme templates:** optional `archive.html`, `topics.html`, `topic.html`; theme CSS + scaffold CSS style `.code-frame`/`.code-title`, `.link-card`, `.cards`, `.card`, `.steps`.
- **Raw HTML:** frontmatter `raw_html: true` (per doc) or `allow_raw_html: true` in `site.yaml` (whole build) enables `md.Options.unsafe_html`; shortcodes/highlighting/TOC still run. Trusted content only — never for user-submitted Markdown.
- **Manifest prune:** `<output>/.redpen-manifest.json` is a deterministic JSON array of all generated paths; next build deletes prior manifest files not written again (stale posts/tags/templates/pages). Files only, unsafe paths rejected, missing ignored, manifest itself excluded, unknown files (e.g. `CNAME`) preserved.
- **Drafts:** `draft: true` is excluded from production builds, including home/blog/tag/topic pages, RSS, sitemap, search index/page, `llms*.txt`/bundles, `_redirects`. Preview locally with `redpen serve --drafts` (`--drafts` is not for production).

## Search setup (v3)

- **Index:** `search_index: true` (default) writes `/search-index.json` — deterministic array ordered posts newest first, then pages (home page `/` first when `content/pages/index.md` exists), then docs nav order. Entries: `{title, url, permalink, kind, section, lang, description, excerpt, tags, date, reading_time, headings, heading_ids, text}`. `kind` is `"post"`/`"page"`/`"doc"`; `headings` = TOC titles; `text` = Markdown body without shortcode tags. Respects `search: false`, hidden docs, drafts; listed in `llms.txt` `## Feeds & tools`; `application/json` in `_headers`.
- **CLI:** `redpen search <query> [DIR] [--json] [--kind post|page|doc] [--tag TAG] [--limit N]` searches content without building. A word that no page has is taken for the nearest one (`corrected` in the JSON). Ranking: title > headings > tags > description > body; same order as the `/search/` page; `--json` returns `{query, count, results:[{title, url, anchor, kind, score, snippet}]}`; exit 0 with empty results.
- **Optional UI:** set `search_ui: true` (default false in the library, true in `redpen new` scaffolds and examples) and provide `templates/search.html`. `/search/` is server-rendered with a static catalog of all indexed entries (works with JS disabled) plus one small inline vanilla-JS enhancement reading `/search-index.json`, filtering as you type or `?q=`, rendering with `textContent`. `redpen audit` allows it only when `search_ui: true`. Header/footer link "Search" when enabled.
- **Search on every page:** `page_script: true` (default false) makes the header Search open a panel with results as you type (`/`, Ctrl/Cmd+K, arrow keys) and adds copy buttons to code blocks. Themes include `partials/page-script.html` in `<head>`, `partials/search-panel.html` before `</body>`, and a `<button class="search-open" popovertarget="search-panel">` before the search link. Without JavaScript the panel still opens and Enter goes to `/search/`.
- **Leave a page out of search:** set `search: false` in its frontmatter (or `hidden: true` / `sidebar: false` for docs). The home page is indexed when `content/pages/index.md` exists; a synthetic home (no `index.md`) is not indexed.

## Pagination, related posts, and series (v2)

- Config `posts_per_page` (default 10; `0` disables splitting), `paginate_tags` (default true), `related_count` (default 3).
- Blog: page 1 `/blog/`, page N `/blog/page/N/`; tags: `/tags/<slug>/`, `/tags/<slug>/page/N/`. Paginated pages are emitted, appear in the sitemap, and receive the page's `posts` subset plus `paginator`.
- `paginator`: `{page, total_pages, total_items, per_page, first_url, last_url, prev_url, next_url, window: [{page, url, current} or {gap: true}], pages: [{page, url, current}]}`; `prev_url`/`next_url` are `""` when absent. `window` is the short list to show: every page up to 9, else the first, the last, two either side of the current page, and one `gap` entry per skipped run. `pages` links every page; it is left out when the templates use `paginator.window` and never `paginator.pages`. Include `partials/pagination.html` on `blog.html` and `tag.html`.
- Post context: `related` (summaries scored by shared tags, score > 0, sorted score desc/date desc/slug asc, capped by `related_count`), `series` (same non-empty `series`, sorted `series_order` asc/date asc/slug asc), `series_name`, `has_series`. Use `series` + `series_order` frontmatter. Pages with `list_posts: true` get all `posts` plus `posts_by_year`.

## Template cheat sheet

Templates live in `templates/` (loaded recursively; names are relative paths like `base.html`, `partials/header.html`). Syntax:

- `{{ expr }}` — HTML-escaped output. `{{ expr | safe }}` / `| raw` — unescaped. `Value.Raw` (e.g. `page.content`, `page.toc_html`, `| json` output) prints raw.
- `{# comment #}`; `{% raw %}…{% endraw %}`; whitespace trim `{{-`, `-}}`, `{%-`, `-%}`.
- `{% if expr %}…{% elif expr %}…{% else %}…{% endif %}`
- `{% for post in posts %}…{% else %}…{% endfor %}` — `loop.index` (1-based), `loop.index0`, `loop.first`, `loop.last`, `loop.length`. Maps: `{% for key, value in map_expr %}` (insertion order) or `{% for x in map_expr %}` (values). No `break`/`continue`.
- `{% set x = expr %}` — adds `x` to the context for the rest of the render.
- `{% include "partials/post-card.html" %}` — renders in the current context (loop variables visible). With arguments: `{% include "partials/card.html" with title=page.title, count=3 %}` overlays argument expressions (evaluated in caller context) on a shallow copy; trailing `only` starts from an empty context: `{% include "partials/meta.html" with page=page only %}`.
- `{% extends "base.html" %}` + `{% block content %}…{% endblock %}` — child blocks override parent defaults; content outside blocks in a child is ignored; blocks can be nested.

Expressions: dotted paths (`page.title`, `site.title`, `post.date_human`, `tag.name`, `loop.index`), string/number/bool/`null` literals, `== != < <= > >=`, `and or not`, parentheses, filters. **v2 operators:** arithmetic `+ - * / %` on numbers (with unary minus; `%`/`*`/`/` before `+`/`-`), `~` concatenates as text, `x in y` (list membership or substring in string), `expr[index]` (list `u64` index or map string key; missing → `Null`). Unknown names resolve to `Null` and print empty (no strict mode — typos silently render empty; unknown filters are errors); truthiness is empty string/list/map/0/null = false. Template inheritance/include nesting is capped at depth 64.

Filters: `safe`, `raw`, `escape`, `default(x)`, `length`, `upper`, `lower`, `trim`, `join(sep)`, `reverse`, `first`, `last`, `replace(a, b)`, `split(sep)`, `urlencode`, `json`, `truncate(n)`, plus v2:

| Filter | Example | Behavior |
| --- | --- | --- |
| `date(fmt?)` | `{{ page.date_iso \| date("%B %e, %Y") }}` | Parse stored dates / ISO / RFC3339 / RFC822 / human text; format with `std.time.format_civil` directives (`%Y %B %d %e %H %M %a %b` …); no arg → `%B %e, %Y`; invalid/empty returns input |
| `slugify` | `{{ title \| slugify }}` | ASCII lowercase slug |
| `sort(key?)`, `sort_by(key?)` | `{{ posts \| sort("title") }}` | Stable ascending sort; no key compares text; with key path compares that field as text/number |
| `limit(n)` | `{{ posts \| limit(5) }}` | First `n` list items or first `n` string chars |
| `slice(start, len?)` | `{{ posts \| slice(1, 3) }}` | List/string slice |
| `where(key, value?)` | `{{ pages \| where("draft") }}` | List of maps filtered by field `key` equals `value` (truthy when omitted) |
| `unique` | `{{ tags \| unique }}` | De-duplicate list preserving order |
| `items` | `{{ map \| items }}` | Map → list of `{key, value}` maps; list unchanged |

Filters bind tightly (`posts | length == 1` works; parenthesize when mixing operators/filters/comparisons). In string literals only `\n \r \t \\ \" \'` are escapes (`"\\u003c"` yields `\u003c`). There are no list/dict literals in templates.

### Context

- `site`: every `site.yaml` key plus `title`, `description`, `base_url`, `url`, `author`, `language`, `blog_path`, `blog_title`, `docs_path`, `feed_url` (absolute, or empty), `has_docs`, `docs_url`, `docs_title`, `search_index`, `search_ui`, `toc`, `allow_raw_html`, `topics` (list when configured).
- `page`: frontmatter extras plus `title`, `description`, `slug`, `url` (root-relative, trailing slash), `permalink` (absolute; **absent on synthetic pages**), `content` (trusted HTML, Raw), `excerpt`, `date_iso`, `date_rfc3339`, `date_rfc822`, `date_human`, `updated` (ISO or empty), `reading_time`, `word_count`, `draft`, `kind` (`"post"`/`"page"`/`"doc"`), `is_post`, `tags`, `tag_links` (`{name, slug, url}`), `categories`, `markdown_url` (`/blog/<slug>/index.md` or empty), `source`, `toc`, `toc_html` (Raw), `has_toc`; docs pages add `is_doc`, `doc_section`, `doc_section_title`, `order`, `breadcrumbs` (`[{title, url}]`). Arbitrary extras (`readTime`, `tagColor`, …) stay on `page.<key>`.
- `posts`: post summaries on `index.html`, `blog.html`, `tag.html`, and `list_posts: true` pages (paginated subset on blog/tag; all published posts on `list_posts` pages): `title`, `description`, `slug`, `url`, `permalink`, `excerpt`, `date_*`, `reading_time`, `word_count`, `draft`, `tags`, `tag_links`, `categories`, `kind`.
- `posts_by_year`: `{year, posts: [summaries]}` list on home, `list_posts: true` pages, and archive pages; years desc, posts newest-first.
- `topics`: `{name, slug, url, count, tags}` list on home, `list_posts: true` pages, and `/topics/` (`topics.html`); `topic` on `/topics/<slug>/` (`topic.html`) `{name, slug, url, count}` plus `tags` and filtered `posts`.
- `paginator`: on paginated blog/tag pages — see above.
- `related`, `series`, `series_name`, `has_series`: on `post.html`.
- `docs_nav` / `docs_sections`: sections `{title, slug, url, collapsed, pages: [{title, label, url, description, order, current}]}`; `prev_doc` / `next_doc` on docs pages; `docs` count on the docs index. Section `url` is the section `index.md` URL when present, else its first visible doc URL.
- `tags` (`tags.html`): list of `{name, slug, url, count}`; `tag` (`tag.html`): current `{name, slug, url, count}`.
- `newer` / `older` (`post.html`): adjacent post summaries or `Null`.
- Synthetic pages (`blog.html`, `tags.html`, `tag.html`, `topics.html`, `topic.html`, `404.html`, home without `index.md`) have `title`, `description`, `url`, `content` (Raw empty), `is_post` (false) — no `permalink`/`markdown_url`/`date_*`. Use `| default(...)` for descriptions. The synthetic blog page title comes from `blog_title`; topic pages use the topic name/description.
- `search.html` gets a server-rendered static catalog of indexed entries; check `src/build.blood` for exact keys before customizing.

### JSON-LD (and why the chain is long)

`<script type="application/ld+json">` is raw text: HTML entities are **not** decoded inside it. Emit values with:

```html
{{ page.title | json | replace("<", "\\u003c") | safe }}
```

`| json` produces a quoted, JSON-escaped Raw string; `replace` turns `<` into `\u003c` so `</script>` can never break out; `| safe` prints it unescaped. Never write `{{ value }}` (HTML-escaped) or `{{ value | json }}` without the `<` replacement inside JSON-LD. `base.html` emits `BlogPosting` for `page.is_post`, `TechArticle` + `BreadcrumbList` for docs, and `WebSite` on the home page.

## Theming

`redpen new` writes the default theme. Change a look in this order, and stop at the first step that is enough:

1. **`theme:` in `site.yaml`:** `scheme` (auto|light|dark), `accent`, `accent_dark`, `gray` (neutral|warm|cool), `font`/`heading_font` (sans|serif|rounded|mono|CSS list), `corners` (none|small|medium|large), `width` (narrow|normal|wide), `header` (sticky|static), `nav_align` (left|center|right), `menu` (icon|label), `hero` (left|center), `posts` (cards|list), `switch: true` (light/dark button, needs `page_script`), `tokens` (name: value), `css` (list of files). At the top level: `nav` (`title`, `url`), `links` (`title`, `url`, `icon`), `footer` (`text`, `links`), `logo`, `icon`. `redpen check` warns about unknown settings.
2. **Frontmatter:** `hero` (`label`, `title`, `align`, `actions`, `image`, `image_alt`) and `features` (`title`, `text`, `icon`, `url`) on the home page, `layout: wide` on pages, `section_icon`/`section_hint`/`section_group` on a docs section's `index.md` for the menu on phones.
3. **CSS of the site's own:** a file in `static/`, named in `theme.css`. It loads after the theme.
4. **Empty partials for the site:** `partials/custom-head.html`, `custom-top.html`, `custom-bottom.html`.
5. **Editing templates.** `redpen update-theme` then keeps the edited file and shows what is new in it.

- `theme/templates/`: `base.html`, `index.html`, `blog.html`, `post.html`, `page.html`, `doc.html`, `docs.html`, `archive.html`, `topics.html`, `topic.html`, `search.html`, `tag.html`, `tags.html`, `404.html`, partials `header.html`, `footer.html`, `post-card.html`, `toc.html`, `pagination.html`, `docs-sidebar.html`, `menu.html`, `menu-section.html`, `nav-links.html`, `icon-links.html`, `icon.html` (icons by name), `scheme-switch.html`, `look.html` (styles from `theme:`), `font.html`, `custom-*.html`, `styles.html`. `archive.html` groups `page.posts_by_year`/`posts_by_year` by year with `<time>` and post links; `topics.html`/`topic.html` render only when present and topics are configured.
- `base.html` owns the document head (title, description, canonical, favicon, RSS + Markdown alternates, Open Graph, Twitter card, article meta, JSON-LD), the skip link, header/footer includes, and `<main id="main">`. Each page template provides exactly one `<h1>` inside `{% block content %}`.
- `theme/static/style.css` is the readable canonical stylesheet (system fonts, light/dark via `light-dark()`, focus-visible, post cards, tags, prose, docs sidebar/TOC layout, callouts, figures, details, kbd, code frames `.code-frame`/`.code-title`, link cards `.link-card`, card grids `.cards`/`.card`, `.steps` counters, pagination, related/series, archive/topics, search page). `partials/styles.html` is its generated minified form embedded inline; do not hand-edit it.
- `scripts/sync-theme.sh` regenerates `theme/templates/partials/styles.html` from `style.css`, then copies `theme/templates` + `theme/static` (including `favicon.svg`) into `examples/blog` and `examples/docs`, and writes `src/theme_embed.blood` for `redpen new`. `scripts/sync-theme.sh --check` verifies the generated files and both example copies, exiting 1 on drift. Always run it (or `--check`) after theme edits. Design rules and tokens for repo work: `docs/design.md`.
- `theme/static/favicon.svg` is linked as `/favicon.svg`; every site needs `static/favicon.svg` (and `static/style.css` is included in examples for users who prefer an external stylesheet).
- In a new site, `partials/styles.html` links `/style.css`; in this repository it holds the minified styles.
- Accessibility/SEO checklist for template changes: `<html lang>`, charset, viewport, single `<h1>`, landmarks (`header`/`nav`/`main`/`footer`), skip link, `:focus-visible`, contrast in both schemes, `aria-label` on navs/tag lists, `aria-current="page"` in docs sidebar, `rel="prev"`/`rel="next"` on docs pager, `aria-hidden` on decorative separators, canonical + meta description on every page, `noindex` on 404, no executable JS except the single `/search/` exception when `search_ui: true`, no third-party requests.

## SEO and agentic outputs

The builder emits these automatically (toggle in `site.yaml`):

- `feed.xml` — RSS 2.0 with `content:encoded`, categories, absolute URLs, RFC 822 dates; drafts excluded.
- `sitemap.xml`, `robots.txt` (allows `*`; AI crawlers per `allow_ai_training` and `allow_ai_search`). Sitemap `lastmod` is `updated`, else `date`. It includes docs routes, topic routes, and paginated pages; excludes hidden docs, drafts, `/search/`, and `robots: "noindex"` pages. Set `updated:` when content really changes; never invent a date.
- `llms.txt` — index with `## Posts`, `## Docs` (per-section bundles + pages), `## Pages` (including the home page when `content/pages/index.md` exists), `## Feeds & tools` (RSS, sitemap, `llms-full.txt`, `llms-small.txt`, `search-index.json`).
- `llms-full.txt` — full Markdown bodies of posts/pages (including home)/docs; `llms-small.txt` — abridged digest (H1, blockquote summary, heading + canonical URL + description/excerpt; no full body); `_llms-txt/docs*.txt` — per-section docs bundles (nested `guides/advanced` → `docs-guides-advanced.txt`; root → `docs.txt`). Drafts and hidden docs excluded.
- `search-index.json` — structured search entries (when `search_index: true`; home page first among pages when it has source `index.md`); `/search/` when `search_ui: true`.
- Markdown mirror next to every page (`…/index.md`) plus `<link rel="alternate" type="text/markdown">`; the theme links "Read as Markdown" directly to the mirror. A mirror starts with the page title (`# …`) and description (`> …`). Mirrors/llms keep the Markdown without shortcode tags, with relative links as addresses from the top of the site (`/docs/start/install/`; add `index.md` for the Markdown of that page). The home page is included in `llms*.txt` when `content/pages/index.md` exists.
- `_headers` for Cloudflare Pages/Netlify: security headers, `text/markdown; charset=utf-8` and a canonical `Link` for mirrors, `text/plain` for `.txt`, one-year caching for `/_assets/`, `application/json` for `search-index.json`; `_redirects` for frontmatter `aliases` (including docs aliases); `.redpen-manifest.json` records written outputs and drives stale-file pruning on rebuilds (unknown files like `CNAME` preserved).
- JSON-LD (`BlogPosting` / docs `TechArticle` + `BreadcrumbList` / `WebSite`), Open Graph, Twitter cards, `article:published_time` / `article:modified_time` / `article:tag`.

When adding content, write a real `description` (used in meta, cards, feeds, `llms.txt`, `llms-small.txt`, search), quote dates, use `.md` links for internal docs links, and prefer absolute `image` URLs.

## Image optimization workflow

1. Put original PNG/JPEG files in `static/images/` (or any folder under `static/`).
2. Run `redpen optimize-images [SITE_DIR]` (`--dry-run` first; `--max-width 1600`, `--quality 82` by default). It changes files in place, so make sure the originals are committed or the user agrees.
3. Reference images normally: `![Alt](/images/hero.png)` or the `figure` shortcode, which is lazy by default. Builds add `width` and `height` from the file (not for AVIF, an SVG without a size in pixels, or an image with a class or style of its own). Do not write `<picture>` by hand.

- **Phone photos** are turned upright, scaled to the width limit, and saved as JPEG. Location and camera details are removed; the colour profile is kept.
- **PNG files** wider than the limit are scaled. Each PNG also gets a lossless `.webp` copy next to it when that is smaller.
- A file is only rewritten when that helps, so a second run changes nothing. SVG, GIF, WebP, and AVIF files are left alone.

`redpen build` and `redpen serve` find `.avif` and `.webp` files next to an image (`hero.png`, `hero.webp`) and wrap plain `<img>` tags in a `<picture>` that offers them when they are smaller. You keep writing `![Alt](/images/hero.png)`. redpen writes JPEG, PNG, and lossless WebP itself; it does not write AVIF or lossy WebP, but it uses such files if you add them.

## Custom components

`templates/components/NAME.html` is the shortcode `NAME`. Attributes are variables, the Markdown between the tags is `content`; nothing else is passed in. An optional comment at the top describes the editor form:

```html
{#
label: Pricing card
fields:
  plan: text
  featured: {type: toggle, label: Highlight it}
  period: [month, year]
#}
<section class="card"><h3>{{ plan }}</h3>{{ content }}</section>
```

Field types: `text`, `lines`, `toggle`, `image`, `link`, `number`, `color`, or a list of choices. Put styles in the stylesheet; no scripts.

## Configuration (`site.yaml`)

| Key | Default | Notes |
| --- | --- | --- |
| `title`, `description`, `author`, `language` | `"My Site"`, `""`, `""`, `"en"` | Site metadata and `<html lang>` |
| `base_url` (or `url`) | `""` | Absolute address of the site, e.g. `https://example.com`, or `https://example.com/team/` for a site under a path (GitHub project pages). Write addresses from the top of the site (`/about/`); the build adds the path to those that lead to a page or file, also in old and custom templates. Scripts are left alone |
| `posts_dir` / `pages_dir` | `content/posts` / `content/pages` | Markdown collections |
| `docs_dir` | `content/docs` | Docs collection root; docs mode activates when it has Markdown |
| `templates_dir` / `static_dir` / `output_dir` | `templates` / `static` / `public` | Paths relative to site root |
| `blog_path` | `blog` | URL prefix for posts and the blog index; empty disables the blog index |
| `blog_title` | `Blog` | Synthetic blog index title |
| `docs_path` | `docs` | URL prefix for docs pages |
| `docs_title` | `Docs` | Docs index title / site docs label |
| `docs_sidebar` | `auto` | `full` lists every page in every sidebar; `section` lists only the current section's pages and links the others; `auto` is `full` up to 60 visible docs, then `section` if the templates use `section.collapsed` |
| `docs_description` | `Documentation` | Fallback docs index description |
| `feed_path` | `feed.xml` | Empty disables the feed |
| `excerpt_length` | `240` | Auto-excerpt length in bytes |
| `drafts` | `false` | Include drafts in builds |
| `posts_per_page` | `10` | Blog/tag page size (`0` disables splitting) |
| `paginate_tags` | `true` | Paginate tag pages too |
| `related_count` | `3` | Related posts shown on a post page |
| `toc` | `true` | Build TOC from `h2`–`h6` headings |
| `search_index` | `true` | Write `/search-index.json` |
| `search_ui` | `false` (true in scaffold/examples) | Emit `/search/` page with one small inline enhancement |
| `page_script` | `false` | One deferred script: search panel on every page and copy buttons |
| `allowed_scripts` | `[]` | Script files that `redpen audit` accepts besides redpen's own: `/js/tabs.js` or full `https://` addresses. Never inline code |
| `fingerprint` | `false` | Pages load CSS, icons, and images from `/_assets/` under content-hashed names, cached for a year via `_headers` |
| `sitemap`, `robots`, `llms`, `markdown_mirrors`, `headers_file` | `true` | Toggle generated outputs |
| `allow_ai_crawlers` | `true` | `false` disallows AI crawlers in `robots.txt`; `allow_ai_training` and `allow_ai_search` override it for one kind |
| `image`, `image_alt` | `""` | Social card for pages without their own |
| `allow_raw_html` | `false` | Raw HTML in all Markdown for this build (security: trusted content only; prefer per-page `raw_html: true`/shortcodes) |
| `topics` | `[]` | Topic groups `{slug, name, tags: [str]}`; adds `topics` context and `/topics/` + `/topics/<slug>/` routes when templates exist |

Unknown keys are preserved and exposed to templates as `site.<key>`.

## Testing and verification

```sh
nix develop -c scripts/check.sh       # fast gate: sync checks + check/test/lint + example build/audit
nix develop -c blood check
nix develop -c blood test
nix develop -c bloodtest              # fast reachability-based selection
nix develop -c blood lint
nix develop -c blood test --release
nix develop -c nix flake check -L
nix develop -c scripts/sync-theme.sh --check
nix develop -c scripts/sync-skill.sh --check
nix develop -c redpen build examples/blog
nix develop -c redpen build examples/docs
nix develop -c redpen audit examples/blog
nix develop -c redpen audit examples/docs
```

### Diff / migration checklist (Astro/Starlight and similar)

- **Raw HTML:** escaped by default. Convert `<kbd>` to `{{< kbd >}}`, `<Aside>`/`<aside>` to `{{< callout >}}`, `<details>` markup to `{{< details >}}`, `<LinkCard>`/card grids to `link-card`/`cards`/`card`; hero/terminal markup belongs in templates. Only for trusted content, opt in with frontmatter `raw_html: true` or site `allow_raw_html: true` — never for user-submitted Markdown.
- **Tabs:** convert `Tabs`/`TabItem` to `details` disclosures or visible headings/bold labels (all content visible).
- **Steps:** wrap the ordered list in `{{< steps >}}…{{< /steps >}}` or leave a plain ordered list; CSS styles numbered steps inside `.steps`.
- **Cards:** `{{< cards >}}` wrapping `{{< link-card … >}}` and/or `{{< card … >}}…{{< /card >}}`; a Markdown link remains fine for simple lists.
- **Fence titles:** Starlight/Expressive Code ` ```toml title="file.toml" ` works directly (`.code-frame`/`.code-title`); bold code labels above fences are no longer needed.
- **Frontmatter:** singular `tag` merges into `tags`; extras like `readTime`/`tagColor` are available as `page.*`; set `list_posts: true` + `template: archive.html` for an archive; configure `topics` in `site.yaml` for topic hubs.
- **Docs sections without `index.md`** now render in nav with a derived title and link their first visible doc (no broken `/docs/<section>/` breadcrumbs); add a hidden section `index.md` for a custom `section_title` or route. `section_order` may also be set on a doc.
- **Homepage** is included in search/llms (no need to duplicate overview content). **Drafts** never leak into production outputs.
- **Heading slugs** can differ from Starlight/GitHub; run `redpen audit` to find stale `#fragment` links and fix them.
- **Stale outputs** are pruned via `.redpen-manifest.json`; removing templates/content takes effect on rebuild, and unknown files (e.g. `CNAME`) are preserved. Docs-only sites: remove `templates/tags.html` and rebuild to drop `/tags/`.

### Serve / audit e2e loop

1. Build both examples; run `redpen audit` on each — it must report `ok` with zero problems (one `<h1>`, meta description, canonical except 404, JSON-LD parses, zero executable scripts except `/search/` when `search_ui: true`, internal links/assets/fragments resolve, no duplicate ids). It does not read mirrors, `llms*.txt`, or `search-index.json`; step 2 looks at those.
2. Start `redpen serve examples/docs -p 8080` in the background; fetch pages over HTTP to verify `/path/` clean URLs, `.md` mirrors served as `text/markdown; charset=utf-8`, `/search-index.json`, `/llms*.txt`, `404` behavior, and `/search/` (works with JS disabled; enhancement filters with JS).
3. For browser-level checks (agent-browser), verify docs sidebar links, `aria-current`, TOC anchor targets, prev/next pager, breadcrumbs, pagination, shortcode rendering, search page, light/dark, focus styles, no console errors; refresh screenshots under `docs/screenshots/`.
4. Stop the server when done.

Tests must stay deterministic: no network, no wall-clock timestamps in output, fixed dates. Built-site gates and audit fixtures prove failures are caught. After editing this skill, run `scripts/sync-skill.sh` (and `--check`) so `src/skill_embed.blood` stays in sync.

## File management safety

- Generator logic belongs in `src/` and is owned by generator work; theme/site tasks should not edit `src/*.blood`, `flake.nix`, `package.blood`, `package.lock`, or `docs/*.md` unless the task explicitly says so.
- Treat `.claude/skills/blood` and `.agents/skills/blood` as managed symlinks (dev shell owns them). `.claude/skills/redpen` symlinks to `../../.agents/skills/redpen`.
- When scaffolding a new site, copy templates/static rather than symlinking into this repo.
- Confirm before `redpen remove` or any bulk delete; never delete `static/` originals or user posts to "fix" a build.
- Keep `examples/blog/` and `examples/docs/` working showcases: build and audit both before finishing and fix broken links rather than removing content.
