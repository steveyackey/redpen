---
title: "Frontmatter reference"
description: "Every YAML frontmatter field for posts, pages, and docs in redpen, including defaults, aliases, scope, and template exposure."
order: 2
updated: "2026-12-31"
---

Frontmatter is the YAML block at the top of a Markdown file. It is parsed into a map; recognized fields drive URLs, sorting, listings, docs navigation, and output behavior, while every unknown key is preserved and exposed to templates as `page.<key>`.

## Parsing rules

- The file must start with `---` on its own line (a UTF-8 BOM is ignored). The block ends at a line containing `---` or `...`. LF and CRLF line endings work.
- A file with no opening delimiter has empty frontmatter and the whole file is body. Empty or non-map YAML is treated as an empty map.
- Malformed YAML fails the build/check with a message that names the file, the line, and the column of each such file: `content/pages/about.md:3:16: yaml error: message`.
- YAML strings, numbers, booleans, lists, and nested maps are supported. Quote dates such as `"2026-12-27"` and values containing `:` or `#`.
- Built-in fields override same-named extras on `page`. Unknown keys (for example `readTime`, `tagColor`, custom frontmatter) remain available as `page.<key>`.
- Frontmatter is never rendered as Markdown; shortcodes do not expand inside it.

## Core fields

| Field | Type | Default | Scope | Notes |
| --- | --- | --- | --- | --- |
| `title` | string | Title Case of filename | all | Page heading, `<title>`, feeds, listings, llms. `hello-world.md` becomes "Hello World" |
| `seo_title` | string | none | all | The whole `<title>` of the page, where search results should say something else than `title`. See [A title for search results](../guides/seo-and-agents.md#a-title-for-search-results). New in 0.41 |
| `description` | string | `""` | all | One-sentence summary for meta description, cards, feeds, llms, search, and excerpts. Without it, the meta description is the excerpt |
| `summary` | string | none | all | Alias for `description` when `description` is empty |
| `date` | date string | `""` | all (posts sort) | Quote ISO dates. Posts sort newest first by date, then slug |
| `updated` | date string | `""` | all | Normalized to ISO as `page.updated`; drives `article:modified_time` and JSON-LD `dateModified` |
| `excerpt` | string | auto | all | Overrides the auto-generated excerpt |
| `tags` | list of strings | `[]` | all | Generates `/tags/<slug>/` pages when `tag.html` exists; order preserved |
| `tag` | string | `""` | all | Singular tag appended to `tags` when non-empty and not already present; blanks ignored |
| `categories` | list of strings | `[]` | all | Exposed to templates. With [`categories_path`](site-config.md), each category of a post gets a page, new in 0.33 |
| `slug` | string | filename stem | all | Overrides the final URL segment; docs keep their section directory |
| `url`, `permalink` | string | none | all | Root-relative URL override, normalized with leading and trailing slash; `url` wins if both are set |
| `template`, `layout` | string | `post.html`, `page.html`, `doc.html` | all | Template name; a `layout` that doesn't end in `.html` picks no template and is `page.layout` for the one in use, such as `layout: wide`; `home index.md` uses `index.html` unless a non-`page.html` template is set; docs landing uses `docs.html` when present |
| `draft` | bool | `false` | all | Excluded from every output unless `--drafts` or config `drafts: true` |
| `publish_at` | date, time, and offset | none | all | With `draft: true`: from this time on the page is published, with this date. Such as `2027-03-01 09:00 -05:00`. See [Scheduled posts](../guides/scheduling.md). New in 0.35 |
| `aliases` | list of strings | `[]` | all | Emits `301` rules in `_redirects` from each alias to the document URL |
| `image` | string | `""` | all | Social card for `og:image`, `twitter:image`, and JSON-LD: a path from the site root (`/images/card.png`) or a URL. Templates get the absolute form as `page.image_url`; pages without one use `image` from `site.yaml` |
| `image_alt` | string | `""` | all | Description of `image` for `og:image:alt` |
| `robots` | string | `""` | all | Content of the robots meta tag, such as `noindex` or `nosnippet`. `noindex` also removes the page from the sitemap. See [Keep a page out](../guides/seo-and-agents.md#keep-a-page-out) |
| `author` | string or list | `site.author` | all | Who wrote the page: a name, or several as `[Ann Lee, Bob Ray]`. Posts show them, with the photo and link that [`authors`](site-config.md#authors) has. Templates get them as `author_links`. Several names are new in 0.31 |
| `raw_html` | bool | `false` | all | Set to `true` to enable raw HTML in the Markdown of a trusted document; never enable it for untrusted content |
| `toc` | bool | config `toc` (`true`) | all | Set `false` to disable TOC extraction for this page. Global `toc: false` disables TOCs everywhere |
| `llms` | bool | `true` | all | Set `false` to omit the page from `llms*.txt` and docs bundles |
| `search` | bool | `true` | all | Set `false` to omit the page from `search-index.json`, `/search/`, and `redpen search` |
| `translation_of` | string | `""` | translations | What the original was when it was [translated](../guides/translations.md#keep-up-with-changes). `redpen new translation` writes it, and `redpen check` names the new value after a change. New in 0.24 |
| `list_posts` | bool | `false` | pages | Gives the page `posts`, `posts_by_year`, and `topics` context |

## Blog fields

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `series` | string | `""` | Name of a post series; posts with the same non-empty value form a series |
| `series_order` | number | `1000000` | Position inside the series; lower comes first, then date ascending, then slug |

Series context (`series`, `series_name`, `has_series`) is built on post pages even when `series` is empty (`has_series` is false). Related posts are computed automatically from shared tags and capped by config `related_count`; there is no frontmatter override for related posts.

## Docs fields

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `order` | number | `1000` | Page position inside its section; lower comes first after the section `index.md` |
| `sidebar_label` | string | page title | Short label in the sidebar, docs cards, and nav |
| `hidden` | bool | `false` | Builds the route, mirror, and HTML, but omits the page from sidebar/nav, pager, docs cards, search, llms outputs, and sitemap |
| `sidebar` | bool | `true` | `sidebar: false` behaves like `hidden: true` on docs pages |
| `section_title` | string | derived | On a section `index.md` (or the root docs `index.md`), overrides the derived section title |
| `section_icon`, `section_hint`, `section_group` | string | none | On a section `index.md`: an icon, a few words, and a label above the section in the [menu](../guides/docs-sites.md#the-menu-on-small-screens) |
| `section_order` | number | derived | On a section `index.md`, or on the first doc in the section that sets it, orders sections; fallback `1000`; root is always first |
| `edit_url` | string or `false` | the page's file | Where the [edit link](../guides/docs-sites.md#edit-links) of this page leads; `false` leaves it out. New in 0.39 |
| `openapi` | string | none | An OpenAPI file, ending in `.yaml`, `.yml`, or `.json`. The page becomes the start of [pages about that API](../guides/api-docs.md). With a `/` in front, the path starts at the folder of the site, else at the folder of the page. New in 0.37 |
| `playground` | bool | `false` | On a page with `openapi`: readers can [send requests](../guides/api-docs.md#let-readers-try-it) from the pages of the endpoints. New in 0.37 |
| `code_languages` | list | all | On a page with `openapi`: the [languages of the example requests](../guides/api-docs.md#languages-of-the-examples), in their order. New in 0.38 |

Section ordering: root section, then `section_order`, then section slug. Page ordering: section `index.md` first, then `order`, then title. A hidden section `index.md` still defines a section landing route and can carry `section_title`/`section_order`. See [Docs sites](../guides/docs-sites.md).

## Dates

`date` accepts ISO dates (`2026-12-10`), RFC 3339 timestamps (`2026-12-10T14:30:00Z`), RFC 822 dates (`Thu, 10 Dec 2026 14:30:00 GMT`), and common human-readable dates (`December 10, 2026`). The time can leave out seconds and end with an offset, as in `2026-12-10 20:00 -0500`. A date or time without an offset is read as UTC. Pages show the day you wrote, in every time zone, and feeds carry the same moment in UTC. The normalized values exposed to templates are:

| Field | Example |
| --- | --- |
| `page.date`, `page.date_iso` | `2026-12-10` |
| `page.date_rfc3339` | `2026-12-10T00:00:00Z` |
| `page.date_rfc822` | `Thu, 10 Dec 2026 00:00:00 +0000` |
| `page.date_human` | `December 10, 2026` |
| `page.updated` | ISO date or `""` |

An empty date stays empty, and text that is not a date is kept as you wrote it. Neither fails the build.

## Excerpts, reading time, and tags

- **Excerpt source:** explicit `excerpt`, else `description` truncated to `excerpt_length`, else Markdown before `<!-- more -->` or the first paragraph, truncated to `excerpt_length` bytes (default `240`) on a word boundary with `…`.
- **Reading time:** `ceil(word_count / 200)`; word count splits text on whitespace.
- **Tags:** `tags` list order is preserved. A non-empty `tag` is appended when its trimmed value is not already in `tags`. Each tag's URL slug is a lowercase URL-safe version. Empty or blank tags are ignored.

## Examples

### Post

```yaml
---
title: "Designing a Zero-JavaScript Blog"
date: "2026-12-10"
updated: "2026-12-18"
description: "Why plain HTML and CSS still make the most resilient blog."
excerpt: "A short custom teaser for the home page."
tags: [Performance, Design, Web]
categories: [Engineering]
tag: "Web"
series: "Publishing on the open web"
series_order: 1
image: "/images/card.png"
image_alt: "What the card shows"
readTime: 4
tagColor: "#6b5bd2"
---
```

### Docs page

```yaml
---
title: "Install redpen"
description: "Install the CLI from a release binary, the Nix flake, or source."
order: 2
sidebar_label: "Install"
tags: [Setup]
---
```

For that document, `page.readTime` is `4` and `page.tagColor` is `"#6b5bd2"`. The tags are `Performance`, `Design`, `Web`; the singular `Web` is not duplicated because it is already present.

### Section index

```yaml
---
title: "Start"
description: "Install redpen, create a site, and learn the core model."
section_title: "Start"
section_order: 1
order: 1
sidebar_label: "Overview"
---
```

### Archive page

```yaml
---
title: "Archive"
description: "All posts by year"
template: "archive.html"
list_posts: true
---
```

### Hidden utility page

```yaml
---
title: "Internal checklist"
description: "Internal notes kept out of navigation and discovery."
hidden: true
search: false
llms: false
---
```

The page still builds at its URL and has a Markdown mirror, but does not appear in the docs sidebar, pager, search outputs, llms outputs, or sitemap.

## Validation

Run `redpen check` to validate YAML syntax, template references, and required templates before a build. `redpen build` reports the same YAML and template errors with file/line context where available. Unknown fields are accepted and exposed to templates. To make a field of your posts required, or allow only some values, name it in [`post_fields`](site-config.md#fields-of-your-posts): `redpen check` then fails for a post that breaks the rule.

## Next

- [Site configuration](site-config.md)
- [Template context](template-context.md)
- [Writing content](../guides/writing.md)
- [Docs sites](../guides/docs-sites.md)
