---
title: "Template context"
description: "Every variable redpen makes available to templates: site, page, docs navigation, posts, tags, topics, paginator, related posts, series, and search entries."
order: 5
updated: "2026-12-30"
---

Every template render starts with `site` and `page`. Depending on the template, redpen adds lists and maps such as `posts`, `docs_nav`, `tags`, `topics`, `paginator`, `related`, and `search_entries`. Missing variables resolve to `Null` and print empty.

## `site`

`site` contains every key from `site.yaml` (including unknown custom keys) plus derived values:

| Key | Type | Value |
| --- | --- | --- |
| `title`, `description`, `author`, `language` | string | Normalized config values |
| `text_dir` | string | `"ltr"` or `"rtl"`: how the language of the page is read. Only on a site with [`languages`](../guides/translations.md). New in 0.24 |
| `base_url`, `url` | string | Absolute origin; `url` mirrors `base_url` |
| `home_url` | string | Absolute address of the home page, with a slash at the end |
| `image_url` | string | `image` from `site.yaml` as an absolute URL, or `""` |
| `organization_data` | map | What `organization` in `site.yaml` says: `name`, `url` and `logo` as absolute URLs, and `same_as`. `null` without one. New in 0.41 |
| `author_data` | list | Who `author` in `site.yaml` is, in the form of [`author_links`](#authors). New in 0.41 |
| `blog_path`, `blog_title` | string | Blog URL prefix and index title |
| `docs_path`, `docs_title`, `docs_description`, `docs_dir` | string | Docs configuration |
| `feed_url` | string | Absolute RSS URL, or `""` when `feed_path` is empty |
| `has_docs` | bool | `true` when docs mode is active |
| `docs_url` | string | Docs base URL (`"/docs/"` by default) when `has_docs`, else `""` |
| `search_index`, `search_ui`, `page_script` | bool | Search and script toggles. `search_index` is `false` on the search page of an older version of the docs, which has its own index |
| `page_script_tag` | string | The page script's tag, when `page_script: true`; print it with `\| safe` |
| `search_url` | string | `"/search/"`, or `"/search/1.0/"` on pages of an older version of the docs |
| `search_index_url` | string | `"/search-index.json"`, or `"/search/1.0/index.json"` on pages of an older version |
| `toc`, `allow_raw_html` | bool | TOC and raw-HTML switches |
| `posts_per_page`, `paginate_tags`, `related_count` | number/bool | Content settings |
| `tags_path`, `tags_url`, `categories_path` | string | Where tag and category pages are. Link to all tags with `tags_url` (`/tags/` by default). New in 0.33 |

## `page`

`page` is the frontmatter map plus computed fields. Built-in fields override extras with the same name; arbitrary extras such as `readTime` or `tagColor` are copied onto `page` unchanged.

| Field | Type | Notes |
| --- | --- | --- |
| `title`, `description`, `excerpt` | string | Plain-text metadata |
| `slug` | string | Final slug segment |
| `image_url` | string | `image` from the frontmatter as an absolute URL, or `""` |
| `meta_description` | string | `description`, or else `excerpt` unless that is raw HTML or a table. New in 0.41 |
| `url` | string | Root-relative URL with trailing slash (or exact file URL) |
| `permalink` | string | Absolute URL built from `site.base_url` + `page.url` |
| `content` | Raw string | Trusted rendered HTML (shortcodes expanded, `.md` links rewritten) |
| `date`, `date_iso` | string | ISO date (aliases) |
| `date_rfc3339`, `date_rfc822`, `date_human` | string | Normalized date formats |
| `updated` | string | ISO date or `""` |
| `reading_time`, `word_count` | number | Computed reading metadata |
| `draft` | bool | Draft flag |
| `kind` | string | `"post"`, `"page"`, or `"doc"` |
| `is_post`, `is_doc` | bool | Convenience flags |
| `tags` | list of string | Tags after singular `tag` merge |
| `tag_links` | list of `{name, slug, url}` | Tag name, URL slug, and `/tags/<slug>/` URL, or the one under `tags_path` |
| `categories` | list of string | Frontmatter categories |
| `category_links` | list of `{name, slug, url}` | The pages of the categories. Only with `categories_path`. New in 0.33 |
| `markdown_url` | string | Mirror URL such as `/blog/hello/index.md`, or `""` when mirrors are off |
| `edit_page_url` | string | Where the file of the page is edited, or `""` without [`edit_url`](../guides/docs-sites.md#edit-links) in `site.yaml`. The theme shows it on docs pages. New in 0.39 |
| `source` | string | Source path relative to the collection directory (for example `guides/install.md`) |
| `toc` | list of `{level, id, title, url}` | Table-of-contents entries; `url` is `<page_url>#<id>` |
| `toc_html` | Raw string | Trusted `<nav class="toc" aria-label="On this page">…` HTML, empty when no entries |
| `has_toc` | bool | `true` when `toc` is non-empty |

### Docs-only page fields

| Field | Type | Notes |
| --- | --- | --- |
| `is_doc` | bool | `true` |
| `doc_section` | string | Section slug; `""` for the root section |
| `doc_section_title` | string | Section title. On a docs landing page with a source `index.md` it is the root section title ("Overview" or the landing's `section_title`); on a synthetic docs landing page it is `docs_title` |
| `order` | number | Frontmatter `order` (default `1000`) |
| `breadcrumbs` | list of `{title, url, permalink}` | Docs, then the section when there is one, then the page. Synthetic docs landing has `[]` |

### Post-only page fields

Post templates also receive `related`, `series`, `series_name`, and `has_series` on `page` as well as at the top level:

| Field | Type | Notes |
| --- | --- | --- |
| `related` | list of summaries | Shared-tag posts sorted by score descending, then date descending, then slug ascending, capped by `related_count` |
| `series` | list of summaries | Posts in the same non-empty `series`, sorted by `series_order` ascending, then date ascending, then slug ascending |
| `series_name` | string | Frontmatter `series` or `""` |
| `has_series` | bool | `true` when `series_name` is non-empty and the series list is non-empty |

### Summaries

Post summary lists (`posts`, `related`, `series`, `newer`, `older`, `posts_by_year[].posts`) hold every field of the page's frontmatter, such as `image`, `image_alt`, `author`, and your own, and these values, which win:

```text
{title, description, slug, url, permalink, excerpt,
 date, date_iso, date_rfc3339, date_rfc822, date_human, updated,
 reading_time, word_count, draft, tags, tag_links,
 author_links, categories, kind, image_url}
```

`image_url` is the absolute address of `image`. With `categories_path`, there are also `category_links`. The text of the page is not in a summary.

`prev_doc` and `next_doc` use the same summary shape (with `kind: "doc"`). The pages in `docs_nav` have [their own shape](#docs-navigation).

## Top-level variables by template

| Template | Extra context |
| --- | --- |
| `index.html` (home) | `posts` (all published summaries, newest first), `posts_by_year`, `topics` |
| `blog.html` | `posts` (current page slice), `paginator` |
| `tags.html` | `tags`: list of `{name, slug, url, count}` |
| `tag.html` | `tag`: `{name, slug, url, count}`; `posts` (current page slice); `paginator` |
| `topics.html` | `topics`: list of `{name, slug, url, count, tags}` |
| `topic.html` | `topic`: `{name, slug, url, count, tags}`; `topics`; `posts` (filtered summaries) |
| `post.html` | `related`, `series`, `series_name`, `has_series`, `newer`, `older` (all also on `page` except `newer`/`older`) |
| `page.html` | `posts`, `posts_by_year`, `topics` when frontmatter `list_posts: true` (also attached to `page`) |
| `doc.html` (docs pages) | `docs_nav`, `prev_doc`, `next_doc`, `breadcrumbs` (also `page.breadcrumbs`), docs page fields |
| `docs.html` (docs landing) | `docs_nav`, `docs_sections` (same list), `docs` and `docs_count` (visible docs count), `prev_doc`/`next_doc` are `Null` |
| `search.html` | `search_entries`: static catalog of indexed entries; `search_script`: the search script |
| `404.html` | Synthetic `page` only (`site`, `page`) |

Every template also has `site` and `page`.

## Synthetic pages

Routes without a source Markdown document receive a synthetic `page` with only:

```text
{title, description, url, permalink, content (Raw empty), is_post: false}
```

The 404 page, and `/tags/` on a site without tags, also have `robots: "noindex"`. Synthetic pages have no `markdown_url`, `date_*`, `tags`, or TOC fields. Use `| default(...)` for fallback values in templates shared with real pages.

| Route | Synthetic `page` values |
| --- | --- |
| `/` when no `content/pages/index.md` | `title` = `site.title`, `description` = `site.description`, `url` = `/` |
| `/blog/` and `/blog/page/N/` | `title` = `blog_title`, `description` = "Latest posts", `url` = slice URL |
| `/tags/` | `title` = "Tags", `description` = "Browse posts by tag", `url` = `/tags/` |
| `/<categories_path>/<slug>/` and page N | `title` = the category, `description` = `<name>: <N> posts`, `url` = slice URL |
| `/tags/<slug>/` and page N | `title` = `Tag: <name>`, `description` = `<N> posts tagged <name>`, with ", page N" after the first page, `url` = slice URL |
| `/topics/` | `title` = "Topics", `description` = "Browse posts by topic", `url` = `/topics/` |
| `/topics/<slug>/` | `title` = topic name, `description` = `Posts tagged <tags>`, `url` = `/topics/<slug>/` |
| `/search/` | `title` = "Search", `description` = "Search this site", `url` = `/search/` |
| `/404.html` | `title` = "Page not found", `description` = "The page you requested does not exist.", `url` = `/404.html` |

When `content/pages/index.md` exists, the home page uses that document's full `page` map. Docs landing with a source `content/docs/index.md` uses that document's full map plus docs fields.

## `posts` and `posts_by_year`

`posts` is a list of post summaries. On `blog.html` and `tag.html` it is the current page's slice; on the home page and `list_posts: true` pages it is every published post, newest first. It is not paginated on `list_posts` pages.

`posts_by_year` is a list of `{year, posts}`:

- `year` is a four-digit string (`"2026"`); undated posts are grouped under `"Undated"`.
- Years are sorted descending (`"Undated"` last); posts are newest-first inside each year.
- Available on the home page, pages with `list_posts: true`, and `archive.html`-style pages.

## Docs navigation

`docs_nav` is a list of sections in sidebar order:

```text
[
  {
    title: "Start",
    slug: "start",
    url: "/docs/start/",
    icon: "bolt",
    hint: "Install and make a site",
    group: "Learn",
    collapsed: false,
    pages: [
      { title: "Overview", label: "Overview", url: "/docs/start/", description: "...", order: 1, current: false },
      { title: "Install", label: "Install", url: "/docs/start/install/", description: "...", order: 2, current: true }
    ]
  }
]
```

- `icon`, `hint`, and `group` are `section_icon`, `section_hint`, and `section_group` of the section `index.md`, or `Null`.
- The pages of [an API](../guides/api-docs.md) have `method` too, such as `GET`, `DEL`, or `HOOK`. New in 0.37
- `docs_nav` is on docs pages. Every page has the same list as `site.docs_nav` when a template mentions it, with no item `current` outside the docs.
- Sections with no visible pages are omitted. Hidden pages (`hidden: true` or `sidebar: false`) are omitted.
- `title` and `label` are the nav label (`sidebar_label` or the page title).
- `current` is `true` for the page being rendered (always `false` on the docs landing page).
- A virtual section (no `index.md`) has `url` set to its first visible doc URL.
- `collapsed` is `true` for sections whose pages are left out by [`docs_sidebar`](site-config.md). Show them as a link to `url`.
- `docs_sections` is the full list on the docs landing page, never collapsed.
- `docs` (and `docs_count`) on the docs landing page is the number of visible docs, including the landing page when it is visible.

### `prev_doc` and `next_doc`

On docs pages (`doc.html`), `prev_doc` and `next_doc` are the adjacent visible docs in flattened sidebar order, or `Null` at the ends. Both are `Null` on the docs landing page and on hidden pages. Their items have the summary shape with `kind: "doc"`.

### Versions of the docs

*New in 0.22*

On docs pages of a site with [`docs_versions`](../guides/versions.md), `page` has three more values. Elsewhere they are missing.

| Field | Type | Notes |
| --- | --- | --- |
| `docs_version` | string | The version that the page belongs to |
| `docs_versions` | list | One item for each version, the current one first |
| `newer_docs` | map | The item of the current version, only on pages of older ones |

An item is `{name, url, current, latest, same_page}`. `url` is the address of the same page in that version. When it doesn't have the page, `same_page` is `false` and `url` is that of its first page. `current` marks the version of this page, and `latest` the first in the list. On an old page, `page.permalink` is the address of the current page if there is one, so the canonical link is right.

### Authors

*New in 0.31*

`author_links` stands beside `page` on every page from a Markdown file, and each item of a post list has its own as `post.author_links`: a list of `{name, url, image, permalink}` with who wrote it, or else the `author` of the site. `url` and `image` come from [`authors`](site-config.md#authors), with any other keys there, and are empty for a name that isn't in it. `permalink` is `url` with the domain.

```html
{% for a in author_links %}<a href="{{ a.url }}">{{ a.name }}</a>{% endfor %}
```

### Languages

*New in 0.24*

Every page of a site in [several languages](../guides/translations.md) has these values beside `page`, and `site` has the texts, `base_url`, and `language` of the language of the page. Without `base_url`, that of German is `/de`. On other sites the values are missing.

| Field | Type | Notes |
| --- | --- | --- |
| `languages` | list | One item for each language, the main one first |
| `hreflang` | list | `{code, url}` for each language that has the page, with full addresses, and `x-default` for the main one. Empty when no other language has it, and without `base_url` |
| `shown_language`, `shown_dir` | string | Only on a page that shows the original: its language and direction, for `lang` and `dir` on the title. `page.content` has them, with the note |

An item of `languages` is `{code, name, dir, url, current, translated}`. `url` is the address of the same page in that language, or of its home page. `translated` is `false` when it shows the original there.

Items of `docs_nav`, `prev_doc`, and `next_doc` have `lang` when their page shows the original, and entries of `search_entries` have `label`, their kind as a word.

## Words

*New in 0.24*

`ui` has the words of redpen in the language of the page, in every template: `{{ ui.search }}`. On a site without [`languages`](../guides/translations.md), they are the English ones. `ui` in `site.yaml` changes them, by the same names. Parts such as `{n}` stand for a value: keep them.

{{< details summary="All words" >}}

| Name | English |
| --- | --- |
| `skip` | Skip to content |
| `search` | Search |
| `menu` | Menu |
| `close_menu` | Close menu |
| `main_menu` | Primary |
| `footer` | Footer |
| `overview` | Overview |
| `docs` | Docs |
| `documentation` | Documentation |
| `blog` | Blog |
| `tags` | Tags |
| `topics` | Topics |
| `archive` | Archive |
| `language` | Language |
| `pagination` | Pagination |
| `previous` | Previous |
| `next` | Next |
| `docs_navigation` | Docs navigation |
| `post_navigation` | Post navigation |
| `newer` | Newer |
| `older` | Older |
| `breadcrumb` | Breadcrumb |
| `min_read` | {n} min read |
| `words` | {n} words |
| `by` | By {name} |
| `series` | Series |
| `series_name` | Series: {name} |
| `updated` | Updated |
| `read_as_markdown` | Read as Markdown |
| `edit_page` | Edit this page |
| `on_this_page` | On this page |
| `footnotes` | Footnotes |
| `footnote_back` | Back to the text |
| `switch_scheme` | Switch between light and dark |
| `to_dark` | Switch to dark mode |
| `to_light` | Switch to light mode |
| `close` | Close |
| `press_enter` | Press Enter to search. |
| `results` | Results |
| `version` | Version {version} |
| `version_latest` | {version} (latest) |
| `old_version` | This page is about version {version}. |
| `same_page_latest` | Read it for version {version}, the latest. |
| `other_page_latest` | The latest is version {version}, without this page. |
| `read_docs` | Read the docs |
| `read_blog` | Read the blog |
| `latest_posts` | Latest posts |
| `all_posts` | All posts |
| `no_posts` | No posts yet. |
| `all_topics` | All topics |
| `one_post` | 1 post |
| `n_posts` | {n} posts |
| `tagged` | {posts} tagged “{name}” |
| `no_tagged_posts` | No posts with this tag yet. |
| `all_tags` | All tags |
| `no_tags` | No tags yet. |
| `no_topic_posts` | No posts in this topic yet. |
| `no_topics` | No topics yet. |
| `related_posts` | Related posts |
| `sitemap` | Sitemap |
| `go_home` | Go back home |
| `search_site` | Search this site |
| `search_lead` | Type a word or two, or pick from the list below. |
| `search_these_docs` | Search these docs |
| `all_pages` | All {n} pages. |
| `nothing_indexed` | Nothing indexed yet. |
| `search_list_note` | The list above has every page. The same data is in |
| `kind_post` | post |
| `kind_page` | page |
| `kind_doc` | doc |
| `tags_description` | Browse posts by tag |
| `tag_title` | Tag: {name} |
| `tag_description` | {posts} tagged {name} |
| `topics_description` | Browse posts by topic |
| `topic_description` | Posts tagged {tags} |
| `not_found` | Page not found |
| `not_found_text` | The page you requested does not exist. |
| `search_version` | Search {version} |
| `search_version_description` | Search version {version} of the docs |
| `page_n` | {title}, page {n} |
| `done` | Done |
| `to_do` | To do |
| `copy` | Copy |
| `copy_code` | Copy code |
| `copied` | Copied |
| `not_copied` | Not copied |
| `results_failed` | Results did not load. Press Enter to open the search page. |
| `loading` | Loading… |
| `nothing_found` | Nothing found. Check the spelling or try another word. |
| `corrected` | Showing results for “{query}”. |
| `partial` | No page has every word. These have some of them. |
| `best_results` | Best 12 of {n} results. |
| `one_result` | 1 result |
| `n_results` | {n} results |
| `index_failed` | The full index did not load, so this searches the list of pages only. |
| `loading_index` | Loading the search index… |
| `nothing_found_for` | Nothing found for “{query}”. Check the spelling or try another word. |
| `not_found_corrected` | No page has “{query}”. Showing results for “{corrected}”. |
| `partial_for` | No page has every word of “{query}”. These have some of them. |
| `results_for` | {n} results for “{query}”. |
| `best_shown` | The best 50 are shown. |
| `not_translated` | This page is not translated yet. Here it is in {language}. |
| `api_sign_in` | Authentication |
| `api_any_sign_in` | One of these is enough. |
| `api_path` | Path parameters |
| `api_query` | Query parameters |
| `api_headers` | Headers |
| `api_cookies` | Cookies |
| `api_body` | Body |
| `api_responses` | Responses |
| `api_fields` | Fields |
| `api_type_fields` | Fields of {name} |
| `api_required` | required |
| `api_default` | Default |
| `api_values` | One of |
| `api_deprecated` | deprecated |
| `api_deprecated_endpoint` | This endpoint is deprecated. Don’t use it in new code. |
| `api_read_only` | read-only |
| `api_write_only` | write-only |
| `api_webhook_note` | The API sends this request to your server. |
| `api_servers` | Servers |
| `api_types` | Types |
| `api_example` | Example |
| `api_request` | Request |
| `api_response` | Response |
| `api_download` | Download {file} |
| `api_prompt` | Prompt for an AI agent |
| `api_copy_prompt` | Copy prompt for an AI agent |
| `api_copied` | Copied |
| `api_authorize` | Authorize |
| `api_key_entered` | Key entered |
| `api_remember` | Remember on this device |
| `api_remember_note` | Otherwise the key is gone when you close this tab. |
| `api_done` | Done |
| `api_sign_out` | Sign out |
| `date` | {month} {day}, {year} |
| `months` | January / February / March / April / May / June / July / August / September / October / November / December |

{{< /details >}}

### `breadcrumbs`

`page.breadcrumbs` (also top-level `breadcrumbs` on docs pages) is a list of `{title, url, permalink}`:

1. The docs title linking to `/docs/` (on a docs landing page with `index.md`, this is the only crumb).
2. The section title linking to the section URL, omitted for root-section pages and when the page *is* the section index.
3. The current page title and URL.

A synthetic docs landing page (no `content/docs/index.md`) gets an empty breadcrumb list.

## Tags, topics, and pagination

### `tags` and `tag`

On `tags.html`, `tags` is a list sorted alphabetically by tag name:

```text
{ name, slug, url: "/tags/<slug>/", count }
```

On `tag.html`, `tag` is the current tag's `{name, slug, url, count}`.

### `topics` and `topic`

`topics` is a list in config order of:

```text
{ name, slug, url: "/topics/<slug>/", count, tags }
```

It appears on the home page, `list_posts: true` pages, `topics.html`, and `topic.html`. On `topic.html`, `topic` is the current topic with the same shape (including its configured `tags`), and `posts` is the filtered list of published post summaries. There is no separate top-level `tags` variable on topic pages; use `topic.tags`.

### `paginator`

On `blog.html` and `tag.html` (including single-page results), `paginator` is:

```text
{
  page, total_pages, total_items, per_page,
  first_url, last_url, prev_url, next_url,
  window: [{ page, url, current } or { gap: true }],
  pages: [{ page, url, current }]
}
```

`prev_url` and `next_url` are empty strings when there is no previous or next page. `window` is the short list to show: every page up to 9, else the first, the last, two either side of the current page, and one `gap` entry per skipped run. `pages` links every page; it is left out when the templates use `paginator.window` and never `paginator.pages`. `current` is true on the active page. The home page and `list_posts` pages are not paginated and do not receive `paginator`.

## Post navigation

On `post.html`:

| Key | Type | Meaning |
| --- | --- | --- |
| `newer` | summary or `Null` | Adjacent newer post in sort order |
| `older` | summary or `Null` | Adjacent older post in sort order |
| `related` | list of summaries | Shared-tag posts (also `page.related`) |
| `series` | list of summaries | Same-series posts (also `page.series`) |
| `series_name` | string | Series name (also `page.series_name`) |
| `has_series` | bool | Whether to render a series box (also `page.has_series`) |

## Search page entries

`search.html` receives `search_entries`: the static server-rendered catalog of indexed entries. Each item is:

```text
{ title, url, kind, description, section }
```

It contains only the fields needed for the no-JavaScript catalog. The template also receives `search_script`, the script that shows results as you type; print it with `<script>{{ search_script | safe }}</script>`. It fetches `/search-index.json` for full entries (`headings`, `text`, `tags`, and other fields). Entries excluded from search (hidden, `search: false`, drafts) are absent from both.

## Next

- [Template syntax reference](template-syntax.md)
- [Templates guide](../guides/templates.md)
- [Docs sites](../guides/docs-sites.md)
- [Search](../guides/search.md)
