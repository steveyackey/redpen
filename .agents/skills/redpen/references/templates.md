# Templates and themes

Before you edit a template, try the smaller steps in **Change the look** in `SKILL.md`.

Contents:

- How templates fit together
- Override one part, or everything
- Syntax
- Values in templates
- JSON-LD
- Editing the theme

## How templates fit together

- The site holds its own copy of every template, in `templates/`. redpen has no hidden second copy to fall back to: `redpen check` names a missing `index`, `post`, `page`, `doc`, or `search` template. A missing `base.html`, or a missing partial that a page includes, stops the build. Without `blog.html`, `tag.html`, `tags.html`, or `404.html` those pages are left out without a message.
- The kind of page picks the template: `post.html`, `page.html`, `doc.html`, `index.html` for the home page, `blog.html`, `tag.html`, and so on. A page picks another with `template: "landing.html"` in its frontmatter.
- Those extend `base.html` and fill its blocks: `content` (the page), `head` (extra tags in `<head>`), and `main_class` (the classes of `<main>`). `doc.html` adds `doc_extra`, below the text.
- Classes of the theme to reuse: `container-wide` (as wide as the top bar), `lead`, `prose` (styled Markdown), `button`, `button secondary`, `section`, `section-head`, `cards`.
- Partials are pieces that templates `include`, such as `partials/header.html`. A new file in `partials/` can be included at once.
- `redpen update-theme` updates the templates nobody edited, and leaves the others. So change as few files as you can, and prefer new files to edited ones.

## Override one part, or everything

| You want to change | Do this |
| --- | --- |
| Add something to `<head>`, above the header, or above the footer | Fill `partials/custom-head.html`, `custom-top.html`, or `custom-bottom.html`. They are empty for you |
| One piece, such as the footer | Edit that partial alone |
| A page of its own kind, such as a landing page | Add a template that extends `base.html`, and name it in the page's frontmatter |
| Something on every page of one kind, such as a line under each post | Put it in a partial of your own, and add one `include` line to `post.html`, `page.html`, or `doc.html` |
| Something below the text of one docs page | Add a template that extends `doc.html` and fills `doc_extra`, as `docs.html` does. `page.html` and `post.html` have no such block: filling `content` replaces the whole page |
| Everything | Replace the templates with yours. See **Editing the theme** for what they must keep |

A landing page with a partial of its own, `templates/landing.html`:

```html
{% extends "base.html" %}
{% block main_class %}container container-wide{% endblock %}
{% block content %}
<h1>{{ page.title }}</h1>
{% if page.lead %}<p class="lead">{{ page.lead }}</p>{% endif %}
<ul>{% for row in page.hours %}<li>{{ row.days }}: {{ row.time }}</li>{% endfor %}</ul>
<div class="prose">{{ page.content }}</div>
{% include "partials/signup.html" with label=page.signup_label %}
{% endblock %}
```

```html
{# templates/partials/signup.html #}
<p><a class="button" href="/signup/">{{ label | default("Sign up") }}</a></p>
```

```yaml
---
title: "Get started"
description: "Start in five minutes."
template: "landing.html"
lead: "Any extra key here is `page.lead` in the template."
signup_label: "Join"
hours:
  - {days: "Monday to Friday", time: "9 to 17"}
---
```

## Syntax

- `{{ expr }}` — HTML-escaped output. `{{ expr | safe }}` / `| raw` — unescaped. `Value.Raw` (e.g. `page.content`, `page.toc_html`, `| json` output) prints raw.
- `{# comment #}`; `{% raw %}…{% endraw %}`; whitespace trim `{{-`, `-}}`, `{%-`, `-%}`.
- `{% if expr %}…{% elif expr %}…{% else %}…{% endif %}`
- `{% for post in posts %}…{% else %}…{% endfor %}` — `loop.index` (1-based), `loop.index0`, `loop.first`, `loop.last`, `loop.length`. Maps: `{% for key, value in map_expr %}` (insertion order) or `{% for x in map_expr %}` (values). No `break`/`continue`.
- `{% set x = expr %}` — adds `x` to the context for the rest of the render.
- `{% include "partials/post-card.html" %}` — renders in the current context (loop variables visible). With arguments: `{% include "partials/card.html" with title=page.title, count=3 %}` overlays argument expressions (evaluated in caller context) on a shallow copy; trailing `only` starts from an empty context: `{% include "partials/meta.html" with page=page only %}`.
- `{% extends "base.html" %}` + `{% block content %}…{% endblock %}` — child blocks override parent defaults; content outside blocks in a child is ignored; blocks can be nested.

Expressions: dotted paths (`page.title`, `site.title`, `post.date_human`, `tag.name`, `loop.index`), string/number/bool/`null` literals, `== != < <= > >=`, `and or not`, parentheses, filters. Operators: arithmetic `+ - * / %` on numbers (with unary minus; `%`/`*`/`/` before `+`/`-`), `~` concatenates as text, `x in y` (list membership or substring in string), `expr[index]` (list `u64` index or map string key; missing → `Null`). Unknown names resolve to `Null` and print empty (no strict mode — typos silently render empty; unknown filters are errors); truthiness is empty string/list/map/0/null = false. Template inheritance/include nesting is capped at depth 64.

Filters: `safe`, `raw`, `escape`, `default(x)`, `length`, `upper`, `lower`, `trim`, `join(sep)`, `reverse`, `first`, `last`, `replace(a, b)`, `split(sep)`, `urlencode`, `json`, `truncate(n)`, and:

| Filter | Example | Behavior |
| --- | --- | --- |
| `date(fmt?)` | `{{ page.date_iso \| date("%B %e, %Y") }}` | Parse stored dates / ISO / RFC3339 / RFC822 / human text; format with `std.time.format_civil` directives (`%Y %B %d %e %H %M %a %b` …); no arg → `%B %e, %Y`; invalid/empty returns input |
| `slugify` | `{{ title \| slugify }}` | ASCII lowercase slug |
| `sort(key?)`, `sort_by(key?)` | `{{ posts \| sort("title") }}` | Stable ascending sort; no key compares text; with key path compares that field as text/number |
| `limit(n)` | `{{ posts \| limit(5) }}` | First `n` list items or first `n` string chars |
| `slice(start, len?)` | `{{ posts \| slice(1, 3) }}` | List/string slice |
| `where(key, value?)` | `{{ posts \| where("kind", "post") }}` | List of maps filtered by field `key` equals `value` (truthy when omitted) |
| `unique` | `{{ tags \| unique }}` | De-duplicate list preserving order |
| `items` | `{{ map \| items }}` | Map → list of `{key, value}` maps; list unchanged |

Filters bind tightly (`posts | length == 1` works; parenthesize when mixing operators/filters/comparisons). In string literals only `\n \r \t \\ \" \'` are escapes (`"\\u003c"` yields `\u003c`). There are no list/dict literals in templates.

## Values in templates

- `site`: every `site.yaml` key plus `title`, `description`, `base_url`, `url`, `author`, `language`, `blog_path`, `blog_title`, `docs_path`, `feed_url` (absolute, or empty), `has_docs`, `docs_url`, `docs_title`, `search_index`, `search_ui`, `toc`, `allow_raw_html`, `topics` (list when configured).
- `page`: frontmatter extras plus `title`, `description`, `slug`, `url` (root-relative, trailing slash), `permalink` (absolute), `content` (trusted HTML, Raw), `excerpt`, `date_iso`, `date_rfc3339`, `date_rfc822`, `date_human`, `updated` (ISO or empty), `reading_time`, `word_count`, `draft`, `kind` (`"post"`/`"page"`/`"doc"`), `is_post`, `tags`, `tag_links` (`{name, slug, url}`), `categories`, `markdown_url` (`/blog/<slug>/index.md` or empty), `edit_page_url` (where the file is edited in the repository, or empty), `source`, `toc`, `toc_html` (Raw), `has_toc`; docs pages add `is_doc`, `doc_section`, `doc_section_title`, `order`, `breadcrumbs` (`[{title, url}]`). Arbitrary extras (`readTime`, `tagColor`, …) stay on `page.<key>`.
- `posts`: post summaries on `index.html`, `blog.html`, `tag.html`, and `list_posts: true` pages (paginated subset on blog/tag/category; all published posts on `list_posts` pages). Each has the post's whole frontmatter (`image`, `image_alt`, `author`, your own fields) plus `title`, `description`, `slug`, `url`, `permalink`, `excerpt`, `date_*`, `reading_time`, `word_count`, `draft`, `tags`, `tag_links`, `author_links`, `categories`, `kind`, `updated`, `image_url` (absolute), and `category_links` with `categories_path`. No text.
- `category.html` gets `category` (`{name, slug, url, count}`), `posts`, `paginator`. Link to all tags with `{{ site.tags_url }}`, not `/tags/`.
- `author_links`: beside `page`, not in it: who wrote the page, or `site.author`; `{name, url, image, permalink}` and the other keys of their entry in `authors`. `url` and `image` can be empty. Items of post lists have their own.
- `posts_by_year`: `{year, posts: [summaries]}` list on home, `list_posts: true` pages, and archive pages; years desc, posts newest-first.
- `topics`: `{name, slug, url, count, tags}` list on home, `list_posts: true` pages, and `/topics/` (`topics.html`); `topic` on `/topics/<slug>/` (`topic.html`) `{name, slug, url, count, tags}` plus filtered `posts`.
- `paginator`: on paginated blog/tag pages — see below.
- `related`, `series`, `series_name`, `has_series`: on `post.html`.
- `docs_nav` / `docs_sections`: sections `{title, slug, url, collapsed, pages: [{title, label, url, description, order, current}]}` (`method` too on the pages of an API); `prev_doc` / `next_doc` on docs pages; `docs` count on the docs index. Section `url` is the section `index.md` URL when present, else its first visible doc URL.
- The fixed words of the theme are `{{ ui.search }}`, `{{ ui.next }}`, and so on; all names are at <https://use-redpen.dev/docs/reference/template-context/#words>. Use them in a template of a site with `languages`, so that they change with the language. Such a site also has `site.text_dir` (`ltr`/`rtl`), `languages` (`[{code, name, dir, url, current, translated}]`), and `hreflang` (`[{code, url}]`). The theme shows the menu with `{% if languages %}{% include "partials/language-menu.html" %}{% endif %}` in `partials/header.html`. In CSS, write `margin-inline-start` rather than `margin-left`, so that right-to-left languages work.
- With `docs_versions`, docs pages have `page.docs_version`, `page.docs_versions` (`[{name, url, current, latest, same_page}]`, current docs first), and on old pages `page.newer_docs` (one such item). The theme shows them with `{% if page.docs_versions %}{% include "partials/version-menu.html" %}{% endif %}` in `doc.html`. Use `site.search_url` instead of `/search/`, so that search stays in the version.
- `tags` (`tags.html`): list of `{name, slug, url, count}`; `tag` (`tag.html`): current `{name, slug, url, count}`.
- `newer` / `older` (`post.html`): adjacent post summaries or `Null`.
- Synthetic pages (`blog.html`, `tags.html`, `tag.html`, `topics.html`, `topic.html`, `404.html`, home without `index.md`) have `title`, `description`, `url`, `content` (Raw empty), `is_post` (false) and `permalink` — no `markdown_url`/`date_*`. Use `| default(...)` for descriptions. The synthetic blog page title comes from `blog_title`; a topic page has the topic's name as title and "Posts tagged …" as description.
- `search.html` gets a server-rendered static catalog of indexed entries: `search_entries`, a list of `{title, url, kind, description, section}`, and `search_script`, the page's one inline script. Print it as `<script>{{ search_script | safe }}</script>`, unchanged.

- `paginator`: `{page, total_pages, total_items, per_page, first_url, last_url, prev_url, next_url, window: [{page, url, current} or {gap: true}], pages: [{page, url, current}]}`; `prev_url`/`next_url` are `""` when absent. `window` is the short list to show: every page up to 9, else the first, the last, two either side of the current page, and one `gap` entry per skipped run. `pages` links every page; it is left out when the templates use `paginator.window` and never `paginator.pages`. Include `partials/pagination.html` on `blog.html` and `tag.html`.

## JSON-LD (and why the chain is long)

`<script type="application/ld+json">` is raw text: HTML entities are **not** decoded inside it. Emit values with:

```html
{{ page.title | json | replace("<", "\\u003c") | safe }}
```

`| json` produces a quoted, JSON-escaped Raw string; `replace` turns `<` into `\u003c` so `</script>` can never break out; `| safe` prints it unescaped. Never write `{{ value }}` (HTML-escaped) or `{{ value | json }}` without the `<` replacement inside JSON-LD. `base.html` emits `BlogPosting` for `page.is_post`, `TechArticle` + `BreadcrumbList` for docs, and `WebSite` on the home page.

## Editing the theme

- `partials/styles.html` loads the stylesheet. In a new site it links `/style.css`. If it holds a `<style>` instead, a change to `static/style.css` does nothing there.
- `topics.html` and `topic.html` render only when they exist and `topics` is configured. `archive.html` is for a page with `list_posts: true`.
- `partials/icon.html` holds the icons by name; `partials/look.html` turns the `theme:` settings into styles.
- A docs site needs `doc.html`. `docs.html` extends it and fills its `doc_extra` block with the section cards. Search needs `search.html`.
- `base.html` owns the document head and `<main id="main">`. Each page template provides exactly one `<h1>` inside `{% block content %}`.
- Shortcodes rely on these classes in the stylesheet: `.callout`, `.figure`, `.details`, `.code-frame`/`.code-title`, `.link-card`, `.cards`/`.card`, `.steps`. Keep them when you replace it.
- `static/favicon.svg` is linked as `/favicon.svg`; every site needs it.
- Accessibility/SEO checklist for template changes: `<html lang>`, charset, viewport, single `<h1>`, landmarks (`header`/`nav`/`main`/`footer`), skip link, `:focus-visible`, contrast in both schemes, `aria-label` on navs/tag lists, `aria-current="page"` in docs sidebar, `rel="prev"`/`rel="next"` on docs pager, `aria-hidden` on decorative separators, canonical + meta description on every page, `noindex` on 404, no executable JS except the single `/search/` exception when `search_ui: true`, no third-party requests.
