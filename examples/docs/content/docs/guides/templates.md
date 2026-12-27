---
title: "Templates and theme"
description: "Template expressions, filters, conditions, loops, includes with arguments, inheritance, and the default docs theme."
order: 3
---

Templates are HTML files in `templates/`. They can be extended, include partials, loop over lists and maps, and evaluate expressions with filters. Output is escaped by default unless a value is marked safe.

## Template syntax

- `{{ expression }}` prints an HTML-escaped value.
- `{{ expression | safe }}` prints trusted HTML without escaping.
- `{% if condition %}...{% elif ... %}...{% else %}...{% endif %}` branches.
- `{% for item in list %}...{% else %}...{% endfor %}` loops.
- `{% include "partials/card.html" %}` includes a partial.
- `{% extends "base.html" %}` and `{% block content %}...{% endblock %}` inherit a layout.
- `{% set name = expression %}` stores a local value.
- `{# comment #}` is removed from the output.

### Expressions and filters

Expressions support dotted paths (`page.title`), comparisons (`==`, `!=`, `<`, `<=`, `>`, `>=`), boolean operators (`and`, `or`, `not`), arithmetic (`+ - * / %`), text concatenation with `~`, membership with `in`, and indexing with `expr[key]`.

| Filter | Example | Result |
| --- | --- | --- |
| `default` | `{{ page.description \| default(site.description) }}` | Fallback when empty |
| `date` | `{{ page.date \| date("%B %e, %Y") }}` | Formatted date |
| `slugify` | `{{ page.title \| slugify }}` | ASCII lowercase slug |
| `sort` | `{{ tags \| sort }}` | Sorted list (optional key) |
| `where` | `{{ posts \| where("kind", "post") }}` | Filtered list of maps |
| `limit` | `{{ posts \| limit(5) }}` | First five items |
| `slice` | `{{ posts \| slice(1, 3) }}` | Three items from index 1 |
| `unique` | `{{ tags \| unique }}` | De-duplicated list |
| `items` | `{{ map \| items }}` | List of `{key, value}` maps |
| `json` | `{{ page.title \| json }}` | Quoted JSON string |
| `replace` | `{{ text \| replace("old", "new") }}` | Replaced text |
| `join` | `{{ page.tags \| join(", ") }}` | Joined list |
| `truncate` | `{{ page.excerpt \| truncate(120) }}` | Shortened text |
| `safe` | `{{ page.content \| safe }}` | Raw trusted HTML |

{{< callout type="danger" title="Never print raw values inside JSON-LD" >}}
`<script type="application/ld+json">` is raw text. Emit every value with `{{ value | json | replace("<", "\\u003c") | safe }}` so quotes are escaped and `</script>` can never break out.
{{< /callout >}}

### Loops over maps

`items` turns a map into a list of `{key, value}` entries, and map loops yield key/value pairs directly:

```html
{% for entry in site | items %}
  <li>{{ entry.key }}: {{ entry.value }}</li>
{% endfor %}

{% for key, value in seo_meta %}
  <meta name="{{ key }}" content="{{ value }}">
{% endfor %}
```

### Includes with arguments

Pass values to a partial with `with`, and start from an empty context with `only`:

```html
{% include "partials/card.html" with title=page.title, count=3 %}
{% include "partials/badge.html" with label=tag.name only %}
```

## The default docs layout

The theme's docs templates are small and composable:

| Template | Purpose |
| --- | --- |
| `base.html` | Document head, SEO meta, JSON-LD slot, header, footer, main container |
| `doc.html` | Docs page: sidebar, breadcrumbs, article, TOC, pager, `TechArticle` JSON-LD |
| `docs.html` | Docs landing page with section and page cards |
| `partials/docs-sidebar.html` | Sticky desktop sidebar and `<details>` mobile menu |
| `partials/toc.html` | Renders `page.toc_html` when `page.has_toc` is true |
| `partials/pagination.html` | Numbered pagination for blog and tag indexes |
| `post.html` | Post article with TOC, series box, related posts, and newer/older links |
| `search.html` | Search form, server-rendered catalog, and a small progressive enhancement |

## Docs page context

Every docs page receives these values in addition to the normal `page` fields:

| Key | Type | Meaning |
| --- | --- | --- |
| `page.is_doc` | bool | True for docs pages |
| `page.doc_section` | str | Section slug (`""` for the root section) |
| `page.breadcrumbs` | list | `{title, url}` crumbs from Docs to the current page |
| `docs_nav` | list | Sections with `title`, `slug`, `url`, and `pages` |
| `prev_doc`, `next_doc` | map or null | Adjacent pages in sidebar order |
| `page.has_toc`, `page.toc_html`, `page.toc` | any | Table-of-contents data and HTML |

`docs_nav` items carry `title`, `label`, `url`, `description`, `order`, and `current`, so the sidebar can mark the active page with `aria-current="page"`.

## Keeping examples in sync

`theme/` is canonical. After editing `theme/static/style.css` or `theme/templates/`, run:

```bash
scripts/sync-theme.sh
scripts/sync-theme.sh --check
```

The script regenerates `theme/templates/partials/styles.html` from `theme/static/style.css` and copies `theme/templates` and `theme/static` into `examples/blog` and `examples/docs`. The `--check` mode exits non-zero when any copy has drifted.

## Theme tokens

Colors are CSS custom properties with light and dark values (`--bg`, `--surface`, `--text`, `--muted`, `--border`, `--accent`, `--code-bg`). Components reuse them, including callouts, pagination, the docs sidebar, and the search form.

{{< callout type="tip" title="Prefer an external stylesheet?" >}}
`base.html` inlines `partials/styles.html`. Replace the include with `<link rel="stylesheet" href="/style.css">` and keep `static/style.css` if you would rather cache CSS separately.
{{< /callout >}}
