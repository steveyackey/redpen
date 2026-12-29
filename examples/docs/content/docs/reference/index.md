---
title: "Reference"
description: "Command-line commands, options, and frontmatter fields for redpen."
section_title: "Reference"
section_order: 3
order: 1
---

Use this section while you build. The [CLI reference](cli.md) lists commands and flags; the [frontmatter reference](frontmatter.md) lists every content field and which template variables it exposes.

## Reference pages

- **[CLI reference](cli.md)** — `build`, `new`, `list`, `inspect`, `check`, `audit`, `serve`, `search`, `bench`, and `optimize-images`.
- **[Frontmatter reference](frontmatter.md)** — fields for posts, pages, and docs, plus docs navigation controls.
- **[Raw HTML opt-in](raw-html.md)** — `raw_html` and `allow_raw_html` for trusted Markdown, and why escaping is the default.

## Conventions

| Convention | Meaning |
| --- | --- |
| `[DIR]` | Site root directory, default `.` |
| `--json` | Print a machine-readable JSON result on stdout |
| `-o OUT` | Write output to `OUT` instead of the configured `output_dir` |
| Quoted ISO dates | `date: "2026-12-27"` is parsed as a calendar date |
| Relative `.md` links | Become the address of the page in HTML, Markdown mirrors, and `llms-full.txt` |

{{< callout type="tip" title="Inspect before you guess" >}}
`redpen inspect --json` prints the route graph, configuration, content list, and generated outputs without writing any files. It is the quickest way to see how a change to frontmatter or docs folders affects URLs.
{{< /callout >}}

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Success (including `redpen search` with zero matches) |
| `1` | Build, I/O, template, content, or audit failure |
| `2` | Usage error: unknown command or flag, or a missing required argument |

When a command supports `--json`, errors are reported as JSON on stderr so scripts can parse them.
