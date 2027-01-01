# AGENTS.md

redpen is a static site generator written in Blood. Three skills go with it: `redpen-plan` for planning a feature before its code, `redpen-dev` for changing redpen itself, and `redpen` for building sites with it, which ships inside the program. `docs/README.md` says which doc to read for what.

## Commands

Run them in the Nix dev shell: `nix develop -c <cmd>`. Where that fails because `bloodtest` can't be fetched, `nix develop --accept-flake-config .#release -c <cmd>` has everything else but `python3`, which the sync scripts need; run `blood pkg fetch` there once.

```sh
scripts/check.sh           # the gate: sync checks, check, test, lint, builds and audits; --quick skips the sites
bloodtest                  # only the tests that your change can reach
blood test -k NAME         # tests whose name contains NAME
blood test --seeds 2000    # more cases of each property test, and only those
blood run -- <args>        # the CLI from the source, such as: blood run -- audit examples/docs
scripts/bench.sh --base-ref main   # compare full builds with another git ref
```

The checks that need a browser (most of `scripts/check-*.mjs`) and `scripts/lighthouse.sh` are not part of the gate; `docs/testing.md` says when to run which.

## Generated files

Never edit what is on the right. Edit the source, run the script, and commit both; each script has `--check`, and the gate runs them.

| Source | Script | Writes |
| --- | --- | --- |
| `theme/` | `scripts/sync-theme.sh` | `theme/templates/partials/styles.html`, `src/theme_embed.blood`, the theme copies in `examples/` |
| `editor/`, `client/` | `scripts/sync-editor.sh` | `src/editor_embed.blood`, `src/client_embed.blood` |
| `.agents/skills/redpen/` | `scripts/sync-skill.sh` | `src/skill_embed.blood` |
| `site/blood/` | `scripts/sync-blood.sh`, not in the gate: it needs Blood 0.0.30, `wasm-ld`, and the network | `site/static/islands/`, `site/static/blood-ui/`, and the components and the partial of the docs site that they belong to |
| `theme/`, `client/`, and the release tags | `scripts/sync-history.sh`, always last | `src/history_embed.blood` |

- `sync-history.sh` needs every release tag. Run `git fetch --tags origin` first: with only some of the tags, it drops old theme versions without a word. Describe the change for site owners in `src/theme_notes.blood`.
- release-please writes the entries of `site/content/docs/reference/changelog.md`, `.release-please-manifest.json`, and every version number. Any `public/` is build output.
- The dev shell owns the `blood` skill links in `.claude/skills/` and `.agents/skills/`.

## Rules

- **Tests are deterministic:** fixed dates, no network, no clock in the output, no writes into the repository (use `std.sys.MemFs` or `std.r#test.TempDir`). Tests of `redpen serve` may use localhost.
- **Dependencies** are Blood packages or Nix flake inputs. No git submodules, no vendored code.
- **Docs move with behavior.** A changed flag, setting, template value, or output updates its page in `site/content/docs/`, the `redpen` skill, and `docs/` in the same change. A new feature gets `*New in X.Y*` under its heading in `site/content/docs/`, and a new setting, field, template value, or option gets it in its table row; X.Y is the next minor release. `README.md` stays short and changes only when it is no longer true.
- **The `redpen` skill is for people who build sites.** Keep its `SKILL.md` short, with detail in a reference file that it links to. Write down only what an agent can't see in the site or would not think to look for. What concerns this repository goes in `redpen-dev`.
- **Search ranking lives twice**, in `client/search.js` and `src/search.blood`. Change both. The rules are described once, in `site/content/docs/guides/search.md`.
- **Looks** follow `docs/design.md`: values come from the tokens in `:root`.
- **JavaScript is opt-in.** Besides JSON-LD data, the only scripts are the inline one on `/search/` (`search_ui: true`), the page script (`page_script: true`), "Try it" on the pages of an API (`playground: true`), the one that remembers the language of their examples and copies the prompt for an agent (with either of the last two), and files that a site names in `allowed_scripts`. With them off, the output has no trace of them. No inline handlers, no `javascript:` addresses, no `innerHTML`.
- **Escaping holds.** Raw HTML in Markdown stays escaped unless the site opts in. JSON-LD values use `{{ value | json | replace("<", "\\u003c") | safe }}`. Every write route of the editor goes through its Host, Origin, and header check.
- **People's files are safe.** Builds prune only what the manifest says redpen wrote. Keep unknown frontmatter fields. Never delete posts, images, or originals to make a build pass, and ask before `redpen remove` or a `--force` cleanup.
- **Sites keep working until 1.0.** What works in one 0.x release works in every later one: settings, fields, template values, commands, and addresses. Renaming something means that the old name stays. Don't mark a commit as breaking. `docs/releasing.md` says more.
- **Problems are loud,** even if that is not convenient. What can't be done as asked stops the build and `check` with a message that says what to correct; it never leaves something out without a word. Where that would stop a site that builds today, the user decides.
- **Drafts** are in no output unless `--drafts` or `drafts: true` says so.
- **Git:** Conventional Commits. The title of a pull request is one too: with squash merging it becomes the commit on `main`, and decides the version and the release notes. Commit, force-push, rewrite history, or delete branches only when the user asks.
- `docs/roadmap.md` is the plan. `docs/roadmap-v2.md`, `docs/roadmap-v3.md`, and `research_notes/` are history: don't work from them.

## Review

Every change gets an independent review before it merges. Run the `redpen-reviewer` agent (`.claude/agents/redpen-reviewer.md`) on the branch, or have a fresh session without your context follow that file. Give it the diff, the goal, and the plan if there is one (`redpen-plan`), not your conclusions, and its own `git worktree`.

- Fix what it finds, run the checks again, and have the fixes looked at too. If you disagree with a finding, say why in the pull request.
- A finding that breaks sites, loses content, or weakens security, a failing check, or something important that the review could not verify means: do not merge.
- A clean review is not permission to merge. The user decides. For the release pull request (`chore(release): X.Y.Z`), which publishes, the owner has given that permission in advance: agents that work for them may merge it once they have tested it as `docs/releasing.md` describes, unless the owner says to wait.
