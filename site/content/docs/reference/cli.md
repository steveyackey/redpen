---
title: "CLI reference"
description: "Every redpen command, option, JSON result shape, and exit code."
order: 2
updated: "2026-12-31"
---

The `redpen` binary is a thin wrapper around the build library. Commands take an optional site directory argument (default `.`), print human-readable output, and accept `--json` for machine-readable results.

```text
Usage: redpen <command> [options]

Commands:
  build [DIR] [-o OUT] [--drafts] [--hooks] [--json]
                                               Build the site
  serve [DIR] [-o OUT] [-p PORT] [--host [ADDR]] [--allowed-hosts NAMES] [--drafts]
      [--hooks] [--json]
                                               Live preview with hot reload (default port 8080)
                                               With -o: build into OUT once and serve it, without reload
  edit [DIR] [-p PORT] [--host [ADDR]] [--allowed-hosts NAMES] [--no-open] [--hooks]
      [--allow-publish] [--json]
                                               Visual editor for posts, pages, and docs
  check [DIR] [--json]                        Validate config, templates, and content
  audit [DIR] [-o OUT] [--strict] [--json]    Audit built HTML output (links, SEO, scripts)
  search <query> [DIR] [--json] [--kind K] [--tag TAG] [--limit N] [--language CODE]
                                               Search content locally (no build needed)
  new DIR [--json]                            Create a new starter site
  new post|page|doc "Title" [--draft] [--description TEXT] [--tags a,b]
      [--section SEC] [--order N] [--json] [DIR]
                                               Create a Markdown document
  new section "Title" [--order N] [--description TEXT] [--json] [DIR]
                                               Create content/docs/<slug>/index.md
  new version NAME [--from OLD] [--json] [DIR]
                                               Keep the docs of now as version OLD, and start NAME
  new translation CODE [PAGE] [--json] [DIR]
                                               Start a language, or copy PAGE to translate it
  new api FILE [--json] [DIR]
                                               Show the API in an OpenAPI file in the docs
  list [DIR] [--json]                         List posts, pages, and docs
  remove <slug|url|source> [DIR] [--json]     Remove a content file
  inspect [DIR] [--json]                      Show site, content, and route plan
  skill print [FILE]                           Print the embedded redpen agent skill, or one of its files
  skill install [--copy|--link] [--force] [--json] [DIR]
                                               Install .agents/skills/redpen and .claude/skills/redpen
  bench [N] [--json]                          Benchmark a synthetic build (default 200)
  optimize-images [DIR] [--max-width N] [--quality N] [-n|--dry-run] [--json]
                                              Shrink PNG and JPEG files in the static directory
  update [DIR] [--check] [--yes] [--undo] [--force] [--json]
                                              Update redpen and the site you are in: shows what changes, then asks
  update-theme [DIR] [--apply] [--diff] [-o OUT] [--all] [--json]
                                              Show, and with --apply update, templates and styles you have not edited
  version | --version                         Print version
  help [COMMAND] | -h | --help                Show this help, or that of a command

Options:
  -o, --out DIR   Write output to DIR instead of site.yaml output_dir
  -p, --port N    Port for `serve` and `edit` (default 8080)
  --host [ADDR]   Let other devices reach `serve` and `edit`: listen on ADDR, or on all addresses
  --allowed-hosts NAMES
                  Also answer to these host names (comma-separated; .example.com covers all below it)
  --scheduled     List only what goes online by itself, soonest first
  --drafts        Include draft documents in builds, previews, and search
  --hooks         Run the programs that `hooks` in site.yaml names without asking
  --json          Print machine-readable JSON
```

## Global conventions

- **Site directory:** positional optional `[DIR]`, default `.`. The directory must contain the project; `site.yaml` is optional and falls back to defaults.
- **Output override:** `-o OUT`, `--out OUT`, `--out=OUT`, and `-o=OUT` are accepted by `build`, `serve`, and `audit`.
- **Drafts:** `--drafts` is accepted by `build`, `serve`, and `search` (and include-draft behavior is also controlled by `drafts: true` in `site.yaml`).
- **JSON errors:** when a command fails at runtime and `--json` was given, it prints `{"ok":false,"error":"…"}` on **stdout** and exits `1`.
- **Usage errors:** unknown commands/options, missing values, or invalid arguments print an error and the usage summary on **stderr** and exit `2` (even if `--json` was present).
- **Version:** `redpen version`, `redpen --version`, and `redpen -V` print `redpen` followed by the CLI version (for example `redpen 0.7.1`).

## build

Build the site into `output_dir` (default `public`) or an override.

```text
redpen build [DIR] [-o OUT] [--drafts] [--hooks] [--json]
```

| Option | Effect |
| --- | --- |
| `-o OUT`, `--out OUT` | Write to `OUT` instead of `<DIR>/<output_dir>` |
| `--drafts` | Include `draft: true` documents in this build (local preview only) |
| `--hooks` | Run the site's [hooks](../guides/hooks.md) without asking. Without it, a build asks once in a terminal, and fails elsewhere. New in 0.19 |
| `--json` | Print build statistics as JSON |

JSON result:

```json
{
  "ok": true,
  "pages": 3,
  "posts": 4,
  "docs": 12,
  "tags": 2,
  "files": 48,
  "bytes": 152340,
  "duration_ns": 21300000,
  "output": "my-site/public"
}
```

- `pages` is the number of non-home standalone pages; `posts` is published posts; `docs` is docs pages, the landing page and hidden ones included; `tags` is distinct tag count.
- `files` counts every written file including the manifest and static copies; `bytes` is the total bytes written; `duration_ns` is the wall-clock build duration in nanoseconds.
- `output` is the output path used (`<DIR>/<output_dir>`, or the `-o` value as given).
- Human output: `built N pages, N posts, N docs, N tags -> OUT (N files, SIZE, TIME)`.
- The build writes `.redpen-manifest.json` and prunes stale files from the previous manifest. See [Outputs](outputs.md).

## serve

Preview the site from memory with hot reload. Nothing is written to disk.

```text
redpen serve [DIR] [-o OUT] [-p PORT] [--host [ADDR]] [--allowed-hosts NAMES] [--drafts] [--hooks] [--json]
```

| Option | Default | Effect |
| --- | --- | --- |
| `-o OUT`, `--out OUT` | none | Build into `OUT` once and serve those files, without hot reload |
| `-p PORT`, `--port PORT` | `8080` | Port to listen on; must be `1` to `65535` |
| `--host [ADDR]` | `127.0.0.1` | Listen on this IP address, or on all addresses without a value |
| `--allowed-hosts NAMES` | none | Also answer to these host names, separated by commas. `.example.com` covers all names below it |
| `--drafts` | off | Include drafts in the preview build |
| `--hooks` | off | Run the site's [hooks](../guides/hooks.md#while-you-write) without asking. New in 0.19 |
| `--json` | off | Print a JSON object before serving |

- Listens on `127.0.0.1` unless you pass `--host`, and prints the address. With `--host`, anyone who can reach it can read the site.
- When `base_url` has a path, the site is under that path here too, as in `http://127.0.0.1:8080/team/`. The top of the server leads there.
- Renders each page when it is requested. Responses match what `redpen build` writes, plus one reload script on HTML pages. Built output never contains that script.
- Watches content, templates, static files, and `site.yaml`. Only changed documents are read again. Open pages reload after an edit; CSS files from `static/` are swapped without a reload.
- Runs `before_build` [hooks](../guides/hooks.md#while-you-write) at the start and after a change, in the background. `after_build` ones run only with `-o`.
- Shows build errors in the browser with the file and line, and reloads once they are fixed. If the first load fails, the command exits `1`.
- Sends `X-Redpen-Source` with the Markdown file behind each page.
- Serves clean URLs, exact files, and `404.html` with status `404`. Supports `HEAD` and disables caching.
- Follows the rules of [`_redirects`](outputs.md#_redirects) where there is no page, always with status `302` so that browsers do not remember them. Rules with status `200` or `404`, and those with a condition such as a country, do nothing here, and neither do rules that put a part of the old address into the name of a server.
- Runs until you press {{< kbd >}}Ctrl+C{{< /kbd >}}. It is a local preview server, not a production server.
- With `--json`, prints `{ok, url, live, out, port, pages, posts, files}` and then serves until interrupted. `live` is `false` and `out` is set only with `-o`.

## edit

Open the [visual editor](../guides/editor.md) in your browser.

```text
redpen edit [DIR] [-p PORT] [--host [ADDR]] [--allowed-hosts NAMES] [--no-open] [--hooks] [--allow-publish] [--json]
```

| Option | Default | Effect |
| --- | --- | --- |
| `-p PORT`, `--port PORT` | `8080` | Port to listen on |
| `--host [ADDR]` | `127.0.0.1` | Listen on this IP address, or on all addresses without a value |
| `--allowed-hosts NAMES` | none | Also answer to these host names, separated by commas. `.example.com` covers all names below it |
| `--no-open` | off | Print the address without opening a browser |
| `--hooks` | off | Run the site's [hooks](../guides/hooks.md#while-you-write) without asking. New in 0.19 |
| `--allow-publish` | off | Ask in the terminal whether the editor may [put the site online](../guides/editor.md#put-the-site-online) through Git. The answer is remembered. New in 0.34 |
| `--json` | off | Print `{ok, url, port, sign_in, error}` and do not open a browser |

- Listens on `127.0.0.1` without a sign-in, and always includes drafts.
- With `--host` or `--allowed-hosts`, in the Docker image, and in GitHub Codespaces, every request needs a sign-in. See [Who can use the editor](../guides/editor.md#who-can-use-the-editor). `--json` then needs a token in `REDPEN_TOKEN` or `REDPEN_TOKEN_FILE`.
- When `base_url` has a path, **Open page** opens the site under that path.
- Saves to the Markdown files in `DIR`. Runs until you press {{< kbd >}}Ctrl+C{{< /kbd >}}.

## check

Validate configuration, templates, and content without writing output.

```text
redpen check [DIR] [--json]
```

`check` parses `site.yaml`, loads templates, loads posts/pages/docs, and reports missing required templates:

- Missing template referenced by a post, non-home page, or doc.
- Missing `index.html` for the home page (home page template override is honored).
- Missing `doc.html` when docs exist.
- Missing `search.html` when `search_ui: true`.
- A date in `publish_at` without an exact time, and anything on this list that would only happen once the [scheduled](../guides/scheduling.md) pages are online.
- Two content files with the same address, a content file with the address of a generated page or file, such as `/tags/` or `/feed.xml`, a file where another page needs a folder, such as `/feed.xml/`, or an address outside the output directory.
- An error in a [component](../guides/components.md).
- A [formula](../guides/writing.md#formulas) with a mistake, or with TeX that redpen doesn't know.
- A [diagram](../guides/writing.md#diagrams) with a mistake, or of a kind that redpen doesn't draw.
- A mistake in the settings of [hooks](../guides/hooks.md). It runs none.
- A published post that lacks a required field, or has a value that [`post_fields`](site-config.md#fields-of-your-posts) does not allow, and mistakes in `post_fields` itself.
- Links in the text of posts, pages, and docs that lead to no page, file, or heading of the site. These are warnings: `check` names the file and the link, and still exits with `0`.
- Shortcodes that readers would see as text: an unknown name, or a tag without its other half. Also a component that nothing is inside of, because it is never closed. These warnings name the file and the line. Not for a component that works without content (`{% if content %}`).
- Code blocks whose language is misspelled, such as `pyhton`, also as warnings.
- [Footnotes](../guides/writing.md#footnotes) without a note, notes that no number leads to, and two notes with one name, also as warnings.
- A file of a [page in HTML](../guides/writing.md#pages-in-html) that is not published, and why, also as a warning.
- A `base_url` that is not a full address, when the site has a feed with posts: its links would lead nowhere in an email. Also as a warning.

Frontmatter that can't be read stops `check`, like every command that loads the site. The message names each such file with the line and the column: `content/pages/about.md:3:16: yaml error: …`.

It also counts drafts, tags, topics, and templates. It does **not** check rendered HTML, or the links in templates and frontmatter. For output checks, run `redpen audit` after building.

```json
{
  "ok": true,
  "pages": 3,
  "posts": 4,
  "docs": 26,
  "drafts": 1,
  "tags": 2,
  "topics": 0,
  "allow_raw_html": false,
  "templates": 18,
  "warnings": [],
  "problems": [{"path": "content/docs/start.md", "title": "Start", "link": "gone.md", "kind": "page"}]
}
```

Each broken link is in `problems`, with the file, its title, the link, and a `kind`: `page` or `heading`, whichever is missing.

Human output: `check ok: N pages, N posts, N docs (N drafts), N tags, N templates`. Failures return `check failed: <details>` with exit `1`, and with more than one, each has a line of its own. Warnings, such as a `base_url` that the address of a page cannot follow, come after it and leave the exit code at `0`.

## audit

Audit existing built output without rebuilding.

```text
redpen audit [DIR] [-o OUT] [--strict] [--json]
```

- Output directory defaults to the configured `output_dir`; `-o OUT` audits another directory.
- Reports `{ok, files, links_checked, problems, warnings}`; `files` is the number of HTML files scanned.
- Exits `0` when `ok` is true, `1` when problems exist (or the output directory is missing), `2` for usage errors.
- Warnings are listed but do not change the exit code. With `--strict`, they fail the audit too.
- Failed audits print the problem list; runtime failures (for example a missing output directory) use the standard `{ok:false,error}` JSON object with `--json`.

See the [audit reference](audit.md) for every check and example output.

## search

Search site content locally without building.

```text
redpen search <query> [DIR] [--json] [--kind post|page|doc] [--tag TAG] [--limit N] [--language CODE] [--drafts]
```

| Option | Default | Effect |
| --- | --- | --- |
| `--kind K` | all | Restrict to `post`, `page`, or `doc` |
| `--tag TAG` | none | Require an exact tag, matched case-insensitively |
| `--limit N` | `20` | Cap the number of results |
| `--language CODE` | main language | Search the [translations](../guides/translations.md) to this language. New in 0.24 |
| `--drafts` | off | Include drafts (also included when config `drafts: true`) |
| `--json` | off | Print JSON instead of a table |

`--kind=`, `--tag=`, `--limit=`, and `--language=` forms are also accepted. Results come in the same order as on the `/search/` page; see [Ranking](../guides/search.md#ranking). Hidden pages, docs with `sidebar: false`, and `search: false` pages are excluded.

JSON result:

```json
{
  "query": "shortcodes",
  "corrected": "",
  "count": 1,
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

`corrected` is the query that was searched for when a word was misspelled, or `""`; see [Misspelled words](../guides/search.md#misspelled-words).

Human output prints a count and a `SCORE  KIND  TITLE  URL` table with snippets. Exit `0` even with zero results; invalid kind/limit is a usage error (`2`); missing directories and parse failures exit `1`.

## new

### Scaffold a site

```text
redpen new DIR [--json]
```

Creates a site of 46 files: `site.yaml` (`search_ui: true`), `content/posts/hello-world.md`, `content/pages/about.md`, a two-page docs section (`content/docs/index.md`, `content/docs/guides/index.md`, `content/docs/guides/getting-started.md`), the templates of the [default theme](../guides/theming.md), `static/style.css`, `static/favicon.svg`, `AGENTS.md`, and `CLAUDE.md` (which contains `@AGENTS.md`).

Refuses to scaffold into a non-empty directory. `--json` prints `{ok, dir, files}`; human output prints the file count, `next: redpen build DIR`, and an agent-skill hint.

### Create a content file

```text
redpen new post "Title" [--draft] [--description TEXT] [--tags a,b] [--json] [DIR]
redpen new page "Title" [--draft] [--description TEXT] [--tags a,b] [--json] [DIR]
redpen new doc "Title" [--draft] [--description TEXT] [--tags a,b] [--section SEC] [--order N] [--json] [DIR]
redpen new section "Title" [--description TEXT] [--order N] [--json] [DIR]
```

- `post` writes `content/posts/<slug>.md` (URL `/<blog_path>/<slug>/`, or `/<slug>/` if `blog_path` is empty).
- `page` writes `content/pages/<slug>.md` (URL `/<slug>/`).
- `doc` writes `content/docs/[<section>/]<slug>.md` (URL `/<docs_path>/[<section>/]<slug>/`). `--section` accepts a path; each segment is slugified. Without `--order`, docs get `order: 1000`.
- `section` writes `content/docs/<slug>/index.md` with `section_title`, `section_order` (from `--order`, default `1000`), and `order: 1`.
- Titles are slugified for filenames/URLs. `--description` and `--tags` may use separate or `=` forms. `--section` is valid only for `new doc`; `--order` only for `new doc` and `new section`.
- The file date is today's date in the time zone of your computer. Set `TZ`, such as `TZ=America/Chicago`, to use another zone on macOS and Linux. [In Docker](../start/install.md#with-docker), the zone is UTC until you set `TZ`. If the zone is unknown, the date is in UTC. `--draft` writes `draft: true`.
- Existing files are never overwritten (`file already exists: …`).
- `--json` prints `{ok, path, file, title, slug, kind, draft, date, url}`; human output prints `created <path>`.

### Start a version of the docs

*New in 0.22*

```text
redpen new version NAME [--from OLD] [--json] [DIR]
```

Copies the docs as they are to `content/docs-versions/OLD/` and puts `NAME` first in `docs_versions` in `site.yaml`. `--from` says what the present docs are called; only the first version of a site needs it. If anything goes wrong, the site stays as it was, and the exit code is 1. `--json` prints `{ok, version, older, dir, files, shared_files, warnings}`; `shared_files` are the files in `static/` that both versions show. See [Versions of your docs](../guides/versions.md).

### Start a translation

*New in 0.24*

```text
redpen new translation CODE [PAGE] [--json] [DIR]
```

Without `PAGE`, adds the language `CODE` to `languages` in `site.yaml` and makes `content/translations/CODE/site.yaml` with the texts of the site. With it, copies that page as a draft to translate, and starts the language if the site doesn't have it. `PAGE` is a file, with or without `content/` and `.md`, or an address. If anything goes wrong, the site stays as it was, and the exit code is 1. `--json` prints `{ok, language, name, started, files, warnings}`. See [Translate your site](../guides/translations.md).

### Add an API

*New in 0.37*

```text
redpen new api FILE [--json] [DIR]
```

Writes `content/docs/api/index.md`, a page that shows the API in the OpenAPI file `FILE`, with [`playground: true`](../guides/api-docs.md#let-readers-try-it). When there is such a page already, the new one is named after the title of the API. `FILE` is a path from where you are, or from the site. Nothing is written when the file has a mistake, and the exit code is 1. `--json` prints `{ok, file, openapi, title, url, endpoints}`. See [Docs of an API](../guides/api-docs.md).

## list

```text
redpen list [DIR] [--scheduled] [--json]
```

Lists posts, pages, and docs (all of them, including drafts and hidden docs) with kind, title, slug, URL, source, section, order, hidden flag, date, draft flag, description, and tags.

- Human output is a table (`KIND  DRAFT  DATE  URL  TITLE`) followed by counts such as `N posts, N pages (N drafts), N docs`.
- `--json` returns a JSON array of items with fields: `kind`, `title`, `slug`, `url`, `source`, `section`, `order`, `hidden`, `date`, `draft`, `description`, `tags`. Pages of an [older version of the docs](../guides/versions.md) also have `version`, and [translations](../guides/translations.md) have `language`. A page that waits for its time has `publish_at`.

`--scheduled`, new in 0.35, lists only the pages that wait for their [time](../guides/scheduling.md), soonest first. With `--json`, it prints what a timer needs:

```json
{
  "latest": "2027-01-05T14:00:00Z",
  "waiting": [
    {"publish_at": "2027-03-01T14:00:00Z", "title": "Our spring sale", "url": "/blog/spring-sale/", "file": "content/posts/spring-sale.md"}
  ]
}
```

`latest` is the last time that has passed, or `null`.

## remove

```text
redpen remove <slug|url|source> [DIR] [--json]
```

- Matches posts, pages, and docs by slug, URL, source path, `<collection_dir>/<source>`, or normalized URL. Ambiguous matches fail with a message asking for the source path.
- Removes the source Markdown file directly. There is **no confirmation prompt** and no undo; keep content under version control and verify the target with `redpen list` first.
- Does not rebuild or prune output. Run `redpen build` afterward; the next build prunes stale generated files from the manifest.
- `--json` prints `{ok, removed, kind, title, url}` where `removed` is the site-relative source path. Human output prints `removed <path> (<kind>: <title>)`.

## inspect

```text
redpen inspect [DIR] [--json]
```

Prints the resolved site configuration, content metadata, tag graph, topic graph, and route plan without writing output.

- Human output groups site settings, counts, `Posts`, `Pages`, `Docs`, `Tags`, `Topics`, and `Routes` (output path ← URL [kind]).
- `--json` returns an object with keys:
  - `site`: resolved configuration including `title`, `description`, `base_url`, `author`, `language`, directories, `blog_path`, `blog_title`, `docs_path`, `docs_title`, `docs_description`, `feed_path`, `include_drafts`, output toggles, pagination/related/search/toc settings, `allow_raw_html`, and `topics` (topic count).
  - `posts`, `pages`, `docs`: arrays of content metadata (`kind`, `title`, `slug`, `url`, `source`, `section`, `order`, `hidden`, `sidebar`, `sidebar_label`, `section_title`, `date`, `updated`, `draft`, `description`, `tags`, `categories`, `template`, `output_path`, `markdown_path`, `word_count`, `reading_time`, `list_posts`).
  - `tags`: list of `{name, slug, url, count, posts}` where `posts` is a list of post URLs.
  - `topics`: list of `{name, slug, url, count, tags, posts}`.
  - `routes`: list of `{url, path, kind}` covering every planned output (for example `home`, `markdown`, `post`, `page`, `docs`, `doc`, `openapi`, `llms`, `blog`, `blog-page`, `tags`, `tag`, `tag-page`, `category`, `category-page`, `topics`, `topic`, `search`, `404`, `feed`, `sitemap`, `robots`, `llms`, `search-index`, `headers`, `redirects`).

`inspect` does not accept `--drafts`; routes and counts use the `drafts` setting from `site.yaml`, while the content arrays list all documents.

## skill

```text
redpen skill print [FILE]
redpen skill install [--copy|--link] [--force] [--json] [DIR]
```

- `skill print` prints the embedded redpen agent skill (`SKILL.md`) to stdout. `skill print FILE` prints one of the files it refers to, such as `references/content.md`.
- `skill install` installs the skill into the site repository: `SKILL.md`, and the files in `references/` that an agent reads when it needs them.
  - **Copy (default, or `--copy`):** writes `.agents/skills/redpen/` and `.claude/skills/redpen/`.
  - **Link (`--link`):** writes `.agents/skills/redpen/` and creates a relative symlink `.claude/skills/redpen → ../../.agents/skills/redpen`.
  - Existing skill files cause an error unless `--force` is passed.
  - `--help` on `skill install` prints usage. `--json` returns `{ok, mode, root, installed:[agents_file, claude_file]}`, with the path of each `SKILL.md`.

## bench

```text
redpen bench [N] [--json]
```

Generates a synthetic site with `N` posts in a temporary directory, builds it, and reports timing. `N` defaults to `200` and must be `1` to `5000`. Only the build is timed; synthetic site generation is excluded. The temporary directory is removed afterward.

```json
{
  "posts": 200,
  "duration_ns": 39869833,
  "posts_per_sec": 5016,
  "files": 461,
  "bytes": 968428
}
```

Human output: `bench N posts: TIME, N posts/s, N files, SIZE`. Invalid counts are usage errors (`2`). See [Performance](../guides/performance.md) for what the numbers mean.

## optimize-images

Shrink the PNG and JPEG files of a site, in place.

```text
redpen optimize-images [DIR] [--max-width N] [--quality N] [-n|--dry-run] [--json]
```

| Option | Default | Meaning |
| --- | --- | --- |
| `--max-width N` | `1600` | Scale wider images down to `N` pixels; `0` keeps the size |
| `--quality N` | `82` | JPEG quality, 1 to 100 |
| `-n`, `--dry-run` | off | Report what would change and write nothing |
| `--json` | off | Print `{ok, dir, dry_run, before, after, images}` |

Works on `<static_dir>/images` if it exists, otherwise `<static_dir>`. A missing static directory fails with exit `1`; a bad option exits `2`.

- **Phone photos** are turned upright, scaled to the width limit, and saved as JPEG. Location and camera details are removed; the color profile is kept.
- **PNG files** wider than the limit are scaled. Every PNG loses its location. One that isn't scaled or turned keeps its other text, such as the drawing that draw.io saves in it. Each PNG also gets a lossless `.webp` copy next to it when that is smaller.
- A file is only rewritten when that helps, so a second run changes nothing. A drawing with few colors can get larger when it is scaled; it keeps its size then. SVG, GIF, WebP, and AVIF files are left alone.

## update

```text
redpen update [DIR] [--check | --yes] [--force] [--json]
redpen update [DIR] --undo [--json]
redpen update --help
```

Updates a release-binary install from the latest GitHub Release, and the site in `DIR` or in the current directory. In a site, it shows what would change and asks. Where nobody can answer, and without `--yes`, it updates only redpen. [Updating](../guides/updating.md) explains what an update does to a site. Requires network access plus `curl`, `sh`, and `tar`; on Windows, the `curl` and `tar` that come with it.

| Flag | Effect |
| --- | --- |
| `--check` | Show what is new for redpen and the site, and change nothing |
| `--yes` | Update redpen and the site without a question. New in 0.20 |
| `--undo` | Put the files of the site back as they were before its last update; redpen itself stays. New in 0.20 |
| `--force` | Reinstall even when the current version is already latest |
| `--json` | Print a JSON object, and ask nothing |
| `-h`, `--help` | Print update usage |

JSON results:

- `--check`: `{ok, current, latest, tag, update_available, nix_managed}`.
- Already current without `--force`: `{ok, updated:false, current, latest}`.
- Updated: `{ok, updated:true, from, to, tag, path}`.
- In a site, `--check` and `--yes` add `site`: `{from, to, update_available, updated, error, new_problems, files, pages, hooks_not_run}`. `from` is the version in `site.yaml` or `null`, `error` says why there can be no update, or is `null`, `files` has the theme files as in [`update-theme`](#update-theme), and `pages` is `{same, new_look, new_words, added, lost}`, where all but the number `same` are lists of addresses. `theme_note` says why the theme is left alone, when it is. Without the network, `latest` and `tag` are `null` and `note` says why. With `--yes`, `updated` outside of `site` is about redpen itself.
- `--undo`: `{ok, undone:true, version, files}`, with the version that `site.yaml` has then, or `null`, and the number of files.

Failures (network error, unsupported platform, checksum mismatch, Nix-managed install) return `{"ok":false,"error":"…"}` with `--json` and exit `1`. An update that would break the site fails the same way, and changes nothing, also not redpen. Nix-managed installs are detected from the running executable path (`/nix/store/`, `/.nix-profile/`, `/etc/profiles/`, `/run/current-system/`) and refused, except for the site part. In the Docker image, update redpen with `docker pull ghcr.io/steveyackey/redpen` instead. See [Releases](releases.md).

## update-theme

```text
redpen update-theme [DIR] [--apply] [--json]
redpen update-theme [DIR] --diff [--all] [--json]
redpen update-theme [DIR] -o OUT [--all] [--json]
```

Compares the templates, `style.css`, and `favicon.svg` of a site with every version that a release of redpen had, and updates those that nobody edited. Without `--apply`, nothing in the site changes. [Updating the theme of a site](../guides/theming.md#updating-the-theme-of-a-site) explains how to use it.

| Flag | Effect |
| --- | --- |
| `--apply` | Update files that are exactly as a release wrote them, and add files that are new since then. The old versions go to `.redpen-trash/theme-before-VERSION/` |
| `--diff` | Show what redpen changed since your version of each file that stays |
| `-o`, `--out OUT` | Write the new versions of these files to `OUT`, and `theme.patch` for `git apply`. `OUT` must be new or empty, and outside the site's content, templates, and static files |
| `--all` | With `--diff` or `-o`: include the files that `--apply` would update, and those that are your own or that you removed |
| `--json` | Print a JSON object |

- It does not write through symbolic links, to a read-only file, or in a read-only directory. The list names such files, files that cannot be read, and links that lead nowhere, and the others are still updated.
- The two versions after a file, as in "yours is from 0.1.0, the newest from 0.7.6", are the releases that brought that text of the file. After `--apply`, an updated file says "was from 0.1.0, now from 0.7.6".
- When a stopped update left unfinished files (`.NAME.blood-tmp-…`), the next `--apply` that succeeds removes those that hold redpen's own text.
- With `--apply`, all files are written or none. It writes nothing and exits `1` when the site would not build or its audit would find a new problem. When the site does not build as it is now, it shows that error.
- With `--json`: `{ok, version, applied, own_theme, files, new_problems}`, with `diff`, `out` and `written`, or `old_versions` when they apply. Each file has `path`, `status`, `from`, `to`, `newer_version`, `lines_added`, `lines_removed`, and `changes`, and `waits_for` when it waits. `site_error` says why the site does not build now, and `unfinished_removed` how many unfinished files were removed. The status is `current`, `update`, `new`, `edited`, `waits`, `removed`, or `own` for a file that has little in common with any version.

## version and help

```text
redpen version | --version | -V
redpen help [COMMAND] | -h | --help
```

- Prints `redpen <version>` or the usage summary respectively and exits `0`.
- `redpen <command> --help` explains a single command, and does nothing else. `-h` and `redpen help <command>` work too.

## Exit codes summary

| Code | When |
| --- | --- |
| `0` | Success, including `search` with no results, `update --check`, and `help`/`version` |
| `1` | Runtime failure, build/template/YAML/I/O error, failed audit, failed update, missing files |
| `2` | Usage error: unknown command/option, missing or invalid argument |

## Next

- [Audit reference](audit.md)
- [Frontmatter reference](frontmatter.md)
- [Site configuration](site-config.md)
- [Releases](releases.md)
