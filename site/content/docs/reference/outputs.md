---
title: "Generated outputs"
description: "Every file and path a redpen build writes, including Markdown mirrors, feeds, llms bundles, search index, headers, redirects, and manifest pruning."
order: 6
updated: "2027-01-02"
---

A redpen build writes HTML pages, Markdown mirrors, feed and crawler files, agent indexes, hosting files, static assets, and `.redpen-manifest.json`. All paths are relative to the output directory (`public/` by default, or `output_dir` / `-o OUT`).

## HTML pages

| Path | Source | Template | Conditions |
| --- | --- | --- | --- |
| `index.html` | `content/pages/index.md` | `index.html` unless frontmatter template overrides | Always; synthetic when no `index.md` |
| `index.md` | Home page Markdown mirror | none | `markdown_mirrors: true` |
| `<blog_path>/<slug>/index.html` | `content/posts/<slug>.md` | `post.html` | One per published post |
| `/<path>/index.html` | `content/pages/**/*.md` | `page.html` | One per non-home page; nested paths preserved; `.../index.md` maps to its directory. [Pages in HTML](../guides/writing.md#pages-in-html) (`.html`) work the same way |
| `<blog_path>/index.html` | Synthetic | `blog.html` | `blog_path` non-empty and `blog.html` exists |
| `<blog_path>/page/N/index.html` | Synthetic | `blog.html` | `posts_per_page` > 0 and more than one page of posts; `N` starts at 2 |
| `tags/index.html` | Synthetic | `tags.html` | `tags.html` exists, and the site has a blog (`blog_path` is not empty) or tags |
| `tags/<slug>/index.html` | Synthetic | `tag.html` | `tag.html` exists and a published post uses the tag |
| `tags/<slug>/page/N/index.html` | Synthetic | `tag.html` | `paginate_tags: true`, `posts_per_page` > 0, and enough posts |
| `<categories_path>/<slug>/index.html` | Synthetic | `category.html` | `categories_path` is set, `category.html` exists, and a published post has the category. Split into pages like tags |
| `topics/index.html` | Synthetic | `topics.html` | `topics` configured and `topics.html` exists |
| `topics/<slug>/index.html` | Synthetic | `topic.html` | `topics` configured and `topic.html` exists |
| `<docs_path>/index.html` | `content/docs/index.md` or synthetic | `docs.html` if present, else source template or `doc.html` | Docs mode active |
| `<docs_path>/<section>/index.html` | `content/docs/<section>/index.md` | `doc.html` or frontmatter template | Section landing pages |
| `<docs_path>/<section>/<page>/index.html` | `content/docs/**/*.md` | `doc.html` | Every doc page, including hidden docs and section pages |
| `<page>/<endpoint>/index.html`, `<page>/types/<type>/index.html` | The OpenAPI file that the page names with [`openapi`](../guides/api-docs.md) | As for the page | Each endpoint, and each type that is not shown whole in one. New in 0.37 |
| `<page>/openapi.yaml`, `.yml`, or `.json` | The same file, copied | none | Nothing in it is `x-internal`. New in 0.37 |
| `search/index.html` | Synthetic | `search.html` | `search_ui: true` and `search.html` exists |
| `<docs_path>/<version>/…` | `content/docs-versions/<version>/**/*.md` | As for the docs | Each [older version of the docs](../guides/versions.md) |
| `search/<version>/index.html` | Synthetic | `search.html` | Each older version, as for `search/index.html`. Its index is `search/<version>/index.json` |
| `404.html` | Synthetic | `404.html` | `404.html` exists |
| `<code>/…` | `content/translations/<code>/…`, and docs in the main language where one is missing | As above | Each other language in [`languages`](../guides/translations.md), with its own home page, lists, feed, search, `llms*.txt`, and 404 page |

Notes:

- `tags_path` puts the pages of tags in another folder than `tags/`.
- Without a blog and tags, `tags/index.html` is still written when `site.yaml`, your content, or one of your templates links to `/tags/`, so that the link works.
- `blog_path: ""` disables the blog index and publishes posts at `/<slug>/`.
- Drafts are filtered before any route is generated, so no draft HTML, listing entry, feed item, sitemap entry, search entry, llms entry, mirror, or redirect is written unless `--drafts` or `drafts: true`. The same goes for [scheduled](../guides/scheduling.md) pages before their time.
- Hidden docs still produce their HTML page and Markdown mirror. They are omitted from navigation, pager, sitemap, search, and llms outputs.
- `content/docs/index.md` is the docs landing page and is not repeated as a section page. Section `index.md` files appear first in their section.
- Older versions of the docs have pages, Markdown mirrors, and redirects. They are not in the sitemap, the llms files, or `search-index.json`.
- A page in another language that shows the original has no Markdown mirror, and is not in the sitemap, the llms files, or a search index. `sitemap.xml`, `robots.txt`, `_headers`, and `_redirects` are at the top only, and hold for all languages.
- Titled code fences, shortcodes, and `page.content` link rewriting happen in rendered Markdown content only.

## Markdown mirrors

When `markdown_mirrors: true` (default), each content page gets a mirror at its URL with `index.md` in place of `index.html`:

| Page | Mirror |
| --- | --- |
| Home (`/`) | `index.md` |
| Post `/blog/hello/` | `blog/hello/index.md` |
| Page `/about/` | `about/index.md` |
| Docs landing `/docs/` | `docs/index.md` (only when `content/docs/index.md` exists) |
| Docs page `/docs/guides/install/` | `docs/guides/install/index.md` |

Mirror contents:

- **Posts, pages, docs pages, and docs landing:** the title as a `#` heading, the description as a blockquote, and the Markdown body. A body that starts with a `#` heading of its own keeps that one. Fence `title=` metadata stays as written. Links to pages and to files next to the page become addresses from the top of the site (see [Links](#links-in-markdown-mirrors)). The tags of shortcodes and components are left out: the text inside stays, titles become bold lines, and links and images become Markdown. The same goes for the llms files.
- **Home:** the same for `content/pages/index.md` when present and non-empty; otherwise a generated `# <title>` and blockquote description.
- **Not generated for:** synthetic blog, tags, tag, topics, topic, search, and 404 routes, and a synthetic docs landing without a source `index.md`.
- Mirrors are advertised with `<link rel="alternate" type="text/markdown">` and the default theme's `Read as Markdown` link. Both point directly at the mirror URL; link rewriting never changes them.
- Hidden docs still get mirrors. Drafts do not. Set `markdown_mirrors: false` to disable all mirrors and set `page.markdown_url` to `""`.

## Feeds and crawlers

| Path | Toggle | Contents |
| --- | --- | --- |
| `<feed_path>` (default `feed.xml`) | `feed_path` non-empty | RSS 2.0: channel title, home link, description, language, managing editor, `atom:link`, `lastBuildDate`, and items with title, absolute link, `guid`, `pubDate`, excerpt description, full `content:encoded` in CDATA with full addresses for its links and pictures (*New in 0.41*; links within the post stay short), and tag categories |
| `sitemap.xml` | `sitemap: true` | Every indexable page at its canonical address, with `lastmod` from `updated`, else `date`; listings use their newest post. No drafts, hidden docs, `noindex` pages, `/search/`, or `404.html`. Past 50,000 addresses or 50 MB it lists `sitemap-1.xml`, `sitemap-2.xml`, … |
| `robots.txt` | `robots: true` | `User-agent: *` + `Allow: /`, an `Allow` or `Disallow` for each AI crawler (`allow_ai_training`, `allow_ai_search`, `allow_ai_crawlers`), and `Sitemap: <base_url>/sitemap.xml` when `sitemap` is true |

- The RSS feed includes only published posts and uses the newest post's RFC 822 date for `lastBuildDate`; there is no build timestamp.
- The sitemap excludes drafts and hidden docs. Hidden docs are excluded because they are not in the visible docs list.
- AI crawler user agents: `GPTBot`, `ClaudeBot`, `Google-Extended`, `Applebot-Extended`, and `CCBot` for training; `OAI-SearchBot`, `ChatGPT-User`, `Claude-SearchBot`, `Claude-User`, `PerplexityBot`, and `Perplexity-User` for search.
- All absolute URLs use `base_url`. If `base_url` is empty, sitemap/feed/llms links are still rooted as provided.

## Agent outputs

| Path | Toggle | Contents |
| --- | --- | --- |
| `llms.txt` | `llms: true` | H1 title, blockquote description, `## Posts`, `## Docs` (per-section bundle links + pages), `## Pages` (including the home page when `index.md` exists), `## Feeds & tools` |
| `llms-full.txt` | `llms: true` | Full Markdown body of every included post, page (including home), and doc, with title, canonical URL, and metadata (date/tags for posts, description for docs) |
| `llms-small.txt` | `llms: true` | Abridged digest: linked headings and description/excerpt per post, doc, and page; no full bodies |
| `_llms-txt/docs.txt` | `llms: true` | Full Markdown bundle for the root docs section, when it has included docs |
| `_llms-txt/docs-<slug>.txt` | `llms: true` | Per-section bundle; nested `guides/advanced` becomes `docs-guides-advanced.txt`; sections with no included docs get no bundle |
| `search-index.json` | `search_index: true` | Compact deterministic JSON array of indexed entries |
| `search/index.html` | `search_ui: true` + `search.html` | Static catalog plus one inline script |
| `_assets/page.HASH.js`, `_assets/search.HASH.js`, `_assets/search-index.HASH.json` | `page_script: true` | The page script, the search code, and the index it reads |
| `_assets/playground.HASH.js` | `playground: true` on the page of [an API](../guides/api-docs.md#let-readers-try-it) | The script of "Try it" and "Authorize". Only the start page and the endpoints of that API load it. New in 0.37 |
| `_assets/api.HASH.js` | `page_script: true`, or `playground: true` on the page of an API | Remembers the [language of the examples](../guides/api-docs.md#languages-of-the-examples), and copies [the prompt for an agent](../guides/api-docs.md#the-prompt-for-an-agent). Only the start page and the pages of endpoints load it. New in 0.38 |
| `_assets/NAME.HASH.EXT` | `fingerprint: true` | Copies of the stylesheets, icons, and images that pages load |
| `_assets/NAME-828.HASH.EXT`, `_assets/NAME-1320.HASH.EXT` | `phone_images` is not `false`, and a page shows an image wider than that | [Smaller copies for phones](../guides/performance.md#smaller-images-for-phones). New in 0.39 |
| `.redpen-images.txt` | the same | The sizes of these copies, so that the next build doesn't make them again. It may be deleted. New in 0.39 |

Exclusions and ordering:

- Drafts are excluded from every agent output.
- `llms.txt`, `llms-full.txt`, `llms-small.txt`, and bundles exclude docs with `hidden: true` or `sidebar: false`, and any document with `llms: false`.
- The home page is included in llms outputs and search only when `content/pages/index.md` exists; a synthetic home is not included. The home mirror still exists when mirrors are enabled.
- `search-index.json` order: posts newest first, then pages (home first when `index.md` exists), then docs in navigation order (landing first). Entries exclude hidden, `search: false`, and (`sidebar: false` docs) pages.
- In `search-index.json`, `url` is the address from the top of your site, such as `/guides/setup/`, and `permalink` is the full address from `base_url`. When `base_url` has a path, only `permalink` includes it.
- `llms.txt` and `llms-small.txt` leave out a section with no entries: a site without docs has no `## Docs`. `## Feeds & tools` lists the RSS feed only when `feed_path` is set, the sitemap when enabled, `llms-full.txt`, `llms-small.txt`, and `search-index.json` when `search_index` is true.
- Bundle headings use the site title, section title, description, canonical site URL, and each doc's title, URL, description, and raw body.

## Hosting files

### `_headers`

Written when `headers_file: true` (default), in Cloudflare Pages / Netlify syntax:

```text
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Permissions-Policy: camera=(), microphone=(), geolocation=()

/*index.md                  (when Markdown mirrors are on)
  Content-Type: text/markdown; charset=utf-8
  Access-Control-Allow-Origin: *
  Link: <https://example.com/:splat>; rel="canonical"

/*.txt                      (llms files and docs bundles)
  Content-Type: text/plain; charset=utf-8

/search-index.json          (when search_index is true)
  Content-Type: application/json; charset=utf-8

/_assets/*                  (with page_script, fingerprint, or playground)
  Cache-Control: public, max-age=31536000, immutable
```

The security headers apply to all paths. The other rules are patterns, so the file stays far below the 100 rules that Cloudflare Pages reads, however large the site is. The `Link` header names the HTML page as the original of its Markdown mirror; Cloudflare fills in `:splat` with the matched path. `Access-Control-Allow-Origin` (*New in 0.41*) lets the [editor](../guides/editor.md#put-the-site-online) see whether a page that you published is online. Browsers send no cookies along, so behind a sign-in nobody else can read the copies with it.

Netlify reads the same file and documents wildcards in paths, but not `:splat` in header values. On Netlify, check the `Link` header of a mirror, or set `headers_file: false` and add your own `static/_headers`.

### `_redirects`

For other redirects, such as a short address for a file elsewhere, add your own `static/_redirects`:

```text title="static/_redirects"
/install.sh https://example.com/releases/latest/install.sh 302
```

The build puts these rules first and adds the ones for aliases after them. `redpen check` and `redpen audit` accept links to addresses that are redirected, also by rules such as `/old/* /new/:splat 301`. A rule for every address (`/*`) does not count, so that they still find broken links. `redpen serve` and `redpen edit` follow the rules too, so you can [try them](cli.md#serve) before you publish.

Rules for aliases are written when a published document has non-empty `aliases`. Each alias becomes a line:

```text
<normalized alias> <document url> 301
```

When `base_url` has a path, such as `/team`, the document address starts with it, and each alias gets a second line for its address with the path: `/team/old/ /team/new/ 301`.

Aliases from posts, pages, docs landing, and docs pages are included. Drafts are excluded. An alias that is the address of a page or a static file that exists gets no rule, because some hosts would send readers away from that page. If all aliases are removed, the next build prunes the previously written `_redirects` because it is no longer in the manifest.

## Static files

Everything under `static_dir` (default `static/`) is copied recursively to the output root after generated files are written. Dotfiles and dot-directories (names starting with `.`) are skipped. Static files are recorded in the manifest like generated output.

If a static file has the same path as a generated file, the static copy happens later and overwrites it (except `_redirects`, which is [merged](#_redirects)); avoid naming conflicts with generated routes.

## `.redpen-manifest.json` and pruning

Every build writes `<output>/.redpen-manifest.json`: a compact, deterministic, sorted JSON array of every output path written by that build:

```json
["_headers","docs/guides/index.html","docs/guides/index.md","index.html","index.md","style.css"]
```

- Recorded paths cover HTML, Markdown mirrors, feeds, sitemap, robots, llms files and bundles, search index/page, headers, redirects (when written), static copies, and `404.html`.
- The manifest itself is never listed. Paths are relative to the output root with no leading slash.
- **On the next build in the same output directory:** redpen reads the previous manifest and deletes any previously recorded path that is not written by the new build. This removes stale posts, pages, tags, topics, mirrors, feeds, bundles, and headers/redirects when content or templates are removed.
- **Safety rules:** deletion is files only (directories are not removed), paths that are absolute or fail safe-relative validation are skipped, missing files are ignored, the manifest is never deleted by pruning, and files not present in the previous manifest are never scanned or deleted. Unknown files such as `CNAME` are preserved.
- A missing or malformed previous manifest is treated as empty (no pruning); the new manifest is still written.
- A generated file that already has the same content is not written again. Pruning runs after all writes, and the new manifest is written last.
- **Hooks:** files that an `after_build` [hook](../guides/hooks.md) adds to the output are recorded too. Files that were there before, version control folders such as `.git`, and, when the output is the site's own folder or one above it, files in the site are not.
- A build that stops on an error adds the new files that it did write to the manifest, and the next build that works removes the ones that no longer belong. It can't when the disk is full or when you stop it by hand; then delete the output folder's leftovers yourself.

## Links between pages

During rendering of a Markdown body, redpen rewrites `href` values in the rendered HTML that end in `.md` (optionally followed by `#fragment`):

- Relative and root-relative paths are resolved: `./` and `../` are normalized against the page URL (with `index.md` pages resolved relative to their directory), a trailing `index` segment is dropped, and a trailing slash is added.
- If the result is not the address of one of your Markdown files, a relative path is read as a path between the files, and becomes the address of that file's page: `../pages/visit.md` in a post becomes `/visit/`, also when `visit.md` sets a `slug` or `url`. Such a link may end in a query, `visit.md?from=post`.
- Fragments are preserved: `../reference/cli.md#update` becomes `/docs/reference/cli/#update`.
- Links with an external scheme (`http:`, `https:`, `mailto:`, `javascript:`, and any other scheme), protocol-relative `//` links, and fragment-only links are untouched. So are links containing `?`, unless they are read as a path between the files.
- Rewriting applies only to rendered Markdown content HTML. Template output (including mirror links and `<link rel="alternate">`), `search-index.json` `text`, and static files are never rewritten.

### Links in Markdown mirrors

Markdown mirrors, `llms-full.txt`, and the docs bundles hold the same text in different places, so a relative link in them would lead nowhere. redpen writes the address from the top of the site instead:

| In the page `content/docs/guides/a.md` | In the copies |
| --- | --- |
| `[Install](../start/install.md#docker)` | `[Install](/docs/start/install/#docker)` |
| `[Next](b.md?v=2)` | `[Next](/docs/guides/b/?v=2)` |
| `![Plan](plan.png)` | `![Plan](/docs/guides/a/plan.png)` |
| `[name]: b.md "Title"` | `[name]: /docs/guides/b/ "Title"` |

- When `base_url` has a path, such as `https://example.com/team/`, these addresses start with `/team`, and so do addresses that start with `/` and lead to a page or file of the site. See [under a path](../guides/deploying.md#under-a-path).
- Links to other websites, to headings of the same page, and other addresses that start with `/` stay as written, except `/….md` links to pages.
- Code blocks, inline code, and HTML comments stay as written.

## Determinism

Output is deterministic. It contains no build timestamps, random ordering, or absolute environment paths. Ordering of posts, tags, topics, docs, sitemap entries, llms entries, search entries, and the manifest is stable for the same inputs.

## Next

- [Audit reference](audit.md)
- [SEO and agents guide](../guides/seo-and-agents.md)
- [Site configuration](site-config.md)
- [Releases](releases.md)
