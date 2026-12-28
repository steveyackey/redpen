---
title: "Colophon"
description: "How this documentation site is built and why a few pages stay out of the sidebar."
order: 99
sidebar: false
hidden: true
robots: "noindex"
---

This page is intentionally hidden from the sidebar, previous/next pager, `llms.txt`, the search index, and the sitemap. It still builds at `/docs/guides/colophon/` so you can see the difference between a page that exists and a page that is promoted.

## How the example site is built

- Content lives in `content/docs/` and uses relative `.md` links between pages.
- The theme lives in `theme/`; `scripts/sync-theme.sh` copies it into `examples/docs/templates` and `examples/docs/static`.
- `scripts/sync-theme.sh --check` fails if the theme and example copies drift.
- `redpen audit` checks links, fragments, metadata, JSON-LD, and script usage after every build.

## Release checks

1. Run `blood check`, `blood test`, and `blood lint`.
2. Build both `examples/blog` and `examples/docs`.
3. Run `scripts/sync-theme.sh --check` and `redpen audit` on each example.

{{< callout type="note" title="Hidden pages are still audited" >}}
Hidden pages are excluded from discovery surfaces, but they are still built and still pass through the same HTML audit as every other page.
{{< /callout >}}
