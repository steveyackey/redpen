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
- **Optional scripts.** `search_ui: true` adds `/search/` with a small inline script and a full list of pages in the HTML. `page_script: true` adds one deferred script to every page; see [the page script](#the-page-script).
- **Inline or external CSS choice.** New sites link `/style.css`, one request that browsers cache. The theme in the redpen repository puts its minified CSS into each page, avoiding a render-blocking request. The tradeoff is repeated CSS in every HTML response and no shared cache. Both are reasonable; test with your traffic.
- **System fonts.** The default theme uses system sans-serif and monospace stacks, so text shows at once and does not move.
- **Self-contained output.** The pages redpen generates refer only to files in the same site.
- **Accessibility:** skip link, landmarks, one `<h1>`, visible focus styles, `aria-current` docs sidebar, native `<details>` for disclosures, and light and dark colors that follow the device.
- **Clean URLs and static delivery:** directory-style URLs serve `index.html` directly; `_headers` sets content types for Markdown mirrors, llms files, and JSON. See [caching](#caching).

## The page script

`page_script: true` is off by default. When it is enabled, a page loads one deferred script of less than 1 KB compressed, which listens for clicks and shortcuts and adds copy buttons. The search code and the index load on the first sign that a reader will search: pointing at, focusing, or opening Search. A test in the repository fails when the page script reaches 1 KB or the search code 4 KB, compressed.

## Caching

```yaml title="site.yaml"
fingerprint: true
```

With `fingerprint: true`, pages load stylesheets, icons, and images from `/_assets/` under names that contain a hash of the content, such as `/_assets/style.726a6ec954.css`. When a file changes, so does its name. `_headers` lets browsers keep that folder for a year without asking again:

```text title="_headers"
/_assets/*
  Cache-Control: public, max-age=31536000, immutable
```

- The page script and the search index that the search box reads always get such names.
- The original files stay where they were, so `/style.css`, `/search-index.json`, and links from other sites keep working. Only files that pages load are written twice.
- HTML keeps the host's default, which on Cloudflare Pages is to check for a new version on every visit.
- Markdown mirrors, llms files, feeds, `og:image`, and canonical links use the plain addresses.
- A stylesheet that refers to other files by a relative `url()` or `@import` keeps its own name, because it would not work from another folder. Use root-relative URLs (`url("/img/a.png")`).
- `redpen serve` and `redpen edit` use plain names, since they cache nothing.

## Images

redpen can resize images and make their files smaller. That happens when you add them in the [visual editor](editor.md) or run `redpen optimize-images`, not on every build. Both are part of redpen and need no other programs.

- **Phone photos** are turned upright, scaled to the width limit, and saved as JPEG. Location and camera details are removed; the color profile is kept.
- **PNG files** wider than the limit are scaled. Every PNG loses its location. One that isn't scaled or turned keeps its other text, such as the drawing that draw.io saves in it. Each PNG also gets a lossless `.webp` copy next to it when that is smaller.
- A file is only rewritten when that helps, so a second run changes nothing. SVG, GIF, WebP, and AVIF files are left alone.

`redpen build` and `redpen serve` find `.avif` and `.webp` files next to an image (`hero.png`, `hero.webp`) and wrap plain `<img>` tags in a `<picture>` that offers them when they are smaller. You keep writing `![Alt](/images/hero.png)`. redpen writes JPEG, PNG, and lossless WebP itself; it does not write AVIF or lossy WebP, but it uses such files if you add them.

`redpen build` also reads the size of each image in your content and writes it as `width` and `height`, so text does not move while images load. When you give only one of the two, it works out the other. These images stay as you wrote them:

- images in templates, and images with a `class`, `id`, `style`, `srcset`, or `sizes` of their own
- images from other sites
- AVIF files, and SVG files that do not say their size in pixels

Images keep their proportions when your stylesheet limits only their width. If it limits their height, add `width: auto` to that rule.

The `figure` shortcode loads images lazily by default. See the [CLI reference](../reference/cli.md#optimize-images) for the options.

## What makes a build slower

- Large Markdown bodies with many headings and code blocks (markdown rendering and highlighting scale with content size).
- Huge static trees: `static/` is copied on every build and every copied file is recorded in the manifest.
- Many templates and long include chains, though each template is parsed only once.
- `docs_sidebar: full` on a site with thousands of docs, because every page then contains links to all of them.
- Very large `posts_per_page` or zero (single large index) can make tag/blog pages heavier to render; typical values are faster.

## Next

- [How redpen works](../start/concepts.md)
- [Theming](theming.md)
- [CLI reference](../reference/cli.md)
