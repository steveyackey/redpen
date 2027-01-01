---
title: "Reference"
description: "Exact reference for redpen: CLI commands, frontmatter, site.yaml, template syntax, context, outputs, audit, and releases."
section_title: "Reference"
section_order: 3
section_icon: list
section_hint: "Every command, setting and field"
order: 1
updated: "2026-12-27"
---

These pages list exactly what redpen accepts and what it writes. Use them when you need a specific flag, field, or output format.

## Reference pages

| Page | What it lists |
| --- | --- |
| [CLI](cli.md) | All commands, flags, JSON result shapes, exit codes |
| [Frontmatter](frontmatter.md) | Every content field, defaults, aliases, scope |
| [Site configuration](site-config.md) | Every `site.yaml` key with defaults |
| [Template syntax](template-syntax.md) | Expressions, operators, filters, loops, includes, inheritance, errors |
| [Template context](template-context.md) | `site`, `page`, `docs_nav`, `posts`, `paginator`, and every other context value |
| [Outputs](outputs.md) | Every generated path, manifest pruning rules, link rewriting |
| [Audit](audit.md) | What `redpen audit` checks and its JSON report |
| [Releases](releases.md) | The release pull request, binary assets, Cachix, updating |
| [Changelog](changelog.md) | What changed in each release |

## Conventions

| Notation | Meaning |
| --- | --- |
| `[DIR]` | Site root directory; defaults to `.` |
| `-o OUT`, `--out OUT` | Write output to `OUT` instead of the configured `output_dir` |
| `--json` | Print one machine-readable JSON value on stdout |
| `{{ page.field }}` | A template expression |
| Quoted dates | Write `date: "2026-12-27"` so YAML treats the value as a string |
| Relative `.md` links | Rewritten to page URLs in HTML, Markdown mirrors, and `llms*.txt` |

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Success, including `redpen search` with zero results |
| `1` | Build, I/O, template, content, audit-failure, or update failure |
| `2` | Usage error: unknown command or option, missing argument, invalid value |

With `--json`, runtime failures print `{"ok":false,"error":"…"}` on stdout and exit `1`. Usage errors print a message and the usage summary to stderr and exit `2`.

{{< callout type="tip" title="Inspect before you guess" >}}
`redpen inspect --json` prints the resolved config, content metadata, tag and topic graphs, and the full route plan without writing files. Use it to see how a frontmatter change or a new docs folder affects URLs.
{{< /callout >}}
