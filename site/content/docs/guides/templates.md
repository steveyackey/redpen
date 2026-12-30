---
title: "Templates"
description: "Template syntax, autoescaping, includes, inheritance, filters, the default theme layout, and safe JSON-LD output."
order: 4
updated: "2026-12-27"
---

Templates are `.html` files under `templates/`, loaded recursively. A template's name is its path relative to that folder: `base.html`, `partials/header.html`, `post.html`. redpen parses every template once into a cached AST and reuses it for every page.

For the complete grammar, filter list, and error behavior, see the [template syntax reference](../reference/template-syntax.md). For every variable and list shape a template can use, see the [template context reference](../reference/template-context.md).

## A minimal page template

```html title="templates/page.html"
{% extends "base.html" %}
{% block content %}
<article class="page">
  <h1>{{ page.title }}</h1>
  {% if page.description %}<p class="lead">{{ page.description }}</p>{% endif %}
  <div class="prose">{{ page.content }}</div>
  {% if page.markdown_url %}
  <p><a href="{{ page.markdown_url }}">Read as Markdown</a></p>
  {% endif %}
</article>
{% endblock %}
```

`{{ page.title }}` is HTML-escaped. `{{ page.content }}` prints trusted rendered HTML without escaping because `page.content` is stored as a `Raw` value. If you add `| safe` to an ordinary string, you are responsible for its safety.

## Core syntax

| Construct | Example | Notes |
| --- | --- | --- |
| Output | `{{ page.title }}` | HTML-escaped unless the value is `Raw` or filtered with `safe`/`raw` |
| Comment | `{# hidden note #}` | Removed from output |
| Condition | `{% if page.is_post %}…{% elif page.draft %}…{% else %}…{% endif %}` | Falsy: empty string/list/map, `0`, `false`, `Null` |
| Loop | `{% for post in posts %}…{% else %}…{% endfor %}` | `loop.index`, `loop.index0`, `loop.first`, `loop.last`, `loop.length` |
| Map loop | `{% for key, value in map_expr %}…{% endfor %}` | Iterates in insertion order |
| Set | `{% set canonical = page.permalink %}` | Adds or replaces a context variable for the rest of the render |
| Include | `{% include "partials/post-card.html" %}` | Renders in the current context |
| Include with args | `{% include "partials/card.html" with title=page.title, count=3 %}` | Arguments are evaluated in the caller's context |
| Isolated include | `{% include "partials/meta.html" with page=page only %}` | `only` starts from an empty context |
| Inheritance | `{% extends "base.html" %}` + `{% block content %}…{% endblock %}` | Child blocks override same-named parent blocks |
| Raw block | `{% raw %}{{ not evaluated }}{% endraw %}` | Emits text literally |
| Whitespace trim | `{{- value -}}`, `{%- if x -%}` | Trims adjacent whitespace |

Loop bodies have no `break` or `continue`; shape the list first with `limit`, `slice`, `where`, or `sort`. Includes and inheritance share a nesting limit of 64.

With `extends`, the parent template renders and child `{% block %}` bodies replace matching blocks. Parent content outside blocks renders normally; non-block content in a child that extends another template is not rendered. Blocks can nest.

## Expressions and filters

Expressions support:

- Dotted paths and indexing: `page.title`, `post.tag_links[0].url`, `expr[index]` for list indexes and map keys.
- String, number, boolean, and `null` literals.
- Comparison with `== != < <= > >=`, and logic with `and`, `or`, `not`.
- Arithmetic with `+ - * / %`, parentheses, and unary minus.
- `~` to join text, and `in` to test list membership or a substring.

Filters chain with `|` and bind tightly:

```html
{{ page.description | default(site.description) }}
{{ page.date_iso | date("%B %e, %Y") }}
{{ page.tags | sort | join(", ") }}
{{ posts | where("kind", "post") | limit(5) }}
{{ site.base_url ~ page.url }}
```

| Filter | What it does |
| --- | --- |
| `safe`, `raw` | Mark a value as trusted HTML so it prints unescaped |
| `escape` | HTML-escape a value |
| `default(x)` | Use `x` when the value is falsy |
| `length` | List/map count or string length |
| `upper`, `lower`, `trim` | Case conversion and whitespace trimming |
| `join(sep)` | Join a list with a separator |
| `reverse`, `first`, `last` | List utilities |
| `replace(a, b)` | Replace every occurrence in a string |
| `split(sep)` | Split a string into a list |
| `urlencode` | Percent-encode for URLs |
| `json` | Compact JSON value, returned as trusted output |
| `truncate(n)` | Cut to `n` bytes on a character boundary and append `…` |
| `date(fmt?)` | Parse and format a date; defaults to `%B %e, %Y` |
| `slugify` | Lowercase slug with separators collapsed to one hyphen |
| `sort(key?)`, `sort_by(key?)` | Stable ascending sort, optionally by a field path |
| `limit(n)` | First `n` list items or string characters |
| `slice(start, len?)` | Slice a list or string |
| `where(key, value?)` | Filter a list of maps by field value or truthiness |
| `unique` | De-duplicate a list, preserving order |
| `items` | Convert a map to `{key, value}` entries; lists pass through |

> **Tip:** Filters bind tighter than arithmetic and comparisons. Parenthesize when mixing operators, filters, and comparisons, for example `(posts | length) == 1`.

Inside a `for` loop, `loop.index` is 1-based, `loop.index0` is 0-based, and `loop.first`, `loop.last`, and `loop.length` describe the iteration. Missing variables resolve to `Null` and print empty rather than failing the build; unknown filters and malformed tags are template errors reported with a line number.

## The default theme

`redpen new` gives a site a copy of the default theme. Before you edit a template, see if a [setting in `site.yaml`](theming.md#settings) does what you want.

| Template | Purpose |
| --- | --- |
| `base.html` | Head, SEO meta, JSON-LD, skip link, header/footer includes, main landmark |
| `index.html` | Hero, features, home page content, latest posts, topics |
| `blog.html` | Post list with pagination |
| `post.html` | Article, series box, TOC, related posts, newer/older navigation |
| `page.html` | Standalone page with optional TOC |
| `doc.html` | Docs page with sidebar, breadcrumbs, TOC, pager, `TechArticle` JSON-LD |
| `docs.html` | Docs landing page: extends `doc.html` and adds section and page cards |
| `archive.html` | Optional archive page grouped by year |
| `topics.html`, `topic.html` | Optional topic index and topic post lists |
| `tag.html`, `tags.html` | Tag post list and tag cloud |
| `search.html` | List of all pages, plus the search script |
| `404.html` | Not-found page with `noindex` |
| `partials/header.html`, `partials/footer.html` | The top bar and the footer |
| `partials/nav-links.html`, `partials/icon-links.html` | The links in the top bar and the menu |
| `partials/menu.html`, `partials/menu-section.html` | The menu on small screens |
| `partials/icon.html` | Icons by name: `{% include "partials/icon.html" with name="github" %}` |
| `partials/look.html`, `partials/font.html` | Styles from `theme` in `site.yaml` |
| `partials/custom-head.html`, `partials/custom-top.html`, `partials/custom-bottom.html` | Empty files for [your own pieces](theming.md#your-own-pieces) |
| `partials/post-card.html` | Reusable post summary card |
| `partials/toc.html` | Renders `page.toc_html` when `page.has_toc` is true |
| `partials/pagination.html` | Previous/next and numbered paginator links |
| `partials/docs-sidebar.html` | Docs sidebar from `docs_nav` with `aria-current` |
| `partials/page-script.html`, `partials/search-panel.html` | The page script and the search panel, with `page_script: true` |
| `partials/styles.html` | Loads `/style.css` |

See [Theming](theming.md) for layout structure, CSS tokens, and keeping copies in sync.

## JSON-LD escaping

`<script type="application/ld+json">` is raw text: HTML entities are not decoded inside it. Emit every value with the JSON filter, neutralize `<` so `</script>` can never break out of the data block, and mark the result safe:

```html
<script type="application/ld+json">
{"@context":"https://schema.org","@type":"TechArticle","headline":{{ page.title | json | replace("<", "\\u003c") | safe }}}
</script>
```

{{< callout type="danger" title="Never print raw values inside JSON-LD" >}}
Do not emit `{{ value }}` or `{{ value | json }}` by itself inside a JSON-LD script. Always chain `| json | replace("<", "\\u003c") | safe` (or the equivalent escaped pattern) so quotes and markup are handled safely. `redpen audit` checks that every JSON-LD block parses as JSON, but it cannot catch semantic schema mistakes.
{{< /callout >}}

## Next

- [Template syntax reference](../reference/template-syntax.md)
- [Template context reference](../reference/template-context.md)
- [Theming](theming.md)
- [Docs sites](docs-sites.md)
