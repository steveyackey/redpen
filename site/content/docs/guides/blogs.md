---
title: "Blogs"
description: "Posts, pagination, tags, topics, archive pages, related posts, and series in redpen."
order: 6
updated: "2027-01-02"
---

Blogs use the same pipeline as docs: Markdown with frontmatter, HTML templates, deterministic ordering, and the same derived outputs. Posts are optional; a docs-only site can set `blog_path: ""` and `feed_path: ""`.

## Posts

Posts live in `content/posts/` and render with `post.html` at `/<blog_path>/<slug>/` (default `/blog/<slug>/`). A post needs a title and a quoted date:

```yaml
---
title: "Designing a Zero-JavaScript Blog"
date: "2026-12-10"
updated: "2026-12-18"
description: "Why plain HTML and CSS still make the most resilient blog."
tags: [Performance, Design, Web]
categories: [Engineering]
series: "Publishing on the open web"
series_order: 1
---
```

- Posts are sorted newest first by `date`, then by slug. Undated posts sort as empty dates after dated posts.
- `blog_path: ""` disables the blog index and publishes posts at `/<slug>/`.
- `blog_title` sets the title of the synthetic blog index (`Blog` by default).
- `feed_path: ""` disables the RSS feed.
- Post pages get JSON-LD `BlogPosting` and `article:published_time`, `article:modified_time` (when `updated` is set), and `article:tag` meta tags in the default theme.
- Extras such as `readTime` and `tagColor` stay available on `page.<key>`.

## Several authors

*New in 0.31*

Name who wrote a post with `author: Ann Lee`, or `author: [Ann Lee, Bob Ray]`. With [`authors`](../reference/site-config.md#authors) in `site.yaml`, the post shows their photos and links to them. To make sure that every post has an author, a category, or a field of your own, see [Fields of your posts](../reference/site-config.md#fields-of-your-posts).

## Pagination

`posts_per_page` (default `10`) splits the blog index and tag pages. Set it to `0` to disable splitting.

| Route | When it exists |
| --- | --- |
| `/blog/` | `blog_path` is non-empty and `blog.html` exists |
| `/blog/page/N/` | More than `posts_per_page` published posts; `N` starts at 2 |
| `/tags/` | `tags.html` exists, and `blog_path` is non-empty, a post has a tag, or something on your site links to it |
| `/tags/<slug>/` | A published post uses the tag; `tag.html` exists |
| `/tags/<slug>/page/N/` | `paginate_tags: true` (default), `posts_per_page` > 0, and enough posts |
| `/category/<slug>/`, and pages like tags | `categories_path: category` is set, a published post has the category, and `category.html` exists |

Paginated pages receive the page's `posts` subset and a `paginator` map:

```text
{
  page, total_pages, total_items, per_page,
  first_url, last_url, prev_url, next_url,
  window: [{ page, url, current } or { gap: true }],
  pages: [{ page, url, current }]
}
```

`prev_url` and `next_url` are empty strings when there is no previous or next page. `window` is the short list to show: every page up to 9, else the first, the last, two either side of the current page, and one `gap` entry per skipped run. `pages` links every page; it is left out when the templates use `paginator.window` and never `paginator.pages`. Include `partials/pagination.html` in `blog.html` and `tag.html`. Paginated routes are written and listed in `sitemap.xml`; drafts are excluded.

## Tags

Tags come from `tags: [A, B]` plus an optional singular `tag: "C"`, which is appended when non-empty and not already present. Tag slugs are lowercase and URL-safe; tag pages are sorted alphabetically by tag name.

- `tags.html` gets `tags`: a list of `{name, slug, url, count}`.
- `tag.html` gets `tag`: `{name, slug, url, count}` plus the page's `posts` subset and `paginator`.
- `page.tag_links` on any content page is a list of `{name, slug, url}` for the page's tags.
- Tag pages live at `/tags/<slug>/`, or under the `tags_path` of `site.yaml`, and are included in the sitemap. Drafts never contribute tags.

## Categories

*New in 0.33*

Posts can name `categories: [News]` in their frontmatter. They get pages of their own once `site.yaml` says where:

```yaml title="site.yaml"
categories_path: category
```

- `/category/news/` lists the posts, newest first, and splits them into pages like tags do. Posts link to their categories.
- `category.html` gets `category`: `{name, slug, url, count}` plus the page's `posts` subset and `paginator`.
- `page.category_links` is a list of `{name, slug, url}`.
- There is no page with all categories. Link to the ones that you want in `nav`.

A blog that comes from WordPress keeps its addresses with `tags_path: tag` and `categories_path: category`. Templates of your own should then link to all tags with `{{ site.tags_url }}`; `redpen check` names those that still say `/tags/`.

## Topics

Topics group posts into editorial hubs. Configure them in `site.yaml`:

```yaml title="site.yaml"
topics:
  - slug: "systems"
    name: "Systems"
    tags: ["Performance", "Blood"]
  - slug: "design"
    name: "Design"
    tags: ["Design", "Accessibility"]
```

- Each topic collects published posts whose tags include **any** of its tags. Matching is case-sensitive and preserves post order (newest first).
- `slug` must be a safe relative path (no leading or trailing slash and no `.` or `..` segments). Invalid entries are skipped. An empty `name` defaults to the Title Case of the slug's last segment.
- Template context `topics` is available on the home page, pages with `list_posts: true`, and `/topics/`: a list of `{name, slug, url, count, tags}` where `url` is `/topics/<slug>/`.
- When `topics.html` exists, the build writes `/topics/` with a synthetic page (`Topics`, "Browse posts by topic") and `topics`.
- When `topic.html` exists, the build writes `/topics/<slug>/` for each topic with a synthetic page titled with the topic name, `topic` (`{name, slug, url, count, tags}`), `topics`, and the filtered `posts` summaries.
- Topic routes are added to the sitemap when rendered. Drafts are excluded. The `redpen new` scaffold does not configure topics by default.

## Archive and listing pages

Any page with `list_posts: true` receives:

- `posts`: all published post summaries, newest first
- `posts_by_year`: posts grouped by year
- `topics`: configured topic summaries

The home page always gets `posts`, `posts_by_year`, and `topics`. `posts_by_year` is a list of `{year, posts}` where `year` is a four-digit string; years sort descending, posts newest-first inside each year, and undated posts appear in a final `"Undated"` group.

An archive page using the default theme's `archive.html`:

```yaml title="content/pages/archive.md"
---
title: "Archive"
description: "All posts by year"
template: "archive.html"
list_posts: true
---
```

Listing pages are not paginated. `list_posts` always supplies all published summaries, and pagination applies only to the blog index and tag pages.

## Related posts

On a post page, `related` (also `page.related`) is a list of post summaries that share at least one tag with the current post:

- Score is the number of shared tags; only posts with score > 0 qualify.
- The current post is excluded.
- Order is score descending, date descending, slug ascending.
- The list is capped by `related_count` (default `3`).

## Series

Give posts a `series` string and an optional numeric `series_order` to group them:

```yaml
series: "Publishing on the open web"
series_order: 2
```

- `series` (also `page.series`) is every post in the same non-empty series, sorted by `series_order` (default `1000000`), then date ascending, then slug ascending.
- `series_name` is the series string; `has_series` is `true` when a series name is set and the list is non-empty.
- The default `post.html` renders a series box listing the series posts and marking the current page.

## Newer and older posts

Post pages receive `newer` and `older` in post-sort order. `newer` is the adjacent newer post summary and `older` is the adjacent older one. Either is `Null` at the ends. The default theme renders previous/next links with `rel="prev"` and `rel="next"`.

## Next

- [Writing content](writing.md)
- [Search](search.md)
- [SEO and agents](seo-and-agents.md)
- [Email and social media](sharing.md)
- [Frontmatter reference](../reference/frontmatter.md)
