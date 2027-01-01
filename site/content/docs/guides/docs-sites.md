---
title: "Docs sites"
description: "Build a documentation site with redpen: folder sections, ordering, sidebar navigation, breadcrumbs, table of contents, and previous/next pager."
order: 5
updated: "2026-12-30"
---

Docs mode turns a folder tree into a documentation site with navigation. It turns on when `docs_dir` (default `content/docs`) exists and contains Markdown. Pages are served under `/<docs_path>/` (default `/docs/`). The same pages also go into the sitemap, llms bundles, Markdown mirrors, search index, and redirects.

## Source paths and URLs

| Source | URL | Template |
| --- | --- | --- |
| `content/docs/index.md` | `/docs/` | `docs.html` if present, else `doc.html` |
| `content/docs/guides/index.md` | `/docs/guides/` | `doc.html` |
| `content/docs/guides/install.md` | `/docs/guides/install/` | `doc.html` |
| `content/docs/guides/advanced/tuning.md` | `/docs/guides/advanced/tuning/` | `doc.html` |

- A doc's **section** is its parent directory relative to `docs_dir`. The root section is `""`, titled "Overview", ordered first.
- `guides` derives the title "Guides"; nested `guides/advanced` derives "Advanced" with section slug `guides/advanced`.
- A section's `index.md` is its landing page and appears first in the section.
- Without `content/docs/index.md`, `/docs/` is still generated from `docs_title` and `docs_description` using `docs.html` if present (or `doc.html`).
- Frontmatter `template`/`layout` can override `doc.html`; `url`/`permalink` can override any URL.

## Sections, ordering, and labels

Sections are derived from every doc folder that contains at least one visible doc, **including folders without an `index.md`** (virtual sections).

| Rule | Behavior |
| --- | --- |
| Section order | Root first, then `section_order`, then slug alphabetically |
| `section_order` source | Section `index.md`, else the first doc in the section that sets it, else `1000` |
| Section title | `section_title` on the section `index.md`, else Title Case of the last slug segment |
| Page order | Section `index.md` first, then `order` ascending (default `1000`), then title |
| `sidebar_label` | Label in the sidebar and cards; falls back to the page title |
| Route for a section | `/docs/<section>/` when the section has an `index.md`; none for virtual sections |

A virtual section has no `/docs/<section>/` route. Its section cards, breadcrumbs, and nav link to its first visible doc URL instead. A folder containing only hidden docs does not create an empty virtual section.

```yaml title="content/docs/guides/index.md"
---
title: "Guides"
description: "Task-focused guides for this site."
section_title: "Guides"
section_order: 2
order: 1
---
```

```yaml title="content/docs/guides/install.md"
---
title: "Install the CLI"
description: "Install the tool on Linux or macOS."
order: 2
sidebar_label: "Install"
---
```

{{< callout type="tip" title="Order sections without moving files" >}}
Use `section_order` and `section_title` on each section's `index.md`, and `order` and `sidebar_label` on pages. Add a hidden section `index.md` when you want a custom `section_title` or `section_order` without publishing a visible section landing page.
{{< /callout >}}

In the [visual editor](editor.md#arrange-docs) you can drag pages and sections into order, and rename, merge, or delete sections. It writes these same fields.

## Navigation fields

| Field | Default | Effect |
| --- | --- | --- |
| `order` | `1000` | Position of the page inside its section |
| `sidebar_label` | `title` | Short label in the sidebar and landing cards |
| `section_title` | Derived from folder | Section heading; read from the section `index.md` |
| `section_order` | `1000` | Section position; read from the section `index.md` or first doc that sets it |
| `section_icon`, `section_hint`, `section_group` | none | How the section looks in the [menu on small screens](#the-menu-on-small-screens); read from the section `index.md` |
| `hidden` | `false` | Builds the route and mirror, but removes it from navigation and discovery outputs |
| `sidebar: false` | `true` | Alias for hidden behavior on docs pages |
| `toc: false` | Config `toc` (default `true`) | Disables the table of contents for this page |
| `llms: false` | `true` | Omits the page from `llms*.txt` and section bundles |
| `search: false` | `true` | Omits the page from `search-index.json` and `/search/` |
| `raw_html: true` | `false` | Enables raw HTML in the Markdown of this trusted page |
| `draft: true` | `false` | Excluded from every output unless `--drafts` or config `drafts: true` |
| `aliases: ["/old/"]` | `[]` | 301 rules written to `_redirects` |

{{< callout type="warning" title="Hidden pages still build" >}}
A page with `hidden: true` or `sidebar: false` is still rendered at its URL, still has a Markdown mirror, and is still audited. It is excluded from the sidebar, previous/next pager, docs cards, llms outputs, search index, and sitemap. Draft pages are stricter: they are excluded from all outputs.
{{< /callout >}}

## Navigation context

Docs pages receive these values in addition to the normal `page` fields:

| Key | Type | Meaning |
| --- | --- | --- |
| `docs_nav` | list | Sections in sidebar order: `{title, slug, url, icon, hint, group, collapsed, pages}` |
| `site.docs_nav` | list | The same list on every other page, such as the home page and search, when a template uses it |
| `docs_nav[].pages[]` | map | `{title, label, url, description, order, current}` |
| `page.is_doc` | bool | `true` for docs pages |
| `page.doc_section` | string | Section slug; `""` for the root section |
| `page.doc_section_title` | string | Section title. On the root section, "Overview" or the `section_title` of `content/docs/index.md` |
| `page.order` | number | Frontmatter `order` (default `1000`) |
| `page.breadcrumbs` | list | `{title, url, permalink}` trail: Docs, then the section if there is one, then the page |
| `prev_doc`, `next_doc` | map or `Null` | Adjacent visible page in flattened sidebar order |
| `page.toc`, `page.toc_html`, `page.has_toc` | list / raw HTML / bool | Table of contents for the page |

- Past 60 visible docs, sections other than the current one are `collapsed`: they keep `title` and `url` but have no `pages`. Set `docs_sidebar: full` to list everything.
- Hidden pages are omitted from `docs_nav`; `current` is `true` on the item matching the page being rendered.
- `prev_doc` and `next_doc` follow flattened sidebar order and skip hidden pages; they are post-style summaries (`title`, `url`, `permalink`, `description`, `excerpt`, dates, reading time, tags, kind).
- The docs landing page (`/docs/`) gets `docs_nav`, `docs_sections` (the same list), and the visible docs count as `docs` (and `docs_count`). It has no `prev_doc`/`next_doc`.
- `site.has_docs`, `site.docs_url` (`/docs/`), `site.docs_title`, and `site.docs_description` let shared templates link to the docs section.

## The menu on small screens

On phones and tablets, the default theme moves the sidebar into a menu that opens from the top bar on every page. Each section is closed until the reader opens it, except the one they are in. Give sections an icon, a few words, and a label above the first section of a group:

```yaml title="content/docs/guides/index.md"
---
title: Guides
section_order: 2
section_icon: book
section_hint: How to do one thing at a time
section_group: Learn
---
```

`section_icon` is [a name or the path of a picture](theming.md#logo-and-links).

## Sidebar, breadcrumbs, TOC, and pager

The default theme implements these in `partials/docs-sidebar.html` and `doc.html`. A minimal sidebar looks like this:

```html
{% if docs_nav %}
<aside class="docs-sidebar" aria-label="Documentation">
  <nav class="docs-nav" aria-label="Docs">
    {% for section in docs_nav %}
    <div class="docs-nav-section">
      <p class="docs-nav-title">{{ section.title | default("Overview") }}</p>
      <ul class="docs-nav-list">
        {% for item in section.pages %}
        <li><a class="docs-nav-link" href="{{ item.url }}"{% if item.current %} aria-current="page"{% endif %}>{{ item.label | default(item.title) }}</a></li>
        {% endfor %}
      </ul>
    </div>
    {% endfor %}
  </nav>
</aside>
{% endif %}
```

A docs page template uses the page fields directly:

```html
{% if page.breadcrumbs %}
<nav class="breadcrumbs" aria-label="Breadcrumb">
  <ol>
    {% for b in page.breadcrumbs %}
    <li>{% if loop.last %}<span aria-current="page">{{ b.title }}</span>{% else %}<a href="{{ b.url }}">{{ b.title }}</a>{% endif %}</li>
    {% endfor %}
  </ol>
</nav>
{% endif %}
<article>
  <h1>{{ page.title }}</h1>
  <div class="prose">{{ page.content }}</div>
</article>
{% if page.has_toc %}{{ page.toc_html }}{% endif %}
{% if prev_doc %}<a href="{{ prev_doc.url }}" rel="prev">{{ prev_doc.title }}</a>{% endif %}
{% if next_doc %}<a href="{{ next_doc.url }}" rel="next">{{ next_doc.title }}</a>{% endif %}
```

### Table of contents

- Config `toc` defaults to `true`. Headings `h2` through `h6` with `id` anchors become `page.toc`: a list of `{level, id, title, url}` where `url` is `<page_url>#<id>`.
- `page.toc_html` is trusted `<nav class="toc" aria-label="On this page">` HTML, empty when there are no headings. `page.has_toc` is a boolean.
- Frontmatter `toc: false` disables the TOC for one page. `h1` is never included.
- The default theme shows it on docs pages as a closed list under the title on small screens, and as a column beside the text on wide ones, which stays in view when it has at most 24 entries. Browsers that support it mark the section being read, without JavaScript.
- The theme's `partials/toc.html` renders `page.toc_html` when `page.has_toc` is true. Print it directly; it is already trusted HTML.

### Edit links

*New in 0.39*

One line gives every docs page an "Edit this page" link, which opens its file in your repository:

```yaml title="site.yaml"
edit_url: https://github.com/you/site/edit/main/
```

It is the address where your repository is edited, and redpen adds the path of the file, such as `content/docs/install.md`. When the site is in a folder of the repository, put the folder at the end: `https://github.com/you/app/edit/main/website/`. GitLab has `https://gitlab.com/you/site/-/edit/main/`.

A page can name another address with `edit_url` in its frontmatter, or have no link with `edit_url: false`, which is right for pages that a [hook](hooks.md) writes. The pages of an [API](api-docs.md) have none, because they have no file of their own. The link of a page that is not translated yet leads to the original.

Posts and other pages get `page.edit_page_url` too, for [templates](templates.md) of your own. On a site from before 0.39, [`redpen update`](updating.md) brings the link into the theme; `redpen check` tells you when it is missing.

### Structured data

The default theme's `doc.html` emits `TechArticle` JSON-LD with title, description, URL, language, author, and dates, plus a `BreadcrumbList` built from `page.breadcrumbs`. All values are JSON-escaped with `<` replaced by `\u003c`. The docs landing page does the same: its `docs.html` extends `doc.html`, so it also has the sidebar, and adds the section cards at the end.

## Discovery and outputs

Docs routes are included in:

- `sitemap.xml` (landing page and visible docs; hidden docs, `noindex` pages, and drafts excluded)
- `_redirects` (aliases; drafts excluded)
- `search-index.json` and `/search/` (hidden, `search: false`, and drafts excluded; docs ordered with the landing page first)
- `llms.txt` (`## Docs` with sections and bundles), `llms-full.txt`, `llms-small.txt`, and per-section bundles under `/_llms-txt/` (`docs.txt` for the root section, `docs-<slug>.txt` with `/` replaced by `-` for nested sections)
- Markdown mirrors next to each page (`/docs/guides/install/index.md`)

See [Generated outputs](../reference/outputs.md) for exact paths and toggles.

## Creating docs with the CLI

```sh title="terminal"
redpen new section "Reference" --order 3
redpen new doc "CLI reference" --section reference --order 2 --description "Every command and flag."
```

`new section` creates `content/docs/<slug>/index.md` with `section_title`, `section_order`, and `order: 1`. `new doc --section SEC --order N` creates `content/docs/<SEC>/<slug>.md` with docs frontmatter.

## API docs

*New in 0.37*

To show the endpoints of an API in the docs, run `redpen new api openapi.yaml`. See [Docs of an API](api-docs.md).

## Versions

*New in 0.22*

To keep the docs of an older release beside the current ones, run `redpen new version 2.0 --from 1.0`. See [Versions of your docs](versions.md).

## Languages

*New in 0.24*

To put the docs online in another language too, run `redpen new translation de`. See [Translate your site](translations.md).

## Next

- [Frontmatter reference](../reference/frontmatter.md)
- [Template context reference](../reference/template-context.md)
- [Writing content](writing.md)
- [SEO and agents](seo-and-agents.md)
