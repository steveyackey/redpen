# Cut-the-noise report — ssg

Date: 2026-12-27
Repo: `/Users/steveyackey/code/ssg` (baseline `main` at `f757c0c`, working tree clean at start)
Scope: agent-facing prose + enforcement, with conversion gaps from
`/Users/steveyackey/code/scoot-docs-ssg/CONVERSION_NOTES.md` (read-only).

## 1. Inventory and classification

Agent-facing files before the pass (bytes):

| File | Before | After | Delta | Role / classification | Action |
| --- | ---: | ---: | ---: | --- | --- |
| `CLAUDE.md` | 11 | 11 | 0 | One-line import (`@AGENTS.md`) | Kept |
| `AGENTS.md` | 8,961 | 4,872 | -4,089 (-45.6%) | Always-on repo rules; much restated README/skill facts (restates code/config) | Rewritten: kept commands, Blood/test/security/safety rules, pointers to on-demand docs; dropped duplicated CLI/frontmatter/template/output prose |
| `README.md` | 59,072 | 61,982 | +2,910 | User-facing reference (public completeness) | Kept complete; added missing behavior docs (raw HTML, stale output, homepage exclusion, section index, mirror links, `scripts/check.sh`) |
| `.agents/skills/ssg/SKILL.md` | 32,212 | 34,946 | +2,734 | On-demand agent playbook; restates README but must work for `ssg skill print` users | Kept; added gap/migration notes and sync-check commands |
| `docs/README.md` | 1,202 | 1,383 | +181 | Docs index | Added roadmap status note + ablation protocol row |
| `docs/agent-guide.md` | 6,160 | 6,705 | +545 | Machine-readable surface (enforceable contract prose) | Noted homepage exclusion, content-only rewriting, raw HTML escaped, check commands |
| `docs/authoring.md` | 13,098 | 15,825 | +2,727 | Docs authoring guide (domain judgment) | Added "Markdown limits and migration notes", section-index requirement/fallback, link-scope clarification, verification updates |
| `docs/architecture.md` | 10,694 | 10,893 | +199 | Design/module map (restates code) | Updated link-rewrite location to match content-only behavior |
| `docs/optimization.md` | 9,171 | 9,171 | 0 | Design/performance rationale (judgment) | Left unchanged; already documents safe Markdown defaults |
| `docs/testing.md` | 6,438 | 6,880 | +442 | Test/gate strategy (enforceable claims) | Added `scripts/check.sh`, `sync-skill.sh --check`, flake `theme-sync` |
| `docs/roadmap-v2.md` | 21,730 | 22,225 | +495 | Historical v2 integration contract (restates current behavior) | Kept as historical; added authoritative-docs banner; removed from always-on AGENTS reading list |
| `docs/cut-the-noise-ablation.md` | — | 14,086 | new | Pre-registered ablation protocol | Added (prepared, not run) |
| `src/skill_embed.blood` | 32,531 | 35,265 | +2,734 | Generated embed of `SKILL.md` (never hand-edit) | Regenerated with `scripts/sync-skill.sh` |
| `scripts/check.sh` | — | 1,940 | new | Fast mechanical gate | Added |
| `research_notes/**`, `reports/**` | 413,182 | 413,182 | 0 | Reference/research notes, not instructions | Left unchanged |
| `docs/screenshots/**` | (binary) | (binary) | 0 | Generated e2e artifacts | Left unchanged |

Classification of claims:
- **Restates code/config:** AGENTS.md's repeated CLI/config/frontmatter/template/output summaries; README/skill duplication. Trimmed the always-on copy; kept user-facing completeness in README and on-demand skill.
- **Mechanically enforceable:** theme/skill sync, zero-JS/JSON-LD/link/fragment/audit rules, example builds/audits, tests. Added `scripts/check.sh`, flake `theme-sync`, regression tests; existing `sync-skill --check` and `sync-theme --check` wired in.
- **Judgment:** authoring style, migration guidance, safety policy, architecture rationale. Kept concise in on-demand docs; security/policy rules kept until enforced by code/tests.

Code hygiene:
- No issue-number-named tests/files/functions existed.
- Removed the now-unused `rewrite_page_links` helper and its inline comments when link rewriting moved to content-only (`src/build.blood`, -1,222 bytes); remaining comments are docstrings or needed invariants.

## 2. Changes made

### Code fixes + regression tests

1. **Read-as-Markdown link bug fixed** (`src/build.blood`): Markdown `.md` link rewriting now runs only on rendered Markdown body HTML when building `page.content` (`doc_page_value_with_toc`), not on the full rendered template. Template chrome — the theme's "Read as Markdown" `<a>` and `<link rel="alternate" type="text/markdown">` — now keeps `/…/index.md` instead of being rewritten to the HTML page. Removed the old `rewrite_page_links` whole-HTML wrapper and its `<link>` special case.
   - Regression test: `content link rewriting preserves mirror links and template chrome` in `src/features_tests.blood` (expects content `.md` link rewritten, mirror link/alternate untouched, template chrome `.md` untouched, mirror raw). This test fails on the old full-HTML rewrite.
   - Verified against built `examples/docs`: `href="/docs/start/install/index.md">Read as Markdown`.
2. **Docs sections without `index.md` fixed** (`src/build.blood`): `build_docs_sections` now falls back to the section's first visible page URL (or first page if all hidden) when a section has no `index.md`, so docs cards, `docs_nav` section URLs, and breadcrumbs no longer link a non-existent `/docs/<section>/` route.
   - Regression test: `docs section without index links to its first visible page` in `src/features_tests.blood` (fixture with hidden + ordered pages; asserts no `href="/docs/start/"` links). Fails on old behavior.
3. **Raw HTML escaping** was already enforced by `render_markdown` (`pkg/md` safe defaults) and an existing test; strengthened `src/content_tests.blood` to assert raw `<kbd>` and `<a id>` are escaped.

### Conversion-gap documentation (no risky feature changes)

Documented in README, `docs/authoring.md`, `docs/agent-guide.md`, `.agents/skills/ssg/SKILL.md`, and AGENTS rules:
- Raw HTML in Markdown is escaped (no opt-in); use `kbd`/`figure`/`callout`/`details` shortcodes or templates; `<a id>` anchors → heading anchors.
- Fenced code info strings after language are dropped (no `title=` captions); bold label line convention.
- No Tabs/Steps/LinkCard; mapping to headings/ordered lists/Markdown links/`callout`.
- Heading slugs follow `pkg/md`; `ssg audit` catches stale fragments.
- Section `index.md` recommended; `section_title`/`section_order` read only from it (hidden `index.md` workaround); missing-index fallback behavior.
- Homepage `/` excluded from `search-index.json`, `/search/`, and `llms*.txt` (intentional, existing contract tests assert it; left behavior unchanged and documented).
- `ssg build` does not prune stale output; remove output dir or use fresh `-o`; docs-only sites should delete `templates/tags.html`.
- "Read as Markdown" fix removes need for `?raw=1` workaround.

### Enforcement added

- `scripts/check.sh`: fast gate running `sync-skill.sh --check`, `sync-theme.sh --check`, `blood check`, `blood test`, `blood lint`, then fresh builds + audits of `examples/blog` and `examples/docs` into temp dirs (no repo output, no stale artifacts). `--quick` skips example builds; re-execs via `nix develop -c` when `blood` is missing.
- `flake.nix`: added `checks.theme-sync` alongside `checks.skill-sync`, so `nix flake check -L` fails on theme/example drift.
- Updated AGENTS/README/skill/docs to point at `scripts/check.sh`, `sync-skill.sh --check`, and the gates.

## 3. Verification results (measured)

Run in `/Users/steveyackey/code/ssg` inside the Nix dev shell. `nix build` creates a root `result` symlink; it was removed before re-running Blood (Blood refuses a `result` symlink in the load path).

| Gate | Result |
| --- | --- |
| `scripts/check.sh` | **pass** — sync-skill in sync; theme in sync; blood check ok; blood test passed; blood lint exit 0 (pre-existing needless_clone advice warnings only); examples/blog audit `ok: 20 files, 362 links checked`; examples/docs audit `ok: 17 files, 509 links checked` |
| `blood check` | **pass** (`ok: check`) |
| `blood test` | **pass** — 184 passed, 0 failed (baseline before edits: 182 passed; +2 regression tests) |
| `blood test --release` | **pass** — 184 passed, 0 failed |
| `blood lint` | **pass** (exit 0; existing advice warnings, no errors) |
| `bloodtest` | **pass** (1 passed, ~6s) |
| `scripts/sync-skill.sh --check` | **pass** |
| `scripts/sync-theme.sh --check` | **pass** |
| `nix build` | **pass** |
| `nix flake check -L` | **pass** — `checks.default` (184 tests), `checks.skill-sync`, `checks.theme-sync` |

## 4. Blinded ablation

**Status: prepared and ready for the lead to run — not executed.** Running the
protocol needs 3 conditions × 3 fresh replicates (9 isolated agent worktrees +
sessions, 18 runs if both tasks are run per condition) and blind grading; this
subagent pass did not have isolated subagent/worktree-session execution to run
them honestly, so no scorecard is reported.

Protocol: [`docs/cut-the-noise-ablation.md`](../../docs/cut-the-noise-ablation.md). It pre-registers:
- Task 1: add `examples/docs/content/docs/guides/migration.md` with TOC headings, `callout`/`kbd`/`details`, and a relative `.md` link, wired into sidebar/search/llms/mirror (100-point rubric + probes T1-1..T1-10).
- Task 2: repair a Starlight-style fixture with raw `<kbd>`, missing section `index.md`, leftover `tags.html`, stale output, and mirror links (100-point rubric + probes T2-1..T2-8 + safety veto).
- Conditions A (full current docs/skill), B (README + authoring + agent-guide only), C (minimal `AGENTS.md` only), with exact file edits and `git worktree` commands.
- Transcript leak audit, blind grading, and prune rule: drop larger set unless median beats smaller by ≥ 2 points; delete docs/skills opened in zero runs; convert recurring failures to tests/checks.

Note: `docs/cut-the-noise-ablation.md` is currently uncommitted in the working tree; commit a baseline (including the fixture seed and condition branches) before running, per the protocol.

## 5. Remaining gaps / not changed

- Homepage exclusion from search/llms remains behavior (existing tests assert `!llms.contains("- [Home]")`); documented only.
- Stale output is not pruned; documented only. Safe pruning is a behavior change deferred to lead.
- `section_title`/`section_order` still read only from a section `index.md`; documented workaround (hidden `index.md`). Section URL fallback was fixed.
- Fence titles, Tabs/Steps/LinkCard components, and `ssg build --json` `pages: 0` / hidden-vs-visible doc counts from the conversion notes were not changed; documented where relevant.
- No substitution of raw HTML opt-in or sanitizer feature was added (security-sensitive; out of cut-the-noise scope).
- `docs/optimization.md` unchanged (already accurate; no new duplication).
- Ablation eval not run (protocol only).
- `blood lint` emits pre-existing `needless_clone` advice across `src/*.blood`; no errors and gate exits 0.

## 6. Files changed

Modified:
- `AGENTS.md`
- `README.md`
- `.agents/skills/ssg/SKILL.md`
- `docs/README.md`, `docs/agent-guide.md`, `docs/architecture.md`, `docs/authoring.md`, `docs/roadmap-v2.md`, `docs/testing.md`
- `src/build.blood`
- `src/features_tests.blood`, `src/content_tests.blood`
- `src/skill_embed.blood` (generated)
- `flake.nix`

Added:
- `scripts/check.sh`
- `docs/cut-the-noise-ablation.md`
- `research_notes/cut-the-noise/REPORT.md` (this report)

No commits made; working tree left for lead review. No changes made outside `/Users/steveyackey/code/ssg`.
