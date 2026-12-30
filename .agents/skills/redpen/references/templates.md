# Templates and themes

Before you edit a template, try the smaller steps in **Change the look** in `SKILL.md`.

## Syntax

Templates live in `templates/` (loaded recursively; names are relative paths like `base.html`, `partials/header.html`). Syntax:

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
| `where(key, value?)` | `{{ pages \| where("draft") }}` | List of maps filtered by field `key` equals `value` (truthy when omitted) |
| `unique` | `{{ tags \| unique }}` | De-duplicate list preserving order |
| `items` | `{{ map \| items }}` | Map → list of `{key, value}` maps; list unchanged |

Filters bind tightly (`posts | length == 1` works; parenthesize when mixing operators/filters/comparisons). In string literals only `\n \r \t \\ \" \'` are escapes (`"\\u003c"` yields `\u003c`). There are no list/dict literals in templates.

## Values in templates

- `site`: every `site.yaml` key plus `title`, `description`, `base_url`, `url`, `author`, `language`, `blog_path`, `blog_title`, `docs_path`, `feed_url` (absolute, or empty), `has_docs`, `docs_url`, `docs_title`, `search_index`, `search_ui`, `toc`, `allow_raw_html`, `topics` (list when configured).
- `page`: frontmatter extras plus `title`, `description`, `slug`, `url` (root-relative, trailing slash), `permalink` (absolute), `content` (trusted HTML, Raw), `excerpt`, `date_iso`, `date_rfc3339`, `date_rfc822`, `date_human`, `updated` (ISO or empty), `reading_time`, `word_count`, `draft`, `kind` (`"post"`/`"page"`/`"doc"`), `is_post`, `tags`, `tag_links` (`{name, slug, url}`), `categories`, `markdown_url` (`/blog/<slug>/index.md` or empty), `source`, `toc`, `toc_html` (Raw), `has_toc`; docs pages add `is_doc`, `doc_section`, `doc_section_title`, `order`, `breadcrumbs` (`[{title, url}]`). Arbitrary extras (`readTime`, `tagColor`, …) stay on `page.<key>`.
- `posts`: post summaries on `index.html`, `blog.html`, `tag.html`, and `list_posts: true` pages (paginated subset on blog/tag; all published posts on `list_posts` pages): `title`, `description`, `slug`, `url`, `permalink`, `excerpt`, `date_*`, `reading_time`, `word_count`, `draft`, `tags`, `tag_links`, `categories`, `kind`.
- `posts_by_year`: `{year, posts: [summaries]}` list on home, `list_posts: true` pages, and archive pages; years desc, posts newest-first.
- `topics`: `{name, slug, url, count, tags}` list on home, `list_posts: true` pages, and `/topics/` (`topics.html`); `topic` on `/topics/<slug>/` (`topic.html`) `{name, slug, url, count}` plus `tags` and filtered `posts`.
- `paginator`: on paginated blog/tag pages — see below.
- `related`, `series`, `series_name`, `has_series`: on `post.html`.
- `docs_nav` / `docs_sections`: sections `{title, slug, url, collapsed, pages: [{title, label, url, description, order, current}]}`; `prev_doc` / `next_doc` on docs pages; `docs` count on the docs index. Section `url` is the section `index.md` URL when present, else its first visible doc URL.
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

## Theme files

- `templates/`: `base.html`, `index.html`, `blog.html`, `post.html`, `page.html`, `doc.html`, `docs.html`, `archive.html`, `topics.html`, `topic.html`, `search.html`, `tag.html`, `tags.html`, `404.html`, partials `header.html`, `footer.html`, `post-card.html`, `toc.html`, `pagination.html`, `docs-sidebar.html`, `menu.html`, `menu-section.html`, `nav-links.html`, `icon-links.html`, `icon.html` (icons by name), `scheme-switch.html`, `look.html` (styles from `theme:`), `font.html`, `page-script.html`, `search-panel.html`, `custom-*.html`, `styles.html`. `archive.html` groups `posts_by_year` by year with `<time>` and post links; `topics.html`/`topic.html` render only when present and topics are configured.
- A theme provides `doc.html`, `docs.html`, `partials/docs-sidebar.html`, `partials/toc.html`, `partials/pagination.html`, `partials/styles.html`, plus `search.html`. `base.html` header links Docs when `site.has_docs`; the header links Search when enabled. `docs.html` extends `doc.html` and fills its `doc_extra` block with the section cards. Docs pages emit `TechArticle` + `BreadcrumbList` JSON-LD (escaped like all JSON-LD).
- **Theme templates:** optional `archive.html`, `topics.html`, `topic.html`; theme CSS + scaffold CSS style `.code-frame`/`.code-title`, `.link-card`, `.cards`, `.card`, `.steps`.
- `base.html` owns the document head (title, description, canonical, favicon, RSS + Markdown alternates, Open Graph, Twitter card, article meta, JSON-LD), the skip link, header/footer includes, and `<main id="main">`. Each page template provides exactly one `<h1>` inside `{% block content %}`.
- `static/style.css` is the stylesheet (system fonts, light/dark via `light-dark()`, focus-visible, post cards, tags, prose, docs sidebar/TOC layout, callouts, figures, details, kbd, code frames `.code-frame`/`.code-title`, link cards `.link-card`, card grids `.cards`/`.card`, `.steps` counters, pagination, related/series, archive/topics, search page). In a new site, `partials/styles.html` links `/style.css`.
- `static/favicon.svg` is linked as `/favicon.svg`; every site needs it.
- Accessibility/SEO checklist for template changes: `<html lang>`, charset, viewport, single `<h1>`, landmarks (`header`/`nav`/`main`/`footer`), skip link, `:focus-visible`, contrast in both schemes, `aria-label` on navs/tag lists, `aria-current="page"` in docs sidebar, `rel="prev"`/`rel="next"` on docs pager, `aria-hidden` on decorative separators, canonical + meta description on every page, `noindex` on 404, no executable JS except the single `/search/` exception when `search_ui: true`, no third-party requests.
