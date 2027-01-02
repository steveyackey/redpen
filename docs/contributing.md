# Contributing to redpen

You need Nix with flakes enabled. The dev shell has Blood, bloodtest, and the other tools.

## Start

```sh
nix develop                          # enter the dev shell
blood run -- new /tmp/my-site        # run redpen from the source
blood run -- edit /tmp/my-site
scripts/check.sh                     # run every check; do this before you push
```

`scripts/check.sh` runs the sync checks, `blood check`, `blood lint`, and `blood test` with 200 cases of each property test. Then, it builds and audits both example sites and the docs site in temporary directories. `--quick` skips the sites. For the layers of tests, see [`testing.md`](testing.md).

While you work, these are faster:

```sh
bloodtest                            # only the tests that your change can reach
blood test                           # all tests
blood test --seeds 5000 -k "same as" # more cases of the property tests with these words in their name
blood bench                          # micro-benchmarks of the hot paths
scripts/bench.sh --base-ref main     # compare full builds with another git ref
nix flake check -L                   # build, tests, and sync checks in the Nix sandbox
```

## Ways to run redpen

The docs write commands as `redpen …`. In this repository, use any of these:

```sh
blood run -- build examples/blog                       # from the source, without a build step
nix run . -- build examples/blog                       # through the flake
nix build && ./result/bin/redpen build examples/blog   # the release binary
```

## Project layout

| Path | What it holds |
| --- | --- |
| `src/` | The program. `main.blood` starts it, and `cli*.blood` hold the commands. Tests are in `*_tests.blood` next to each file |
| `editor/` | The browser side of `redpen edit` |
| `client/` | The search and copy-button scripts that built sites can use |
| `theme/` | The default theme. The examples hold copies of it |
| `examples/blog/`, `examples/docs/` | Two complete sites, see below |
| `site/` | The site at use-redpen.dev |
| `docs/` | Docs about the program itself, and guides for agents |
| `scripts/` | Checks, benchmarks, installers, and release helpers |
| `docker/` | The Docker image |
| `.agents/skills/redpen/` | The agent skill for building sites, which ships with redpen. `.claude/skills/redpen` links to it |
| `.agents/skills/redpen-dev/` | The agent skill for working on redpen. `.claude/skills/redpen-dev` links to it |
| `.agents/skills/redpen-plan/` | The agent skill for planning a feature: its invariants and its tests. `.claude/skills/redpen-plan` links to it |
| `.claude/agents/redpen-reviewer.md` | The agent that reviews changes before they merge |
| `research_notes/`, `reports/` | Background reading; not kept up to date |
| `release-please-config.json`, `.release-please-manifest.json` | Settings of the release pull request, and the last released version |

[`architecture.md`](architecture.md) describes the files in `src/` and how a build works.

## Generated files

Some files are made from others. Edit the source, then run its script. `scripts/check.sh` fails when they differ.

| You edit | Run | It writes |
| --- | --- | --- |
| `theme/` | `scripts/sync-theme.sh` | `theme/templates/partials/styles.html`, `src/theme_embed.blood` for `redpen new`, and the copies in `examples/` |
| `editor/`, `client/` | `scripts/sync-editor.sh` | `src/editor_embed.blood`, `src/client_embed.blood` |
| `.agents/skills/redpen/` | `scripts/sync-skill.sh` | `src/skill_embed.blood` |
| `theme/`, `client/` | `scripts/sync-history.sh` | `src/history_embed.blood` |

Run `scripts/sync-history.sh` last. It needs the release tags (`git fetch --tags`). It gives a changed file a new version, which has `-` for its release until the next run after a release. Then, add a line to `src/theme_notes.blood` that says what is new for the reader of a site; a test asks for it. The release job stops when the history lacks a file of the working tree or of a release; its message says what to run.

`scripts/hero/shoot.sh` remakes the pictures of the editor in the README, on the home page, and in the share image. `scripts/hero/clip.sh` records the clip of the editor on the home page. `scripts/hero/looks.sh` remakes the pictures of the four looks, from the settings that the home page shows beside them.

## Example sites

- [`examples/blog/`](../examples/blog/) is a blog named Field Notes, with four posts, a home page, an about page, an archive, topics, and a search page.
- [`examples/docs/`](../examples/docs/) is a docs site with several sections, a hidden page, every shortcode, a page with trusted raw HTML, and a page for agents.

```sh
blood run -- serve examples/docs -p 8080
blood run -- build examples/docs
blood run -- audit examples/docs
```

## The docs site

redpen builds its own site from [`site/`](../site/):

```sh
blood run -- serve site
blood run -- build site
blood run -- audit site
```

A push to `main` that changes `site/`, and every release, start [`pages.yml`](../.github/workflows/pages.yml). While features or fixes on `main` wait for a release, the site waits with them ([`releasing.md`](releasing.md)). The workflow builds and audits the site, and then deploys it to the Cloudflare Pages project `redpen-docs`. It needs the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Without them, it skips the deploy and says so.

## Dependencies

redpen uses the Blood packages in `package.blood` (`md`, `html`, `yaml`, `syntax`, and `image`), pinned in `package.lock`. The Nix inputs are pinned in `flake.lock`. The repository has no git submodules.

```sh
blood pkg update      # Blood packages
nix flake update      # Nix inputs
```

The dev shell links the agent skill of its Blood version into `.claude/skills/blood` and `.agents/skills/blood`. Set `BLOOD_SKILL_INSTALL=0` to skip that.

## Move to a new Blood release

Blood is pinned by the `blood-nix` flake, which follows new releases by itself.

1. Run `nix flake update blood-nix`, then `blood-upgrade` in the dev shell. It updates `package.lock`, runs Blood's rewrites and `blood lint --fix`, which can edit the source, and lists what to look at by hand. Read the diff and Blood's release notes too, above all the silent changes.
2. Set `pkgCacheHash` in `flake.nix` (twice) to `nixpkgs.lib.fakeHash`, run `nix build`, and copy the hash that it reports.
3. Set `toolchain` in `package.blood` if `blood-upgrade` has not, the version and the checksum of the Windows file in `.github/actions/blood-windows/action.yml`, and the version in the install pages of `site/` and `examples/docs`.
4. Build the sites and a page with unusual Markdown, frontmatter, and code with the old and the new program, and compare the output. `blood check` does not find everything: run `blood test` as well.
5. Build the program for macOS with `nix develop .#mac -c scripts/build-mac.sh`. It links with zig, which can refuse what a new Blood asks of a linker, and no check of a pull request builds it.

## Actions of others in the workflows

The workflows name the actions of others by the full SHA of a commit, with its version in a comment: `uses: actions/checkout@<SHA> # v7`. A tag can be moved to other code, a SHA can't. To move to a newer version, look up the commit of its tag with `git ls-remote https://github.com/OWNER/NAME 'refs/tags/vN*'` (the line that ends in `^{}`, if there is one), and change the SHA and the comment everywhere.

## Commits and releases

Commits follow [Conventional Commits](https://www.conventionalcommits.org/). Pull requests are squashed, so the title is what counts: `fix:` and `feat:` go into the next release and its notes; `docs:`, `test:`, and `chore:` do not. See [`releasing.md`](releasing.md).

When you change a command, a setting, a template value, or an output file, update its page in `site/content/docs/` in the same commit. The README only needs a change when its short summary is no longer true.
