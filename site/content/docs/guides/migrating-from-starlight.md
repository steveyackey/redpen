---
title: "Migrating from Starlight"
description: "Map an Astro Starlight documentation site to redpen: content folders, frontmatter, components, search, links, and a migration checklist."
order: 13
sidebar_label: "From Starlight"
updated: "2026-12-27"
---

Starlight is an Astro integration; redpen is a standalone generator with its own template language. There is no Astro compatibility layer, but the content model maps closely: Markdown files become docs pages, folders become sections, and Starlight components become shortcodes or template markup. Pages are plain HTML and CSS, and JavaScript is opt-in.

## Concept mapping

| Starlight / Astro | redpen | Notes |
| --- | --- | --- |
| `src/content/docs/**/*.md(x)` | `content/docs/**/*.md` | `docs_dir` defaults to `content/docs`; URLs follow the folder tree under `/docs/` |
| `src/content/config.ts` collections | `site.yaml` + frontmatter | No schema file; frontmatter fields are documented in the [frontmatter reference](../reference/frontmatter.md) |
| Sidebar config in `astro.config.mjs` | Section folders + `section_title`, `section_order`, `order`, `sidebar_label` | Order without moving files; see [Docs sites](docs-sites.md) |
| `slug` / `sidebar.order` / `sidebar.label` / `sidebar.hidden` | `slug`, `order`, `sidebar_label`, `hidden: true` or `sidebar: false` | Hidden pages still build and are excluded from nav/search/llms/sitemap |
| Docs index (`src/content/docs/index.mdx`) | `content/docs/index.md` | Uses `docs.html` if present, else `doc.html` |
| Sections without an index page | Virtual sections | Supported; the section links its first visible doc |
| `editLink.baseUrl` | [`edit_url`](docs-sites.md#edit-links) in `site.yaml` | End it with the folder that `content/` is in. `editUrl` in frontmatter is `edit_url` |
| Astro components (`.astro`) | Templates in `templates/` + includes | HTML template syntax: `{{ }}`, `{% if %}`, `{% for %}`, `{% include %}`, `{% extends %}` |
| `<Aside>` | `callout` shortcode | Types map to note/tip/info/warning/danger; `caution`/`important` also accepted |
| `<Steps>` | `steps` shortcode around an ordered list | Or keep a plain ordered list |
| `<LinkCard>` / `<CardGrid>` | `link-card` / `cards` + `card` | `icon` and `description` attributes supported |
| `<Tabs>` / `<TabItem>` | `tabs` / `tab` shortcodes | `label` becomes `title`. No JavaScript. Tabs with the same `syncKey` do not switch together |
| `<Badge>` | Text, `icon` attribute on cards, or CSS | No dedicated badge shortcode |
| `<kbd>` HTML | `kbd` shortcode | Raw HTML is escaped by default |
| `<details>` HTML | `details` shortcode | Native disclosure, no script |
| Expressive Code fence titles | ```` ```toml title="file.toml" ```` | Works directly and renders a `.code-frame`/`.code-title` figure |
| Pagefind search | `search-index.json`, optional `/search/`, `redpen search` | Lists every page and finds them as you type. `page_script: true` adds a search box to every page |
| Astro integrations / React / Vue islands | None | redpen output has no client framework and no component islands |

## Frontmatter mapping

```yaml
---
title: "Install"
description: "Install the CLI on Linux or macOS."
order: 10
sidebar_label: "Install"
---
```

| Starlight frontmatter | redpen equivalent |
| --- | --- |
| `title` | `title` |
| `description` | `description` (real one-sentence value recommended) |
| `sidebar.order` | `order` (section order lives in the section `index.md` as `section_order`) |
| `sidebar.label` | `sidebar_label` |
| `sidebar.hidden` | `hidden: true` or `sidebar: false` |
| `slug` | `slug` or `url`/`permalink` |
| `draft` | `draft: true` (excluded from every production output) |
| `tags` / singular `tag` | `tags` list; `tag` is appended if new |
| `tableOfContents: false` | `toc: false` |
| Custom fields such as `readTime` | Preserved as extras on `page.readTime` |

Quote dates (`date: "2026-12-27"`). Plural `tags` keep order; a singular `tag` is appended when non-empty and not already present.

## Components and content conversion

- **Raw HTML:** redpen escapes raw HTML in Markdown by default. Convert HTML snippets to shortcodes (`kbd`, `details`, `callout`, `figure`) or put layout markup in templates. If a trusted document needs raw HTML, set `raw_html: true` on that page only. Never enable it for untrusted Markdown.
- **Fence titles:** `title="..."` on a fenced code block works like Starlight/Expressive Code and produces a styled code frame. [Writing](writing.md#markdown-and-headings) lists the languages that get colors; others are shown as plain text.
- **Math:** instead of `remark-math` and `rehype-katex`, set [`formulas: true`](writing.md#formulas). The TeX between dollar signs stays as it is, and no KaTeX stylesheet is needed.
- **Mermaid:** instead of a plugin, set [`diagrams: true`](writing.md#diagrams). Code in the language `mermaid` stays as it is. redpen draws five kinds of diagram, and says so when a page has another one.
- **Tabs:** `tabs` and `tab` are radio buttons and CSS, so they work without a script. There is no `syncKey`: each group remembers nothing. See [Tabs](shortcodes.md#tabs).
- **Cards:** wrap `link-card` entries or `card` blocks in `cards`. A self-closing `card` with `description` works for simple link cards; block form adds a Markdown body.
- **Images:** move originals into `static/` (for example `static/images/`). Use the `figure` shortcode with explicit `width`/`height` and lazy loading, or plain Markdown images. Run `redpen optimize-images` to shrink them; `.avif`/`.webp` files next to an image are offered to browsers automatically.

## Links and heading slugs

Write internal links as relative `.md` paths such as `[Install](../start/install.md)` or `[CLI](../reference/cli.md)`. redpen rewrites them to page URLs in the HTML, the Markdown mirrors, and the llms files.

Heading anchor ids come from `pkg/md` and can differ from GitHub/Starlight slugs, especially with punctuation or repeated hyphens. After migrating, run `redpen audit`. It checks every `#fragment` against the target page's ids and reports stale anchors. Fix the link, or give the heading the id it had: `## Set it up {#setup}`. Do not guess slugs by hand.

## Search

Starlight commonly uses Pagefind for client-side static search. redpen instead:

- Writes `/search-index.json` with Markdown text, headings, tags, and metadata (default `search_index: true`).
- Optionally renders `/search/` when `search_ui: true` and `search.html` exists. The catalog is server-rendered and works without JavaScript; a small inline script shows results as you type and supports `?q=`.
- Optionally opens search from any page with `page_script: true`, also with {{< kbd >}}/{{< /kbd >}} and {{< kbd >}}Ctrl K{{< /kbd >}}.
- Provides `redpen search <query>` for terminal and agent use, with the same [ranking](search.md#ranking). It matches words and parts of words, and does not correct misspelled ones.

If your Starlight site relied on Pagefind's result UI or fuzzy ranking, expect search to behave differently. The index is plain JSON, so you can also load it into your own tooling.

## SEO and agent outputs

redpen generates from the same content:

- RSS, sitemap, `robots.txt` with separate choices for AI training and AI search crawlers.
- Canonical URLs, meta descriptions, Open Graph, Twitter cards, article metadata, and JSON-LD (`BlogPosting`, `TechArticle` + `BreadcrumbList`, `WebSite` on the home page, in the default theme).
- `llms.txt`, `llms-full.txt`, `llms-small.txt`, per-section `_llms-txt/docs*.txt` bundles, Markdown mirrors next to every page, and `search-index.json`.
- `_headers` and `_redirects` for Cloudflare Pages and Netlify, including 301s from frontmatter `aliases`.

## Migration checklist

1. **Inventory content and assets.** List Starlight pages, custom components, raw HTML, heading anchors, and images. Note any pages that must stay at their old URLs.
2. **Create the redpen site.** Start with `redpen new my-site` or copy the default theme from `theme/`. Set `title`, `description`, `base_url`, `docs_dir`, `docs_path`, `docs_title`, `docs_description`, `toc`, and `search_ui` in `site.yaml`.
3. **Move Markdown into `content/docs/`.** Keep the folder structure so URLs and section names match. Add or adapt `index.md` in each section; use `section_title` and `section_order` to replace sidebar config.
4. **Convert frontmatter.** Map sidebar fields to `order`, `sidebar_label`, `hidden`, and section fields. Quote dates. Keep custom fields as extras.
5. **Convert components and raw HTML.** Replace `<Aside>`, `<Steps>`, `<LinkCard>`, `<CardGrid>`, `<Tabs>`, `<Badge>`, and HTML `<kbd>`/`<details>` with shortcodes or plain Markdown. Use `raw_html: true` only on trusted pages that need it.
6. **Fix internal links and anchors.** Convert internal links to relative `.md` paths where practical, then run `redpen build` and `redpen audit`. Resolve every broken link and missing fragment.
7. **Adapt the theme.** Use the default `doc.html`, `docs.html`, `partials/docs-sidebar.html`, `partials/toc.html`, and `partials/pagination.html` as a starting point. Keep one `<h1>` per page and preserve the JSON-LD escaping pattern.
8. **Configure search and outputs.** Confirm `search_index: true`, decide on `search_ui` and `page_script`, and check `/search/` both with JavaScript disabled and enabled. Check `/llms.txt`, a section bundle, and a `.md` mirror.
9. **Preserve old URLs.** Add `aliases: ["/old/path/"]` to moved documents so `_redirects` emits 301s on Cloudflare Pages/Netlify, or configure redirects on your host. Compare the new `sitemap.xml` with the old one.
10. **Preview and gate.** Run `redpen serve` and `redpen audit`; then deploy the built output and verify the live 404 page and headers.

{{< callout type="warning" title="Check raw HTML before opting in site-wide" >}}
`allow_raw_html: true` disables safe HTML filtering for every Markdown document in the build. Migrate components to shortcodes or templates first, and reserve `raw_html: true` for individual trusted pages if you need it at all.
{{< /callout >}}

## Next

- [Writing content](writing.md)
- [Shortcodes](shortcodes.md)
- [Docs sites](docs-sites.md)
- [CLI reference](../reference/cli.md)
