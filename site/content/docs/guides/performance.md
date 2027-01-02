---
title: "Performance"
description: "Build-speed design, synthetic benchmarks, what pages load, caching, CSS and image tradeoffs, and the image pipeline."
order: 14
updated: "2026-12-30"
---

This page covers what keeps builds fast, how to measure them, and what keeps the generated pages light.

## Build-speed design

| Technique | Effect |
| --- | --- |
| Parse templates once | Every template is parsed into an AST at startup and reused through a cached template set |
| Render Markdown once | Frontmatter parsing, dates, excerpts, Markdown, shortcodes, highlighting, and TOC happen once per document |
| Precompute shared data | Post summaries, tag buckets, topic groups, `posts_by_year`, related posts, series, and docs sections are computed once and reused |
| Parse fence metadata once | `lang title="…"` metadata is stripped before Markdown rendering, with no extra Markdown pass |
| Use every core | Content loads and pages render in parallel; results are merged in a fixed order, so output is identical on any machine |
| Borrow template data | Loops and conditions read page data in place instead of copying it |
| Write only what changed | A rebuild compares each page with the file on disk and skips identical ones |
| Manifest pruning | Reads the previous manifest and deletes only stale files; cost is proportional to prior outputs |
| Few client assets | The stylesheet and the optional page script are copied as they are, with nothing to bundle |

[Hooks](hooks.md) run before and after this, and take as long as the programs do.

Every build renders every page. A rebuild then skips writing files that have not changed and removes files listed in the prior manifest that are no longer generated.

## Benchmarking with `redpen bench`

```sh title="terminal"
redpen bench             # 200 synthetic posts (default)
redpen bench 1000 --json
```

`redpen bench [N]` creates a temporary site with `N` synthetic posts and minimal templates, then times only the `build_site` call. Generation of the temporary site is not included.

```json
{
  "posts": 200,
  "duration_ns": 39869833,
  "posts_per_sec": 5016,
  "files": 461,
  "bytes": 968428
}
```

These numbers are from one run on a Mac with Apple silicon. `duration_ns` is in nanoseconds. The human output prints the same information as a formatted line with milliseconds, posts per second, file count, and byte size. `N` must be between `1` and `5000`.

What to expect:

- Docs sites and blogs of up to a few hundred pages build in under a second on a current laptop. Whether `bench 200` takes tens of milliseconds or a few hundred depends on the machine, CPU load, and build mode.
- Compare like with like. A release binary built with `nix build` or `blood build --release` is much faster than a debug `blood run --` development build. `redpen bench` runs the same pipeline as a real build: Markdown, shortcodes, highlighting, templates, tags, pagination, mirrors, feeds, sitemap, llms outputs, search index, and manifest.
- Background load can multiply timings, so benchmark on a quiet machine. The output is deterministic but the timing depends on hardware, so measure on the machine you care about.

## Runtime performance

- **Plain HTML and CSS by default.** The only script on ordinary pages is JSON-LD data.
- **Optional scripts.** `search_ui: true` adds `/search/` with a small inline script and a full list of pages in the HTML. `page_script: true` adds one deferred script to every page; see [the page script](#the-page-script). `playground: true` adds one to the start page and the endpoints of an API, for ["Try it"](api-docs.md#let-readers-try-it). With either of these two, those pages also have a very small one that remembers the [language of the examples](api-docs.md#languages-of-the-examples) and copies the [prompt for an agent](api-docs.md#the-prompt-for-an-agent), which the start page of the API has too.
- **Inline or external CSS choice.** New sites link `/style.css`, one request that browsers cache. The theme in the redpen repository puts its minified CSS into each page, avoiding a render-blocking request. The tradeoff is repeated CSS in every HTML response and no shared cache. Both are reasonable; test with your traffic.
- **System fonts.** The default theme uses system sans-serif and monospace stacks, so text shows at once and does not move.
- **Self-contained output.** The pages redpen generates refer only to files in the same site.
- **Accessibility:** skip link, landmarks, one `<h1>`, visible focus styles, `aria-current` docs sidebar, native `<details>` for disclosures, and light and dark colors that follow the device.
- **Clean URLs and static delivery:** directory-style URLs serve `index.html` directly; `_headers` sets content types for Markdown mirrors, llms files, and JSON. See [caching](#caching).

## The page script

`page_script: true` is off by default. When it is enabled, a page loads one deferred script of about 1.4 KB compressed, which listens for clicks and shortcuts and adds copy buttons. It also shows you the [link to edit a page](#your-own-link-to-edit-a-page). The search code and the index load on the first sign that a reader will search: pointing at, focusing, or opening Search. A test in the repository fails when the page script reaches 1.4 KB or the search code 4 KB, compressed.

### Your own link to edit a page

*New in 0.41*

When you publish a page in the editor at edit.use-redpen.dev, it tells you that the page is live and gives you a link. Open your site through it once. From then on, each page has **Edit this page** below its title in that browser, also on a phone. It opens the page in the editor. Where your docs show readers a link with these words already ([`edit_url`](../reference/site-config.md)), yours takes its place.

- **Readers never see it,** and nothing is stored in their browser.
- **To take it away,** as on a computer that isn't yours, open a page of your site with `#redpen-edit:` at the end of its address.
- It needs `page_script: true` and the Markdown copies (`markdown_mirrors`, on by default). The pages of an API come from its description and have no file of their own, so the editor tells you that there is nothing to open.

## Caching

*New in 0.27. Before, only sites with [`fingerprint: true`](#keep-files-for-a-year) had this*

When you change a stylesheet, a script, an icon, or an image and keep its name, readers get the new one on their next visit. There is nothing to set up: a build writes a version after the address of each file that a page loads.

```html
<link rel="stylesheet" href="/style.css?v=726a6ec954">
```

The version is a hash of the content. It changes when the file does, and only then, so everything else stays in the browser's cache. The files keep their names, and `/style.css` works without a version too.

- This covers files in `static/` that end in `.css`, `.js`, `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.avif`, `.svg`, or `.ico`, including those that a [`before_build` hook](hooks.md) writes there.
- An address with a `?` of its own stays as you wrote it, and so does a full one such as `https://example.com/logo.png`. So do links, feeds, `og:image`, and the Markdown copies.
- The search page and the search box always use the index of the last build.
- `redpen serve` and `redpen edit` use plain addresses, since they cache nothing.

Three kinds of files have no version. When you change one, give it a new name, or put a version of your own in the address:

- fonts, images, and `@import` files that a **stylesheet** names, such as `url("/fonts/text.woff2")`, and a `preload` for one of them
- **JavaScript modules** (`type="module"`), because a module under two addresses runs twice
- other types, such as videos and PDF files

HTML pages have no version either, so the host decides how soon readers see a new page. Cloudflare Pages asks on every visit. GitHub Pages lets browsers keep a page for ten minutes. On your own server, let browsers ask each time: `Cache-Control: no-cache` for `.html`.

### Keep files for a year

```yaml title="site.yaml"
fingerprint: true
```

With `fingerprint: true`, the hash is part of the file's name: pages load stylesheets, icons, and images from `/_assets/`, such as `/_assets/style.726a6ec954.css`. `_headers` lets browsers keep that folder for a year without asking again:

```text title="_headers"
/_assets/*
  Cache-Control: public, max-age=31536000, immutable
```

Use it when repeat visits should load nothing twice, or when a CDN in front of your site ignores what comes after `?`, as Amazon CloudFront does with its recommended settings.

- The page script and the search index that the search box reads always get such names.
- The original files stay where they were, so `/style.css`, `/search-index.json`, and links from other sites keep working. Only files that pages load are written twice.
- Scripts of your own keep their names and get a version after the address. So does a stylesheet that refers to other files by a relative `url()` or `@import`, because it would not work from another folder. Use root-relative URLs (`url("/img/a.png")`).

`fingerprint: false` turns versions off, and pages load every file by its plain address. You need that only when something looks for the exact address, such as a style for `img[src$="logo.svg"]`.

## Images

redpen can resize images and make their files smaller. That happens when you add them in the [visual editor](editor.md) or run `redpen optimize-images`. Both are part of redpen and need no other programs.

- **Phone photos** are turned upright, scaled to the width limit, and saved as JPEG. Location and camera details are removed; the color profile is kept.
- **PNG files** wider than the limit are scaled. Every PNG loses its location. One that isn't scaled or turned keeps its other text, such as the drawing that draw.io saves in it. Each PNG also gets a lossless `.webp` copy next to it when that is smaller.
- A file is only rewritten when that helps, so a second run changes nothing. A drawing with few colors can get larger when it is scaled; it keeps its size then, and so does a turned picture, which stays turned as its note says. SVG, GIF, WebP, and AVIF files are left alone.

`redpen build` and `redpen serve` find `.avif` and `.webp` files next to an image (`hero.png`, `hero.webp`) and wrap plain `<img>` tags in a `<picture>` that offers them when they are smaller. You keep writing `![Alt](/images/hero.png)`. redpen writes JPEG, PNG, and lossless WebP itself; it does not write AVIF or lossy WebP, but it uses such files if you add them.

`redpen build` also reads the size of each image in your content and writes it as `width` and `height`, so text does not move while images load. When you give only one of the two, it works out the other. These images stay as you wrote them:

- images in templates, and images with a `class`, `id`, `style`, `srcset`, or `sizes` of their own
- images from other sites
- AVIF files, and SVG files that do not say their size in pixels

Images keep their proportions when your stylesheet limits only their width. If it limits their height, add `width: auto` to that rule.

The `figure` shortcode loads images lazily by default. See the [CLI reference](../reference/cli.md#optimize-images) for the options.

### Smaller images for phones

*New in 0.39*

A phone doesn't need the file that a large screen needs. So `redpen build` makes two smaller copies of each wide image, 828 and 1320 pixels wide, and phones load the one that fits their screen. A photo of 1600 pixels and 124 KB becomes 42 KB or 93 KB. There is nothing to set up, and you keep writing `![Alt](/images/hero.jpg)`.

- The copies are only in the output, in `/_assets/`, and never in your `static/` folder. Git stays as small as it is, as long as you don't commit the output folder (`public/`).
- Screens wider than 640 pixels load the original, as before. Only a browser that is zoomed out may take a copy, where it shows as many details.
- A build into the same output folder uses the copies that are there, so only new or changed images take time: about a hundredth of a second each.
- This covers JPEG, PNG, and WebP files wider than 828 pixels in your content, and the `hero` image of a home page. A PNG with a `.webp` or `.avif` file next to it gets copies from 1320 pixels on.
- A copy that isn't at least a tenth smaller than the file it stands in for is left out.

These images stay as you wrote them: those with a `class`, `id`, `style`, `data-` attribute, `srcset`, or `sizes` of their own, those inside a `<picture>`, those that the page also loads with `<link rel="preload">`, animations, and files in print colors (CMYK). `redpen serve` and `redpen edit` show the original files.

A script of yours that puts another picture into an image by its `src` has to remove `srcset` too: `image.removeAttribute("srcset")`. Or give the image an `id` or a `data-` attribute, and it gets no copies.

To turn the copies off, set `phone_images: false` in `site.yaml`.

## What makes a build slower

- Large Markdown bodies with many headings and code blocks (markdown rendering and highlighting scale with content size).
- Many large photos, the first time: each gets [smaller copies for phones](#smaller-images-for-phones). Hosts that start from an empty folder make them on every build.
- Huge static trees: `static/` is copied on every build and every copied file is recorded in the manifest.
- Many templates and long include chains, though each template is parsed only once.
- `docs_sidebar: full` on a site with thousands of docs, because every page then contains links to all of them.
- Very large `posts_per_page` or zero (single large index) can make tag/blog pages heavier to render; typical values are faster.

## Next

- [How redpen works](../start/concepts.md)
- [Theming](theming.md)
- [CLI reference](../reference/cli.md)
