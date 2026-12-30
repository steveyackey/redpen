# AGENTS.md

Guidance for coding agents in the `redpen` repository. User-facing documentation is in `site/content/docs/` (published at use-redpen.dev/docs); `README.md` is a short introduction that links there. There are two skills: `.agents/skills/redpen-dev/` for changing redpen itself, and `.agents/skills/redpen/` for building sites with it, which ships inside the program; the docs index is `docs/README.md` (authoring, agent guide, architecture, testing, optimization, contributing, roadmap). Read the relevant doc on demand instead of duplicating it here.

## Commands

Run inside the Nix dev shell (`nix develop -c <cmd>`). `scripts/check.sh` runs the fast gate (the sync checks, `blood check`, `blood test`, `blood lint`, and fresh builds + audits of both example sites in temp dirs); it re-execs through `nix develop` if `blood` is not on PATH.

```sh
scripts/check.sh                    # fast gate; --quick skips example builds
blood check                         # type/effect check
blood test                          # full test suite
bloodtest                           # fast reachability-based test selection
blood lint                          # finish gate
blood test --release                # optimized test run
scripts/bench.sh --base-ref main    # end-to-end build benchmark vs a git ref (see docs/optimization.md)
node scripts/check-editor.mjs BIN   # the editor at window widths from 320 to 1280 px (needs Node and Chrome)
node scripts/check-editing.mjs BIN  # work in the editor with real clicks and keys (needs Node and Chrome)
node scripts/check-writing.mjs BIN  # write in the editor: selections, components, undo (needs Node and Chrome)
node scripts/check-pasting.mjs BIN  # copy, cut, and paste between all kinds of blocks and from other programs (needs Node and Chrome)
node scripts/check-browsers.mjs BIN firefox  # the same keys and clicks in firefox, webkit, or chromium (needs PLAYWRIGHT, the path of Playwright)
node scripts/check-design.mjs BIN   # contrast, target size, focus, overflow, and token use in sites and editor (Node and Chrome)
node scripts/check-subfolder.mjs BIN # sites published under a path: links, search, previews (needs Node and Chrome)
scripts/lighthouse.sh               # Lighthouse on every page of the site, examples and a new site (needs Node and Chrome)
scripts/hero/shoot.sh               # remake the home page picture and share image from the current editor
blood bench                         # hot-path micro-benchmarks
nix build                           # release binary at ./result/bin/redpen
nix flake check -L                  # sandboxed build, tests, skill/theme sync checks
blood run -- <args>                 # run the CLI (redpen.main) without installing
nix run . -- <args>                 # build + run via the flake
blood run -- serve examples/docs -p 8080
blood run -- audit examples/docs
blood run -- update --check       # latest GitHub Release vs CLI_VERSION
scripts/sync-theme.sh               # regenerate styles.html and src/theme_embed.blood + sync examples
scripts/sync-skill.sh               # regenerate src/skill_embed.blood from the skill
scripts/sync-editor.sh              # regenerate src/editor_embed.blood and src/client_embed.blood from editor/ and client/
scripts/sync-history.sh             # regenerate src/history_embed.blood from the release tags and the theme files
```

## Rules

- **Blood 0.0.25:** every function declares `needs`/`fails`; helpers are `priv fn`; tests live in sibling `*_tests.blood`. Use `blood guide` / `blood guide style` / `.claude/skills/blood` for syntax. No `let mut`.
- **Tests stay deterministic:** fixed dates, no network, no wall-clock timestamps in output, no writes into the repository; use `std.sys.MemFs` or `std.r#test.TempDir`. Loopback-only localhost tests for `redpen serve` are the exception. Avoid assertless tests.
- **No git submodules.** Dependencies are Blood packages via `package.blood` / `package.lock` or Nix flake inputs; do not vendor packages.
- **Theme sync:** `theme/` is canonical. It is the one default theme: `redpen new` writes it from `src/theme_embed.blood`. That file and `theme/templates/partials/styles.html` are generated (never hand-edit them). Settings in `theme:` of `site.yaml` are applied in `partials/look.html` and checked in `src/look.blood`. Edit the theme, then run `scripts/sync-theme.sh`; `scripts/sync-theme.sh --check` and `scripts/check.sh` fail on drift.
- **Theme history:** `redpen update-theme` compares sites with `src/history_embed.blood` (generated; never hand-edit). After changing `theme/` or `client/`, run `scripts/sync-history.sh` last and describe the change in `src/theme_notes.blood`.
- **Skill sync:** `.agents/skills/redpen/` (`SKILL.md` and `references/`) is embedded into the binary as `src/skill_embed.blood` (generated; never hand-edit). Edit the skill, then run `scripts/sync-skill.sh`. It is for people who build sites: keep `SKILL.md` short, put detail in a reference file that it links to, and put anything about this repository in `redpen-dev`, which is not shipped.
- **Editor sync:** `editor/` is the browser side of `redpen edit`, embedded as `src/editor_embed.blood` (generated; never hand-edit). Run `scripts/sync-editor.sh` after editing it. Every write route goes through the editor's Host/Origin/header check.
- **Design:** follow `docs/design.md` when changing how the theme, starter, site, or editor looks: values come from the tokens in `:root`.
- **Search order:** `client/search.js` (browser) and `src/search.blood` (`redpen search`) hold the same ranking rules. Change both; `scripts/check-search.mjs` fails when they differ. The rules are documented once, in `site/content/docs/guides/search.md`.
- **Security invariants (audit and tests enforce):** JavaScript is opt-in. Besides `<script type="application/ld+json">` data, the only scripts are the inline one on `/search/index.html` (`search_ui: true`) and the page script (`page_script: true`: one deferred tag, checked by exact tag and content in `src/assets.blood`). A site can name script files of its own in `allowed_scripts`; the audit still rejects inline code. redpen's two come from `client/`, render with `textContent`, and never use `innerHTML`; the loader stays under 1 KB and the search code under 4 KB compressed (checked by `scripts/sync-editor.sh`). With `page_script` off, output has no trace of it. No inline event handlers or `javascript:` URLs. JSON-LD values use `{{ value | json | replace("<", "\\u003c") | safe }}`. See `site/content/docs/reference/template-syntax.md` ("JSON-LD escaping") and `site/content/docs/reference/audit.md`.
- **v3 content behavior:** raw HTML stays escaped unless trusted content opts in (`raw_html` frontmatter or `allow_raw_html` config); prefer shortcodes/templates. Builds write `.redpen-manifest.json` and prune stale generated files (unknown files like `CNAME` kept). Homepage `index.md` is in search/llms; docs sections work without `index.md`; drafts are excluded from every output unless `--drafts` (local preview) or `drafts: true`. Update tests, `site/content/docs/`, `docs/authoring.md`, and the skill when changing these.
- **Keep docs and behavior aligned:** when changing CLI flags, config keys, template context, or generated output, update its page in `site/content/docs/`, the skill, and `docs/`, and add or adjust tests. Keep `README.md` short: change it only when its summary, command table, or install steps are no longer true, and put detail in the docs. Helpers and site behavior live in `src/*.blood`; `examples/blog`, `examples/docs`, and `site/` must stay buildable and `redpen audit`-clean.
- **Commits & releases:** always use Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`). Pushes to `main` auto-release via semantic-release (bumps `package.blood`/`flake.nix`/`src/cli.blood`, writes `CHANGELOG.md`, tags, builds multi-arch binaries); do not hand-edit versions or `CHANGELOG.md`. See `docs/releasing.md`.
- **Safety:** do not commit, force-push, rewrite history, or delete branches unless the user asks. Confirm before destructive actions (`redpen remove`, deleting content/`static/` originals, `--force` cleanups); never delete user posts or images to make a build pass. Preserve unknown frontmatter fields and user edits; make targeted changes.
- **Generated/reference files:** never hand-edit `public/`, `examples/*/public/`, `src/skill_embed.blood`, `src/editor_embed.blood`, `src/client_embed.blood`, `src/history_embed.blood`, `src/theme_embed.blood`, or `theme/templates/partials/styles.html`. `.claude/skills/blood` and `.agents/skills/blood` are dev-shell-managed symlinks; `.claude/skills/redpen` and `.claude/skills/redpen-dev` link into `.agents/skills/`. `research_notes/**` is read-only context. `CHANGELOG.md` is generated by semantic-release. `package.json`/`package-lock.json` are release tooling only; `scripts/install.sh`, `scripts/install.ps1`, `scripts/build-windows.sh`, `scripts/set-version.sh`, `scripts/check-versions.sh` support releases. `docs/roadmap.md` lists what is planned; `docs/roadmap-v2.md` and `docs/roadmap-v3.md` are historical; behavior is defined by code and described in `site/content/docs/`.

## Review

Every change gets an independent review before it merges. Run the `redpen-reviewer` agent (`.claude/agents/redpen-reviewer.md`) on the branch, or have a fresh session without your context follow that file. Give it the diff and the goal, not your conclusions, and its own `git worktree`.

- Fix what it finds, run the checks again, and have the fixes looked at too. If you disagree with a finding, say why in the pull request.
- A finding that breaks sites, loses content, or weakens security, a failing check, or something important that the review could not verify means: do not merge.
- A clean review is not permission to merge. Merging to `main` can publish a release, so the user decides.

## Area map

| Area | Files |
| --- | --- |
| Generator | `src/*.blood`, `editor/**`, `package.blood`, `package.lock`, `flake.nix`, `flake.lock` |
| User docs | `site/content/docs/**`, `README.md` |
| Docs about the program | `docs/*.md` |
| Agent instructions | `AGENTS.md`, `CLAUDE.md`, `.agents/skills/redpen/**`, `.agents/skills/redpen-dev/**`, `.claude/agents/**` |
| Theme, examples, scripts | `theme/**`, `examples/blog/**`, `examples/docs/**`, `scripts/**` |
| Official site & deploy | `site/**` (use-redpen.dev docs), `.github/workflows/pages.yml` (Cloudflare Pages project `redpen-docs`) |
| Docker image | `docker/**`, `scripts/docker-context.sh`, `scripts/docker-smoke.sh`, `.github/workflows/docker.yml` |
