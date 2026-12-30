---
name: redpen-plan
description: Plans a redpen feature before its code is written. Produces the invariants (what is always true, what is never true, what happens when something fails) and the tests that prove each one, which the independent review then checks. Use before starting or designing a new feature, setting, command, or output in redpen itself, or a change to how sites build, preview, or update. Not for typos, docs, or a bug fix with a clear cause, and not for sites made with redpen.
---

# Planning a redpen feature

The plan is the contract between whoever builds the feature and whoever reviews it. It is short, and it exists before the code does. If a design for the feature exists already, start from it and fill only the gaps.

## 1. Say what a site owner gets

Two or three sentences, with the smallest `site.yaml` or Markdown that uses the feature, and what is out of scope.

## 2. Write the invariants

Give each line an id, so that tests and the review can point to it. A line must be something that a test could show to be false: "hooks are safe" is not one, "`redpen serve` never runs a hook twice for one edit" is.

- **Always true** (A1, A2, …)
- **Never true** (N1, N2, …)
- **When something fails** (F1, F2, …): for each step that can fail, what the owner sees, what the exit code is, and what state the site's files and the last good output are in.

The rules in `AGENTS.md` hold for every feature. Don't copy them; write down only how this feature could break one.

Go through these, because each is a place where a feature that works in `redpen build` can still be wrong. Leave out what the feature can't touch:

- **The other ways a site is rendered.** `serve` and `edit` render in memory and have no output folder. `update-theme` does a trial build of the owner's site in a temporary folder.
- **A site that doesn't use the feature.** Its output stays the same, byte for byte, or the plan says what changes and why.
- **A site from an older release**, with edited templates that don't know the new values.
- **Every output that lists or links pages:** the sitemap, the feed, search, the `llms` files, the Markdown copies, redirects, and the manifest. Decide for each whether the feature changes it.
- **A site under a path** (`base_url` with a folder), **drafts and hidden pages**, and **Windows**.
- **Turning the feature off again**, and running it twice.
- **What it exposes.** Every field of `site.yaml` reaches the templates as `site.*`.
- **The other features in `docs/roadmap.md`** that it will have to work with.

## 3. Plan the tests

One table row per invariant: the id, the test's name, its file, and what it does. An invariant without a row is not finished. If only a browser or a person can check one, say who checks it and how.

| What it proves | Where it goes |
| --- | --- |
| The build and the preview agree | `src/preview_tests.blood`: extend `pv_site`, and every drift test covers it |
| True for any input | a test with `(seed: u64)`, as in `src/property_tests.blood` |
| Sites from old releases still work | `theme_test_site(root, kind, release)` in `src/theme_update_tests.blood` makes one |
| A write fails half way | a real `TempDir` with a file where a folder must go, as in "changes that fail half way are put back" in `src/editor_change_tests.blood`; `MemFs` has no permissions |
| The time, a program, or the network misbehaves | a layer of its own that fails, as `UnknownZone` in `src/today_tests.blood` |
| Commands, exit codes, and `--json` | `src/cli_tests.blood` |

## 4. Write the tests first

Add the tests before the feature and see each fail **on its assertion**. One name that doesn't exist makes `blood test` refuse the whole run, with 0 tests executed, which proves nothing about any of them. So add the new functions with their final signature and a wrong return value first.

A "never" test often passes before the feature exists. Prove it another way: break the finished code on purpose, see the test fail, and put the code back.

When the plan turns out to be wrong, change the plan and say why. Don't loosen a test to fit the code.

## 5. Hand it to the review

Put the plan in the description of the pull request, with the table, the failure you saw for each test, and what changed since the first version. Then get the review in `AGENTS.md`. Give the reviewer the plan and the diff; keep your own opinion of the result out of it.

The plan is not a file in the repository. What stays true after the merge belongs in the tests and in `docs/architecture.md`.
