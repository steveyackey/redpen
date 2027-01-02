---
title: "Site configuration"
description: "Every site.yaml key in redpen with its default value, scope, and behavior."
order: 3
updated: "2026-12-30"
---

`site.yaml` lives at the root of the site directory. It is optional (missing keys use defaults), and any unknown keys are preserved and exposed to templates as `site.<key>`. Missing keys never fail the build; malformed YAML does.

## Core settings

| Key | Default | Description |
| --- | --- | --- |
| `title` | `"My Site"` | Site name used in titles, header, feeds, JSON-LD |
| `description` | `""` | Site tagline, fallback meta description, feed description |
| `base_url` | `""` | Absolute address of the site, for example `https://use-redpen.dev`, or `https://example.com/team/` for a site [under a path](../guides/deploying.md#under-a-path). With a `?`, `#`, `..`, or two slashes in a row in it, links get no path, and `redpen check` tells you what to write. Used for canonical URLs, feeds, sitemap, `llms*.txt`, and absolute `page.permalink` |
| `url` | none | Alias for `base_url`; used only when `base_url` is absent |
| `author` | `""` | Feed managing editor and default author in JSON-LD; the publisher too, without `organization` |
| `language` | `"en"` | `<html lang>` and JSON-LD `inLanguage` |
| `languages` | none | Languages of the site, the main one first, such as `[en, de]`. An entry is a code or `{code: de, name: Deutsch}`. `redpen new translation` writes it. The main one is also `language`. A list of several has no effect before one of them has its folder in `content/translations/`, or when `posts_dir`, `pages_dir`, or `docs_dir` holds `content/translations/`. A list of one has none when `language` is another one. See [Translate your site](../guides/translations.md). New in 0.24 |
| `ui` | none | On a site with `languages`: words of redpen that you want otherwise, such as `search: Find`. The [names](template-context.md#words) are in the template context reference. New in 0.24 |

## Directories and paths

| Key | Default | Description |
| --- | --- | --- |
| `posts_dir` | `content/posts` | Markdown collection for posts |
| `pages_dir` | `content/pages` | Markdown collection for pages |
| `docs_dir` | `content/docs` | Docs collection root. Docs mode activates when this directory contains Markdown |
| `templates_dir` | `templates` | Template directory, loaded recursively |
| `static_dir` | `static` | Directory copied verbatim to the output root |
| `redpen` | none | The release that the site was last updated to, such as `0.21.0`. `redpen new` and `redpen update` write it, and an older redpen does not build the site. See [Updating](../guides/updating.md#the-version-in-siteyaml). New in 0.20 |
| `hooks` | none | Programs to run before and after a build: `before_build` and `after_build`, each a list of lines. Templates can't read them. See [Hooks](../guides/hooks.md). New in 0.19 |
| `output_dir` | `public` | Build output directory, relative to the site root; overridden by `-o OUT` |
| `blog_path` | `blog` | URL prefix for posts and the blog index. `""` disables the blog index and publishes posts at `/<slug>/` |
| `blog_title` | `Blog` | Title of the synthetic blog index page |
| `docs_path` | `docs` | URL prefix for docs pages (`/docs/...`) |
| `docs_title` | `Docs` | Docs index title and site docs label |
| `docs_sidebar` | `auto` | `full` lists every page in every sidebar; `section` lists only the current section's pages and links the others; `auto` is `full` up to 60 visible docs, then `section` if the templates use `section.collapsed` |
| `docs_versions` | none | Versions of the docs, the current one first, such as `["2.0", "1.0"]`. Older ones are in `<docs_dir>-versions/<name>/`. `redpen new version` writes it. See [Versions of your docs](../guides/versions.md). New in 0.22 |
| `docs_description` | `Documentation` | Fallback description for a synthetic docs landing page |
| `edit_url` | none | Where the files of the site are edited, such as `https://github.com/you/site/edit/main/`. Each docs page then links to its own file. See [Edit links](../guides/docs-sites.md#edit-links). New in 0.39 |
| `feed_path` | `feed.xml` | RSS output path relative to the output root; `""` disables the feed and empties `site.feed_url` |
| `excerpt_length` | `240` | Auto-excerpt maximum length in bytes; truncation happens on a word boundary |

## Content and navigation

| Key | Default | Description |
| --- | --- | --- |
| `drafts` | `false` | Include `draft: true` documents in builds. Intended for local preview only |
| `posts_per_page` | `10` | Blog and tag pagination page size. `0` disables splitting |
| `paginate_tags` | `true` | Paginate tag and category pages as well as the blog index |
| `tags_path` | `tags` | URL prefix for tag pages. `tag` keeps the addresses of a WordPress site: `/tag/<slug>/`. New in 0.33 |
| `categories_path` | empty | URL prefix for category pages, such as `category`. Empty makes none. Like `tags_path`, it can have letters, digits, `-`, `_`, `.`, and `/` between names. New in 0.33 |
| `related_count` | `3` | Maximum related posts shown on a post page |
| `toc` | `true` | Extract and expose table-of-contents data from `h2` through `h6` headings |
| `allow_raw_html` | `false` | Allow raw HTML in all Markdown for this build. Trusted content only; prefer per-page `raw_html: true` or shortcodes |
| `formulas` | `false` | *New in 0.40.* `true` draws TeX between dollar signs: [formulas](../guides/writing.md#formulas). For the whole site, with all its languages |
| `diagrams` | `false` | *New in 0.40.* `true` draws code in the language `mermaid`: [diagrams](../guides/writing.md#diagrams). For the whole site, with all its languages |
| `topics` | `[]` | Optional topic groups; see below |
| `organization` | none | The company, club, or project behind the site, for search engines: `name`, `url`, `logo`, and `same_as`. See [Who is behind the site](../guides/seo-and-agents.md#who-is-behind-the-site). New in 0.41 |
| `authors` | none | People who write for the site, with a photo and a link; see [Authors](#authors). New in 0.31 |
| `post_fields` | none | Fields that every post has: which are required, and what they may be; see [Fields of your posts](#fields-of-your-posts). New in 0.31 |

## Search and outputs

| Key | Default | Description |
| --- | --- | --- |
| `search_index` | `true` | Write `/search-index.json` and list it in `llms.txt` tools |
| `search_ui` | `false` | Emit `/search/` using `templates/search.html` with one small inline script. `true` in `redpen new` scaffolds and examples |
| `page_script` | `false` | Add the page script: instant search in a panel, copy buttons, and [a link to edit a page](../guides/performance.md#your-own-link-to-edit-a-page) that only you see (new in 0.41). See [Search on every page](../guides/search.md#search-on-every-page) |
| `allowed_scripts` | `[]` | Scripts of your own that `redpen audit` accepts: files as `/js/tabs.js`, or full `https://` addresses. See [Allow your own scripts](audit.md#allow-your-own-scripts) |
| `fingerprint` | not set | By default, pages load static files with a version, such as `/style.css?v=726a6ec954`. `true` loads them under content-hashed names in `/_assets/`, `false` by their plain addresses, as sites without this setting did before 0.27. See [Caching](../guides/performance.md#caching) |
| `phone_images` | `true` | Make smaller copies of wide images for phones. See [Smaller images for phones](../guides/performance.md#smaller-images-for-phones). New in 0.39 |
| `sitemap` | `true` | Write `sitemap.xml` |
| `robots` | `true` | Write `robots.txt` |
| `llms` | `true` | Write `llms.txt`, `llms-full.txt`, `llms-small.txt`, and per-section docs bundles |
| `markdown_mirrors` | `true` | Write a Markdown mirror next to every content page and set `page.markdown_url` |
| `headers_file` | `true` | Write `_headers` with security headers and content types |
| `allow_ai_crawlers` | `true` | `false` disallows every known AI crawler in `robots.txt`. Sets the default of the next two |
| `allow_ai_training` | `allow_ai_crawlers` | Whether crawlers that collect training text are allowed |
| `allow_ai_search` | `allow_ai_crawlers` | Whether crawlers that find pages for AI answers are allowed. See [robots.txt](../guides/seo-and-agents.md#robotstxt) |
| `image` | none | Social card for pages without their own `image`; a path from the site root or a URL |
| `image_alt` | none | Description of that image |

## Look and links

The default theme reads these. [Theming](../guides/theming.md#settings) has every setting and its values.

| Key | Default | Description |
| --- | --- | --- |
| `theme` | none | Colors, fonts, corners, widths, and layout |
| `nav` | docs, blog, tags | Links in the top bar and the menu: a list of `title` and `url` |
| `links` | `[]` | Links with an icon: a list of `title`, `url`, and `icon` |
| `footer` | none | `text`, and `links` with `title` and `url` |
| `logo` | none | A picture before the site's name |
| `icon` | `/favicon.svg` | The icon in the browser's tab |

`redpen check` and `redpen build` warn about a setting that the default theme does not know. The build still works, because a theme of your own may use other keys.

## Topics

`topics` is a list of groups. Each group has a `slug`, an optional `name`, and a list of `tags`:

```yaml title="site.yaml"
topics:
  - slug: "systems"
    name: "Systems"
    tags: ["Performance", "Blood"]
  - slug: "design"
    name: "Design"
    tags: ["Design", "Accessibility"]
```

- Matching is **case-sensitive** on tag names and collects posts whose tags include **any** group tag, preserving post order (newest first).
- `slug` must be a safe relative path: non-empty, no leading or trailing slash, and no `.` or `..` segments. Invalid entries are skipped.
- If `name` is empty, the Title Case of the slug's last segment is used.
- Each configured topic produces `{name, slug, url: "/topics/<slug>/", count, tags}` in the `topics` template context on the home page, pages with `list_posts: true`, and `/topics/`.
- `/topics/` renders when `templates/topics.html` exists; `/topics/<slug>/` renders when `templates/topic.html` exists. Both are added to the sitemap when rendered.
- `redpen new` does not add `topics` to the scaffold by default.

## Authors

*New in 0.31*

`author` is the name behind the site. When several people write posts, name each one in the frontmatter, and say once in `authors` who they are:

```yaml title="site.yaml"
authors:
  - name: Ann Lee
    image: /images/ann.jpg
    url: /about/ann/
  - name: Bob Ray
```

```yaml title="content/posts/hello.md"
author: Ann Lee                # or [Ann Lee, Bob Ray]
```

- `image` and `url` are optional: a path from the top of the site, or a full `https://` address. The default theme shows the photo and links the name.
- The name in the post has to be the same as in the list. One that isn't there shows without a photo and link.
- A post without `author` shows the `author` of the site.
- `same_as` has the full address of a profile elsewhere, or a list of them. Search engines use it to know who the person is. New in 0.41.
- Other keys of an entry, such as `role`, are there for your templates: `author_links` has the authors of a page, and `site.authors` the whole list.
- redpen makes no page for an author. Write one in `content/pages/`, and link to it with `url`.

## Fields of your posts

*New in 0.31*

`post_fields` names the fields that every post on your site has:

```yaml title="site.yaml"
post_fields:
  author:
    required: true
  category:
    required: true
    values: [News, Guides]
  reviewed_by:
```

- With `required: true`, a post can't leave the field out or empty.
- `values` lists what the field may be, in this spelling. When a post has a list there, each entry has to be one of them. For `author`, the names in `authors` are the values, unless you list others.
- A field with neither, such as `reviewed_by`, is only shown in the editor.

`redpen check` fails when a published post breaks a rule, and names the files. Run it before a deploy to keep such posts offline: `redpen build`, `serve`, and `edit` don't stop for them. Drafts, pages, docs, and translations are not checked.

The [editor](../guides/editor.md#fields-that-every-post-has) shows these fields on every post, and `redpen new post` writes a line for each.

## How config reaches templates

All `site.yaml` keys are available on `site`, including unknown keys. redpen also adds derived values:

| Context key | Value |
| --- | --- |
| `site.title`, `site.description`, `site.base_url`, `site.url`, `site.author`, `site.language` | Normalized core fields (`site.url` mirrors `base_url`) |
| `site.text_dir` | `"ltr"` or `"rtl"`, on a site with `languages` |
| `site.blog_path`, `site.blog_title`, `site.docs_path`, `site.docs_title`, `site.docs_description`, `site.docs_dir` | Path and label settings |
| `site.feed_url` | Absolute feed URL, or `""` when `feed_path` is empty |
| `site.has_docs` | `true` when docs mode is active (`docs_dir` contains Markdown) |
| `site.docs_url` | `/docs/` style base URL when `has_docs`, else `""` |
| `site.docs_nav` | The [sections of the docs](template-context.md#docs-navigation), when a template uses them |
| `site.search_index`, `site.search_ui`, `site.page_script` | Booleans |
| `site.page_script_tag` | The page script's `<script>` tag, when `page_script: true` |
| `site.home_url` | Absolute address of the home page, with a slash at the end |
| `site.image_url` | `image` as an absolute URL, or empty |
| `site.search_url`, `site.search_index_url` | `"/search/"` and `"/search-index.json"`. On pages of an [older version of the docs](../guides/versions.md), those of that version |
| `site.toc`, `site.allow_raw_html` | Booleans |
| `site.tags_path`, `site.tags_url`, `site.categories_path` | Where tag and category pages are. `site.tags_url` is `/tags/` by default |
| `site.posts_per_page`, `site.paginate_tags`, `site.related_count` | Numbers/boolean |

The `page`, list, and docs context values are documented in the [template context reference](template-context.md).

## Example: docs site

```yaml title="site.yaml"
title: "redpen"
description: "redpen is a static site generator written in Blood."
base_url: "https://use-redpen.dev"
author: "redpen contributors"
language: "en"

docs_dir: "content/docs"
docs_path: "docs"
docs_title: "Documentation"
docs_description: "Guides and reference for redpen."
pages_dir: "content/pages"

toc: true
blog_path: ""
feed_path: ""

search_index: true
search_ui: true
page_script: true
fingerprint: true

drafts: false
sitemap: true
robots: true
llms: true
markdown_mirrors: true
headers_file: true
allow_ai_crawlers: true
allow_raw_html: false
```

`blog_path: ""` turns off the blog index and publishes any posts at `/<slug>/`. Without posts, the site then has no `/tags/` page (unless something links to it). `feed_path: ""` disables RSS even if posts exist.

## Example: blog

```yaml title="site.yaml"
title: "Field Notes"
description: "Essays on fast, accessible, agent-friendly static sites."
base_url: "https://example.com"
author: "Avery Quinn"

blog_path: "blog"
blog_title: "Blog"
feed_path: "feed.xml"
posts_per_page: 10
paginate_tags: true
related_count: 3

topics:
  - slug: "systems"
    name: "Systems"
    tags: ["Performance", "Blood"]
  - slug: "design"
    name: "Design"
    tags: ["Design", "Accessibility"]
```

## Command-line overrides

- `redpen build -o OUT` and `redpen serve -o OUT` override `output_dir` for that run.
- `redpen build --drafts`, `redpen serve --drafts`, and `redpen search --drafts` include drafts without changing `site.yaml`.
- `redpen audit -o OUT` audits an alternate output directory while still reading `site.yaml` for `search_ui`.
- `redpen new` reads `posts_dir`, `pages_dir`, `docs_dir`, `docs_path`, and `blog_path` when creating content files.

## Next

- [CLI reference](cli.md)
- [Frontmatter reference](frontmatter.md)
- [Outputs reference](outputs.md)
- [Deploying](../guides/deploying.md)
