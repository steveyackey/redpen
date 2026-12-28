---
title: "Performance"
description: "Build-speed design, synthetic benchmarks, zero-JavaScript runtime performance, CSS and image tradeoffs, and the image pipeline."
order: 12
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
| No client assets to bundle | No JavaScript bundling, minification pipeline, or asset graph |

There is no incremental cache in the current release. Every build renders every page. A rebuild then skips writing files that have not changed and removes files listed in the prior manifest that are no longer generated.

## Benchmarking with `redpen bench`

```sh title="terminal"
redpen bench             # 200 synthetic posts (default)
redpen bench 1000 --json
```

`redpen bench [N]` creates a temporary site with `N` synthetic posts and minimal templates, then times only the `build_site` call. Generation of the temporary site is not included.

```json
{
  "posts": 200,
  "duration_ns": 0,
  "posts_per_sec": 0,
  "files": 0,
  "bytes": 0
}
```

The JSON fields are `posts`, `duration_ns` (nanoseconds), `posts_per_sec`, `files`, and `bytes`; the values above are placeholders showing the shape. The human output prints the same information as a formatted line with milliseconds, posts per second, file count, and byte size. `N` must be between `1` and `5000`.

What to expect:

- Docs sites and blogs of up to a few hundred pages build in under a second on a current laptop. Whether `bench 200` takes tens of milliseconds or a few hundred depends on the machine, CPU load, and build mode.
- Compare like with like. A release binary built with `nix build` or `blood build --release` is much faster than a debug `blood run --` development build. `redpen bench` runs the same pipeline as a real build: Markdown, shortcodes, highlighting, templates, tags, pagination, mirrors, feeds, sitemap, llms outputs, search index, and manifest.
- Background load can multiply timings, so benchmark on a quiet machine. The output is deterministic but the timing depends on hardware, so measure on the machine you care about.

## Runtime performance

- **Zero JavaScript on content pages.** No framework, hydration, client router, or third-party requests. The only script on ordinary pages is JSON-LD data.
- **One optional script.** When `search_ui: true`, `/search/` adds one small inline vanilla-JS script that fetches `/search-index.json`; the page still works as a static catalog with JavaScript disabled.
- **Inline or external CSS choice.** The default theme inlines its minified CSS (about 14 KB in the repository theme) in a `<style>` block, avoiding a render-blocking request. The tradeoff is repeated CSS in every HTML response and no shared cache. Linking `/style.css` (as the starter scaffold does) adds one cacheable request. Both are reasonable; test with your traffic.
- **System fonts only.** The default theme uses system sans-serif and monospace stacks; no web font request or layout shift from font loading.
- **No animations or trackers.** The default theme ships no animation and no external requests.
- **Accessibility:** skip link, landmarks, one `<h1>`, visible focus styles, `aria-current` docs sidebar, native `<details>` for disclosures, and light/dark colors via `prefers-color-scheme`.
- **Clean URLs and static delivery:** directory-style URLs serve `index.html` directly; `_headers` sets content types for Markdown mirrors, llms files, and JSON. The default theme does not emit asset-hash filenames, so configure caching according to how often you change static assets.

## Images

Images are shrunk when you add them in the [visual editor](editor.md) or run `redpen optimize-images`, not on every build. Both are part of redpen and need no other programs.

- **Phone photos** are turned upright, scaled to the width limit and saved as JPEG. Location and camera details are removed; the colour profile is kept.
- **PNG files** wider than the limit are scaled. Each PNG also gets a lossless `.webp` copy next to it when that is smaller.
- A file is only rewritten when that helps, so a second run changes nothing. SVG, GIF, WebP and AVIF files are left alone.

`redpen build` and `redpen serve` find `.avif` and `.webp` files next to an image (`hero.png`, `hero.webp`) and wrap plain `<img>` tags in a `<picture>` that offers them when they are smaller. You keep writing `![Alt](/images/hero.png)`. redpen writes JPEG, PNG and lossless WebP itself; it does not write AVIF or lossy WebP, but it uses such files if you add them.

Give images explicit `width`/`height` and `loading="lazy"` below the fold; the `figure` shortcode is lazy by default. See the [CLI reference](../reference/cli.md#optimize-images) for the options.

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
