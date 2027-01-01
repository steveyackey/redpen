---
name: redpen
description: Write content for, configure, theme, build, preview, publish, and fix websites made with redpen, the static site generator (blogs, docs sites, home pages). Also for owners who don't write code and ask to add a post, change a photo, or put the site online. Use when a task touches a redpen site's site.yaml, its Markdown in content/posts, content/pages or content/docs, its templates/*.html or static/style.css; shortcodes and components; search, tags, topics, pagination, drafts, RSS, sitemap or llms.txt; image optimization; moving a site from Astro or Starlight; or the redpen commands (build, serve, edit, check, audit, search, new, list, remove, inspect, optimize-images, update, update-theme). For work on redpen's own source code, use redpen-dev instead.
---

# redpen sites

redpen turns Markdown, YAML frontmatter, and HTML templates into a fast static site of plain HTML and CSS, with RSS, a sitemap, `llms.txt`, a search index, and Markdown copies of every page.

## Read more when you need it

These files are next to this one. `redpen skill print references/content.md` prints one too.

| File | Read it when you |
| --- | --- |
| [`references/content.md`](references/content.md) | write posts, pages, or docs: frontmatter, docs sections and order, an API from its OpenAPI file, versions of the docs, translations, links, tags, topics, series, images |
| [`references/shortcodes.md`](references/shortcodes.md) | want callouts, tabs, steps, cards, figures, or other things that Markdown can't do, or make a component of the site's own |
| [`references/owners.md`](references/owners.md) | work for someone who doesn't write code, or put a site online: how to talk about it, what common requests need, publishing |
| [`references/configuration.md`](references/configuration.md) | change `site.yaml`, or run a program such as Tailwind at each build (`hooks`) |
| [`references/templates.md`](references/templates.md) | change the HTML: which template makes which page, overriding one part or all, partials, syntax, filters, the values each template gets |
| [`references/outputs.md`](references/outputs.md) | work on search, RSS, the sitemap, `llms.txt`, headers, or redirects |
| [`references/cli.md`](references/cli.md) | need a command's options, install or update redpen, or check a site over HTTP |
| [`references/migrating.md`](references/migrating.md) | move a site from Astro, Starlight, or similar |

The documentation for people is at <https://use-redpen.dev/docs/>.

## Start a new site

1. Ask the person what you don't know yet: what the site is for and who reads it; whether it needs a blog, docs, a home page, or a mix; its name and address; and the look they like (colors, fonts, a site they admire).
2. `redpen new DIR`, then `redpen skill install DIR`. Keep this order: `new` refuses a directory that isn't empty, and an installed skill counts.
3. Set `title`, `description`, `base_url`, `author` (a person; without one, delete the key and posts have no byline), and `nav` (it replaces the whole menu, Tags link included) in `site.yaml`, and replace `static/favicon.svg`, which is redpen's own.
4. Replace the sample content: `content/posts/hello-world.md`, `content/pages/about.md`, and everything in `content/docs/`. In a site you just made, you can delete it without asking.
   - **No docs:** delete `content/docs/`. The links to it go away with it.
   - **No blog:** delete the post, and set `blog_path: ""`.
   - **Home page:** create `content/pages/index.md`; the starter has none.
   - **Only a home page:** do all three, and give that page a template of its own (`template: "landing.html"`), because the standard one shows "No posts yet". Set `search_ui: false`, and your own `nav`.

## The way to work

1. `redpen inspect --json` shows the settings, content, and routes. `redpen search "words"` finds a page.
2. Change Markdown, `site.yaml`, templates, or static files. `redpen new post|page|doc "Title"` starts a page with today's date.
3. `redpen serve` in the background previews the site from memory; errors show in the browser.
4. Before you finish: `redpen check`, `redpen build`, then `redpen audit --strict`, which must report no problems, and no warnings that your change caused.

These commands take the site's directory (default `.`), and most take `--json`. None of them puts the site online: read [`references/owners.md`](references/owners.md) for that, and tell the person that a change isn't online yet. If a person has `redpen edit` open, edit the files as usual: the editor picks the change up.

## Rules

- **Never edit `public/` (or any build output) by hand.** Change content, `site.yaml`, templates, or static files and rebuild.
- **Raw HTML in Markdown is escaped by default.** For trusted content, you can enable it per document with frontmatter `raw_html: true` or per build with `allow_raw_html: true` in `site.yaml` — security warning: this disables safe HTML filtering, so never enable it for untrusted/user Markdown. Prefer shortcodes or template markup. Shortcodes/highlighting/TOC still run when raw HTML is enabled.
- **Drafts (`draft: true`) are excluded from production builds** — HTML, home/blog/tag/topic pages, RSS, sitemap, search index/page, `llms*.txt`/bundles, `_redirects`. Use `--drafts` (`redpen serve --drafts`) only for local preview (or `drafts: true` in `site.yaml`). A draft with `publish_at` is published from that time on, if something builds the site then; see [`references/owners.md`](references/owners.md).
- **JavaScript is opt-in.** Besides `<script type="application/ld+json">` data, only these scripts are allowed: the inline one on `/search/index.html` (`search_ui: true`), the page script (`page_script: true`, instant search panel and copy buttons), and those on the pages of an API ("Try it" with `playground: true`, the chosen language of the examples, and the button for the agent prompt). redpen writes them; `redpen audit` rejects any other, except files the site names in `allowed_scripts` (add one only when the user wants that script). No inline event handlers, no `javascript:` URLs.
- **Never weaken autoescaping.** Use `| safe` only for trusted rendered HTML (`page.content`, `page.toc_html`, already `Raw`) or deliberately pre-escaped JSON-LD strings.
- **Rebuilds prune stale generated files safely.** Every build writes `<output>/.redpen-manifest.json` (all output paths it wrote) and deletes prior manifest paths that were not written this build. Files only; unsafe paths and missing files are ignored; unknown files (e.g. `CNAME`) are never touched.
- **Heading slugs follow `pkg/md`** and may differ from Starlight/GitHub (punctuation, repeated hyphens); `redpen audit` catches stale `#fragment` links after a migration.
- **Protect the user's work.** Do not commit unless the user asks. Do not delete or rewrite user content, and preserve unknown frontmatter fields. Confirm before `redpen remove` or any bulk delete; it asks nothing itself. Never delete posts or originals in `static/` to "fix" a build: fix the broken link instead.

## Writing content

- `content/pages/index.md` is the home page. Each folder in `content/docs/` is a section of the docs.
- Frontmatter starts with `title`, a real one-sentence `description` (used in meta tags, cards, feeds, search, and `llms.txt`), and for posts a quoted `date`. The title is the page's `<h1>`, so headings in the body start at `##`.
- Link to other pages by their Markdown file, `[Install](../guides/install.md#verify)`, or `[Visit](../pages/visit.md)` in a post; the build turns it into the page address. `redpen check` warns about links in the content that lead nowhere; only `redpen audit` sees the links in templates and frontmatter. After you rename a heading by hand, run `check`: links to it still have the old address.
- For more than Markdown, use a shortcode instead of raw HTML: `callout`, `details`, `steps`, `tabs`, `cards`, `card`, `link-card`, `figure`, or `kbd`. A file `templates/components/NAME.html` adds one of the site's own.
- **Fenced code titles work:** ```` ```toml title="config.toml" ```` (single/double/unquoted `title=`) renders a `<figure class="code-frame"><figcaption class="code-title">…</figcaption><pre>…</pre></figure>` frame; the language still highlights. Untitled fences are unchanged.
- Name the language of every code block. Most common ones get colors with nothing to set up, `html`, `css`, `powershell`, `dockerfile`, and `hcl` too; for output or anything else, write `text`. `redpen check` warns about a misspelled one.
- Images go in `static/images/` and are written `![Alt](/images/hero.png)`. `redpen optimize-images --dry-run` shows what it can shrink.

## Change the look

Go in this order, and stop at the first step that is enough:

1. **`theme:` in `site.yaml`:** `scheme` (auto|light|dark), `accent`, `accent_dark`, `gray` (neutral|warm|cool), `font`/`heading_font` (sans|serif|rounded|mono|CSS list), `corners` (none|small|medium|large), `width` (narrow|normal|wide), `header` (sticky|static), `nav_align` (left|center|right), `menu` (icon|label), `hero` (left|center), `posts` (cards|list), `switch: true` (light/dark button, needs `page_script`), `tokens` (name: value), `css` (list of files). At the top level: `nav` (`title`, `url`), `links` (`title`, `url`, `icon`), `footer` (`text`, `links`), `logo`, `icon`. With `accent` alone, redpen makes it readable in light and dark mode; once you set `accent_dark`, both are used as they are. `redpen check` warns about unknown settings under `theme`; other keys of your own in `site.yaml` are fine.
2. **Frontmatter:** `hero` (`label`, `title`, `align`, `actions`, `image`, `image_alt`) and `features` (`title`, `text`, `icon`, `url`) on the home page, `layout: wide` on pages, `section_icon`/`section_hint`/`section_group` on a docs section's `index.md` for the menu on phones.
3. **CSS of the site's own:** a file in `static/`, named in `theme.css`. It loads after the theme. Build on the theme's variables, listed in `:root` at the top of `static/style.css` (`--accent`, `--bg`, `--surface`, `--text`, `--muted`, `--border`, `--radius`, `--gutter`, `--t-s` to `--t-xl`), so that dark mode works. Text on the accent color is `var(--bg)`.
4. **Empty partials for the site:** `partials/custom-head.html`, `custom-top.html`, `custom-bottom.html`.
5. **Editing templates.** `redpen update-theme` then keeps the edited file and shows what is new in it.
