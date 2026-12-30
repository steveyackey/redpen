---
title: "Theming"
description: "The default theme: template and CSS layout, design tokens, inline styles, and the sync script."
order: 9
updated: "2026-12-30"
---

A redpen theme is a `templates/` directory plus static assets in `static/`. There is no plugin system or theme registry. To use a theme, copy it into your site, edit it, and rebuild. The redpen repository ships a complete default theme in `theme/`; this documentation site uses a custom theme built on the same template and shortcode contract.

## Theme structure

```text
theme/
├── static/
│   ├── style.css        # readable canonical stylesheet
│   └── favicon.svg
└── templates/
    ├── base.html        # head, SEO, JSON-LD, skip link, header/footer, <main>
    ├── index.html       # home page: hero, optional page content, latest posts, topics
    ├── blog.html        # post list + pagination partial
    ├── post.html        # article, series, TOC, related, newer/older
    ├── page.html        # standalone page with optional TOC
    ├── doc.html         # docs page: sidebar, breadcrumbs, TOC, pager
    ├── docs.html        # docs landing page: doc.html plus section/page cards
    ├── archive.html     # optional page grouped by posts_by_year
    ├── topics.html      # optional /topics/ index
    ├── topic.html       # optional /topics/<slug>/ page
    ├── search.html      # optional /search/ catalog + inline script
    ├── tag.html         # posts for one tag + pagination partial
    ├── tags.html        # tag cloud with counts
    ├── 404.html         # not-found page with noindex
    └── partials/
        ├── header.html
        ├── footer.html
        ├── post-card.html
        ├── toc.html
        ├── pagination.html
        ├── docs-sidebar.html
        ├── page-script.html   # with page_script: true
        ├── search-panel.html  # with page_script: true
        └── styles.html  # generated minified CSS inside <style>
```

Optional templates (`archive.html`, `topics.html`, `topic.html`, `search.html`, `tags.html`, `tag.html`) render only when present and when their features/templates exist. Required templates depend on the site: pages need `page.html` (or `index.html` for the home page), posts need `post.html` and typically `blog.html`, and docs need `doc.html` (plus `docs.html` if you want a custom docs landing page). `redpen check` reports missing templates before a build.

## Using the default theme

Copy the theme into your site and edit it:

```sh title="terminal"
mkdir -p my-site/templates my-site/static
cp -R theme/templates/. my-site/templates/
cp theme/static/favicon.svg theme/static/style.css my-site/static/
```

Or start from `redpen new my-site` and change its templates as you go. Both cover posts, docs, tags, search, pagination, related posts, series, JSON-LD, and Markdown links. They differ in this:

- **Starter:** compact templates that link `/style.css`, with the header and footer in `base.html`.
- **Default theme:** inline CSS, archive and topic pages, topics on the home page, `theme-color` in light and dark mode, and separate partials for the header, footer, and post cards.

### Inline CSS vs. external stylesheet

The default theme inlines CSS through `{% include "partials/styles.html" %}` in `base.html`. That embeds the minified stylesheet in a `<style>` element, so a page is one HTML request plus the favicon with no render-blocking stylesheet fetch.

If you prefer a cacheable external stylesheet, replace the include with a link and keep `static/style.css`:

```html
<link rel="stylesheet" href="/style.css">
```

The starter scaffold and this docs site take the external stylesheet approach.

## CSS tokens

The default theme's `theme/static/style.css` uses CSS custom properties with light and dark values selected by `prefers-color-scheme`:

| Token | Role |
| --- | --- |
| `--bg`, `--surface` | Page background and raised surfaces |
| `--text`, `--muted` | Primary and secondary text |
| `--border`, `--line` | Border color and shorthand border rule |
| `--field` | Edge of text fields; keep it at 3:1 against the page |
| `--accent`, `--accent-hover` | Links, buttons, and focus outlines |
| `--note`, `--tip`, `--warn`, `--danger` | Callouts |
| `--code-bg` | Inline code and code block background |
| `--t-xs` to `--t-2xl`, `--t-code` | Text sizes |
| `--control` | Height of buttons and fields |
| `--radius`, `--radius-s`, `--pill` | Corners |
| `--wrap`, `--gutter`, `--measure` | Width of posts and pages, the space beside them, and the width of the text on docs pages (about 85 characters) |
| `--sans`, `--mono` | System font stacks |
| `--tk`, `--ts`, `--tc`, `--tn`, `--ty`, `--tf`, `--tp`, `--to`, `--td`, `--tx` | Syntax highlighting token colors |

Re-theme by overriding tokens in your own stylesheet:

```css
:root {
  --bg: #050505;
  --surface: #0d0d10;
  --text: #f6f2ec;
  --muted: #a19a91;
  --border: #242428;
  --accent: #ff2e43;
  --accent-hover: #ff5d6e;
  --code-bg: #101013;
  --wrap: 44rem;
}
```

### Dark mode

The default theme and new sites follow the setting of the reader's device, in light and dark mode. The dark values are in the `prefers-color-scheme: dark` blocks of the stylesheet. Change them there, and check that text stays readable in both.

To use a single look, delete those blocks and set `color-scheme: light` or `color-scheme: dark` on `:root`.

### Favicon

Replace `static/favicon.svg` with your own icon. To use a PNG or ICO file, put it in `static/` and change the `<link rel="icon">` tag in `templates/base.html`.

### Classes

Tokens are a theme convention, not a template API. Templates depend on semantic classes such as `.callout`, `.callout-tip`, `.figure`, `.details`, `kbd`, `.code-frame`, `.code-title`, `.link-card`, `.cards`, `.card`, `.steps`, `.docs-layout`, `.toc`, `.toc-box`, `.pagination`, `.breadcrumbs`, `.doc-pager`, and `.search-form`. If your stylesheet covers those classes, shortcodes, docs pages, and search are styled.

## Template responsibilities

- `base.html` owns the document head (title, description, canonical, theme color, favicon, RSS and Markdown alternates, Open Graph, Twitter card, article metadata, JSON-LD), the skip link, header/footer includes, and `<main id="main">`.
- Each page template supplies exactly one `<h1>` and extends `base.html`. `redpen audit` enforces one `<h1>` per page.
- Include `partials/toc.html` on post and page templates so `page.toc_html` renders when `page.has_toc` is true. On posts and pages, the default theme shows it only when there are at least two headings. The theme's `doc.html` prints it inside `<details class="toc-box">`: a closed list under the title on small screens, and a column beside the text on wide ones.
- Include `partials/pagination.html` on `blog.html` and `tag.html`; it uses `paginator`.
- Include `partials/docs-sidebar.html` on docs pages; it uses `docs_nav` and sets `aria-current="page"`.
- Keep JSON-LD values escaped with `| json | replace("<", "\\u003c") | safe`. See [Templates](templates.md) and the [template syntax reference](../reference/template-syntax.md).

## Keeping theme and examples in sync

`theme/` is canonical in the redpen repository. `theme/templates/partials/styles.html` is generated from `theme/static/style.css`. Never edit the generated partial by hand. After editing the theme:

```sh title="terminal"
scripts/sync-theme.sh          # regenerate styles.html and copy theme into examples
scripts/sync-theme.sh --check  # exit 1 on drift
```

`scripts/sync-theme.sh` minifies `theme/static/style.css` into `partials/styles.html`, then copies `theme/templates` and `theme/static` (including `favicon.svg`) into `examples/blog` and `examples/docs`. `scripts/sync-theme.sh --check` and `scripts/check.sh` fail if the generated partial or example copies drift. Sites outside the repository own their templates directly and do not use the sync script.

## Updating the theme of a site

Your site has its own copy of the templates and styles, so a new version of redpen does not change how it looks. To get what is new, run this in the site:

```sh title="terminal"
redpen update-theme            # show what is new, and change nothing
redpen update-theme --apply    # update the files that you have not edited
```

The first command lists each file with what changed, such as "Cards have a bold title and the icon on its own line". It works for sites from `redpen new` and for sites that use the default theme.

**Your edits are safe.** redpen updates a file only when its text is exactly what a release of redpen wrote. Windows line ends make no difference, and they are kept. Your content, `site.yaml`, images, and other templates are never touched, and a template that you deleted stays deleted.

**Files that belong together stay together.** A new template waits when it needs styles or blocks that a file you edited does not have, and the list says why. If `style.css` is your own or you deleted it, the list says so, and what the waiting templates need. Before anything is written, redpen builds and audits the site with the new templates in a temporary directory. If that finds a new problem, nothing changes. A site that does not build has to be fixed first.

**You can go back.** The old versions go to `.redpen-trash/theme-before-VERSION/`. To return to them, copy what is in there over the site. Files that were added can stay, because the old ones do not use them.

To see the new look first, copy the site's directory, run `redpen update-theme --apply` in the copy, and open it with `redpen serve`.

### Files that you edited

```sh title="terminal"
redpen update-theme --diff          # what redpen changed since your version
redpen update-theme -o ../new-theme # the new versions, in another directory
git apply ../new-theme/theme.patch  # add the changes to your files
redpen update-theme --apply         # update the files that waited for them
```

`theme.patch` has every change that does not touch a line you edited. For the rest, compare your file with the new version and copy what you want.

To see or write the other files too, add `--all`. That includes files that are your own and files that you deleted.

## Accessibility checklist

- `<html lang>` from `site.language`, viewport meta, and one `<h1>` per page.
- Landmarks: header, nav, main, footer; a skip link to `#main`.
- Visible `:focus-visible` styles and contrast-checked colors in both light and dark mode.
- `aria-current="page"` in docs navigation and pagination; `rel="prev"`/`rel="next"` on pager and post navigation.
- `aria-hidden="true"` on decorative separators and icons; meaningful `alt` text on figures.
- Templates load files from the same site; scripts are limited to the ones redpen writes and those you [allow by name](../reference/audit.md#allow-your-own-scripts), which `redpen audit` checks.

## Next

- [Template syntax reference](../reference/template-syntax.md)
- [Template context reference](../reference/template-context.md)
- [Shortcodes](shortcodes.md)
- [Deploying](deploying.md)
