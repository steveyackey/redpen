---
title: "Writing Tools in Blood"
date: "2026-09-02"
description: "Notes from building a static site generator in Blood: explicit effects, predictable performance, and why the whole tool is just a library with a thin CLI."
tags: [Blood, Programming]
categories: [Engineering]
---

redpen began as a question: how small can a useful static site generator be if the language refuses to hide costs? Blood is a systems language with explicit effects, no hidden allocations in hot paths, and a standard library that covers files, dates, and text without pulling in a runtime.

## A library, not a framework

The build pipeline is an ordinary function. It reads `site.yaml`, loads templates once into a cache, parses every Markdown document once, and writes each output file exactly once:

```blood
pub fn build_site(root: str, output_override: Option<str>, force_drafts: bool)
    -> BuildStats needs { std.sys.Fs } fails { ... } {
    let cfg = load_config(root)?
    let ts = load_templates("$root/${cfg.templates_dir}")?
    // ... plan routes, render pages from the cached TemplateSet, emit feeds
}
```

Because the builder is a library, the command-line tool is a thin wrapper, and the same code can later power a preview server or a visual editor. Tests call it against an in-memory filesystem, so a full site build runs in milliseconds without touching disk.

## Effects make the boundaries visible

Every function declares what it needs and how it can fail. Parsing YAML can fail with a syntax error; writing files needs the filesystem and can fail with an I/O error; rendering a template can fail with a template error. The type system keeps those separate, so the CLI can turn each failure into a clear message and a non-zero exit code.

This is also why the output is deterministic. There is no wall-clock timestamp baked into pages, no random ordering of tags, and no hidden global state. Build the same input twice and you get byte-identical output.

## Fast by construction

The performance plan is deliberately boring:

- Parse each template once into an AST and reuse it for every page.
- Render Markdown once per document and reuse the summary in listings.
- Build tag buckets from post indices instead of cloning documents.
- Write each output file with a single open and write — no temporary files on the hot path.

There is no incremental cache yet because a cold build is already fast enough to feel instant. When a cache is added, it will be keyed by content hashes, not timestamps.

## The command line

| Command | What it does |
| --- | --- |
| `redpen new DIR` | Scaffold a site from the default theme |
| `redpen new post "Title"` | Create a post with dated frontmatter |
| `redpen new page "Title"` | Create a standalone page |
| `redpen build [DIR]` | Render the site into `public/` |
| `redpen list` | Show posts and pages |
| `redpen inspect --json` | Print the route and content plan |
| `redpen check` | Validate configuration and content |
| `redpen bench [N]` | Measure a synthetic build |
| `redpen optimize-images` | Resize and convert static images |

The best part of writing a tool in a language you enjoy is that the tool stays small enough to read in an afternoon. The second best part is that it stays fast.
