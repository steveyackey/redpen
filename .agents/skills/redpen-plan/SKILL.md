---
name: redpen-plan
description: Plans a redpen feature before its code is written. Produces the invariants (what is always true, what is never true, what happens when something fails) and the tests that prove each one, which the independent review then checks. Use before starting or designing a new feature, setting, command, or output in redpen itself, support for another language or format, or a change to how sites build, preview, or update. Not for edits to documentation text or a bug fix with a clear cause, and not for work on a site made with redpen.
---

# Planning a redpen feature

The plan is the contract between whoever builds the feature and whoever reviews it. It is short, and it exists before the code does. If a design for the feature exists already, start from it and fill only the gaps. Keep the plan where the next agent finds it: in the task, then in the description of a draft pull request as soon as the branch is pushed. It is not a file in the repository.

## 1. Say what a site owner gets

Two or three sentences, with the smallest `site.yaml` or Markdown that uses the feature, and what is out of scope.

redpen is for two people: an engineer who would rather use it than write the same by hand, and someone who doesn't code and runs a blog with Claude. Write down what each of them does to use the feature. Cut every setting, command, and choice that one good default can replace, and every part that only makes sense after an explanation. A smaller feature also has fewer invariants to prove.

## 2. Write the invariants

Give each line an id, so that tests and the review can point to it. A line must be something that a test could show to be false: "hooks are safe" is not one, "`redpen serve` never runs a hook twice for one edit" is.

- **Always true** (A1, A2, …)
- **Never true** (N1, N2, …)
- **When something fails** (F1, F2, …): for each step that can fail, what the owner sees, what the exit code is (once they run, `serve` and `edit` keep going and show the error), and what state the site's files and the last good output are in. A build writes straight into the output folder and the manifest last, with no way back: what fails after the first write leaves a mix of old and new files until the next good build, which also removes the new ones that no longer belong. So find problems before `run_jobs` in `src/build.blood`.

Problems are loud, also when that is not convenient. When something the owner asked for can't be done as written, such as a named file that is missing, the build and `check` stop with a message that says what to correct. Pages that go missing without a word are worse than a build that fails. Don't add a setting for how strict to be. A warning is for what still works as asked. If being loud would stop a site that builds today, ask the user which of the two rules wins.

The rules in `AGENTS.md` hold for every feature. Don't copy them; write down only how this feature could break one.

Go through these, because each is a place where a feature that works in `redpen build` can still be wrong. Leave out what the feature can't touch:

- **The other ways a site is rendered.** `serve` and `edit` render in memory and write no output, but `serve -o` runs a full build once and serves its files. `update-theme` builds up to twice to try the new templates: the output goes to a temporary folder, but the content and `site.yaml` are read from the owner's real folder, and nothing there may change.
- **The commands that work out the site for themselves:** `inspect` has its own list of routes (`site_routes`), and `check`, `audit`, and `redpen new` each know part of what a build does.
- **The visual editor.** Every feature has a side in `redpen edit`: say what the owner sees and can change there, or why it needs nothing.
- **Speed.** Say what the feature may cost a build. A site that doesn't use it pays nothing. `scripts/bench.sh --base-ref main` gives the numbers.
- **A site that doesn't use the feature.** Its output stays the same, byte for byte, or the plan says what changes and why.
- **A site from an older release**, with edited templates that don't know the new values.
- **Every output that lists or links pages:** the sitemap, the feed, search, the `llms` files, the Markdown copies, redirects, `_headers`, and the manifest. Decide for each whether the feature changes it.
- **A new address that a site already uses.** A static file at that path wins without a word, and a page there stops the build and `check`.
- **A site under a path** (`base_url` with a folder), **drafts and hidden pages**, and **Windows**.
- **Turning the feature off again**, and running it twice.
- **What it exposes.** Every field of `site.yaml` reaches the templates as `site.*`.
- **The other features in `docs/roadmap.md`** that it will have to work with.

## 3. Plan the tests

One row per invariant, such as this one for a JSON feed. An invariant without a row is not finished. If only a browser or a person can check one, say who checks it and how.

| Id | Test | File | What it does |
| --- | --- | --- | --- |
| N2 | json feed: drafts stay out | `src/feeds_tests.blood` | builds a post and a draft, with and without `--drafts` |

Where tests go, and what helps to write them:

| What it proves | Where it goes |
| --- | --- |
| The build and the preview agree | `src/preview_tests.blood`: extend `pv_site`. For a new kind of source file, also add a step that edits, adds, and removes one. Hashed file names and image sizes are in builds only, on purpose |
| True for any input | a test with `(seed: u64)`, as in `src/property_tests.blood`. Prefer one of these over a list of examples for each "always" and "never" about text, addresses, or order; it runs 8 seeds, and `--seeds N` tries more |
| Sites from old releases still work | `theme_test_site(root, kind, release)` in `src/theme_update_tests.blood` makes one with the old templates and styles. Its `site.yaml` and content are today's, so write those yourself when they matter |
| A write fails half way | put a file where a folder must go, as in "changes that fail half way are put back" in `src/editor_change_tests.blood`. Permissions need a real `TempDir`; `MemFs` has none |
| The clock, another program, or a system service fails | a layer of its own that returns the failure, as `UnknownZone` does for `std.sys.Clock` in `src/today_tests.blood`. `std.sys.Process.Test` can't show one: it runs nothing and always reports success |
| Another program really runs | `std.sys.Host` with a `TempDir`; check the file that it wrote |
| Commands, exit codes, and `--json` | `src/cli_tests.blood` |

## 4. Write the tests first

Add the tests before the feature and see each fail **on its assertion**. One name that doesn't exist makes `blood test` refuse the whole run, even with `-k`, and 0 tests executed proves nothing. So add the new functions with their final signature and a wrong return value first.

A "never" test often passes before the feature exists. Prove it another way: break the finished code on purpose, see the test fail, and put the code back.

When the plan turns out to be wrong, change the plan and say why. Don't loosen a test to fit the code.

## 5. Hand it to the review

Bring the plan in the pull request up to date, with the failure you saw for each test, and what changed since the first version and why. Then get the review in `AGENTS.md`. Give the reviewer the plan and the diff; keep your own opinion of the result out of it.

What stays true after the merge belongs in the tests and in `docs/architecture.md`.
