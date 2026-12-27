# AGENTS.md

Guidance for coding agents working in this repository.

## What this is

`ssg` is a fast, accessible, zero-JavaScript static site generator written in Blood 0.0.25 (`package.blood`, `src/*.blood`, namespace `ssg`). It builds Markdown + YAML frontmatter + HTML templates into static HTML plus RSS, sitemap, `robots.txt`, JSON-LD, `llms.txt`, `llms-full.txt`, Markdown mirrors, `_headers`, and `_redirects`.

Read first:

- `README.md` — user-facing overview, CLI, content/frontmatter, templates, theme, config, image pipeline.
- `.agents/skills/ssg/SKILL.md` — step-by-step agent playbook for sites, theme, SEO outputs, images, and verification (also linked at `.claude/skills/ssg`).
- `docs/architecture.md`, `docs/optimization.md`, `docs/testing.md` — design, performance targets, and test strategy.
- For Blood syntax/std: `blood guide`, `blood guide std`, `blood guide list`, and the dev-shell Blood skill (`.claude/skills/blood`).

## Commands

Run inside the Nix dev shell (`nix develop -c <cmd>`):

```sh
blood check                         # type/effect check (auto-syncs disk)
blood test                          # run the test suite
bloodtest                           # fast reachability-based test selection
blood lint                          # finish gate
blood test --release                # optimized test run
blood run -- <args>                 # run the CLI entry (ssg.main)
nix run . -- <args>                 # build + run via the flake
nix build                           # release binary at ./result/bin/ssg
nix flake check -L                  # sandboxed build + tests
scripts/optimize-images.sh --dry-run static/images
```

Once the CLI is built, `ssg build examples/blog` (or `blood run -- build examples/blog`) renders the example site into `examples/blog/public/`. `ssg bench [N] [--json]` measures synthetic builds.

## Ownership map

| Area | Files |
| --- | --- |
| Generator | `src/*.blood`, `package.blood`, `package.lock`, `flake.nix`, `flake.lock`, `docs/` |
| Theme, example, docs, skills | `theme/**`, `examples/blog/**`, `scripts/optimize-images.sh`, `README.md`, `AGENTS.md`, `.agents/skills/ssg/**`, `.claude/skills/ssg` |
| Generated output (never hand-edit) | `public/`, `examples/blog/public/` |

- `.claude/skills/blood` and `.agents/skills/blood` are dev-shell-managed symlinks; do not replace or edit them.
- `.claude/skills/ssg` is a relative symlink to `../../.agents/skills/ssg`; edit the skill in `.agents/skills/ssg/`.

## Blood rules

- **No `let mut`** (old syntax). Use the current idioms from `blood guide` / `blood guide style`.
- Every function declares `needs`/`fails` explicitly; helpers are `priv fn`; tests live in sibling `*_tests.blood` files.
- Tests must be deterministic: fixed dates, no network, no wall-clock timestamps in output. Use `std.sys.MemFs` or `std.r#test.TempDir`; never write into the repository from tests. Avoid assertless tests.
- After edits run `blood check` and `blood test`; finish with `blood lint`. Use `bloodtest` for fast iteration.
- **No git submodules.** Dependencies are Blood packages via `package.blood` / `package.lock` (`blood pkg …`) or Nix flake inputs. Do not vendor packages or add submodules.

## Theme and content constraints

- **Zero executable JavaScript** in generated pages. The only allowed `<script>` is `<script type="application/ld+json">` data; no inline event handlers, no `javascript:` URLs.
- **JSON-LD values** must be JSON-escaped and protected against `</script>` breakout: `{{ value | json | replace("<", "\\u003c") | safe }}` (never raw `{{ value }}` or bare `| json` inside the script).
- **Every page** has one `<h1>`, a meta description (site fallback), a canonical URL (except 404, which is `noindex`), skip link, landmarks, `:focus-visible` styles, and light/dark support.
- **Theme sync:** `theme/` is canonical. `examples/blog/templates/` is a copy; `theme/templates/partials/styles.html` is the minified form of `theme/static/style.css`. Regenerate and copy after edits (commands in README and the ssg skill).
- **Content conventions:** posts in `content/posts/*.md` → `/blog/<slug>/`; pages in `content/pages/*.md` → `/<path>/`; `content/pages/index.md` → `/`. Quote dates, write real descriptions, start body headings at `##`, keep frontmatter extras intact, and don't leave draft-only content in the example.
- **Determinism:** never embed build timestamps, random orderings, or environment-dependent paths in output. Sort explicitly.
- Template expressions have no string concatenation, arithmetic, list literals, or `in` operator; use provided context fields and filters.

## Safety

- Do not run `git commit` unless the user asks. Do not force-push, rewrite history, or delete branches.
- Confirm before destructive actions (`ssg remove`, deleting content or `static/` originals, `--force` cleanups). Never delete user posts or images to make a build pass.
- Preserve unknown frontmatter fields and user edits; make targeted changes instead of rewriting unrelated content.
- Keep `examples/blog` a working showcase: after theme or content changes, build it and check for broken local links, valid JSON-LD, exactly one `<h1>` per page, no executable scripts, and the expected generated files.
- When unsure about a CLI flag or generated output, read `src/*.blood` or run the command rather than guessing; keep README/skill docs aligned with actual behavior.
