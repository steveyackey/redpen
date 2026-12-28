---
title: "Search"
description: "The deterministic search index, the optional /search/ page with no dependencies, and search from the CLI."
order: 7
updated: "2026-12-27"
---

Search has three parts, and none of them adds JavaScript to content pages:

1. A deterministic `search-index.json` written by the build.
2. `redpen search`, which queries site content from the command line with no build step.
3. An optional `/search/` page (`search_ui: true`) that renders a static catalog and adds one small inline script.

## The search index

When `search_index: true` (the default), the build writes `/search-index.json`: a compact JSON array ordered posts newest first, then pages (with the home page first when `content/pages/index.md` exists), then docs in navigation order (landing page first).

Each entry has this shape:

```json
{
  "title": "Shortcodes",
  "url": "/docs/guides/shortcodes/",
  "permalink": "https://use-redpen.dev/docs/guides/shortcodes/",
  "kind": "doc",
  "section": "guides",
  "lang": "",
  "description": "Add callouts, figures, details, keyboard keys, and cards without raw HTML.",
  "excerpt": "Shortcodes are small markers written in Markdown.",
  "tags": ["docs"],
  "date": "",
  "reading_time": 4,
  "headings": ["Callouts", "Figures", "Cards and grids"],
  "heading_ids": ["callouts", "figures", "cards-and-grids"],
  "text": "Shortcodes are small markers written in Markdown..."
}
```

| Field | Meaning |
| --- | --- |
| `title`, `url`, `permalink` | Page title, root-relative URL, and absolute URL built from `base_url` |
| `kind` | `"post"`, `"page"`, or `"doc"` |
| `section` | For docs, the section path relative to `docs_dir`; otherwise `""` |
| `lang` | Reserved language field; currently empty in generated entries |
| `description`, `excerpt` | Summary metadata |
| `tags` | Frontmatter tags (after singular `tag` merge) |
| `date` | ISO date or `""` |
| `reading_time` | Minutes, rounded up from `word_count / 200` |
| `headings`, `heading_ids` | Titles of the headings on the page and their ids, in the same order |
| `text` | Raw Markdown body: shortcodes and `.md` links stay unexpanded |

Entries are excluded when the document is a draft, has `hidden: true`, has `sidebar: false` (docs), or sets `search: false`. The home page is indexed only when `content/pages/index.md` exists; a synthetic home page is not. `search-index.json` is listed under `llms.txt` tools and served as `application/json; charset=utf-8` via `_headers`.

## The optional `/search/` page

Set `search_ui: true` in `site.yaml` and provide a `search.html` template. `redpen new` scaffolds enable it by default; the library and a bare `site.yaml` default to `false`.

```yaml title="site.yaml"
search_index: true
search_ui: true
```

What the build writes:

- `search/index.html` when `search_ui: true` and `search.html` exists (otherwise `redpen check` reports the missing template).
- `/search/` stays out of the sitemap: it has nothing of its own to find.
- Header/footer navigation in the default theme links to Search when `site.search_ui` is true.

How the page behaves:

- **Without JavaScript:** the template server-renders a static catalog of every indexed entry from `search_entries` (`{title, url, kind, description, section}`). It is a complete, readable list.
- **With JavaScript:** results appear as you type, best first, with the matching heading and text. `/search/?q=callouts` opens with a query, so a search can be bookmarked or linked. The script reads `/search-index.json` and never uses `innerHTML`. If the index does not load, the page says so and searches titles and descriptions.

The script comes with redpen: `search.html` prints it with `<script>{{ search_script | safe }}</script>`. The class names of a result are the `data-item`, `data-title`, `data-tag` and `data-text` attributes of the results list. A site made with an older version keeps its own script until you copy the new `search.html` from the theme.

{{< callout type="warning" title="Search is the only script exception" >}}
Every ordinary content page's only `<script>` is JSON-LD data. `redpen audit` allows an executable script only in `search/index.html`, and only when `search_ui: true` is set in the site config it reads. Do not add scripts elsewhere.
{{< /callout >}}

## CLI search

`redpen search` searches site content directly without building or writing output:

```sh title="terminal"
redpen search "shortcodes callouts"
redpen search "frontmatter" --kind doc --limit 5
redpen search "search-index" --json
redpen search "drafts" --drafts
```

```text
redpen search <query> [DIR] [--json] [--kind post|page|doc] [--tag TAG] [--limit N] [--drafts]
```

| Option | Default | Effect |
| --- | --- | --- |
| `DIR` | `.` | Site root to search |
| `--kind K` | all | Restrict to `post`, `page`, or `doc` |
| `--tag TAG` | none | Require an exact tag, matched case-insensitively |
| `--limit N` | `20` | Maximum results returned |
| `--drafts` | off | Include draft documents (also included when `site.yaml` has `drafts: true`) |
| `--json` | off | Print a JSON object instead of a table |

### Ranking

`/search/` and `redpen search` use the same rules. Letter case and punctuation do not matter. Each word of the query scores once in every place that has it, so a long page does not win by repeating a word:

| Place | Points |
| --- | --- |
| Title | 60 |
| Headings | 12 |
| Tags | 10 |
| Description or excerpt | 6 |
| Body | 2 |

A whole word counts four times, the start of a word twice, and the inside of a word once. Singular, plural and `-ing` forms count as the same word: `shortcode` finds "Shortcodes" and `theme` finds "Theming".

- A query equal to a page's title always puts that page first.
- A place that holds the whole query as a phrase gets a bonus.
- Pages with every word are shown. When there are none, the pages with the most words are shown.
- When a heading answers the query and the title does not, the result links to that heading.
- Ties sort by title, then URL.

Hidden pages, `search: false` pages, and drafts are left out unless drafts are enabled. There is no correction of misspelled words.

### Output

Human output is a short table with score, kind, title, URL, and a snippet. `--json` prints:

```json
{
  "query": "shortcodes",
  "count": 2,
  "results": [
    {
      "title": "Shortcodes",
      "url": "/docs/guides/shortcodes/",
      "anchor": "",
      "kind": "doc",
      "score": 2298,
      "snippet": "Shortcodes are small markers written in Markdown..."
    }
  ]
}
```

- `anchor` is the id of the heading that answers the query, or `""` for the page itself.
- The field is `snippet` (about 120 bytes of context around the first match, walking UTF-8 boundaries and adding `…`).
- An empty result set prints `{"query":"...","count":0,"results":[]}` and exits `0`.
- Invalid options are usage errors (exit `2`); missing directories and parse failures exit `1`.

## Per-page controls

| Control | Where | Effect |
| --- | --- | --- |
| `search: false` | Frontmatter | Omit the page from `search-index.json`, `/search/`, and `redpen search` |
| `hidden: true` | Frontmatter | Also omits from navigation, llms, and sitemap |
| `sidebar: false` | Docs frontmatter | Same indexing exclusion as `hidden` |
| `search_index: false` | `site.yaml` | Stop writing `search-index.json` (and remove it from `llms.txt` tools) |
| `search_ui: false` | `site.yaml` | Do not write `/search/` |

## Next

- [SEO and agents](seo-and-agents.md)
- [Generated outputs reference](../reference/outputs.md)
- [CLI reference](../reference/cli.md#search)
