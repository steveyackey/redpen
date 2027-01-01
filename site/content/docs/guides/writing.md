---
title: "Writing content"
description: "Frontmatter, Markdown, headings, excerpts, drafts, raw-HTML escaping, links, tags, and series in redpen."
order: 2
updated: "2026-12-31"
---

Content is plain Markdown with a YAML frontmatter block. Posts, pages, and docs share the same format; docs add a few navigation fields covered in [Docs sites](docs-sites.md). The complete field list lives in the [frontmatter reference](../reference/frontmatter.md).

## Where content lives

| Source | URL | Template |
| --- | --- | --- |
| `content/posts/<slug>.md` | `/blog/<slug>/` (or `/` + `blog_path`) | `post.html` |
| `content/pages/about.md` | `/about/` | `page.html` |
| `content/pages/guides/setup.md` | `/guides/setup/` | `page.html` |
| `content/pages/index.md` | `/` | `index.html` |
| `content/docs/index.md` | `/docs/` (or `/` + `docs_path`) | `docs.html` if present, else `doc.html` |
| `content/docs/guides/install.md` | `/docs/guides/install/` | `doc.html` |

Posts are sorted newest first by `date`, then by slug. Pages keep path order. Set `slug` or `url`/`permalink` in frontmatter to override the computed URL, and `template` or `layout` to choose a different template.

- Dots in file names are kept: `node.js.md` becomes `/node.js/`.
- Two pages with the same address stop the build, and so does an address outside the output directory. `redpen check` finds these clashes too, also with a generated page such as `/tags/`.

## Frontmatter basics

A file starts with `---`, then the YAML fields, then a closing `---`. Give every page a `title` and a real `description`. The description feeds meta tags, cards, feeds, `llms.txt`, search results, and the docs sidebar.

```yaml title="content/pages/example.md"
---
title: "Writing content"
description: "Frontmatter, Markdown, headings, links, and tags in redpen."
---

Body Markdown starts here.
```

Titles default to a Title Case version of the filename (`hello-world.md` becomes "Hello World"). Quote dates so YAML treats them as strings:

```yaml
---
title: "Designing a Zero-JavaScript Blog"
date: "2026-12-10"
updated: "2026-12-18"
description: "Why plain HTML and CSS still make the most resilient blog."
tags: [Performance, Design, Web]
series: "Publishing on the open web"
series_order: 1
---
```

Accepted date inputs include ISO dates, RFC 3339 timestamps, RFC 822 dates, and common human-readable dates. Normalized values appear on the page as `date_iso`, `date_rfc3339`, `date_rfc822`, `date_human`, and `updated`. Any extra frontmatter keys are preserved and exposed as `page.<key>`. For example, `readTime: 4` becomes `page.readTime`.

## Markdown and headings

redpen renders GitHub-flavored Markdown: tables, task lists, strikethrough, autolinks, blockquotes, [footnotes](#footnotes), and fenced code blocks. [Formulas](#formulas) and [diagrams](#diagrams) are one setting away.

Write the language after the opening fence, and the code gets its colors when the site is built, without JavaScript:

````markdown
```go
fmt.Println("hello")
```
````

redpen knows these languages, also by their usual short names such as `js`, `cs`, `rb`, `tf`, and `ps1`:

- **Programming:** Blood, C, C++, C#, Dart, Elixir, Go, Java, JavaScript, Kotlin, Lua, Objective-C, PHP, Python, Ruby, Rust, Scala, Swift, TypeScript, Zig
- **Pages and styles:** HTML (also for Vue and Svelte), XML, CSS, SCSS, Less, Markdown
- **Shells and data:** Bash, PowerShell, SQL, GraphQL, HTTP, JSON, YAML, TOML, INI, `.env`, diff
- **Infrastructure:** Dockerfile, HCL (Terraform), Makefile, nginx, Nix

Code in any other language is shown as plain text. When a name looks misspelled, such as `pyhton`, `redpen check` says so.

Start body headings at `##`. The frontmatter title renders as the page's only `<h1>`; `redpen audit` checks that every page has exactly one. Headings `h2` through `h6` get anchor ids and become the page's table of contents when `toc` is enabled (the default).

```markdown
## A section heading

Some **bold**, *italic*, and `inline code`.
```

Heading ids come from `pkg/md`. Punctuation and repeated hyphens can produce different slugs than other generators, so after migrating content run `redpen audit`; it reports stale `#fragment` links.

To choose the id yourself, for example to keep an address that other sites link to, write it at the end of the heading: `## Set it up {#setup}`. It does not show on the page, in the table of contents, or in search. An id has no spaces, quotes, or `<>&#{}` in it. To end a heading with such text instead, write `\{#setup}`.

## Footnotes

*New in 0.35*

Write `[^1]` where the number goes, and the note on a line of its own, anywhere on the page:

```markdown
Plain pages load fast.[^1] They also last.[^archive]

[^1]: On a slow phone too.
[^archive]: The first web page still opens today.

    A second paragraph of a note is indented by four spaces.
```

The page shows numbers in the order of the text, whatever the names in the file are, so you never have to renumber. The notes stand at the end of the page, each with a link back to its number. The same `[^1]` can be used several times.

A `[^1]` without a note stays as you wrote it, and a note without a number is not shown. `redpen check` tells you about both. In code, in the text of a link, and after a backslash (`\[^1]`), it is only text.

Excerpts and search have the text without the numbers; search also finds the words of the notes. Notes work inside callouts and other components, and a component works in a note. In [`redpen edit`](editor.md#write), type `/footnote`.

## Formulas

*New in 0.40*

Turn them on for the site:

```yaml title="site.yaml"
formulas: true
```

Then write them in TeX, between single dollar signs in a sentence, or between double ones on lines of their own:

```markdown
The area is $\pi r^2$, as the sum shows:

$$
\sum_{k=1}^{n} k = \frac{n(n+1)}{2}
$$
```

The area is $\pi r^2$, as the sum shows:

$$
\sum_{k=1}^{n} k = \frac{n(n+1)}{2}
$$

redpen draws them when it builds the site, as [MathML](https://developer.mozilla.org/en-US/docs/Web/MathML), which browsers show without a script and screen readers can read. Pages without a formula get nothing extra. It knows the usual TeX of KaTeX and LaTeX: fractions, roots, sums, matrices, `cases`, `aligned`, `\text`, `\color`, and `\tag{1}` for a number at the side. A formula with a mistake, or with a command that redpen doesn't know, stops the build, and the message names the page and the formula.

Money stays money: in `$5 or $10`, the second dollar sign has a space before it, so nothing is drawn, and two amounts in different items of a list or cells of a table never become one formula. When two amounts do, as in `$5 or 10$`, write `\$`. Code is never a formula. In a table, write `\|` for a `|` in a formula, as on GitHub. Search, excerpts, the feed, and the Markdown copies have the TeX.

In [`redpen edit`](editor.md#write), type `/formula`.

### A font for formulas

Formulas need a font with mathematical signs. Macs, iPhones, and Windows have one. Android and some Linux computers don't, and show brackets and roots that are too small for what is in them. If many of your readers use a phone with Android, put [STIX Two Math](https://github.com/stipub/stixfonts) as a `.woff2` file in `static/fonts/`, and name it in `static/style.css`. Browsers load it only on pages with a formula:

```css title="static/style.css"
@font-face {
  font-family: "STIX Two Math";
  src: local("STIX Two Math"), url("/fonts/STIXTwoMath-Regular.woff2") format("woff2");
  font-display: swap;
}
```

## Diagrams

*New in 0.40*

Turn them on for the site:

```yaml title="site.yaml"
diagrams: true
```

Then write them in [Mermaid](https://mermaid.js.org/intro/syntax-reference.html), as code in the language `mermaid`, as on GitHub:

````markdown
```mermaid
flowchart LR
  A[Write in Markdown] --> B{Any mistakes?}
  B -->|yes| A
  B -->|no| C([Online])
```
````

```mermaid
flowchart LR
  A[Write in Markdown] --> B{Any mistakes?}
  B -->|yes| A
  B -->|no| C([Online])
```

redpen draws them when it builds the site, without a script, in the colors and the font of your theme, light and dark. Pages without a diagram get nothing extra. One that is wider than the text gets a little smaller, and then scrolls.

It draws five kinds: `flowchart` (or `graph`), `sequenceDiagram`, `stateDiagram-v2`, `classDiagram`, and `pie`. Another kind, a mistake, or a line that asks for something redpen doesn't draw, such as `click`, `linkStyle`, or a color it doesn't know, stops the build, and the message names the page and the line. Themes and settings in `%%{init}%%` or `config:` are the exception: the looks come from your site. Give a box a color of its own with `style A fill:#fde68a`. The words on it turn black or white, so that they can be read. Labels are plain text: `**bold**` and icons such as `fa:fa-car` show as they are written.

Screen readers read the title of a diagram, or else its words. Say it better with a line `accTitle: How a post goes online` inside the diagram, and add more with `accDescr:`. Search, the feed, and the Markdown copies have the source.

To show the source of a diagram instead, call its language `text`. In [`redpen edit`](editor.md#write), type `/diagram`.

## Excerpts and reading time

- If frontmatter sets `excerpt`, that text is used.
- Otherwise, if `description` exists, it is truncated to `excerpt_length` bytes (default `240`) on a word boundary with `…`.
- Otherwise an auto-excerpt uses the Markdown before `<!-- more -->` when present, or the first paragraph, truncated the same way.
- Reading time is `ceil(word_count / 200)`; words are split on whitespace.

## Drafts

Set `draft: true` to create a draft. Drafts are excluded from every generated output: HTML pages, home/blog/tag/topic listings, RSS, sitemap, search index and search page, `llms*.txt` and bundles, and `_redirects`.

Preview drafts locally with `--drafts`:

```sh title="terminal"
redpen serve --drafts -p 8080
redpen build --drafts -o preview
```

A production build includes drafts only if `drafts: true` is set in `site.yaml`. Avoid enabling that for published sites.

To publish a draft at a later time, give it a `publish_at`: see [Scheduled posts](scheduling.md). A `date` in the future does not hold a post back.

## Raw HTML is opt-in

Raw HTML in Markdown is escaped by default. Tags such as `<kbd>` or `<div>` appear as literal text unless you enable raw HTML for the document.

{{< callout type="warning" title="Trusted content only" >}}
Enable raw HTML per trusted document with `raw_html: true` in frontmatter, or per build with `allow_raw_html: true` in `site.yaml`. Both disable Markdown's safe HTML filtering and pass markup through without sanitizing. Never enable them for user-submitted or untrusted Markdown. Prefer [shortcodes](shortcodes.md) or template markup.
{{< /callout >}}

A `<script>`, `<style>`, or `<iframe>` goes through too. Start it on a line of its own, because in the middle of a paragraph Markdown changes what is inside it. `redpen audit` reports scripts that [`allowed_scripts`](../reference/site-config.md) does not name. While you edit, scripts do not run and frames show only pages from other sites (`https://`), so that nothing in a page can use the editor. The preview runs them as the built site does: a script there can do what you can do in the editor. So allow HTML only for text that you trust.

When raw HTML is enabled, shortcodes, syntax highlighting, and TOC extraction still run. Markdown mirrors and `llms*.txt` keep the HTML as written, without shortcode tags. So does the search `text`.

```yaml
---
title: "Trusted page"
raw_html: true
---
```

## Pages in HTML

*New in 0.32*

Some pages need a layout of their own, such as a price list or a page that comes from another site. Write such a page in HTML and put it in `content/pages/`, next to the Markdown pages. `content/pages/pricing.html` becomes `/pricing/`:

```html title="content/pages/pricing.html"
---
title: "Pricing"
description: "What each plan costs, side by side."
---
<style>
  .plans { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: 1rem; }
</style>
<div class="plans">
  <div><h2 id="free">Free</h2><p>For one person.</p></div>
  <div><h2 id="team">Team</h2><p>For everyone. <a href="about.md">Ask us</a>.</p></div>
</div>
```

- **What stays the same:** the page has the header, footer, and title of your site, takes the same frontmatter, and is in the sitemap, search, and `llms.txt`.
- **What is different:** the file is used as it is written. Markdown, shortcodes, and template tags mean nothing in it. redpen changes only links, which can name a `.md` file as on every page, and pictures, which get their size and smaller copies.
- **Headings:** start with `<h2>`. The `title` is already the `<h1>` of the page. Give headings an `id` to have them in the table of contents.
- **Links to the page** work as if it were in Markdown: `[Pricing](pricing.md)`, or its address.
- **More room:** `layout: wide` in the frontmatter makes the page wider, and `toc: false` leaves out the box with its headings.
- **The editor leaves it alone.** `redpen edit` doesn't list the page or change it, not even its links when you move another page. `redpen check` names links that lead nowhere.
- **Scripts** need [`allowed_scripts`](../reference/audit.md#allow-your-own-scripts), as on every page.
- **Only `content/pages/`** can hold HTML pages.

The frontmatter is what makes the file a page. An `.html` file without it is not published, and neither is one that holds a whole HTML document, one with a `.md` file of the same name, or one with an address that redpen keeps for its own pages: the blog, the docs, `/tags/` (or where `tags_path` puts it), `/topics/`, `/search/`, `/404/`, and the languages, such as `/de/`. `redpen check` names each of them, with the reason.

For a page without the design of your site, write the whole document, from `<!doctype html>` on, and put it in `static/`: `static/launch/index.html` is published at `/launch/`. It is in no menu, sitemap, or search.

## Linking between pages

Write internal links to other Markdown sources as relative `.md` paths:

```markdown
See [Shortcodes](shortcodes.md) and the [CLI reference](../reference/cli.md#update).
```

In built HTML, each relative or root-relative `.md` `href` (with optional `#fragment`) is rewritten to the page URL:

- The trailing `index` segment is dropped and a directory-style trailing slash is added.
- `./` and `../` resolve against the current page URL, including `index.md` pages resolved from their directory URL.
- If that is not the address of one of your files, the link is read as a path from one file to the other. So `[Visit](../pages/visit.md)` in a post leads to `/visit/`, and links to files with a `slug` or `url` of their own work too.
- Fragments are preserved.
- External `http(s)://`, `mailto:`, protocol-relative, and fragment-only links are left alone. So are links with a query string, unless they are read as a path between files.

Template links (including the `Read as Markdown` mirror link and `<link rel="alternate" type="text/markdown">`) are never rewritten. Markdown mirrors and `llms*.txt` get the address of the page too, so agents can follow the links from any copy. `search-index.json` `text` keeps them as written.

## Tags, topics, archives, and series

- **Tags:** `tags: [A, B]` creates a tag page at `/tags/<slug>/` for each tag and a tag cloud at `/tags/` when templates exist. A singular `tag: "C"` is appended when non-empty and not already present; the `tags` list order is kept. Arbitrary extras such as `readTime` or `tagColor` stay available on `page.*`.
- **Topics:** configured in `site.yaml` as groups of tags. See [Blogs](blogs.md#topics) for the config and route behavior.
- **Archives and listing pages:** set `list_posts: true` on any page to receive `posts` and `posts_by_year`; add `template: "archive.html"` for the default archive layout.
- **Related posts:** computed from shared tags on post pages, capped by `related_count` (default `3`).
- **Series:** set `series: "name"` and optional `series_order` on posts to get `series`, `series_name`, and `has_series` context.

## Code blocks and shortcodes

Always name the language on fenced code blocks. Add a `title` to wrap the block in a styled code frame:

````markdown
```toml title="site.yaml"
title: "My Site"
```
````

Shortcodes add callouts, figures, details, tabs, keyboard keys, link cards, cards, and steps without raw HTML. Markdown mirrors and llms bundles get their text, links, and images as plain Markdown. See [Shortcodes](shortcodes.md).

## Before you publish

1. Every page has a `title` and a one-sentence `description`.
2. Body headings start at `##`.
3. Internal links use relative `.md` paths.
4. Drafts are omitted from production builds (`redpen build` without `--drafts`).
5. Run `redpen build`, `redpen audit`, and optionally `redpen search` before deploying.
