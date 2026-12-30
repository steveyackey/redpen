---
name: redpen-dev
description: Develop redpen itself, the static site generator in this repository. Use when a task changes its Blood source in src/, the default theme in theme/, the visual editor in editor/, the search and copy-button scripts in client/, the example sites, the scripts, the agent skills, tests, or releases. For writing or styling a site made with redpen, use the redpen skill instead.
---

# Working on redpen

`AGENTS.md` has the commands and the rules that always hold. This skill says how to go through a change. Read the `redpen` skill too when you change what a site can do: it is the promise to people who build sites, and it ships inside the program.

## Where things are

- **Generator:** `src/*.blood` (namespace `redpen`). `docs/architecture.md` maps the modules and the build.
- **Default theme:** `theme/templates/` and `theme/static/`. `style.css` is the readable stylesheet; `partials/styles.html` holds it minified, inline.
- **Example sites:** `examples/blog/` and `examples/docs/`, with copies of the theme. The docs example shows every shortcode, a hidden page, trusted raw HTML, and a page for agents; the blog shows topics and an archive with `list_posts: true`. Keep both working: fix a broken link instead of removing content.
- **Editor:** `src/editor*.blood` and `editor/`. **Page scripts:** `client/`.
- **Images:** `src/optimize.blood`, pure Blood with no external tools.
- **Docs for people:** `site/content/docs/`. **Docs about the program:** `docs/`, listed in `docs/README.md`.

## Go through a change

1. Read the `blood` skill or `blood guide` before you edit a `.blood` file. The dev shell provides the version that the repository uses.
2. Make the change, with a test in the sibling `*_tests.blood`. A bug fix gets a test in `src/regression_tests.blood` that failed before the fix.
3. Run `bloodtest` while you work: it runs only the tests that your change can reach.
4. Regenerate what your change feeds (next section).
5. Update the page in `site/content/docs/`, the `redpen` skill, and `docs/` in the same change when a command, setting, template value, or output changed.
6. Run `scripts/check.sh`, and the browser checks that `docs/testing.md` names for what you touched.
7. Have the change reviewed, as "Review" in `AGENTS.md` says.

A theme or content task does not edit `src/*.blood`, `flake.nix`, `package.blood`, `package.lock`, or `docs/*.md` unless it says so.

## Generated files

Edit the source, run the script, and commit both. Each script has `--check`, and `scripts/check.sh` runs them all.

| You changed | Run |
| --- | --- |
| `theme/` | `scripts/sync-theme.sh`: writes `partials/styles.html`, `src/theme_embed.blood`, and the copies in both examples |
| `editor/`, `client/` | `scripts/sync-editor.sh` |
| `.agents/skills/redpen/` | `scripts/sync-skill.sh`: every file of the skill goes into `src/skill_embed.blood`. This skill, `redpen-dev`, is not shipped |
| `theme/`, `client/` | then, last, `scripts/sync-history.sh` and a line in `src/theme_notes.blood`, so `redpen update-theme` knows the new version |

`scripts/sync-history.sh` needs every release tag. In a shallow clone, run `git fetch --tags origin` first: without the tags it leaves out old versions of the theme.

## Run it from the source

```sh
nix develop -c blood run -- build examples/blog
nix develop -c blood run -- audit examples/blog
nix develop -c blood run -- check examples/blog
nix develop -c blood run -- search "shortcodes" examples/docs --json
nix develop -c blood run -- serve examples/docs -p 8080
nix develop -c blood run -- list examples/docs
nix develop -c blood run -- inspect examples/docs --json
nix develop -c blood run -- bench 100 --json
```

`nix run . -- <args>` works too, and so does `./result/bin/redpen` after `nix build`. A command that the program does not have yet may exist as a library function, such as `build_site` in `src/build.blood`.

## Change the theme or the editor's look

- `docs/design.md` has the tokens, the checklist, and the patterns.
- `base.html` owns the document head, the skip link, the header and footer, and `<main id="main">`. Every page template has exactly one `<h1>`.
- A new template value or partial goes into `references/templates.md` of the `redpen` skill. The keys of the search page's catalog are in `src/build.blood`.
- A site must stay whole without JavaScript, with no requests to third parties.
- `redpen new` copies the theme into a new site. Never link a site to this repository's files.

## Check the result

`scripts/check.sh` builds and audits both examples and `site/`. Then look at the pages:

1. Start `blood run -- serve examples/docs -p 8080` in the background. Fetch clean addresses, a Markdown copy (`text/markdown; charset=utf-8`), `/search-index.json`, `/llms*.txt`, a missing page (404), and `/search/`.
2. In a browser, check the sidebar and `aria-current`, table of contents, previous/next links, breadcrumbs, pagination, shortcodes, search with and without JavaScript, light and dark, focus styles, and an empty console.
3. Stop the server.

Tests are deterministic: no network, no clock, fixed dates. The audit has failing fixtures as well as passing ones, so a gate that stops working is caught. `docs/testing.md` has every layer, and `blood test --release` and `nix flake check -L` are the slower runs.

## Releases

- A push to `main` with a `feat:`, `fix:`, or breaking commit publishes a release through `.github/workflows/release.yml`: version files, `CHANGELOG.md`, tag, GitHub Release, and programs for Linux x86_64 and arm64, macOS arm64, and Windows x86_64 with checksums and installers. So merging is releasing: merge only when the user says so.
- Do not edit `CHANGELOG.md` or a version by hand. `scripts/set-version.sh X.Y.Z` is for local tests; `scripts/check-versions.sh` compares the files.
- `docs/releasing.md` has the details, and what to do when a run stops halfway.

## Dependencies and links

- Dependencies are Blood packages (`package.blood`, `package.lock`) or Nix flake inputs, never git submodules.
- `.claude/skills/blood` and `.agents/skills/blood` belong to the dev shell. `.claude/skills/redpen` and `.claude/skills/redpen-dev` are links into `.agents/skills/`.
