---
title: "Frontmatter reference"
description: "YAML frontmatter fields for posts, pages, and docs, including docs ordering, hidden pages, table of contents, series, and search controls."
order: 3
---

Frontmatter is the YAML block at the top of a Markdown file, delimited by `---`. Unknown fields are preserved and exposed to templates on `page.<field>`, so you can add custom metadata without changing redpen.

```yaml
---
title: "Frontmatter reference"
description: "YAML frontmatter fields for posts, pages, and docs."
order: 3
tags: [Reference, Docs]
toc: true
---
```

## Core fields

| Field | Type | Default | Applies to | Notes |
| --- | --- | --- | --- | --- |
| `title` | string | Filename title | all | Page heading and `<title>` |
| `description` | string | `""` | all | Meta description, cards, feeds, llms, search |
| `summary` | string | — | all | Alias for `description` |
| `date` | date | — | posts | Quote ISO dates: `"2026-12-27"` |
| `updated` | date | — | all | Last modified date |
| `tags` | list | `[]` | all | Powers tag pages, related posts, search |
| `categories` | list | `[]` | posts | Stored and exposed to templates |
| `draft` | bool | `false` | all | Excluded unless `--drafts` |
| `slug` | string | Filename stem | all | Overrides the last URL segment |
| `url` / `permalink` | string | — | all | Full URL override; also accepted as `permalink` |
| `template` / `layout` | string | Kind default | all | Template name, e.g. `doc.html` |
| `aliases` | list | `[]` | all | 301 redirects written to `_redirects` |
| `image` | string | — | all | Social image URL for Open Graph and JSON-LD |
| `excerpt` | string | Auto | all | Overrides the generated excerpt |
| `author` | string | `site.author` | all | Per-page author in JSON-LD |
| `toc` | bool | Config `toc` | all | Set `false` to hide the table of contents |

## Posts: series and related

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `series` | string | `""` | Groups posts into a series box on `post.html` |
| `series_order` | number | `1000000` | Position inside the series |
| `related_count` | config | `3` | Number of related posts shown per article |

Related posts are chosen from posts that share at least one tag, ranked by the number of shared tags, then newest date, then slug. The article's own URL is excluded.

## Docs navigation

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `order` | number | `1000` | Sort order inside a section; lower comes first |
| `sidebar_label` | string | `title` | Label shown in the sidebar and landing cards |
| `sidebar` | bool | `true` | `false` builds the route but hides it from navigation |
| `hidden` | bool | `false` | Hides from sidebar, pager, llms, search, and sitemap |
| `section_title` | string | Folder name | Section title; set on the section `index.md` |
| `section_order` | number | Alphabetical | Section order; set on the section `index.md` |
| `toc` | bool | Config `toc` | Per-page table of contents switch |

Docs pages sort by `order` then title. Sections place the root section first, then sections by `section_order`, then alphabetically by folder. A section's `index.md` becomes that section's landing page and appears first in the section.

{{< callout type="tip" title="Hidden pages in one line" >}}
Set `hidden: true` (or `sidebar: false`) in a page's frontmatter. The page still builds at `/docs/...` but is omitted from the sidebar, previous/next links, `llms.txt`, `search-index.json`, and `sitemap.xml`.
{{< /callout >}}

### Example docs page

```yaml
---
title: "Install redpen"
description: "Run redpen from the Nix flake, the dev shell, or source."
order: 2
sidebar_label: "Install"
toc: true
tags: [Setup]
---
```

### Example section index

```yaml
---
title: "Getting started"
description: "Install redpen and build your first docs page."
section_title: "Start"
section_order: 1
order: 1
---
```

## Search and llms controls

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `search` | bool | `true` | Set `false` to keep a page out of the search index and search page |
| `llms` | bool | `true` | Set `false` to keep a page out of llms bundles |
| `hidden` | bool | `false` | Also excludes the page from search and llms |

Site-level switches live in `site.yaml`: `search_index` (default `true`), `search_ui` (default `false`), `llms`, `markdown_mirrors`, and `toc` (default `true`).

## Template variables

The `page` object includes the fields above plus computed values:

| Variable | Meaning |
| --- | --- |
| `page.url`, `page.permalink` | Root-relative and absolute URLs |
| `page.content` | Rendered HTML (trusted) |
| `page.excerpt` | Plain-text excerpt |
| `page.date_iso`, `page.date_human`, `page.date_rfc3339`, `page.date_rfc822` | Date formats |
| `page.reading_time`, `page.word_count` | Computed reading metadata |
| `page.tag_links` | List of `{name, slug, url}` |
| `page.markdown_url` | URL of the Markdown mirror, empty when disabled |
| `page.kind`, `page.is_post` | Document kind flags |
| `page.is_doc`, `page.doc_section`, `page.doc_section_title` | Docs identity |
| `page.breadcrumbs` | Docs crumbs `{title, url}` |
| `page.has_toc`, `page.toc`, `page.toc_html` | Table of contents data |
| `page.related`, `page.series`, `page.series_name`, `page.has_series` | Related posts and series |

## Validation

Run `redpen check` to validate frontmatter and template references before a build. Broken YAML, unknown templates, or duplicate slugs are reported with the file that caused them.
