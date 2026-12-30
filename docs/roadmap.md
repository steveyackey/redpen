# Roadmap

What may come next. Nothing here has a date.

- **Incremental builds:** skip pages whose template, settings, and content are unchanged. `.redpen-manifest.json` can hold the hashes.
- **Delivery:** precompressed files, and an optional step that minifies CSS.
- **Docs in the program:** `redpen docs TOPIC` or `redpen context` for docs that match the installed version, and `--help --json`.
- **Formats:** `feed.json`.
- **Docs sites:** translations. They can use what versions of the docs use: one `DocsSet` for each version, and later for each language.
- **A GitHub action** that builds a site with the redpen version from `redpen:` in its `site.yaml`, so that a deploy workflow never has another one than the site was updated to. It probably gets a repository of its own.

## Done

The visual editor (`redpen edit`) and the image pipeline in Blood (`redpen optimize-images`) were on this list and have shipped.

The contracts of earlier versions are kept as history: [`roadmap-v2.md`](roadmap-v2.md) (docs sites, search, `serve`, and `audit`) and [`roadmap-v3.md`](roadmap-v3.md) (raw HTML, code titles, cards, topics, and pruning). For current behavior, read [use-redpen.dev](https://use-redpen.dev/docs/).
