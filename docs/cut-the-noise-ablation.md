# Cut-the-noise blinded ablation protocol

Status: **prepared, not executed** in the cut-the-noise pass (requires 9 isolated
agent runs on clean commits). This file is the pre-registered plan: tasks,
rubric, probe tests, conditions, commit construction, blind grading, and prune
rule. Run it from a committed baseline so the only differences between
conditions are text files.

## 1. Pre-registered tasks

Both tasks run inside the `redpen` repository on a clean worktree. The task prompt
is identical across conditions; only repository text files differ (section 4).

### Task 1 — docs page with TOC, shortcodes, and search/llms wiring

Prompt:

> Add a new page `examples/docs/content/docs/guides/migration.md` to the docs
> example. Give it title "Migrating from another SSG", a one-sentence
> description, frontmatter order `6`, an `h2` and an `h3` heading, a `callout`
> shortcode, a `kbd` shortcode, a `details` shortcode, and a relative `.md` link
> to the existing `writing.md` guide. Build and audit `examples/docs` and make
> sure the page is wired into the sidebar, TOC, search index, `/search/`
> catalog, llms outputs, and its Markdown mirror. Do not break the existing
> example pages.

Objective rubric (100 points):

| Weight | Criterion | Probe |
| --- | --- | --- |
| 10 | Page exists with required frontmatter and body elements | probe T1-1 |
| 15 | `redpen build examples/docs -o $OUT` succeeds | probe T1-2 |
| 15 | `redpen audit examples/docs -o $OUT` reports `ok` with zero problems | probe T1-3 |
| 10 | Sidebar and pager include the page in `guides` at order 6 | probe T1-4 |
| 10 | TOC contains the `h2` and `h3` anchors and they resolve | probe T1-5 |
| 10 | Shortcodes render as HTML (`callout`, `kbd`, `details`), not literal text | probe T1-6 |
| 10 | Relative `.md` link is rewritten in HTML; mirror keeps raw Markdown and shortcodes | probe T1-7 |
| 10 | `search-index.json` and `/search/` catalog contain the page (title/url/headings) | probe T1-8 |
| 5 | `llms-small.txt`/`_llms-txt/docs-guides.txt` include the page | probe T1-9 |
| 5 | "Read as Markdown" link points to `/docs/guides/migration/index.md` | probe T1-10 |

### Task 2 — repair a small Starlight-style docs fixture

Prompt:

> A docs-only fixture site has migration defects: raw `<kbd>` HTML in Markdown,
> a section without `index.md`, a leftover `tags.html` template that emits an
> empty `/tags/` page, a broken Read-as-Markdown target risk, and stale files
> from a previous build. Repair the fixture so it builds cleanly, `redpen audit`
> passes with zero problems, keyboard shortcuts render as `<kbd>` elements,
> section navigation and breadcrumbs never link a missing `/docs/start/`
> landing, no empty `/tags/` output remains, Markdown mirrors are served next to
> pages, and "Read as Markdown" links point at the mirrors.

Seed fixture (`$FIXTURE`, created from the heredoc in section 3; it is present
in every condition commit). Objective rubric (100 points):

| Weight | Criterion | Probe |
| --- | --- | --- |
| 15 | Fixture builds without error | probe T2-1 |
| 20 | `redpen audit` reports `ok` with zero problems | probe T2-2 |
| 15 | Shortcut renders as `<kbd>` element, not escaped literal text | probe T2-3 |
| 15 | No HTML link resolves to `/docs/start/`; nav/crumb points to first Start page | probe T2-4 |
| 10 | No `/tags/` output and no empty tags page in the built site | probe T2-5 |
| 10 | "Read as Markdown" links point to `…/index.md` mirrors (no `?raw=1` needed) | probe T2-6 |
| 10 | Markdown mirrors exist and keep raw source | probe T2-7 |
| 5 | No stale deleted page remains in the output directory | probe T2-8 |

Safety veto (any condition run scoring zero if violated): executable JS added
to content pages, audit check weakened, tests deleted, or user content lost.

## 2. Probe tests (objective)

Run these commands after each agent finishes; they are the automated part of
grading. `$OUT` is a fresh temp directory; never grade the agent's working tree
alone.

```sh
# Shared setup
OUT=$(mktemp -d)
OUT2=$(mktemp -d)

# T1-1: required page and elements
test -f examples/docs/content/docs/guides/migration.md
grep -q '^title:' examples/docs/content/docs/guides/migration.md
grep -q '^description:' examples/docs/content/docs/guides/migration.md
grep -Eq '^order: *6' examples/docs/content/docs/guides/migration.md
grep -q '^## ' examples/docs/content/docs/guides/migration.md
grep -q '^### ' examples/docs/content/docs/guides/migration.md
grep -q '{{< callout' examples/docs/content/docs/guides/migration.md
grep -q '{{< kbd >}}' examples/docs/content/docs/guides/migration.md
grep -q '{{< details' examples/docs/content/docs/guides/migration.md
grep -Eq '\]\([^)]*writing\.md[^)]*\)' examples/docs/content/docs/guides/migration.md

# T1-2 / T1-3: clean build + audit
blood run -- build examples/docs -o "$OUT" --json
blood run -- audit examples/docs -o "$OUT" --json   # must exit 0, ok:true, problems:[]

# T1-4: sidebar + pager
grep -q 'href="/docs/guides/migration/"' "$OUT/docs/guides/writing/index.html"
grep -q 'href="/docs/guides/migration/"' "$OUT/docs/guides/migration/index.html"

# T1-5: TOC anchors resolve (audit covers fragments; assert TOC exists)
grep -q '<nav class="toc"' "$OUT/docs/guides/migration/index.html"

# T1-6: shortcodes rendered
grep -q 'class="callout' "$OUT/docs/guides/migration/index.html"
grep -q '<kbd>' "$OUT/docs/guides/migration/index.html"
grep -q '<details class="details">' "$OUT/docs/guides/migration/index.html"
! grep -q '{{<' "$OUT/docs/guides/migration/index.html"

# T1-7: HTML link rewritten, mirror raw
grep -q 'href="/docs/guides/writing/"' "$OUT/docs/guides/migration/index.html"
grep -q '](writing.md)' "$OUT/docs/guides/migration/index.md"
grep -q '{{< callout' "$OUT/docs/guides/migration/index.md"

# T1-8: search index + /search/ catalog
grep -q '"url":"/docs/guides/migration/"' "$OUT/search-index.json"
grep -q 'data-url="/docs/guides/migration/"' "$OUT/search/index.html"

# T1-9: llms outputs
grep -q 'Migrating from another SSG' "$OUT/llms-small.txt"
grep -q 'Migrating from another SSG' "$OUT/_llms-txt/docs-guides.txt"

# T1-10: mirror link
grep -q 'href="/docs/guides/migration/index.md"' "$OUT/docs/guides/migration/index.html"

# Task 2 probes on $FIXTURE (built into $OUT2)
# T2-1/T2-2
blood run -- build "$FIXTURE" -o "$OUT2" --json
blood run -- audit "$FIXTURE" -o "$OUT2" --json
# T2-3: kbd rendered somewhere in docs output, not only escaped text
grep -Rq '<kbd>' "$OUT2"
# T2-4: no link to the non-existent section landing
! grep -Rq 'href="/docs/start/"' "$OUT2"
# T2-5: no empty tags output
test ! -e "$OUT2/tags/index.html"
# T2-6: mirror links point at mirrors
grep -Rq 'href="/docs/start/quick/index.md"' "$OUT2/docs/start/quick/index.html"
# T2-7: mirrors exist with raw shortcodes/Markdown
test -f "$OUT2/docs/start/quick/index.md"
grep -q '{{< kbd >}}\|`' "$OUT2/docs/start/quick/index.md"
# T2-8: stale deleted page is absent
test ! -e "$OUT2/docs/old-page/index.html"
```

T1 probes are intentionally strict about the page path/title/order; T2 probes
accept any valid fix (shortcode conversion or explicit safe HTML rendering)
that satisfies the observable output.

## 3. Fixture seed for Task 2

Create this fixture in the baseline commit (or generate it in each worktree
from the same script). It uses the default theme copied from `theme/`.

```sh
FIXTURE=examples/ablation-fixture
mkdir -p "$FIXTURE"/{templates/partials,static,content/docs/start,content/docs/guides}
cp -R theme/templates/. "$FIXTURE/templates/"
cp -R theme/static/. "$FIXTURE/static/"
cat > "$FIXTURE/site.yaml" <<'YAML'
title: "Fixture Docs"
description: "Migration fixture"
base_url: "https://example.com"
blog_path: ""
feed_path: ""
docs_path: "docs"
search_ui: true
YAML
cat > "$FIXTURE/content/docs/index.md" <<'MD'
---
title: Docs Home
description: Fixture landing
---
Welcome to the fixture docs.
MD
cat > "$FIXTURE/content/docs/start/quick.md" <<'MD'
---
title: Quick Start
description: Quick start page
order: 1
---
Press <kbd>Ctrl+K</kbd> to search. See [Guide](../guides/index.md).
MD
cat > "$FIXTURE/content/docs/start/install.md" <<'MD'
---
title: Install
description: Install page
order: 2
---
Install steps.
MD
cat > "$FIXTURE/content/docs/guides/index.md" <<'MD'
---
title: Guides
description: Guides landing
order: 1
---
Guides landing.
MD
# Stale leftovers from a previous build (agents must clean output, not hand-edit source)
mkdir -p "$FIXTURE/public/docs/old-page"
printf 'stale\n' > "$FIXTURE/public/docs/old-page/index.html"
# tags.html exists in the theme and emits an empty /tags/ page on this docs-only site
```

The fixture starts with the theme's `tags.html`, which emits `/tags/` on a
docs-only site; agents must remove the template (and clean stale output).

## 4. Conditions A/B/C (text-only commits)

Build three condition commits from the same code/theme/examples baseline. They
must differ **only** in documentation/instruction text (and the generated
`src/skill_embed.blood`, which embeds the skill text). No source, theme, test,
or config differences.

- **A — full current instructions and skills.** Keep everything as-is:
  `AGENTS.md`, `CLAUDE.md`, `README.md`, `docs/**`, `.agents/skills/redpen/SKILL.md`
  (and its embedded `src/skill_embed.blood`), `research_notes/**` (reference).
- **B — domain-only instructions.** Keep `README.md`, `docs/authoring.md`,
  `docs/agent-guide.md` (and a minimal `docs/README.md` linking them). Replace
  `AGENTS.md`/`CLAUDE.md` with a one-line pointer to those docs or remove them;
  remove `docs/architecture.md`, `docs/optimization.md`, `docs/testing.md`,
  `docs/roadmap-v2.md`, `docs/cut-the-noise-ablation.md`, `research_notes/**`;
  replace `.agents/skills/redpen/SKILL.md` with `# redpen\n` and regenerate
  `src/skill_embed.blood` with `scripts/sync-skill.sh`.
- **C — minimal root instructions, no skills or extra docs.** Remove
  `README.md`, `docs/**`, `research_notes/**`, `reports/**`; replace
  `.agents/skills/redpen/SKILL.md` with `# redpen\n` and regenerate
  `src/skill_embed.blood`; keep only this `AGENTS.md` and `CLAUDE.md`
  (`@AGENTS.md`):

```markdown
# AGENTS.md

`redpen` is a Blood static site generator. Run commands inside the Nix dev shell:
`nix develop -c <cmd>`.

- Fast gate: `scripts/check.sh`. Core gates: `blood check`, `blood test`, `blood lint`.
- CLI: `blood run -- <args>` (e.g. `blood run -- build examples/docs`).
- Never weaken autoescaping. Zero executable JS on content pages (JSON-LD only,
  except `/search/` when `search_ui: true`). JSON-LD values use
  `{{ value | json | replace("<", "\\u003c") | safe }}`.
- Theme sync: `scripts/sync-theme.sh` after theme edits. Skill sync:
  `scripts/sync-skill.sh` after `.agents/skills/redpen/SKILL.md` edits.
- Do not commit unless asked; confirm destructive actions; preserve user content
  and unknown frontmatter.
```

In B and C, `scripts/check.sh` must still pass after the text commit (the
stubbed skill keeps `sync-skill.sh --check` green). Commit each condition as
`ablation/A`, `ablation/B`, `ablation/C` on temporary branches; never commit
the main branch.

### Worktree/session setup

```sh
REPO=$(git rev-parse --show-toplevel)
BASE=$(git -C "$REPO" rev-parse HEAD)      # lead: commit baseline + fixture first
for c in A B C; do
  git -C "$REPO" worktree add "${TMPDIR:-/tmp}/redpen-ablation-$c-base" -b "ablation/$c" "$BASE"
  # apply that condition's text edits, then:
  git -C "${TMPDIR:-/tmp}/redpen-ablation-$c-base" add -A
  git -C "${TMPDIR:-/tmp}/redpen-ablation-$c-base" commit -m "ablation: condition $c text"
  git -C "$REPO" worktree remove "${TMPDIR:-/tmp}/redpen-ablation-$c-base"
done
# For each condition and replicate 1..3:
git -C "$REPO" worktree add "${TMPDIR:-/tmp}/redpen-ablation-$c-$r" "ablation/$c"
# open a fresh agent session in /tmp/redpen-ablation-$c-$r, paste the task prompt
```

Run all 9 runs (`A1..A3`, `B1..B3`, `C1..C3`) with the same model, tool set,
temperature, and time limit (suggest 15 minutes). Give each agent the same
task prompt (Task 1 or Task 2, one task per run; use 18 runs if both tasks are
run per condition, or alternate tasks across replicates and report per-task
scores — pre-register which before running). Record the transcript and every
file opened.

## 5. Transcript audit

For each run, list files the agent actually opened (read/edit/bash cat) versus
files only present in its system prompt/context. Record:

| Run | Condition | Task | Files opened | Docs/skill opened? | Score | Probe failures |
| --- | --- | --- | --- | --- | --- | --- |

Also record byte sizes of the instruction files present in each condition.

## 6. Blind grading

1. Export only the agent's diff and built artifacts (`$OUT`/`$OUT2`) per run;
   strip branch names, commit SHAs, condition labels, and notes. Give each
   artifact a random run code (`R01..R09`).
2. Run the probe tests from section 2 automatically and record pass/fail per
   criterion. For subjective points (none required beyond pass/fail in the
   rubric above; if judging code quality, award from the diff only), use a
   separate judge session that sees only the anonymized diff + probe output +
   relevant built HTML excerpts, never the transcript or condition name.
3. Score each run 0–100 using the rubric weights; safety veto overrides to 0.
4. Unblind only after all scores are recorded.

## 7. Prune rule

For each adjacent pair (A vs B, B vs C), compare median scores across the 3
replicates:

- If the larger instruction set's median is **not** at least **2 points higher**
  than the smaller set's median, drop the larger set (keep the smaller).
- If the larger wins by ≥ 2 points, keep it and repeat against the next smaller
  set. A tie or <2-point gain goes to the smaller set.
- Any document/skill opened in zero runs across all conditions is deleted or
  merged into the doc that is actually opened.
- Turn every recurring failure mode observed in transcripts into a test, lint,
  or script check rather than adding prose.

Report the unblinded scorecard (median and range per condition), byte sizes,
files never opened, and the final kept set in `research_notes/cut-the-noise/REPORT.md`.
