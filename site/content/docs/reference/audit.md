---
title: "Audit reference"
description: "What redpen audit checks in built HTML, its JSON report shape, exit codes, examples, and what it does not check."
order: 8
updated: "2026-12-30"
---

`redpen audit` is a post-build gate over the generated output. It does not rebuild or modify files. It walks every `.html` file in the output directory, collects metadata, ids, and internal links, and reports every problem it finds.

```text
redpen audit [DIR] [-o OUT] [--strict] [--json]
```

- `DIR` defaults to `.`; configuration is read from `<DIR>/site.yaml` (in particular `output_dir`, `search_ui`, `page_script`, and `allowed_scripts`).
- `-o OUT` / `--out OUT` audits `OUT` instead of the configured output directory.
- If the output directory does not exist, the command fails with ``output directory not found: … (run `redpen build` first)``.
- `--strict` fails on warnings too.
- Exit code is `0` when there are no problems, `1` when problems are found or the command fails, and `2` for usage errors.

## What is checked

Every `.html` file under the output directory is scanned. Checks are independent unless noted.

### HTML files from `static/`

*New in 0.32*

An HTML file in `static/`, such as a page of your own design, a widget for an iframe, or a file that proves you own the domain, is published without the theme. The audit checks only its links, files, and fragments. The other checks and the warnings on this page leave it out, and its scripts need no `allowed_scripts`.

### Document structure and metadata

| Check | Failure condition | Problem message |
| --- | --- | --- |
| Single `<h1>` | Number of `<h1>` tags is not exactly 1 | `<file>: expected exactly one <h1>, found N` |
| Meta description | No `<meta name="description">` tag (name matched case-insensitively) | `<file>: missing meta description` |
| Canonical URL | No `<link rel="canonical">` tag, except for the root `404.html` | `<file>: missing canonical link` |
| JSON-LD parse | A `<script type="application/ld+json">` body is not valid JSON | `<file>: invalid JSON-LD` |

### Script policy and unsafe attributes

| Check | Failure condition | Problem message |
| --- | --- | --- |
| Script policy | Any `<script>` whose `type` is not `application/ld+json` | `<file>: executable <script> is not allowed` |
| Search exception | Same, unless `<file>` is exactly `search/index.html` and the site config has `search_ui: true` | none |
| Page script | With `page_script: true`: a tag that differs from the one redpen writes, or a script in `_assets/` whose content differs | `<file>: executable <script> is not allowed`, `<file>: the script is not the one redpen writes` |
| Your own scripts | A script file that `allowed_scripts` does not name | ``<file>: executable <script> is not allowed. If you trust it, add "/js/tabs.js" to `allowed_scripts` `` |
| Inline event handlers | Any attribute whose name starts with `on` followed only by letters (for example `onclick`, `onload`, `onerror`) | `<file>: inline event handler attribute "onclick"` |
| `javascript:` URLs | An `href` or `src` value starting with `javascript:` (case-insensitive) | `<file>: javascript: URL in "href"` |
| `javascript:` in `srcset` | Any `srcset` candidate URL starting with `javascript:` | `<file>: javascript: URL in srcset` |
| Refused component links | A `link` field of a component with a `javascript:`, `vbscript:`, or `data:` address, which the build leaves empty | `page '<file>': component <name>: the address in '<field>' can run code…` |

JSON-LD blocks are data, not executable script, and are always allowed. The `/search/` page's inline script is allowed only when `search_ui: true` is present in the site config that `redpen audit` reads. The page script is accepted only with `page_script: true`, and only when its tag and content are exactly those of the redpen version that runs the audit. The script of ["Try it"](../guides/api-docs.md#let-readers-try-it) is accepted in the same way, on a page that has its form. Auditing an alternate output directory with `-o` still uses `site.yaml` for this decision.

#### Allow your own scripts

To use a script of your own, put it in a file and name it in `site.yaml`:

```yaml title="site.yaml"
allowed_scripts:
  - /js/tabs.js
  - https://example.com/widget.js
```

- **Files in `static/`:** write the path from the top of the site, without the path of `base_url`. A `?v=2` in the page does not matter. The audit also checks that the file exists.
- **Other sites:** write the full `https://` address, exactly as in the page. Such a script can change everything on your pages, and its owner can change it at any time.
- **Inline code is never allowed**, and neither are event handlers such as `onclick`. Move the code to a file.

This setting only tells the audit what to accept. Add the `<script src="/js/tabs.js" defer></script>` tag to a template yourself. `redpen check` and `redpen audit` warn about an entry that allows nothing.

### Ids and fragments

| Check | Failure condition | Problem message |
| --- | --- | --- |
| Duplicate ids | The same non-empty `id` value appears twice on one page | `<file>: duplicate id "foo"` |
| Fragment targets | A link has a `#fragment` and the target is an `.html` file, but no element in that file has an `id` or `<a name>` equal to the fragment | `<file>: missing fragment "#foo" in "target/index.html"` |

A fragment matches as it is written or percent-decoded, and is checked only for target files ending in `.html`. `:~:` and what follows it, as in `#setup:~:text=Run`, is a [text fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment/Text_fragments) for the browser and is left out: that link needs the page and `#setup`, and `#:~:text=Run` needs only the page. Duplicate `id` reporting is per page; empty `id` values are ignored.

### Internal links and assets

The audit collects `href` and `src` attributes and every URL in `srcset` (split on commas; `data:` URLs skipped; whitespace and descriptors ignored) from every HTML file. It skips:

- Empty values, `#`-only links, and protocol-relative `//` URLs.
- Any value with a URI scheme (`http:`, `https:`, `mailto:`, `tel:`, `data:`, and so on).
- Canonical `<link rel="canonical">` URLs.

Everything else is treated as an internal output path:

1. Query strings are stripped; a `#fragment` is split off for fragment checking.
2. A path starting with `/` resolves from the output root; a relative path resolves from the directory of the HTML file containing the link (`./` and `../` are normalized).
3. Paths ending in `/` (or `.`/`..`) resolve to `<path>/index.html`. Paths that do not end in `/` resolve as exact files. A link to `/docs` without a trailing slash looks for a file named `docs`, not `docs/index.html`, so use trailing slashes for pages.
4. The resolved target must exist among the output files of any type, or be an address that `_redirects` redirects, also with `*` or `:name`. A rule for every address (`/*`) or with the status `404` does not count, because no link would be broken then.
5. If the link has a fragment and the target is `.html`, the fragment without a text fragment must exist in that target's id/name set.

Failure message: `<file>: broken link "raw value"`.

When `base_url` has a path, such as `https://example.com/team/`, an address that starts with `/` has to start with `/team/` in the output. redpen adds the path to the addresses of your pages and files, so one without it leads to nothing in your site. The audit reports each such address once: `link "/gone/" leads to nothing in this site, which is at /team/. For another part of the domain, use the full address: <files>`.

## Warnings

Warnings do not change the exit code unless you pass `--strict`. Each names the pages it applies to.

| Area | Warns about |
| --- | --- |
| Accessibility | `<html>` without `lang`, images without an `alt` attribute (`alt=""` is fine for decoration), links and buttons without a name, form fields without a label, skipped heading levels |
| Links | Text such as "here" or "read more" that says nothing on its own (Lighthouse's English list), and a web address as text, except in [the prompt for an agent](../guides/api-docs.md#the-prompt-for-an-agent). With a path in `base_url`, a link in Markdown, a template, or `site.yaml` that [can mean two pages](../guides/deploying.md#under-a-path) until you write its full address |
| Settings | A `base_url` that the address of a page cannot follow, with what to write, and a `same_as` that is not a full address |
| Search | With a path in `base_url`, a template whose script looks for `/search-index.json` at the top of the domain, as themes before 0.3.1 do |
| Metadata | Missing `<title>` or viewport, the same title or description on several pages, relative addresses in `og:image`, `og:url`, `twitter:image`, or the canonical link, and a share image or logo of the site that has no file |
| Structured data | No `WebSite` on the home page, `BreadcrumbList` with relative addresses or fewer than two steps |
| Sitemap | An address without a page, twice, outside the site, or different from the page's canonical link; a `noindex` page in it; an indexable page missing from it; a date that is invalid or in the future in every time zone |
| Loading | Images without `width` and `height`, more than 100 rules in `_headers` (the Cloudflare Pages limit) |

The sitemap checks need an absolute `base_url`. A hidden page that should also stay out of search needs `robots: "noindex"`; until then it is reported as missing from the sitemap.

## What is not checked

- External URLs are never fetched, so dead external links pass.
- Non-HTML fragment targets (for example `feed.xml#x`) are not fragment-checked, though the file itself must exist.
- `robots.txt`, `llms*.txt`, Markdown mirrors, `search-index.json`, and `.redpen-manifest.json` contents are not validated by `redpen audit`. Only links to existing files are checked.
- JSON-LD is parsed as JSON but not validated against Schema.org vocabularies or required properties.
- Open Graph, Twitter card, and other meta tags beyond description/canonical are not required.
- HTML validity, CSS, color contrast, keyboard use, and asset sizes are not checked. No automatic check proves that a page is accessible.
- It does not rebuild; always build first (or run `redpen build` before `redpen audit`).

## JSON report

```json
{
  "ok": true,
  "files": 24,
  "links_checked": 812,
  "problems": [],
  "warnings": [
    { "message": "link without text", "count": 1, "pages": ["about/index.html"] }
  ]
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `ok` | bool | `true` when `problems` is empty, and with `--strict` also `warnings` |
| `files` | number | Number of HTML files scanned |
| `links_checked` | number | Internal links checked (one increment per link candidate after skips) |
| `problems` | list of strings | Each entry starts with the output-relative HTML path and a description |
| `warnings` | list of objects | `message`, `count` of pages, and `pages` |

When problems are found, `ok` is `false` and the command exits `1`:

```json
{
  "ok": false,
  "files": 24,
  "links_checked": 812,
  "problems": [
    "docs/guides/install/index.html: broken link \"../missing/\"",
    "docs/guides/install/index.html: missing fragment \"#setup\" in \"docs/guides/install/index.html\"",
    "docs/guides/install/index.html: duplicate id \"step\""
  ]
}
```

If the command itself fails before auditing (missing output directory, malformed `site.yaml`, I/O error), `--json` prints the usual failure object `{"ok":false,"error":"…"}` instead of a report.

## Human output and examples

Successful run:

```text
$ redpen build examples/docs
$ redpen audit examples/docs
audit ok: 18 files, 561 links checked
```

Failing run:

```text
$ redpen audit
audit failed: 2 problem(s) in public
  - docs/guides/old/index.html: broken link "../missing/"
  - blog/post/index.html: missing fragment "#heading" in "blog/post/index.html"
```

`redpen audit` prints the human failure list on stdout (runtime errors go to stderr). CI only needs the exit code.

```yaml title=".github/workflows/ci.yml"
- run: redpen build site
- run: redpen audit site
```

```sh title="terminal"
redpen build && redpen audit
redpen audit --json | jq '.problems'
```

Run the audit after migrating content. Heading slugs come from `pkg/md` and can change punctuation or repeated-hyphen handling, so stale `#fragment` links fail here rather than in production.

## Next

- [CLI reference](cli.md)
- [Outputs reference](outputs.md)
- [SEO and agents](../guides/seo-and-agents.md)
