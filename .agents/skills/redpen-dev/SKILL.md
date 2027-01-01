---
name: redpen-dev
description: Changes redpen itself, the static site generator in this repository, and checks and releases it. Use when a task touches its Blood source, default theme, visual editor, page scripts, example sites, tests, agent skills, or releases. For writing or styling a site made with redpen, use the redpen skill instead.
---

# Working on redpen

`AGENTS.md` has the commands and the rules that always hold. This is how to take a change through.

1. For a new feature, or a change to how sites build, preview, or update, make the plan in the `redpen-plan` skill first.
2. For Blood code, read the `blood` skill or `blood guide` first. The language is newer than what you know of it.
3. Every change in behavior gets a test in the sibling `*_tests.blood`. A bug fix gets one in `src/regression_tests.blood` that you saw fail before the fix.
4. When you change what a site can do, the `redpen` skill is part of the change: it ships inside the program and is what site builders' agents go by. A new template value belongs in its `references/templates.md`, a new setting in `references/configuration.md`, a new shortcode in `references/shortcodes.md`.
5. Run `bloodtest` while you work, and `scripts/check.sh` at the end.
6. Look at the result (below), then get the review that `AGENTS.md` asks for.

## Easy to get wrong

- `build` and `serve` make the same pages in two ways. An output or source type that is new in one needs the other, and a case in `pv_site` in `src/preview_tests.blood`; a new source type also needs a step there that edits, adds, and removes one.
- After a release, the `-` entries in `src/theme_notes.blood` need that version's number before the next theme change, or the history test fails.
- `examples/` are showcases that people read. When a check fails there, fix the link or the text; don't remove the content. No example shows `tabs`; `site/` does.
- `redpen new` copies the theme into a site. Never link a site to this repository's files.

## Look at the result

`scripts/check.sh` opens no browser. For anything a visitor sees, also:

1. Serve `examples/docs` in the background. Fetch a clean address, a Markdown copy (`text/markdown; charset=utf-8`), `/search-index.json`, `/llms.txt`, and a missing page (404).
2. In a browser, look at the pages you touched in light and dark, at phone width and wide, with and without JavaScript, and check for an empty console. `docs/testing.md` says which `scripts/check-*.mjs` covers which part.

## Releases

Merges to `main` collect in the release pull request, `chore(release): X.Y.Z`. Merging that one publishes. The owner has cleared agents that work for them to merge it after testing it: follow "Publish a release" in `docs/releasing.md`. Merge others when the user says so. Always squash: a merge commit can leave changes out of the release. `docs/releasing.md` says what to do when a run stops halfway.
