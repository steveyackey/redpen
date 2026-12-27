---
title: "Performance"
description: "Build-speed design, synthetic benchmarks, zero-JavaScript runtime performance, CSS and image tradeoffs, and the image pipeline."
order: 12
---

Build time and page load time are both design targets. Some of that comes from how the generator works, some from what the output leaves out.

## Build-speed design

| Technique | Effect |
| --- | --- |
| Parse templates once | Every template is parsed into an AST at startup and reused through a cached template set |
| Render Markdown once | Frontmatter parsing, dates, excerpts, Markdown, shortcodes, highlighting, and TOC happen once per document |
| Precompute shared data | Post summaries, tag buckets, topic groups, `posts_by_year`, related posts, series, and docs sections are computed once and reused |
| Parse fence metadata once | `lang title="…"` metadata is stripped before Markdown rendering, with no extra Markdown pass |
| Write each output once | Files are opened, written, and closed once with no temp-file or `fsync` step on the hot path |
| Manifest pruning | Reads the previous manifest and deletes only stale files; cost is proportional to prior outputs |
| No client assets to bundle | No JavaScript bundling, minification pipeline, or asset graph |

There is no incremental cache in the current release. Every build re-renders all content, so a "cold" build (no previous output) and a "warm" rebuild (existing output plus `.redpen-manifest.json`) both render every page. The difference: a warm rebuild also reads the prior manifest and removes files listed there that are no longer generated.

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

- Typical docs sites and small-to-medium blogs build in well under a second on a current laptop. Tens to low hundreds of pages stay under a second; whether `bench 200` lands in tens of milliseconds or a few hundred depends on the machine, CPU load, and build mode.
- Compare like with like. A release binary built with `nix build` or `blood build --release` is much faster than a debug `blood run --` development build. `redpen bench` runs the same pipeline as a real build: Markdown, shortcodes, highlighting, templates, tags, pagination, mirrors, feeds, sitemap, llms outputs, search index, and manifest.
- Run benchmarks on a quiet host when you want a clean number; background load can multiply timings. The benchmark is deterministic in output but wall-clock timing is hardware-dependent, so treat any single number as illustrative and measure on your target machine.

## Runtime performance

- **Zero JavaScript on content pages.** No framework, hydration, client router, or third-party requests. The only script on ordinary pages is JSON-LD data.
- **One optional enhancement.** When `search_ui: true`, `/search/` adds one small inline vanilla-JS script that fetches `/search-index.json`; the page still works as a static catalog with JavaScript disabled.
- **Inline or external CSS choice.** The default theme inlines its minified CSS (about 14 KB in the repository theme) in a `<style>` block, avoiding a render-blocking request. The tradeoff is repeated CSS in every HTML response and no shared cache. Linking `/style.css` (as the starter scaffold does) adds one cacheable request. Both are reasonable; test with your traffic.
- **System fonts only.** The default theme uses system sans-serif and monospace stacks; no web font request or layout shift from font loading.
- **No animations or trackers.** The default theme ships no animation and no external requests.
- **Accessibility:** skip link, landmarks, one `<h1>`, visible focus styles, `aria-current` docs sidebar, native `<details>` for disclosures, and light/dark colors via `prefers-color-scheme`.
- **Clean URLs and static delivery:** directory-style URLs serve `index.html` directly; `_headers` sets content types for Markdown mirrors, llms files, and JSON. The default theme does not emit asset-hash filenames, so configure caching according to how often you change static assets.

## Images

Image optimization is a separate step, not part of `redpen build`. The repository ships `scripts/optimize-images.sh`, wrapped by `redpen optimize-images [SITE_DIR]`:

- Resizes PNG/JPEG originals wider than `--max-width` (default `1600` px) in place with ImageMagick.
- Losslessly optimizes originals (`oxipng` with `pngquant` fallback for PNG, `jpegoptim` for JPEG).
- Emits `.webp` and `.avif` derivatives next to each original.
- Skips derivatives newer than their source, so repeated runs are cheap; `--force` regenerates them. Missing tools are reported and skipped. SVGs are untouched.

Use the `figure` shortcode or templates to reference derivatives responsively, with explicit `width`/`height` and `loading="lazy"` for non-critical images. See the [CLI reference](../reference/cli.md#optimize-images) for options and `scripts/optimize-images.sh --help` for every flag.

{{< details summary="Why images need external tools today" >}}
The current pipeline uses external binaries (ImageMagick, `cwebp`, `avifenc`, `oxipng`, `pngquant`, `jpegoptim`) from the Nix dev shell. A future iteration moves image decoding, resizing, and encoding into pure Blood packages so image optimization works without external tools and is testable in-memory. Until then, image optimization is optional tooling around the build, not a requirement for building a site.
{{< /details >}}

## What makes a build slower

- Large Markdown bodies with many headings and code blocks (markdown rendering and highlighting scale with content size).
- Huge static trees: `static/` is copied on every build and every copied file is recorded in the manifest.
- Many templates and long include chains, though each template is parsed only once.
- Very large `posts_per_page` or zero (single large index) can make tag/blog pages heavier to render; typical values are faster.

## Next

- [How redpen works](../start/concepts.md)
- [Theming](theming.md)
- [CLI reference](../reference/cli.md)
