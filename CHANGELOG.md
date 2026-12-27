# Changelog

## 0.1.0 (2026-12-27)

### Features

* initial release of redpen (formerly ssg): a fast, agent-friendly static site generator written in Blood
* docs mode with sections, sidebar, TOC, breadcrumbs, pager, and TechArticle/Breadcrumb JSON-LD
* blogs with tags, topics, archive, pagination, related posts, and series
* templates with inheritance, includes-with-args, filters, shortcodes, titled code fences, and `raw_html` opt-in
* search index + optional `/search/` page + `redpen search`
* `redpen serve`, `redpen audit`, `redpen check`, manifest-based output pruning
* agent outputs: `llms.txt`, `llms-full.txt`, `llms-small.txt`, per-section docs bundles, Markdown mirrors, `search-index.json`, JSON-LD, sitemap, robots, `_headers`, `_redirects`
* multi-arch release binaries, install script, and self-update via `redpen update`
