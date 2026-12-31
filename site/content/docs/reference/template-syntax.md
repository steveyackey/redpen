---
title: "Template syntax"
description: "Reference for redpen templates: output, autoescaping, statements, operators, filters, loops, includes, inheritance, and errors."
order: 4
updated: "2026-12-27"
---

Templates are `.html` files under the `templates_dir` (default `templates/`). redpen loads every `.html` file recursively; a template's name is its path relative to that directory (`base.html`, `partials/toc.html`). Each template is parsed once into an AST and reused for every page.

## Output and escaping

| Syntax | Behavior |
| --- | --- |
| `{{ expression }}` | Evaluates the expression and HTML-escapes the text |
| `{{ expression \| safe }}` or `\| raw` | Prints the text without escaping |
| `{{ value }}` where the value is `Raw` | Prints unescaped (for example `page.content`, `page.toc_html`) |
| `{# comment #}` | Removed from output |
| `{% raw %}...{% endraw %}` | Emits the enclosed text literally without evaluating tags |
| `{{-`, `-}}`, `{%-`, `-%}` | Trim adjacent whitespace on that side of the tag |

Autoescaping is always on for ordinary values. `| safe` and `| raw` are explicit trust decisions; only use them for trusted HTML, pre-escaped strings, or values flowing through `json` in a JSON-LD block.

```html
<h1>{{ page.title }}</h1>
{% if page.description %}<p class="lead">{{ page.description }}</p>{% endif %}
<div class="prose">{{ page.content }}</div>
```

## Statements

| Statement | Syntax | Notes |
| --- | --- | --- |
| Condition | `{% if cond %}...{% elif cond %}...{% else %}...{% endif %}` | `elif` and `else` are optional; any number of `elif` branches |
| Loop | `{% for item in list %}...{% else %}...{% endfor %}` | `else` renders when the sequence has no items |
| Map loop | `{% for key, value in map %}...{% endfor %}` | Iterates a map in insertion order; one variable iterates values |
| Set | `{% set name = expression %}` | Adds or replaces a variable in the current context |
| Include | `{% include "partials/card.html" %}` | Renders the named template in the current context |
| Include with args | `{% include "partials/card.html" with title=page.title, count=3 %}` | Arguments are evaluated in the caller context |
| Isolated include | `{% include "partials/meta.html" with page=page only %}` | `only` starts from an empty context instead of the current one |
| Inheritance | `{% extends "base.html" %}` | Must appear as a top-level tag; child blocks override the parent |
| Block | `{% block content %}...{% endblock %}` | Defines an overridable block; blocks can nest. Inside a block of the same name, it is only its content |
| Raw | `{% raw %}...{% endraw %}` | Literal output |

Loops have no `break` or `continue`. Shape sequences before looping with `limit`, `slice`, `where`, `sort`, or `reverse`.

```html
{% for post in posts %}
  <li><a href="{{ post.url }}">{{ post.title }}</a></li>
{% else %}
  <li>No posts yet.</li>
{% endfor %}

{% for key, value in site %}
  <p>{{ key }} = {{ value }}</p>
{% endfor %}
```

### Loop variables

Inside every `for` body, `loop` is a map:

| Field | Meaning |
| --- | --- |
| `loop.index` | 1-based position |
| `loop.index0` | 0-based position |
| `loop.first` | `true` on the first item |
| `loop.last` | `true` on the last item |
| `loop.length` | Total number of items |

### Includes

- Without `with` or `only`, the included template renders in the current context, including loop variables and top-level lists such as `posts`.
- `with key=expr, key2=expr2` evaluates each expression in the caller's context and overlays the results on a shallow copy of the current context (or on an empty context when `only` is also present).
- `only` without `with` renders with an empty context.
- Include and inheritance nesting share a depth limit of 64.

```html
{% include "partials/post-card.html" %}
{% include "partials/post-card.html" with post=post %}
{% include "partials/badge.html" with label=tag.name only %}
```

### Inheritance

A child template declares `{% extends "base.html" %}`. redpen collects the child's blocks, renders the parent, and substitutes matching parent blocks with child blocks. Parent content outside blocks renders normally. Content outside blocks in a child template that extends another is not rendered.

```html
{% extends "base.html" %}
{% block content %}
  <article>
    <h1>{{ page.title }}</h1>
    {{ page.content }}
  </article>
{% endblock %}
```

Blocks can nest; inner blocks override independently.

## Expressions

Expressions support:

- **Literals:** single- or double-quoted strings, integers and decimals, `true`, `false`, `null` (also written `none`).
- **String escapes:** `\n`, `\r`, `\t`, `\\`, `\"`, and `\'`. Other escaped characters evaluate to the character itself, so `"\\u003c"` produces the literal text `\u003c` (used in JSON-LD escaping).
- **Paths:** dotted lookup such as `page.title`, `site.description`, `post.tag_links`, `tag.name`, `loop.index`.
- **Indexing:** `expr[index]` on a list with an integer index or on a map with a string key. Missing keys/indices yield `Null`. Dotted paths are sugar for string-key indexing.
- **No collection literals:** there are no list or map literals, function calls, or ternary operator in templates. Use filters or `items` to reshape data.
- **No assignment expressions:** only `{% set %}` creates variables.

### Operators

From highest to lowest precedence:

| Level | Operators | Notes |
| --- | --- | --- |
| 1 | `.`, `[ ]` | Path lookup and indexing |
| 2 | `\| filter(args)` | Filters bind tightly; chain left to right |
| 3 | unary `-`, `+` | Numeric negation and no-op |
| 4 | `*`, `/`, `%` | Numeric; division or modulo by zero yields `Null` |
| 5 | `+`, `-`, `~` | Numeric arithmetic and text concatenation (`~`) |
| 6 | `<`, `<=`, `>`, `>=`, `==`, `!=`, `in` | `in` tests list membership, substring containment in strings/raw text, or map key existence |
| 7 | `not` | Prefix boolean negation |
| 8 | `and` | Short-circuiting; returns a boolean |
| 9 | `or` | Short-circuiting; returns a boolean |

- Numbers compare numerically; other values compare as text. Equality checks values by type and content.
- Arithmetic returns `Null` when an operand is not numeric.
- Parenthesize when mixing filters, arithmetic, and comparisons: `{{ (posts | length) == 1 }}`.
- Concatenation with `~` converts values to text: `{{ site.base_url ~ page.url }}`.
- Missing variables resolve to `Null` and render as empty strings. There is no strict/undefined mode.

### Truthiness

Falsy values are `false`, `null`, `0` (and `0.0`), empty strings, empty lists, and empty maps. Everything else is truthy.

## Filters

Filters chain with `|`, optionally take parenthesized arguments, and are evaluated left to right. Unknown filters fail template parsing.

| Filter | Behavior |
| --- | --- |
| `safe`, `raw` | Mark the input as trusted HTML / raw output; no escaping |
| `escape` | HTML-escape the text and return it marked raw (so it is not escaped twice) |
| `default(x)` | Return `x` when the input is falsy; otherwise return the input. With no argument, returns the input unchanged |
| `length` | Number of items in a list or map, or length of a string |
| `upper`, `lower` | ASCII case conversion |
| `trim` | Remove leading and trailing whitespace |
| `join(sep)` | Join a list with `sep` (default `""`) |
| `reverse` | Reverse a list; non-lists are returned unchanged |
| `first`, `last` | First or last item of a list, or `Null` when empty/non-list |
| `replace(a, b)` | Replace every occurrence of `a` with `b`; missing arguments leave the input unchanged |
| `split(sep)` | Split a string into a list of strings (default separator is a space) |
| `urlencode` | Percent-encode text for URLs |
| `json` | Compact JSON serialization, returned as raw output |
| `truncate(n)` | Truncate to `n` bytes (default `100`) on a UTF-8 character boundary and append `…` when shortened |
| `date(fmt?)` | Parse a date and format it with `std.time.format_civil` directives (`%Y`, `%B`, `%d`, `%e`, `%H`, `%M`, `%a`, `%b`, and others). Default format is `%B %e, %Y`. A time with an offset is shown as written. Empty or unparseable input is returned unchanged |
| `slugify` | Lowercase URL slug: Unicode letters preserved, separators collapsed to one hyphen |
| `sort(key?)`, `sort_by(key?)` | Stable ascending sort of a list. Without a key compares text; with a key path compares that field as number or text |
| `limit(n)` | First `n` items of a list, or first `n` characters of a string. With no argument returns the input |
| `slice(start, len?)` | Slice a list or string from `start`, optionally limited to `len` elements/characters |
| `where(key, value?)` | Keep maps whose field `key` (dotted path allowed) equals `value`, or is truthy when `value` is omitted. Non-lists yield `[]` |
| `unique` | Remove duplicate list items, preserving first-occurrence order |
| `items` | Map to a list of `{key, value}` maps in insertion order; lists pass through unchanged |

Examples:

```html
{{ page.description | default(site.description) }}
{{ page.date_iso | date("%B %e, %Y") }}
{{ page.tags | sort | join(", ") }}
{{ posts | where("kind", "post") | reverse | limit(3) }}
{{ docs_nav | first }}
{{ site | items }}
{{ page.excerpt | truncate(120) }}
```

`date` format directives follow `std.time.format_civil`, including `%Y` (year), `%m` (month number), `%B` (month name), `%b` (short month), `%d` (day), `%e` (space-padded day), `%H`/`%M` (hour/minute), and `%a` (short weekday). The default format collapses the double space that `%e` can produce.

## JSON-LD escaping

`<script type="application/ld+json">` is a raw text element: HTML entities are not decoded inside it, and a literal `</script>` in a value would end the block. Emit every value with the JSON filter, replace `<` with its Unicode escape, and mark the result safe:

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "TechArticle",
  "headline": {{ page.title | json | replace("<", "\\u003c") | safe }},
  "description": {{ page.description | default(site.description) | json | replace("<", "\\u003c") | safe }}
}
</script>
```

`json` returns a valid JSON literal (quoted strings, numbers, objects, arrays); `replace("<", "\\u003c")` prevents markup breakout; `safe` prevents the JSON from being HTML-escaped. Never print a raw value or a bare `| json` inside JSON-LD.

## Errors and limits

Template failures are reported as `template error at line N: message` where a line is available, including:

- Unknown template tags and unknown filters (`unknown filter \`name\``).
- Unclosed tags, comments, or raw blocks; unexpected or mismatched closing tags; unclosed string literals; malformed index expressions.
- Missing templates or missing parent templates (`template \`name\` not found`, `parent template \`name\` not found`).
- Malformed `include` syntax or arguments.
- Inheritance/include nesting deeper than 64 (`template inheritance/include nesting is too deep`).

`redpen check`, `redpen build`, and `redpen serve` all load and parse templates, so syntax errors are reported before output is written. Runtime failures with `--json` print `{"ok":false,"error":"…"}`; usage errors exit `2`.

Missing variables and fields are not errors. They resolve to `Null` and render as empty. A typo in a variable name can therefore silently produce blank output; check rendered pages during development.

## Next

- [Template context reference](template-context.md)
- [Templates guide](../guides/templates.md)
- [Theming](../guides/theming.md)
- [Audit](audit.md)
