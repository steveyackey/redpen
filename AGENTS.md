# AGENTS.md

Guidance for coding agents working in this repository.

## What this is

`ssg` is a fast, accessible, zero-JavaScript static site generator written in Blood 0.0.25 (`package.blood`, `src/*.blood`, namespace `ssg`). It builds Markdown + YAML frontmatter + HTML templates into static HTML plus RSS, sitemap, `robots.txt`, JSON-LD, `llms.txt`, `llms-full.txt`, `llms-small.txt`, per-section docs bundles, `search-index.json`, Markdown mirrors, `_headers`, and `_redirects`. v2 adds docs mode (sections/sidebar/TOC/breadcrumbs/prev-next pager), shortcodes, pagination, related/series, search (index + CLI + optional `/search/` UI), HTML-only `.md` link rewriting, `ssg serve`, and `ssg audit`.

Read first:

- `README.md` — user-facing overview, CLI, content/frontmatter, docs mode, shortcodes, templates/filters, theme, config, search, outputs, image pipeline.
- `docs/README.md` — docs index; `docs/authoring.md` (writing docs sites) and `docs/agent-guide.md` (machine-readable surface).
- `.agents/skills/ssg/SKILL.md` — step-by-step agent playbook for sites, docs, search, theme, SEO outputs, images, serve/audit, verification (also linked at `.claude/skills/ssg`).
- `docs/architecture.md`, `docs/optimization.md`, `docs/testing.md` — design/modules, performance targets, test and gate strategy.
- `docs/roadmap-v2.md` — v2 contract and acceptance gates (owned by the integration workstream; do not edit unless asked).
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
scripts/sync-theme.sh               # sync theme/ into examples/blog + examples/docs
scripts/sync-theme.sh --check       # fail on theme/example drift
blood run -- serve examples/docs -p 8080   # build + preview over HTTP
blood run -- search "query" examples/docs --json
blood run -- audit examples/docs    # audit existing built output
scripts/optimize-images.sh --dry-run static/images
```

Once the CLI is built, `ssg build examples/blog` and `ssg build examples/docs` (or `blood run -- build …`) render the example sites into their `public/` directories. `ssg serve [DIR] [-o OUT] [-p PORT] [--drafts] [--json]` builds and previews; `ssg audit [DIR] [-o OUT] [--json]` checks built HTML (links, fragments, h1/meta/canonical, JSON-LD, scripts, duplicate ids, mirror/llms/search-index sanity); `ssg bench [N] [--json]` measures synthetic builds.

## Ownership map

| Area | Files |
| --- | --- |
| Generator | `src/*.blood` (incl. v2 modules `toc.blood`, `shortcodes.blood`, `pagination.blood`, `related.blood`, `search.blood`, `links.blood`, `audit.blood`, `serve.blood`), `package.blood`, `package.lock`, `flake.nix`, `flake.lock`, `docs/roadmap-v2.md` |
| Docs | `README.md`, `AGENTS.md`, `CLAUDE.md`, `docs/architecture.md`, `docs/optimization.md`, `docs/testing.md`, `docs/authoring.md`, `docs/agent-guide.md`, `docs/README.md`, `.agents/skills/ssg/**`, `.claude/skills/ssg` |
| Theme, examples, scripts | `theme/**`, `examples/blog/**`, `examples/docs/**`, `scripts/optimize-images.sh`, `scripts/sync-theme.sh` |
| Reference notes | `research_notes/**` (read-only context) |
| Generated output (never hand-edit) | `public/`, `examples/blog/public/`, `examples/docs/public/` |

- `.claude/skills/blood` and `.agents/skills/blood` are dev-shell-managed symlinks; do not replace or edit them.
- `.claude/skills/ssg` is a relative symlink to `../../.agents/skills/ssg`; edit the skill in `.agents/skills/ssg/`.

## Blood rules

- **No `let mut`** (old syntax). Use the current idioms from `blood guide` / `blood guide style`.
- Every function declares `needs`/`fails` explicitly; helpers are `priv fn`; tests live in sibling `*_tests.blood` files.
- Tests must be deterministic: fixed dates, no network, no wall-clock timestamps in output. Use `std.sys.MemFs` or `std.r#test.TempDir`; never write into the repository from tests. Avoid assertless tests. Localhost tests for `ssg serve` are the exception and must bind loopback only.
- After edits run `blood check` and `blood test`; finish with `blood lint`. Use `bloodtest` for fast iteration.
- **No git submodules.** Dependencies are Blood packages via `package.blood` / `package.lock` (`blood pkg …`) or Nix flake inputs. Do not vendor packages or add submodules.

## Theme and content constraints

- **Zero executable JavaScript on content pages.** The only allowed `<script>` is `<script type="application/ld+json">` data; no inline event handlers, no `javascript:` URLs. Single exception: when `search_ui: true`, `/search/index.html` may include the small inline vanilla-JS search enhancement (it must render static server-side results too, read `/search-index.json`, and use `textContent` — no `innerHTML` injection). No other page gets executable script; `ssg audit` enforces exactly this.
- **JSON-LD values** must be JSON-escaped and protected against `</script>` breakout: `{{ value | json | replace("<", "\\u003c") | safe }}` (never raw `{{ value }}` or bare `| json` inside the script). Docs pages emit `TechArticle` + `BreadcrumbList`; posts `BlogPosting`; other pages `WebSite`.
- **Every page** has one `<h1>`, a meta description (site fallback), a canonical URL (except 404, which is `noindex`), skip link, landmarks, `:focus-visible` styles, and light/dark support.
- **Docs authoring rules:** docs live in `content/docs/**/*.md` → `/docs/...`; URLs/order derive from folders + frontmatter (`order`, `section_order`, `section_title`, `sidebar_label`, `hidden`/`sidebar: false`); `content/docs/index.md` → `/docs/` (`docs.html` if present); section `index.md` is a landing page and appears first; `doc.html` is the default template; headings start at `##`; write real descriptions; use relative `.md` links (rewritten in HTML only); keep hidden pages out of sidebar/llms/search/sitemap.
- **Theme sync:** `theme/` is canonical. `theme/templates/partials/styles.html` is the generated minified form of `theme/static/style.css` (do not hand-edit it). Run `scripts/sync-theme.sh` after edits: it regenerates `partials/styles.html` and copies `theme/templates` + `theme/static` into `examples/blog` and `examples/docs`; `scripts/sync-theme.sh --check` must pass.
- **Content conventions:** posts in `content/posts/*.md` → `/blog/<slug>/`; pages in `content/pages/*.md` → `/<path>/`; `content/pages/index.md` → `/`; docs in `content/docs/**/*.md` → `/docs/...`. Quote dates, write real descriptions, start body headings at `##`, keep frontmatter extras intact, and don't leave draft-only content in the examples.
- **Shortcodes** (`callout`, `figure`, `details`, `kbd`) expand in rendered HTML only; Markdown mirrors, llms bundles, and search `text` keep raw Markdown. `figure` `src` allows relative/http/https only; attributes are escaped; unknown shortcodes stay literal.
- **Determinism:** never embed build timestamps, random orderings, or environment-dependent paths in output. Sort explicitly. Search index order is posts newest first, pages, docs nav order.
- **Template expressions** support arithmetic (`+ - * / %`), `~` concatenation, `in`, indexing `expr[index]`, map loops (`for key, value in map`), include-with-args (`with k=expr`, optional `only`), and v2 filters (`date`, `slugify`, `sort`/`sort_by`, `limit`, `slice`, `where`, `unique`, `items`). Missing variables render empty (no strict mode); unknown filters are errors.

## Safety

- Do not run `git commit` unless the user asks. Do not force-push, rewrite history, or delete branches.
- Confirm before destructive actions (`ssg remove`, deleting content or `static/` originals, `--force` cleanups). Never delete user posts or images to make a build pass.
- Preserve unknown frontmatter fields and user edits; make targeted changes instead of rewriting unrelated content.
- Keep `examples/blog` and `examples/docs` working showcases: after theme or content changes, build both, run `ssg audit` on each, and check for broken local links, valid JSON-LD, exactly one `<h1>` per page, no stray executable scripts, TOC anchors resolving, pagination/sidebar/pager links working, and the expected generated files.
- When unsure about a CLI flag or generated output, read `src/*.blood` or run the command rather than guessing; keep README/skill/docs aligned with actual behavior.
