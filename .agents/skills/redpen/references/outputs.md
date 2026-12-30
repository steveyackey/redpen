# Search, SEO, and files for agents

## Search

- **Index:** `search_index: true` (default) writes `/search-index.json` — deterministic array ordered posts newest first, then pages (home page `/` first when `content/pages/index.md` exists), then docs nav order. Entries: `{title, url, permalink, kind, section, lang, description, excerpt, tags, date, reading_time, headings, heading_ids, text}`. `kind` is `"post"`/`"page"`/`"doc"`; `headings` = TOC titles; `text` = Markdown body without shortcode tags. Respects `search: false`, hidden docs, drafts; listed in `llms.txt` `## Feeds & tools`; `application/json` in `_headers`.
- **CLI:** `redpen search <query> [DIR] [--json] [--kind post|page|doc] [--tag TAG] [--limit N]` searches content without building. A word that no page has is taken for the nearest one (`corrected` in the JSON). Ranking: title > headings > tags > description > body; same order as the `/search/` page; `--json` returns `{query, count, results:[{title, url, anchor, kind, score, snippet}]}`; exit 0 with empty results.
- **Optional UI:** set `search_ui: true` (default false in the library, true in `redpen new` scaffolds and examples) and provide `templates/search.html`. `/search/` is server-rendered with a static catalog of all indexed entries (works with JS disabled) plus one small inline vanilla-JS enhancement reading `/search-index.json`, filtering as you type or `?q=`, rendering with `textContent`. `redpen audit` allows it only when `search_ui: true`. Header/footer link "Search" when enabled.
- **Search on every page:** `page_script: true` (default false) makes the header Search open a panel with results as you type (`/`, Ctrl/Cmd+K, arrow keys) and adds copy buttons to code blocks. Themes include `partials/page-script.html` in `<head>`, `partials/search-panel.html` before `</body>`, and a `<button class="search-open" popovertarget="search-panel">` before the search link. Without JavaScript the panel still opens and Enter goes to `/search/`.
- **Leave a page out of search:** set `search: false` in its frontmatter (or `hidden: true` / `sidebar: false` for docs). The home page is indexed when `content/pages/index.md` exists; a synthetic home (no `index.md`) is not indexed.

## SEO and agent files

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

## The manifest

- **Manifest prune:** `<output>/.redpen-manifest.json` is a deterministic JSON array of all generated paths; next build deletes prior manifest files not written again (stale posts/tags/templates/pages). Files only, unsafe paths rejected, missing ignored, manifest itself excluded, unknown files (e.g. `CNAME`) preserved.
