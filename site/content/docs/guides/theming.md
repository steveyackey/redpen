---
title: "Theming"
description: "Change colors, fonts, and layout in site.yaml, add your own CSS, or replace any template of the default theme."
order: 9
updated: "2026-12-30"
---

Every new site has the default theme. It is finished as it is: light and dark mode, a menu that slides up on phones, search, docs, and a blog. When you want your own look, start at the top of this list and go only as far as you need:

1. [Settings in `site.yaml`](#settings) change colors, fonts, corners, widths, and the links in the top bar.
2. [Your own CSS](#your-own-css) changes tokens, or anything else, in a file that redpen never touches.
3. [Your own pieces](#your-own-pieces) go into three empty files, or replace one small part such as the footer.
4. [Your own theme](#your-own-theme) replaces all templates and styles.

With the first two, the theme's files stay as they came, so [`redpen update-theme`](#updating-the-theme-of-a-site) can keep them up to date.

## Settings

All of these are optional, and go under `theme` in `site.yaml`:

```yaml title="site.yaml"
theme:
  accent: "#b4532a"
  gray: warm
  heading_font: serif
  corners: small
```

| Setting | Values | What it changes |
| --- | --- | --- |
| `scheme` | `auto`, `light`, `dark` | Follow the reader's device, or always use one |
| `accent` | A color, such as `"#0f766e"` | Links, buttons, and marks. The theme uses a darker shade in light mode and a lighter one in dark mode, so text stays readable |
| `accent_dark` | A color | The exact accent for dark mode, instead of the shade the theme picks. `accent` is then used as it is in light mode |
| `gray` | `neutral`, `warm`, `cool` | The tint of the background, borders, and quiet text |
| `font` | `sans`, `serif`, `rounded`, `mono`, or a CSS list | The font of all text. The four names use fonts that readers already have |
| `heading_font` | The same | The font of headings |
| `corners` | `none`, `small`, `medium`, `large` | How round boxes and buttons are |
| `width` | `narrow`, `normal`, `wide` | The width of the text, and of the page around it |
| `header` | `sticky`, `static` | Whether the top bar stays in view |
| `nav_align` | `left`, `center`, `right` | Where the links in the top bar are |
| `menu` | `icon`, `label` | The menu button on small screens: three lines, or with the word "Menu" |
| `hero` | `left`, `center` | How the top of the home page is laid out |
| `posts` | `cards`, `list` | How lists of posts look |
| `switch` | `true`, `false` | A button that shows the mode the page is in, and changes it. It needs `page_script: true` |
| `tokens` | Names and values | Any [token](#css-tokens), such as `radius: 1rem` |
| `css` | A list of files | [Your own stylesheets](#your-own-css) |

The first value in each list of words is the default, except `corners: medium` and `width: normal`. `redpen check` names a setting that does not exist or a word that it does not know.

### Logo and links

These are at the top level of `site.yaml`:

```yaml title="site.yaml"
logo: /logo.svg
icon: /icon.png
nav:
  - {title: Docs, url: /docs/}
  - {title: Pricing, url: /pricing/}
links:
  - {title: GitHub, url: "https://github.com/you/project", icon: github}
footer:
  text: Made in Lisbon.
  links:
    - {title: Privacy, url: /privacy/}
```

| Key | What it does |
| --- | --- |
| `logo` | A picture before the site's name |
| `icon` | The icon in the browser's tab. Without it, that is `/favicon.svg` |
| `nav` | The links in the top bar and the menu. Without it, they lead to the docs, the blog, and tags |
| `links` | Links with an icon, beside search. `title` is what screen readers say |
| `footer` | A line of text and links for the footer |

`icon` in `links` is a name or the path of a picture. The names are `github`, `mail`, `rss`, `link`, `book`, `bolt`, `code`, `list`, `terminal`, `palette`, `layers`, `search`, `sun`, and `moon`.

### The home page

The top of the home page and a row of features come from the frontmatter of `content/pages/index.md`. The text of the page goes below them.

```yaml title="content/pages/index.md"
---
title: Ship your docs with the code
description: Lantern turns the notes beside your code into a site.
hero:
  label: New in 2.0
  actions:
    - {title: Read the docs, url: /docs/}
    - {title: What is new, url: /blog/}
  image: /screenshot.png
  image_alt: The search panel over a page of docs.
features:
  - {title: Fast, text: Pages open at once., icon: bolt, url: /docs/speed/}
  - {title: Yours, text: Plain files in your repository., icon: code}
---
```

`hero` can also have a `title` that differs from the page's, `align` (`left` or `center`), and `image_width` and `image_height`. A page with `layout: wide` is as wide as the top bar.

The [icons, hints, and groups of docs sections](docs-sites.md#the-menu-on-small-screens) in the menu are in the frontmatter of each section.

## Your own CSS

Put a stylesheet in `static/` and name it in `site.yaml`:

```yaml title="site.yaml"
theme:
  css: [/custom.css]
```

It loads after the theme's styles, so its rules win. To change only a few tokens, you need no file:

```yaml title="site.yaml"
theme:
  tokens:
    page: 80rem
    radius: 1rem
```

To make that file with Tailwind or another tool at every build, use a [hook](hooks.md#tailwind).

### CSS tokens

Every rule of the theme uses CSS custom properties, set in `:root` at the top of `static/style.css`:

| Token | Role |
| --- | --- |
| `--bg`, `--surface` | Page background and raised surfaces |
| `--text`, `--muted` | Primary and secondary text |
| `--border`, `--line` | Border color and shorthand border rule |
| `--field` | Edge of text fields; keep it at 3:1 against the page |
| `--accent`, `--accent-hover`, `--accent-soft` | Links, buttons, and focus outlines, and the background of the current item |
| `--shadow`, `--shade` | The shadow of the menu and the search panel, and what covers the page behind them |
| `--note`, `--tip`, `--warn`, `--danger` | Callouts |
| `--code-bg` | Inline code and code block background |
| `--t-xs` to `--t-2xl`, `--t-hero`, `--t-code` | Text sizes |
| `--control`, `--bar` | Height of buttons and fields, and of the top bar |
| `--radius-s`, `--radius`, `--radius-l`, `--pill` | Corners: of small things, of boxes, of large panels, and of tags |
| `--wrap`, `--measure`, `--page`, `--gutter` | Width of posts and pages, of the text on docs pages (about 85 characters), and of the top bar and home page, and the space beside them |
| `--sans`, `--heading`, `--mono` | Fonts |
| `--tk`, `--ts`, `--tc`, `--tn`, `--ty`, `--tf`, `--tp`, `--to`, `--td`, `--tx` | Syntax highlighting token colors |

A color can have a value for light mode and one for dark mode:

```css title="static/custom.css"
:root {
  --bg: light-dark(#fffdf8, #101010);
  --accent: light-dark(#a21caf, #f0abfc);
}
```

A single value is used in both. Check that text stays readable: 4.5:1 for text, 3:1 for the edges of fields.

## Your own pieces

Three files in `templates/partials/` are empty and are for you. redpen does not change them:

| File | Where it goes |
| --- | --- |
| `custom-head.html` | At the end of `<head>`: fonts, meta tags, or a [script you allow](../reference/audit.md#allow-your-own-scripts) |
| `custom-top.html` | Above the top bar: an announcement, for example |
| `custom-bottom.html` | Above the footer |

You can also change any other template. The theme is made of small files, so you can replace the footer and leave the rest alone. `redpen update-theme` keeps your version of a file that you edited, and shows what is new in it.

## Your own theme

A theme is a `templates/` directory plus files in `static/`. There is no plugin system or theme registry. Edit the files that `redpen new` wrote, or start with an empty `templates/` directory and write your own; [Templates](templates.md) explains the language. This documentation site has a theme of its own that uses the same template and shortcode contract.

```text
my-site/
├── static/
│   ├── style.css        # all styles
│   └── favicon.svg
└── templates/
    ├── base.html        # head, SEO, JSON-LD, skip link, header, footer, <main>
    ├── index.html       # home page: hero, features, page content, latest posts, topics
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
        ├── header.html, nav-links.html, icon-links.html
        ├── menu.html, menu-section.html       # the menu on small screens
        ├── icon.html, scheme-switch.html
        ├── footer.html
        ├── styles.html                        # loads the styles
        ├── look.html, font.html               # what `theme` in site.yaml changes
        ├── custom-head.html, custom-top.html, custom-bottom.html
        ├── post-card.html, toc.html, pagination.html, docs-sidebar.html
        └── page-script.html, search-panel.html  # with page_script: true
```

Optional templates (`archive.html`, `topics.html`, `topic.html`, `search.html`, `tags.html`, `tag.html`) render only when present and when their features/templates exist. Required templates depend on the site: pages need `page.html` (or `index.html` for the home page), posts need `post.html` and typically `blog.html`, and docs need `doc.html` (plus `docs.html` if you want a custom docs landing page). `redpen check` reports missing templates before a build.

### Inline CSS vs. external stylesheet

In a new site, `partials/styles.html` links `/style.css`, which browsers can cache. The copy of the theme in the redpen repository puts the minified styles into each page instead, so a page is one request plus the favicon. To do that in your site, copy [`styles.html`](https://github.com/steveyackey/redpen/blob/main/theme/templates/partials/styles.html) from the repository. Changes to `static/style.css` then have no effect.

### Favicon

Replace `static/favicon.svg` with your own icon. To use a PNG or ICO file, put it in `static/` and set `icon: /icon.png` in `site.yaml`.

### Classes

Tokens are a theme convention, not a template API. Templates depend on semantic classes such as `.callout`, `.callout-tip`, `.figure`, `.details`, `kbd`, `.code-frame`, `.code-title`, `.link-card`, `.cards`, `.card`, `.steps`, `.docs-layout`, `.toc`, `.toc-box`, `.pagination`, `.breadcrumbs`, `.doc-pager`, and `.search-form`. If your stylesheet covers those classes, shortcodes, docs pages, and search are styled.

## Template responsibilities

- `base.html` owns the document head (title, description, canonical, favicon, RSS and Markdown alternates, Open Graph, Twitter card, article metadata, JSON-LD), the skip link, header/footer includes, and `<main id="main">`.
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

`scripts/sync-theme.sh` minifies `theme/static/style.css` into `partials/styles.html`, then copies `theme/templates` and `theme/static` (including `favicon.svg`) into `examples/blog` and `examples/docs`, and writes `src/theme_embed.blood`, the copy that `redpen new` uses. `scripts/sync-theme.sh --check` and `scripts/check.sh` fail if the generated partial or example copies drift. Sites outside the repository own their templates directly and do not use the sync script.

## Updating the theme of a site

Your site has its own copy of the templates and styles, so a new version of redpen does not change how it looks. [`redpen update`](updating.md) brings redpen and the site up to date in one step, with a question first and a way back. This page is about the theme alone, and about files that you edited:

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

- `<html lang>` from `site.language`, `dir="rtl"` for [languages](translations.md) that are read from right to left, viewport meta, and one `<h1>` per page.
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
