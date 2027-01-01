# Agent guide: machine-readable outputs

redpen v3 is designed to be driven by software agents without a browser or build step. This page lists the stable machine-readable outputs and commands; see [`authoring.md`](authoring.md) for writing workflows, [`roadmap-v3.md`](roadmap-v3.md) for the current contract, and the [CLI](../site/content/docs/reference/cli.md) and [site configuration](../site/content/docs/reference/site-config.md) references for every command and key.

## Static outputs to read

| Path | Format | Use |
| --- | --- | --- |
| `/llms.txt` | Markdown | Index of everything: `## Posts`, `## Docs` (per-section bundles + pages), `## Pages` (home page included when `content/pages/index.md` exists), `## Feeds & tools` (RSS, sitemap, `llms-full.txt`, `llms-small.txt`, `search-index.json`). A section with nothing in it is left out |
| `/llms-full.txt` | Markdown | All post/page (including home)/doc bodies for full-context reading |
| `/llms-small.txt` | Markdown | Abridged digest (H1, blockquote summary, heading + canonical URL + description/excerpt per item) for tight context budgets |
| `/_llms-txt/docs*.txt` | Markdown | Per-section docs bundles: root docs is `/_llms-txt/docs.txt`; nested `guides/advanced` becomes `/_llms-txt/docs-guides-advanced.txt` |
| `<url>/index.md` | Markdown | Markdown copy next to every page (without frontmatter; links to pages as `/docs/x/`; fence `title=` metadata as written; shortcodes and components as their text, links, and images) |
| `/search-index.json` | JSON | Structured catalog for search/tooling (when `search_index: true`, default) |
| `/feed.xml`, `/sitemap.xml`, `/robots.txt` | XML / text | Standard feed/sitemap/crawler files (sitemap includes docs, topics, and paginated routes) |
| `_headers`, `_redirects`, `.redpen-manifest.json` | text / JSON | Hosting headers (incl. `text/markdown; charset=utf-8` for mirrors, `application/json` for `search-index.json`), alias redirects, and the deterministic list of output paths written by the build (drives stale-file pruning; unknown files like `CNAME` are preserved) |

Drafts (`draft: true`), hidden docs (`hidden: true` / `sidebar: false`), and items with `llms: false` are excluded from llms outputs. Drafts are excluded from every output (HTML, listings, topics, RSS, sitemap, search, llms, `_redirects`) unless a build uses `--drafts`/`drafts: true` for local preview. `search: false` and hidden docs are excluded from search outputs (`search-index.json` and `/search/`). The home page `/` is **included** in search outputs (first in page order) and `llms*.txt` when `content/pages/index.md` exists; a synthetic home (no `index.md`) is not indexed. `_redirects` is written only when aliases exist.

Topic routes: when `topics` is configured in `site.yaml` and `topics.html`/`topic.html` templates exist, builds emit `/topics/` and `/topics/<slug>/` (lists of `{name, slug, url, count}`); posts/tags in listings exclude drafts. Markdown content is escaped HTML by default; for trusted documents, you can enable raw HTML with `raw_html: true` (or site `allow_raw_html: true`). Agents generating untrusted content should use shortcodes/templates instead.

### `search-index.json` entry shape

Compact JSON array, deterministic order: posts newest first, then pages (home page first when it has `content/pages/index.md`), then docs in docs nav order.

```json
{
  "title": "Install",
  "url": "/docs/guides/install/",
  "permalink": "https://example.com/docs/guides/install/",
  "kind": "doc",
  "section": "guides",
  "lang": "",
  "description": "How to install redpen",
  "excerpt": "…",
  "tags": ["install"],
  "date": "2026-12-10",
  "reading_time": 3,
  "headings": ["Requirements", "Steps"],
  "heading_ids": ["requirements", "steps"],
  "text": "markdown body…"
}
```

`kind` is `"post"`, `"page"`, or `"doc"`; `section` is the docs section slug or `""`; `headings` is the TOC titles list and `heading_ids` holds their ids; `text` is the Markdown body without shortcode tags and their addresses (`.md` links as written).

## Link behavior

- Links in mirrors and `llms*.txt` are addresses from the top of the site, such as `/docs/start/install/`; add `index.md` to get the Markdown of that page. `search-index.json` `text` keeps links as written.
- Rendered Markdown body HTML rewrites relative/root-relative `.md` hrefs to page URLs (trailing slash, `./`/`../` resolved, `#fragment` kept), or, when that is not the address of a Markdown file's page, reads them as paths between the files. Template links (the "Read as Markdown" mirror link and `<link rel="alternate">`) are not rewritten; they keep the mirror `.md` URL. External `http(s)://`, `mailto:`, and `javascript:` links are untouched.
- Raw HTML in Markdown is escaped by default (`raw_html: true` per trusted doc or `allow_raw_html: true` site-wide opt-in); Markdown mirrors and `llms*.txt` keep it with fence titles, and hold the text of shortcodes without their tags.
- Agents that prefer HTML can use the same page URLs already given in `llms.txt` and `search-index.json`.

## CLI for agents

All commands accept `DIR` (default `.`) and `--json`; JSON failures are `{"ok":false,"error":"…"}` on stdout. Exit codes: `0` success, `1` runtime failure, `2` usage error.

| Command | Agent use |
| --- | --- |
| `redpen search <query> [DIR] [--json] [--kind post\|page\|doc] [--tag TAG] [--limit N]` | Search content without building. Deterministic ranking: title > headings > tags > description > body; same order as the `/search/` page. `--json` returns `{query, count, results:[{title, url, anchor, kind, score, snippet}]}`; exit 0 with empty results. |
| `redpen inspect [DIR] [--json]` | Site config (including docs keys, `allow_raw_html`, and `topics`), content metadata, tag graph, and route plan (docs, topics, `list_posts` pages, and paginated routes, kinds/sections/sidebar info) without writing output. |
| `redpen list [DIR] [--json]` | List posts, pages, and docs (`kind: "doc"`) with URLs and metadata. |
| `redpen check [DIR] [--json]` | Validate config, templates, and content (including docs) without writing output. |
| `redpen audit [DIR] [-o OUT] [--strict] [--json]` | Audit existing built HTML: `{ok, files, links_checked, problems, warnings}`; non-zero exit on problems. Checks one `<h1>`, meta description, canonical (except 404), parseable JSON-LD, no executable `<script>` except the ones redpen writes (`/search/` with `search_ui: true`, the page script with `page_script: true`), internal `href`/`src`/`srcset` targets, `#fragment` ids (catches heading-slug drift), and duplicate ids. For HTML files from `static/`, only links and fragments. Warnings cover accessibility, metadata, and the sitemap; `--strict` fails on them. |
| `redpen serve [DIR] [-o/--out OUT] [-p/--port 8080] [--host [ADDR]] [--allowed-hosts NAMES] [--drafts] [--json]` | Preview the site from memory: pages are rendered when requested and nothing is written to disk. Edits to content, templates, static files, and `site.yaml` appear at once, and open pages reload themselves (CSS changes apply without a reload). A source that does not build shows its error in the browser until it is fixed. With `-o OUT`, builds into `OUT` once and serves those files as a host would, without reload. Clean URLs, `404.html` with status 404, `HEAD`, and correct `Content-Type`. Prints the URL and runs until interrupted. Start in background for e2e checks; pages carry `X-Redpen-Source` with their Markdown file. |
| `redpen new post\|page\|doc "Title" [--draft] [--description TEXT] [--tags a,b] [--section SEC] [--order N] [--json] [DIR]` | Create content non-interactively. `doc` writes docs frontmatter; `--section`/`--order` place and order docs. The file gets today's date in the local time zone (`TZ`) |
| `redpen new section "Title" [--order N] [DIR]` | Create `content/docs/<slug>/index.md`. |
| `redpen new version NAME [--from OLD] [DIR]` | Keep the present docs as version OLD, and go on with NAME. |
| `redpen new translation CODE [PAGE] [DIR]` | Start a language, or copy PAGE to translate it. |
| `redpen new api FILE [DIR]` | Show the API in an OpenAPI file in the docs. |
| `redpen new DIR [--json]` | Scaffold a site with `AGENTS.md`, `CLAUDE.md` (`@AGENTS.md`), starter docs section, `search_ui: true`, and authoring notes. |
| `redpen build [DIR] [-o OUT] [--drafts] [--json]` | Build; `--json` reports `ok`, `pages`, `posts`, `docs`, `tags`, `files`, `bytes`, `duration_ns`, `output`. |
| `redpen edit [DIR] [--no-open] [--json]` | Visual editor for people. It saves to the same Markdown files, so an agent and a person can work on one site. |
| `redpen remove <slug\|url\|source> [DIR] [--json]` | Delete a post, page, or doc. There is no confirmation. |
| `redpen optimize-images [DIR] [--dry-run] [--json]` | Shrink PNG and JPEG files in the static directory. |
| `redpen skill install [DIR]` | Install the redpen skill for coding agents into a site. |
| `redpen bench [N] [--json]` | Synthetic build benchmark. |

`redpen help` lists every command. The [CLI reference](../site/content/docs/reference/cli.md) has the options and JSON shapes.

## Releases and updates

- release-please collects what is merged to `main` in a release pull request (the changelog in `site/content/docs/reference/changelog.md`, version files). Merging it makes the tag and the GitHub Release, and builds Linux x86_64/arm64 + macOS arm64 + Windows x86_64 binaries with checksums, `install.sh`, `install.ps1`, and a Docker image.
- `redpen update [DIR]` updates release-binary installs and the site it runs in, after a question (`--check` shows, `--yes` doesn't ask, `--undo` puts the site back); Nix-managed installs must use `nix profile upgrade redpen` / `nix flake update` for the program. See `docs/releasing.md`.
- `redpen update-theme [DIR] [--json]` shows which templates and styles of a site have a newer version; `--apply` updates those that nobody edited, `--diff` and `-o OUT` are for the edited ones.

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
- Built-site gates are the source of truth: `redpen audit` (or the library `audit_site`) plus the browser e2e checks documented in [`testing.md`](testing.md).
- When a flag or output shape matters, read `src/cli*.blood`, `src/build.blood`, and the relevant v3 module (`src/code_meta.blood`, `src/shortcodes.blood`, `src/content.blood`, etc.) rather than guessing.
