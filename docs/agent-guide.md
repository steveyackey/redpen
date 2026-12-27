# Agent guide: machine-readable surface

ssg v2 is designed to be driven by software agents without a browser or build step. This page lists the stable machine surface; see [`authoring.md`](authoring.md) for writing workflows and `README.md` for the full CLI/config reference.

## Static outputs to read

| Path | Format | Use |
| --- | --- | --- |
| `/llms.txt` | Markdown | Index of everything: `## Posts`, `## Docs` (per-section bundles + pages), `## Pages`, `## Feeds & tools` (RSS, sitemap, `llms-full.txt`, `llms-small.txt`, `search-index.json`) |
| `/llms-full.txt` | Markdown | All post/page/doc bodies for full-context reading |
| `/llms-small.txt` | Markdown | Abridged digest (H1, blockquote summary, heading + canonical URL + description/excerpt per item) for tight context budgets |
| `/_llms-txt/docs*.txt` | Markdown | Per-section docs bundles: root docs → `/_llms-txt/docs.txt`; nested `guides/advanced` → `/_llms-txt/docs-guides-advanced.txt` |
| `<url>/index.md` | Markdown | Raw Markdown mirror next to every page (frontmatter stripped; source `.md` links and shortcodes preserved) |
| `/search-index.json` | JSON | Structured catalog for search/tooling (when `search_index: true`, default) |
| `/feed.xml`, `/sitemap.xml`, `/robots.txt` | XML / text | Standard feed/sitemap/crawler files |
| `_headers`, `_redirects` | text | Hosting headers (incl. `text/markdown; charset=utf-8` for mirrors, `application/json` for `search-index.json`) and alias redirects |

Drafts, hidden docs (`hidden: true` / `sidebar: false`), and items with `llms: false` are excluded from llms outputs. `search: false`, hidden docs, and the home page `/` are excluded from search outputs (`search-index.json` and `/search/`); `/` is also omitted from `llms*.txt` (its Markdown mirror `/index.md` is still written). `_redirects` is written only when aliases exist.

### `search-index.json` entry shape

Compact JSON array, deterministic order: posts newest first, then pages, then docs in docs nav order.

```json
{
  "title": "Install",
  "url": "/docs/guides/install/",
  "permalink": "https://example.com/docs/guides/install/",
  "kind": "doc",
  "section": "guides",
  "lang": "en",
  "description": "How to install ssg",
  "excerpt": "…",
  "tags": ["install"],
  "date": "2026-12-10",
  "reading_time": 3,
  "headings": ["Requirements", "Steps"],
  "text": "raw markdown body…"
}
```

`kind` is `"post"`, `"page"`, or `"doc"`; `section` is the docs section slug or `""`; `headings` is the TOC titles list; `text` is the raw Markdown body (shortcodes and `.md` links unexpanded).

## Link behavior

- Markdown outputs (mirrors, `llms*.txt`, `search-index.json` `text`) keep links as written — follow `.md` links directly.
- Rendered Markdown body HTML rewrites relative/root-relative `.md` hrefs to page URLs (trailing slash, `./`/`../` resolved, `#fragment` kept). Template links (the "Read as Markdown" mirror link and `<link rel="alternate">`) are not rewritten; they keep the mirror `.md` URL. External `http(s)://`, `mailto:`, and `javascript:` links are untouched.
- Raw HTML in Markdown is escaped; Markdown mirrors and `llms*.txt` keep raw source (shortcodes and `.md` links unexpanded).
- Agents that prefer HTML can use the same page URLs already given in `llms.txt` and `search-index.json`.

## CLI for agents

All commands accept `DIR` (default `.`) and `--json`; JSON failures are `{"ok":false,"error":"…"}` on stdout. Exit codes: `0` success, `1` runtime failure, `2` usage error.

| Command | Agent use |
| --- | --- |
| `ssg search <query> [DIR] [--json] [--kind post\|page\|doc] [--tag TAG] [--limit N]` | Search content without building. Deterministic ranking: title > tags > headings > description > body; multiple terms combine scores. `--json` returns `{query, count, results:[{title, url, kind, score, excerpt/snippet}]}`; exit 0 with empty results. |
| `ssg inspect [DIR] [--json]` | Site config (including docs keys), content metadata, tag graph, and route plan (docs and paginated routes, kinds/sections/sidebar info) without writing output. |
| `ssg list [DIR] [--json]` | List posts, pages, and docs (`kind: "doc"`) with URLs and metadata. |
| `ssg check [DIR] [--json]` | Validate config, templates, and content (including docs) without writing output. |
| `ssg audit [DIR] [-o OUT] [--json]` | Audit existing built HTML: `{ok, files, links_checked, problems}`; non-zero exit on problems. Checks one `<h1>`, meta description, canonical (except 404), parseable JSON-LD, no executable `<script>` except JSON-LD (and `/search/` only when `search_ui: true`), internal `href`/`src`/`srcset` targets, `#fragment` ids, duplicate ids, mirror/llms/search-index sanity. |
| `ssg serve [DIR] [-o/--out OUT] [-p/--port 8080] [--drafts] [--json]` | Build then serve output over HTTP in-process (no Python). Serves `/path/` → `path/index.html`, exact files with correct `Content-Type` (`.md` as `text/markdown; charset=utf-8`), `404.html` with 404, `HEAD`; runs until interrupted. Start in background for e2e checks. |
| `ssg new post\|page\|doc "Title" [--draft] [--description TEXT] [--tags a,b] [--section SEC] [--order N] [--json] [DIR]` | Create content non-interactively. `doc` writes docs frontmatter; `--section`/`--order` place and order docs. |
| `ssg new section "Title" [--order N] [DIR]` | Create `content/docs/<slug>/index.md`. |
| `ssg new DIR [--json]` | Scaffold a site with `AGENTS.md`, `CLAUDE.md` (`@AGENTS.md`), starter docs section, `search_ui: true`, and authoring notes. |
| `ssg build [DIR] [-o OUT] [--drafts] [--json]` | Build; `--json` reports `ok`, `pages`, `posts`, `tags`, `files`, `bytes`, `duration_ns`, `output`. |
| `ssg bench [N] [--json]` | Synthetic build benchmark. |

`ssg context` / `ssg docs <topic>` / `--help --json` are optional roadmap ideas, not required commands; use this guide, `README.md`, and `--help`.

## Verification loop for agents

```sh
scripts/check.sh                           # sync + check/test/lint + fresh example builds/audits
blood run -- build examples/docs
blood run -- audit examples/docs
scripts/sync-theme.sh --check
scripts/sync-skill.sh --check
blood run -- search "shortcodes" examples/docs --json
blood run -- serve examples/docs -p 8080   # background; fetch pages to check behavior
```

- In tests, stay deterministic: fixed dates, no network, no wall-clock timestamps; use `std.sys.MemFs` or `std.r#test.TempDir`.
- Built-site gates are the source of truth: `ssg audit` (or the library `audit_site`) plus the browser e2e checks documented in [`testing.md`](testing.md).
- When a flag or output shape matters, read `src/cli.blood`, `src/build.blood`, and the relevant v2 module rather than guessing.
