---
title: "Writing content"
description: "Frontmatter, docs sections, ordering, hidden pages, cross-links, and code blocks in redpen."
order: 2
---

Content is plain Markdown with a YAML frontmatter block. A post or page starts with `---`, the fields, and a closing `---`. Docs pages use the same format with a few extra fields for navigation.

## Frontmatter basics

Every page should have a `title` and a real `description`:

```yaml
---
title: "Writing content"
description: "Frontmatter, docs sections, ordering, hidden pages, cross-links, and code blocks in redpen."
order: 2
---
```

The description is used for meta tags, Open Graph, search results, cards, `llms.txt`, and the docs sidebar. Write a complete sentence or two instead of leaving it empty.

### Dates and tags

Posts are sorted newest first, so give them a quoted ISO date and a few tags:

```yaml
---
title: "Designing a Zero-JavaScript Blog"
date: "2026-12-10"
description: "Why plain HTML and CSS still make the most resilient blog."
tags: [Performance, Design, Web]
series: "Publishing on the open web"
series_order: 1
---
```

Tag pages are generated at `/tags/<slug>/`. Pagination uses `posts_per_page` and can be disabled for tags with `paginate_tags: false`.

## Docs sections and ordering

Docs live under `content/docs/` and map to URLs under `/docs/`:

| Source path | URL | Notes |
| --- | --- | --- |
| `content/docs/index.md` | `/docs/` | Docs landing page, rendered with `docs.html` |
| `content/docs/start/index.md` | `/docs/start/` | Section landing page |
| `content/docs/start/install.md` | `/docs/start/install/` | Page in the `start` section |
| `content/docs/reference/cli.md` | `/docs/reference/cli/` | Page in the `reference` section |

Sections sort by `section_order` when set on a section `index.md`, then alphabetically. The root section comes first. Pages sort by `order` ascending (default `1000`) and then by title.

```yaml
---
title: "Getting started"
description: "Install redpen and build your first docs page."
section_title: "Start"
section_order: 1
order: 1
sidebar_label: "Start overview"
---
```

### Navigation fields

| Field | Default | Effect |
| --- | --- | --- |
| `order` | `1000` | Position of the page inside its section |
| `sidebar_label` | `title` | Label shown in the sidebar and landing cards |
| `section_title` | Derived from folder | Heading for the section in the sidebar |
| `section_order` | Alphabetical | Section position on a section `index.md` |
| `sidebar: false` | `true` | Keeps the route but omits the page from the sidebar |
| `hidden: true` | `false` | Same as `sidebar: false`; also hides it from llms and search |
| `toc: false` | Config `toc` | Disables the table of contents for this page |

{{< callout type="warning" title="Hidden pages still build" >}}
A page with `sidebar: false` or `hidden: true` is still rendered at its URL and is still reachable by direct link. It is excluded from the sidebar, previous/next pager, `llms.txt`, the search index, and the sitemap.
{{< /callout >}}

## Headings and table of contents

Start the body at `##`; the page title is the only `<h1>`. Each `##` and `###` heading gets an `id`, and the docs layout renders an "On this page" table of contents from those headings. Keep headings short and descriptive.

## Links

Write links to other content pages as relative `.md` paths:

```markdown
See [Shortcodes](shortcodes.md) and the [CLI reference](../reference/cli.md).
```

In the built HTML those links become `/docs/guides/shortcodes/` and `/docs/reference/cli/`. In Markdown mirrors, `llms.txt`, and `llms-full.txt` the original `.md` links stay intact so tools can follow them through the source tree. Run `redpen audit` to catch broken links or fragments.

### External links

External links work as usual. Use full `https://` URLs; `mailto:` and fragment-only `#anchor` links are fine too.

## Code blocks

Fenced code blocks get syntax highlighting tokens and scroll horizontally on narrow screens. Always name the language:

````markdown
```bash
redpen build
redpen audit
```
````

Inline code uses single backticks: `site.yaml`, `page.title`, `search-index.json`.

{{< details summary="Which languages are highlighted?" >}}
The highlighter is language-aware for common web and systems languages, including Blood, Bash, CSS, HTML, JavaScript, JSON, Markdown, Python, Rust, TOML, TypeScript, and YAML. Unknown languages are still escaped and rendered as plain code blocks.
{{< /details >}}

## Shortcodes in Markdown

Shortcodes add callouts, figures, details, and keyboard keys without raw HTML. They expand only in rendered HTML; mirrors and search text keep the original Markdown. See [Shortcodes](shortcodes.md) for the full reference.

## Related posts and series

Posts with shared tags get a "Related posts" list under the article, controlled by `related_count` (default `3`). Add a `series` name and `series_order` to group posts into an ordered series box:

```yaml
series: "Publishing on the open web"
series_order: 2
```

The series box lists every post in the same series in `series_order`, highlighting the current page.
