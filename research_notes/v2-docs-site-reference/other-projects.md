# Sibling-project survey: docs sites, blogs, and agent-friendly patterns for ssg v2

Surveyed 2026-12-27 under `/Users/steveyackey/code` (excluding `ssg` itself), read-only.
Goal: extract concrete patterns from sibling static/docs/blog sites and repo-agent tooling that should shape `ssg` v2 (`docs/roadmap-v2.md`), especially search, preview/dev server, content CLI, docs theme/example, gates, and agent instructions.

**How to read this note:** Section 1 is the ranked recommendation list (what to do). Section 2 is per-project evidence with the survey fields (generator, structure, content, nav, search, SEO/llms, dark mode, images, Nix, CLI/scripts, agents, tests/CI, ease-of-use). Section 3 is cross-cutting patterns. Section 4 compares roadmap v2 against the evidence. Section 5 lists exact file paths worth opening.

---

## 1. Top actionable recommendations (ranked)

1. **Build search as three layers, keeping zero-JS as the default output.**
   - **Index (roadmap v2 §5 already contracts this):** `search-index.json` plus the frontmatter fields the sibling sites actually rely on for ranking (`title`, `url`, `permalink`, `kind`, `description`, `excerpt`, `tags`, `date`, `reading_time`, `text`) and add `headings: [{level, id, title}]` (from `toc`, roadmap §2) so search results and agents can deep-link to sections. Add `section` (doc section slug) and `lang`.
   - **CLI/agent query:** `ssg search <query> [DIR] [--json] [--kind post|page|doc] [--tag X] [--section Y] [--limit N]`. Read sources (or `public/search-index.json`) and rank deterministically: title match > tag match > heading match > body term frequency, with `--json` returning `{query, count, results:[{title, url, kind, score, snippet, headings?}]}`. This is the "agent query endpoint" that needs no server and no JS.
   - **Optional UI, off by default:** a `search.html` page is only useful with client JS. Do **not** make JS part of the default theme (violates the zero-executable-JS contract in `AGENTS.md`). Offer `search_ui: false` default; when enabled, emit a single `search/index.html` + a small inline script that fetches `search-index.json` (or vendor Pagefind as an opt-in integration). Document clearly that enabling it drops the zero-JS guarantee. Meanwhile the default theme can keep zero-JS navigation aids: tag cloud, TOC, docs sidebar, prev/next.
   - **Agent-facing static endpoints:** `llms.txt` (index) should link `search-index.json`, `site.json`/`routes.json` (optional, from the route plan), and the existing mirrors. Add `llms-small.txt` and per-section `llms` bundles (see #4).
   - Reference: scoot/site ships Pagefind (Starlight default) and `dist/pagefind/`; blog ships a client-side `CommandPalette.vue` built from posts at build time (no index file); steveyackey.com Hugo PaperMod uses Fuse.js; wt-lvf's `site-search-alts-pass.md` explicitly records "Pagefind ships with Starlight; lightweight is a product value" and that search ranking still needs browser verification.

2. **Add `ssg serve` / `ssg dev` preview server in the library-first design.**
   - `ssg serve [DIR] [-p PORT] [--drafts] [--open] [--watch] [--out DIR]`: build to a temp dir (or reuse `public/`), serve with correct `Content-Type` for `.html`, `.md` (`text/markdown; charset=utf-8`), `.txt`, `.xml` (`application/rss+xml`/`application/xml`), `.json`, `.css`, `.svg`, images; clean URLs (`/blog/x/` → `index.html`); `404.html`; no-store cache headers; `--watch` rebuild on content/template/static change. Keep live-reload JS strictly dev-only (injected into the served response, never into `public/`), or use meta refresh as a zero-JS fallback.
   - Reference: every sibling fetches this free from its framework (`astro dev`/`preview`, `hugo server`, `next dev`, `vp dev`); ssg's README already lists it as the top roadmap item, and `docs/roadmap-v2.md` does not include it. `nix flake check` should cover it with a curl smoke test (mirrors scoot's `test-install.sh` pattern).

3. **Make internal Markdown links first-class and gate them.**
   - Let authors write relative `.md` links (`./install.md#section`) in Markdown — the natural form for editors, GitHub, and raw mirrors. In HTML output only, rewrite them to page URLs (`./install/`, keep `#anchor`); keep `.md` links untouched in Markdown mirrors and `llms*.txt` so agents keep following Markdown.
   - Reference: scoot/site built exactly this (`src/pages/[...page].md.ts` twins + `scripts/md-links.mjs` post-build HTML-only rewrite; `scripts/check-md-links.mjs` fails if HTML links a raw `.md`, if a page link resolves nowhere, or if a `#fragment` names no `id` on the target). Why post-build and not a Markdown plugin: the llms bundles render through the same pipeline, and a plugin rewrite leaks into them (documented at length in `md-links.mjs`/`site/README.md`). ssg renders Markdown once, so it can do the rewrite in its HTML render pass while leaving mirror/llms text from the source.

4. **Extend the llms surface beyond `llms.txt` + `llms-full.txt`.**
   - Add **`llms-small.txt`** (condensed variant) and **per-section bundles** (`_llms-txt/<section>.txt` for each docs section, linked under `## Documentation Sets` in `llms.txt`). Roadmap v2 only contracts `llms.txt` (with a `## Docs` section) and `llms-full.txt`.
   - Make bundle links **absolute** (`https://site/...`) so an agent handed the file as a blob can resolve them (Starlight plugin requires absolute `site` for exactly this reason; note `site`/`base` mismatch pitfall in `scoot/site/astro.config.mjs`).
   - Gate coverage: every non-draft page appears in `llms-full.txt`/`llms-small.txt`, every `.md` mirror exists and is non-empty, every `.md`/`.txt` link in sources and in built bundles resolves. Reference gate: `scoot/site/scripts/check-llms.mjs`.
   - Keep `llms.txt` title/description/details style: H1 project name, blockquote summary, short "details" paragraph, `## Documentation Sets`, `## Notes` (see `scoot/site/dist/llms.txt`).

5. **Add build-integrity gates to `ssg check` (default or `--strict`), implemented in Blood so `nix flake check` runs them offline.**
   - Mirrors/llms coverage (above); internal link + fragment resolution; asset existence for HTML `src`/`href`/`srcset` and CSS `url()` (base-path aware); zero-executable-script audit (every `<script>` must be `type="application/ld+json"` unless `search_ui`/opt-in); JSON-LD parses; exactly one `<h1>`, meta description, canonical (except 404 `noindex`); duplicate heading-id check; determinism check (build twice, byte-compare).
   - Reference: scoot/site runs `check-llms`, `check-lockfile`, `check-md-links`, `check-assets`, `test-snippets`, `test-snippet-names`, `test-mdx-twin`, `test-nix`, `test-tour-hero`, `test-install` inside `nix/docs-site.nix` before install; each has a failing and passing fixture (`scripts/fixtures/`). ssg's Blood tests can express these as plain tests instead of Node scripts, but the *gate list* is the transferable asset.

6. **Make content/agent tooling discoverable from the binary, version-exact.**
   - `ssg context [--json]` — llms.txt-style index of commands, doc topics, config keys, content conventions, and the output contract for the installed version; `ssg docs [topic]` (e.g. `frontmatter`, `templates`, `docs`, `search`, `deploy`); `ssg schema [site|frontmatter]` (JSON Schema for `site.yaml` / frontmatter keys reflected from the parser); `ssg --help --json` / `ssg <cmd> --help --json` with `schema_version`.
   - Reference: yauth embeds its docs (`yauth context`, `yauth docs <topic>`, `yauth schema config`) and tells users to put one line in `AGENTS.md`; scoot made all `--help` output complete, example-led, stable, and machine-readable (`--help --json`, `schema_version: 1`, exit 2 usage errors that name the nearest valid choice, docs-site URL in "see also"); sleuth documents `--json` `schema_version`, NDJSON `--actions`, and JSON errors on stderr. ssg already prints `--json` errors; extend the contract.
   - This complements (does not replace) `AGENTS.md` and `.agents/skills/ssg/SKILL.md`.

7. **Scaffold and document the *authoring* side, not just the generator.**
   - `ssg new DIR` should also emit a small `AGENTS.md` (site conventions: where content goes, frontmatter fields, how to add a post/page/doc, run `ssg check`, never hand-edit `public/`) and `CLAUDE.md` importing it (`@AGENTS.md`, same as `blood-nix/templates/default`). When the site has docs, point agents at `llms.txt`/`search-index.json`/`ssg context`.
   - Ship an `ssg-author`/`ssg-content` skill (or extend `.agents/skills/ssg/SKILL.md` with a "site author" section) that encodes: frontmatter contract, docs section/order, shortcodes, link style (`.md` links), image rules, and verification commands. Reference: blood-nix's `blood-scaffold` skill + template `AGENTS.md`; scoot's `update-docs` skill (writing rules: one audience per file, tables over enumerating prose, real screenshots, check claims against HEAD, relocate don't drop); blog's `CLAUDE.md` (image weight rules + content schema); `claude-agents/skel/agent-browser/SKILL.md` (a discovery stub that tells the agent to load version-matched content from the CLI — the CLI can serve skills, not just docs).

8. **Docs theme/example should mirror Starlight's information architecture, minus JS.**
   - Roadmap v2 §8 already adds sidebar, breadcrumbs, prev/next, TOC, callouts, figure, details, kbd, related/series, pagination. Add from the references: section landing pages (`/docs/guides/` generated list of its pages), docs index cards, `Read as Markdown` + `Edit this page` links (source path in frontmatter/context), "Print/agents" footer pointing at `llms.txt` / `index.md`, mobile sidebar as `<details>` (zero JS), current-page `aria-current="page"`, optional `pagefind: false`-style per-page opt-out for search, and an **Agents page** (`docs/agents/` like scoot's) that lists the llms files, per-section bundles, search index, mirrors, and CLI commands. Also generate `sitemap` entries and `.md` mirrors for section landing pages.
   - Content conventions from scoot/site: task-first lead, option tables with type/default/reload/example, `> **Symptom:** …` troubleshooting boxes, code fences with file title (` ```toml title="config.toml"`), explicit `kbd`, no meaning carried only by images or tabs, frontmatter `title` + `description` required.
   - Examples/docs should include at least two sections with nested pages, a splash-style home, callouts/figure/details/kbd, and an "Agents" page; verify all gates and a screenshot refresh.

9. **Content CLI completeness + UX.**
   - Roadmap v2 adds `ssg new doc`, `ssg list` docs, `ssg inspect` docs, `ssg check` docs. Add: `ssg new post|page|doc "Title" [--draft] [--tags a,b] [--description "…"] [--section guides] [--order N] [DIR] [--json]` (one-shot non-interactive; output includes created path + URL; `--json` includes `{ok, path, url, kind, template}`); `ssg new section "Title"` (docs dir + optional `index.md`); `ssg rename`/`slug` is optional; `ssg search`; `ssg context`/`docs`; `ssg serve`; `ssg check-links` folded into `ssg check`. Keep `ssg remove` guarded (confirm, `--json`).
   - Reference: blog's README "Adding New Posts" frontmatter block; scoot's `README.md` "Add a page" numbered checklist (write in plain Markdown → add to sidebar → add to promote/customSets → run `pnpm verify`); yauth's `yauth init`/`check`/`schema`/`status`/`version` CLI; ssg's existing library-first `cli.blood`.

10. **Reproducibility / Nix parity with the strongest sibling.**
    - Keep ssg's flake-first story; add the example/docs builds and the new audit gates to `nix build` / `nix flake check -L` so a sandboxed build fails on the same things local tests fail on. Reference: `scoot/nix/docs-site.nix` runs `astro build` then every gate inside the derivation with hash-pinned `fetchPnpmDeps`; ssg has the advantage of no Node at all.
    - Add a single `scripts/sync-theme.sh` (or `ssg theme sync`) and a test asserting `theme/` and `examples/blog/templates/` + `partials/styles.html` are byte-synced; today the sync is manual prose in `AGENTS.md`/`README.md`/skill (three copies of the minify command). Also consider generating the example from the theme instead of copying.

11. **Theme/site details worth adopting (small but high polish).**
    - `DEPLOY_TARGET`-style single source for `base_url` + `base_path` (project-pages subpath) so absolute URLs in `llms.txt`/feeds/sitemap never mismatch; `base_path` is not currently in `site.yaml`.
    - `theme-color` meta with `media="(prefers-color-scheme: dark|light)"` (like scoot/site), `og:image:alt`, `twitter:card`, `apple-touch-icon`; canonical/JSON-LD already present in ssg.
    - Dark mode: keep CSS-only `prefers-color-scheme` default; document that a Starlight-style Auto/Light/Dark toggle needs a tiny opt-in script (or use CSS `light-dark()`/`color-scheme` and stick to OS preference). Don't break the zero-JS claim for a toggle.
    - Image handling: adopt blog's per-post image folder rule (`static/images/<post-slug>/` or page bundles) and size budget guidance (<200 KB, max 1400–1600 px, JPEG q80 for photos, SVG for diagrams, explicit `width`/`height`, `<picture>` AVIF/WebP/JPEG, `fetchpriority="high"` only for the hero); ssg's `scripts/optimize-images.sh` + `figure` shortcode cover the mechanics. Consider page bundles (`content/posts/<slug>/index.md` with sibling images copied to `/blog/<slug>/`) and auto-derived dimensions.
    - Add `feed.json` (JSON Feed) and/or `search-index` to `llms.txt`'s Feeds/Search section for agents that prefer JSON (cheap addition; not present in siblings, but consistent with ssg's agent-first stance).

---

## 2. Per-project findings

### 2.1 `scoot/site` — Astro Starlight docs site (most relevant reference)

- **Path:** `/Users/steveyackey/code/scoot/site` (78–79 docs pages; also copied at `scoot-portal/site`, `scoot-wt-*/site`, `wt-lvf/site`, `scoot-wt-YAC-520/site`, etc.).
- **Generator/framework:** Astro `7.4.14` + `@astrojs/starlight` `0.43.3` + `starlight-llms-txt` `0.12.0`, `sharp`, pnpm `11.25.0` pinned; Node/pnpm only through Nix.
- **Site structure/config:** `astro.config.mjs` is the single source of truth: `site`+`base` derived from one `DEPLOY_TARGET` (`www` → `https://www.scoot.sh/`, `apex`, else project pages `/scoot/`); explicit `sidebar` array of groups with nested `slug`s (`start/install`, `desktop/*`, `scoot/keybindings`, `msg/*`, `scootbar/*`, `scootbg/*`, `scootlaunch/*`, `scootnotify/*`, `agents/*`, `reference/*`); `customCss` (look tokens + custom); `expressiveCode` pair; component overrides `ThemeSelect`/`ThemeProvider`; `plugins: [starlightLlmsTxt({projectName, description, details, promote, customSets})]`; integrations `mdLinksToPages()`, `wbrDottedCode()`, `tableCardLabels()` (HTML-only post-build transforms). `README.md` + `OUTLINE.md` map the page tree, audiences, and content contract.
- **Content conventions/frontmatter:** `src/content/docs/**/*.md` (plain Markdown only — the `.md` twin serves raw body); only `start/install.mdx` and `start/compose.mdx` are MDX and may use only `@astrojs/starlight/components` (`Tabs`/`TabItem`, `Steps`, `Aside`, `LinkCard`/`CardGrid`). Frontmatter: `title`, `description`, optional `template: splash` + `hero.{title,tagline,image.html,actions[]}` (home), `pagefind: false` (home opt-out). Underscore-prefixed files are treated as drafts and excluded (mirrors Starlight loader). Inline `<kbd>` allowed in source; twins convert it to backticks. Raw HTML accents limited to hero art, looks grid, 404 chrome, with real links/alt text.
- **Navigation/sidebar/TOC:** Starlight built-in sidebar groups, TOC, breadcrumbs, prev/next, mobile menu; sidebar links are root-absolute from slugs (never `.md`). `sidebar` + `promote` + `customSets` must all list a page when adding one (`README.md` "Add a page").
- **Search:** Starlight's built-in Pagefind (present in `dist/pagefind/` with `pagefind-ui.js`, `pagefind-modular-ui.js`, fragment index); home opts out via `pagefind: false`. `wt-lvf/docs/backlog/core/site-search-alts-pass.md` records the decision to keep Pagefind (ships with Starlight, no new JS dependency) and that ranking for 10 top queries still needs a real-browser check; fixes should use Pagefind synonyms/keywords, not prose.
- **SEO/RSS/sitemap/llms/md endpoints:** no RSS (docs site). `sitemap-index.xml` + `sitemap-0.xml`; `llms.txt`, `llms-full.txt`, `llms-small.txt`, and per-app `_llms-txt/<set>.txt` (one custom set per sidebar group, e.g. `start.txt`, `the-scoot-desktop.txt`, `scoot.txt`, `agents--webtop.txt`); `llms.txt` has `## Documentation Sets` with full URLs and `## Notes`. Per-page Markdown twins at `/<slug>.md` (home `/index.md`) via first-party route `src/pages/[...page].md.ts`: title as `#`, description as blockquote, body without frontmatter, `Content-Type: text/markdown; charset=utf-8`; MDX twins converted by `scripts/mdx-twin.mjs` (imports stripped; `Tabs`/`TabItem`/`Steps`/`Aside`/`LinkCard` flattened; fenced code untouched; CRLF normalized; JSX-leak gate). `index.md`/`.md` twins keep Markdown links for agents. Theme-color meta pair, `og:image`/`og:image:alt`, `twitter:card`, `apple-touch-icon`, favicon.
- **Dark mode:** two themes — dark "afterglow", light "linen" — from generated `src/styles/look-tokens.css` (from `looks/<name>/look.toml`) + `src/styles/custom.css`; Starlight Auto/Light/Dark selector follows OS until chosen; Expressive Code uses `starlight-dark`/`starlight-light` pair with UI theme colors; browser chrome `theme-color` media pair. (The older `scoot-portal/site` forced dark-only: `ThemeSelect` renders nothing, `ThemeProvider` forces `data-theme="dark"` and drops stored preference.)
- **Image handling:** page screenshots in `src/assets/` processed by Astro `sharp` (hashed `_astro/*.webp` in output); static thumbnails in `public/looks/*-480.webp`; hero `<picture>` AVIF/WebP/JPG with `srcset`/`sizes`, explicit width/height, `fetchpriority="high"`, `decoding="async"`; home "Looks" strip images with descriptive alt + `loading="lazy"`; tour video `<video controls muted loop playsinline preload="none" poster>` with WebM+MP4 sources, no `autoplay`; size budgets enforced (`test-tour-hero`: 3 MB/video, 250 KB poster). `README.md` documents re-shooting look previews with `scripts/look-preview-shot.sh`, WebP q82 previews / q80 thumbnails. `src/assets/fonts/README.md` + woff2.
- **Nix/flake/dev shell:** `nix/docs-site.nix` — `fetchPnpmDeps` (hash-pinned `pnpm-lock.yaml`) + `pnpmConfigHook` + `pnpm build` + every gate + copy `dist/` to `$out`; flake output `.#docs-site`; `x86_64-linux` only; CI path-filtered `docs-site` job; GitHub Pages deploy (`deploy` workflow); `DEPLOY_TARGET` documented in `site/README.md`.
- **CLI/scripts:** `package.json` scripts: `dev`, `build`, `preview`, `check` (`check-llms.mjs`), `check-lockfile`, `check-md-links` (+ test), `check-assets` (+ test), `test-snippets`, `test-snippet-names`, `test-mdx-twin`, `test-nix`, `test-tour-hero`, `test-install`, `verify` (build + all). `cli-help/*.txt` (each binary's command words/help pages) and `config-keys/*.txt` (config keys) are snapshots pinned by Rust tests (`SCOOT_UPDATE_SITE=1 cargo nextest run --workspace site_copy` refreshes them); snippet gates verify documented commands/flags/keys against those snapshots, `toml`/`sh` parse, every `nix` block parses and is titled with its file. `scripts/look-tokens.py` generates CSS tokens from look TOML.
- **Agent instructions:** `CLAUDE.md` rule: "Docs land in the same PR as the feature: every new or changed config option, keybinding, CLI flag or IPC request goes on the site (`site/OUTLINE.md` maps the sections). Writing rules, `README.md`'s included: the `update-docs` skill." `.claude/skills/update-docs/SKILL.md` is a reusable docs-writing rubric (one audience per file, cut defensive constructions, evidence stays in PR, enumerating prose → tables, relocate never drop, real screenshots, check claims against HEAD, link checklist). `site/README.md` is an explicit agent/human playbook for adding pages.
- **Tests/CI:** gates above run in `nix build .#docs-site` and CI; fixture-based tests pin each gate (e.g. `test-check-md-links.mjs`, `test-check-assets.mjs`, `test-mdx-twin.mjs`, `test-snippets` fixtures); `nix/tests.nix` evaluates documented NixOS/HM configs. CI `classify` job path-filters the docs-site job (`site/*` etc.) so docs-only changes don't run Rust jobs.
- **What makes it easy for agents/humans:** one checklist to add a page; a single page map (`OUTLINE.md` + sidebar); build-time gates that name the file/line; raw `.md` twins + per-section llms bundles; Markdown-first sources; generated snapshots so documented flags/keys can't drift; explicit writing skill.

### 2.2 `scoot-portal/site` — earlier Starlight snapshot

- **Path:** `/Users/steveyackey/code/scoot-portal/site` (same layout; `@astrojs/starlight` `0.42.5`, Astro `7.3.5`, `starlight-llms-txt` `0.12.0`). No `package-lock`/no `verify` lockfile/snippet-names/tour-hero scripts yet; same `check-llms`, `check-md-links`, `check-assets`, `test-snippets`, `test-nix`, `test-mdx-twin`, `test-install`.
- **Differences:** dark-only theme (`ThemeSelect` no-op, `ThemeProvider` forces `data-theme="dark"`), `looks` section is one page, no `tour-hero`; same llms + twins + `md-links.mjs` post-build rewrite and same `README.md` rationale ("Why Starlight, why this plugin" table evaluating `starlight-llms-txt` vs `@wave-rf/starlight-llm-tools`, `starlight-llm-actions`, `astro-slop`, `astro-markdown-for-agents`).
- **Use:** read `scoot-portal/site/README.md` for the plugin evaluation and gate descriptions; read `scoot/site/README.md` for the current state.

### 2.3 `wt-lvf` (and `scoot-wt-*`) — worktrees carrying the docs-site design rationale

- **Path:** `/Users/steveyackey/code/wt-lvf` (older `scoot` worktree with `docs/backlog/`). The site copy is `wt-lvf/site` (same Starlight setup).
- **Relevant backlog docs:**
  - `docs/backlog/resolved/docs-site-done.md` — why Starlight was chosen, the "LLM support from the first page" requirement (llms.txt index, llms-full, small variant, per-page Markdown at stable URL, generated by build, CI checks files exist/list every page), audience split (user docs vs contributor `dev/`), task-first pages, CI path filters, Nix reproducibility.
  - `docs/backlog/resolved/agent-friendly-help-done.md` — the `--help` contract (complete/discoverable, example-led, stable/plain, machine-readable `--help --json` with `schema_version`, errors that teach with exit 2, single source, measured by an agent task list).
  - `docs/backlog/resolved/site-md-links-done.md` — why `.md` links stay in sources/twins/llms and are rewritten post-build only in HTML.
  - `docs/backlog/resolved/docs-contributor-tree-done.md` — user docs vs contributor docs separation.
  - `docs/backlog/core/site-search-alts-pass.md` — Pagefind stays ("lightweight is a product value"); ranking still unverified; synonyms/keywords are the lever.
  - Also `docs/backlog/resolved/help-followups-done.md`, `agent-friendly-help-done.md`.
- **Takeaway:** the gate and contract ideas are already written down as rationale by the maintainer; ssg can lift them almost verbatim.

### 2.4 `blog` — Astro 5 personal blog (Vue islands, content collections)

- **Path:** `/Users/steveyackey/code/blog`.
- **Generator/framework:** Astro `5.16.15`, `@astrojs/rss`, `@astrojs/vue`, Vue islands, `@ui-sdk/core` + `@ui-sdk/vue`, Fontsource variable fonts; npm (`package-lock.json`), no Nix flake in repo.
- **Structure/config:** `astro.config.mjs` only sets `site: 'https://steveyackey.com'` + `vue()`; `src/content.config.ts` defines `blog` collection with `glob({pattern:'**/*.md', base:'./src/content/blog'})` and a Zod schema. Pages: `index.astro`, `blog/[...slug].astro`, `archive.astro`, `topics/[slug].astro`, `rss.xml.ts`. Libs: `src/lib/posts.ts` (`getPosts`, `toListItem`, `formatDate`), `src/lib/trace.ts` (derive per-section reading "trace" spans from headings + word counts), `src/topics.ts` (`topicDefinitions` mapping slug → display name → tags).
- **Content conventions/frontmatter:** `title`, `description`, `date` (coerced Date), `readTime` (string like "5 min read"), `tag` (single string), `tagColor` enum `mint|blue|indigo|amber|sky` default indigo, `draft` bool default false. Home features the latest published post automatically (no `featured` flag). Drafts visible in `astro dev`, excluded from production build and RSS (`src/lib/posts.ts` checks `import.meta.env.PROD`; RSS filters `!data.draft`). Topics hidden until 5+ posts and 2+ unique topics (README).
- **Navigation/TOC:** Header nav (Writing/Topics/About/Archive) + `CommandPalette`; `BlogPost.astro` layout with ReadingProgress/CopyLink/PostTrace Vue islands; archive by year with `ArchiveTimeline`. No generated TOC component observed.
- **Search:** `src/components/vue/CommandPalette.vue` — `mod+k` dialog with groups Writing / Pages / Elsewhere; post entries computed at build time in `Header.astro` (`label` title, `href` `/blog/<id>`, `hint` date, `keywords` = tag + first ~24 words of description); client-side substring/fuzzy matching via `@ui-sdk/vue/command`; `PostIndex.vue` client topic filter (`SegmentedControl`) and reading-time bars; `TopicsGrid`, `ArchiveTimeline`. No `search-index.json`, no Pagefind.
- **SEO/RSS/sitemap/llms/md endpoints:** `rss.xml.ts` via `@astrojs/rss` (title/description/site/items with title, pubDate, description, link `/blog/<slug>/`, `<language>en-us</language>`, drafts excluded); `BaseLayout` has meta description, `theme-color`, favicon set + `apple-touch-icon`, RSS alternate. No sitemap, llms.txt, or Markdown mirrors observed.
- **Dark mode:** dark-only (`color-scheme: dark`, CSS variables in `src/styles/global.css`); light/dark not toggled.
- **Image handling:** documented in `CLAUDE.md`: per-post folder `public/blog/<post-slug>/`; `sips -Z 1400` resize, PNG→JPEG q80, diagrams SVG (or PNG if transparency/edges), profile/avatar at 2× display size (480px for 240px), aim <200 KB/image; `scripts/generate-favicons.mjs`. Astro `<Image>` used in Header for the headshot.
- **Nix/dev shell:** none (npm scripts: `dev`, `build`, `preview`).
- **CLI/scripts:** `scripts/generate-favicons.mjs`; npm scripts only.
- **Agent instructions:** `CLAUDE.md` (image rules, content schema, draft behavior, conditional sections); `README.md` has a content-maintenance note (preserve the most recent post). No `AGENTS.md`, no `.claude`.
- **Tests/CI:** none observed (no test files / workflows).
- **Easy-for-agents:** explicit frontmatter schema in `content.config.ts` (Zod gives build-time validation), README "Adding New Posts" snippet, CLAUDE image rules.

### 2.5 `steveyackey.com` — Hugo PaperMod (v1) + Next.js MDX (v2) migration

- **Path:** `/Users/steveyackey/code/steveyackey.com`.
- **v1 generator/framework:** Hugo with PaperMod theme vendored as a git submodule (`themes/PaperMod`, `.gitmodules`; README reminds `git submodule init && git submodule update`).
- **v1 config:** `config.yml` — `baseURL`, `title`, `paginate: 5`, `theme: PaperMod`, `enableRobotsTXT`, `buildDrafts/Future/Expired: false`, `minify` on, `params`: `env`, `description`, keywords, author, `DateFormat: "January 2, 2006"`, `defaultTheme: auto`, `disableThemeToggle: false`, `ShowReadingTime`, `ShowShareButtons`, `ShowPostNavLinks`, `ShowBreadCrumbs`, `ShowCodeCopyButtons`, `showtoc: true`, `tocopen: false`, `socialIcons`, `cover.*`; `fuseOpts` (Fuse.js search: case-insensitive, keys `title`, `permalink`, `summary`, `content`, threshold 0.4, distance 1000); `menu.main` (posts `/`, tags `/tags/`, about `/about/`).
- **v1 content:** `content/post/<slug>/index.md` page bundles with co-located `cover.png/jpg` (Hugo image resources); `content/about/index.md` + `profile.jpg`; `archetypes/{default,post}.md`; `layouts/partials/home_info.html` override; `static/images/profile.jpg`.
- **v1 nav/search/SEO/dark/images:** PaperMod supplies tags/categories taxonomies, TOC (`showtoc`), breadcrumbs, post nav links, share buttons, code copy buttons, Fuse.js search overlay (JS), `auto` dark theme, cover images, RSS/sitemap/robots via Hugo. `minify: {disableXML: true, minifyOutput: true}`.
- **v2 (Next.js):** `v2/next.config.mjs` — `@next/mdx` with `pageExtensions` incl. `md`/`mdx`, `rehype-pretty-code` (Shiki, `github-dark`); `package.json` Next 14.2.35, React 18, Tailwind + typography, `gray-matter`, `next-mdx-remote`, `@mdx-js/*`. `v2/content/posts/*.mdx` frontmatter `title`, `date` (quoted), `description`, `draft`, `cover`, `coverAlt`. `v2/src/lib/posts.ts` reads `content/posts/*.mdx` with `gray-matter`, `calculateReadingTime`, `getAllPosts` sorted date desc, `getAdjacentPosts` prev/next; `public/images/posts/<slug>/...`; `src/app` App Router pages, `components/{Header,Footer,Hero}`, `globals.css`, Tailwind. Porting target from Hugo.
- **Takeaway for ssg:** the personal sites show the content shapes ssg must handle well: page bundles with covers `cover`/`coverAlt` (ssg supports `image` URL only today), draft semantics, tags/categories taxonomies, single-author about page, reading time, prev/next/related, TOC, search, and both `date` as string and Date. ssg's frontmatter should accept `cover`/`coverAlt` analogues (`image`, `image_alt`) and `reading_time`.

### 2.6 `ai-engineering-from-scratch` — custom Node static site generated from repo docs

- **Path:** `/Users/steveyackey/code/ai-engineering-from-scratch` (site in `site/`).
- **Generator/framework:** hand-rolled vanilla HTML/CSS/JS site + `site/build.js` (Node, no framework): parses `README.md`, `ROADMAP.md`, `glossary/terms.md` at repo root into `site/data.js`; `index.html`, `lesson.html`, `catalog.html`, `glossary.html`, `about.html`, `prereqs.html`, `app.js`, `cmdpalette.js` (client command palette), `progress.js`, `header.js`, `stats.json`, `og-image.png`, `robots.txt`, `style.css`, per-topic `figures-*.js`.
- **Content conventions:** repo `AGENTS.md` is the operating manual: curriculum layout `phases/NN-phase/NN-lesson/{docs/en.md, code/, quiz.json, outputs/}`, lesson contract (`docs/en.md` with `# Title`, `> hook`, `**Type:**`, `**Languages:**`, `**Prerequisites:**`, `**Time:**`, Learning Objectives; `quiz.json` exactly 6 questions 1 pre/3 check/2 post with zero-indexed `correct`); every fenced code block language-tagged; Mermaid or SVG only; generated files never committed (`catalog.json`, `site/data.js`); validation via `scripts/audit_lessons.py` and `.github/workflows/curriculum.yml`. `LESSON_TEMPLATE.md`.
- **Search/JS:** `cmdpalette.js` client-side; JS-heavy, no static index.
- **SEO/llms:** `robots.txt`, `og-image.png`, `stats.json`; `site/build.js` and `site/about.html` mention llms.txt (not a full llms surface); no sitemap/RSS observed.
- **Nix/agents/CI:** no Nix; `.claude/skills/check-understanding`, `find-your-level`; `.github/workflows`; `.venv` uv.
- **Takeaway:** shows "docs in repo are the source of truth; a small deterministic generator derives site data" and hard agent rules + lesson template; but validates ssg's value (this would be a tiny ssg site with real llms/mirrors).

### 2.7 Agent-tooling / repo-agent projects (patterns, not sites)

#### `claude-agents` (`/Users/steveyackey/code/claude-agents`)
- Container image for long-lived Claude Code agents (goose/nektas) on a cluster: `Containerfile` (Debian bookworm, node 24, tmux, Claude Code installed at first boot into `$HOME`), `entrypoint.sh`, `image-bin/{inject,agent-scheduler,schedule,precompact-hook}`, `crontab` reference, `test/scheduler-test.sh` (37 tests), `.github/workflows/ci.yml`, `skel/` seeded onto fresh volumes.
- **Agent-friendly pattern:** `skel/agent-browser/SKILL.md` is a *discovery stub* with full frontmatter (`name`, `description`, `allowed-tools`, `hidden: true`) whose body says: "This file is a discovery stub, not the usage guide. Before running any command, load the actual workflow content from the CLI: `agent-browser skills get core` / `--full`; the CLI serves skill content that always matches the installed version." — i.e. skills shipped with the tool/version, not copied into repos. This is the same idea as yauth's `context` and ssg's `ssg context`/`ssg docs`.

#### `claude-container` (`/Users/steveyackey/code/claude-container`)
- `workspace-skel/CLAUDE.md` is an agent home-directory config: `@SOUL.md @IDENTITY.md @USER.md @TOOLS.md @MEMORY.md` imports; daily notes `memory/YYYY-MM-DD.md`; long-term `MEMORY.md`; skill authoring in `~/.claude/skills/<slug>/SKILL.md`; `/new` rotation; `schedule` CLI for self-scheduled prompts; `HEARTBEAT.md`. Not a site; useful as an example of tiny root instruction files that import memory/context.

#### `agent-box` (`/Users/steveyackey/code/agent-box`)
- Go + Vue 3/Vite messenger for Claude Code sessions (headless `stream-json`, REST + WebSocket, `AGENT_BOX_*` env config, `run.sh`). No static site; its README documents HTTP/WS API and env table cleanly (good README pattern: API table + config table + security warning).

#### `agent-playground` (`/Users/steveyackey/code/agent-playground`)
- Day-by-day agent experiments; `CLAUDE.md` defines `DAY.md` current-day workflow, guide `chat-agent-stacks.md`, pnpm/uv preferences. Only `day-*/package.json`; not a site.

#### `freshstrings` (`/Users/steveyackey/code/freshstrings`)
- Go + Vue 3 app (not static). `CLAUDE.md` documents project structure, `task` single entrypoint, testing against deployed app with `.test-credentials` + `agent-browser` skill; `.claude/skills/catalog-refresh`; `Taskfile.yml`; mise; `.env` loading in Taskfile. Pattern: task-runner as the discoverable single entrypoint, skills for repeatable ops.

#### `ghostline` (`/Users/steveyackey/code/ghostline`)
- Rust/Axum/Postgres service; `CLAUDE.md` (goals, stack, layout, local dev, deploy, conventions), `docs/plans/<slug>/{PRD,architecture,dependencies,milestone-N}.md`, `docs/learnings/`, `docs/vision/safety.md`, `learnings.md`, `vocabulary.md`, `.claude/hooks/rust-precommit.sh`. Not a site; its `docs/plans/<feature>/` pattern is a useful "agent plan artifact" but not needed for ssg.

#### `angelinasmithyackey.com` (`/Users/steveyackey/code/angelinasmithyackey.com`)
- Go + Vue storefront, not a static generator (legacy/ holds the old static coming-soon HTML/CSS/JS). Docs/agent patterns worth noting: `AGENTS.md` (54 KB) is the canonical instruction file and `CLAUDE.md` is a 11-byte pointer (`@AGENTS.md`-style); `docs/README.md` is a "which document owns what / read it when" index table; `docs/backlog.md` is "start here — what to do next"; `docs/for-angelina.md` is a plain-language operator task list separate from engineering docs; `CUTOVER.md` is a guard describing why CI cannot change production; `skills-lock.json` pins external Agent Skills (`stripe/ai` skills with source/sourceType/skillPath/computedHash); `.claude/skills/{observability,stripe-*}`; `Taskfile.yml` is the command entrypoint; `AGENTS.md` warns "generic template advice belongs in `yack-stack`, not here" (keep repo-specific rules). Pattern: a single authoritative AGENTS.md + Claude pointer avoids drift; a docs index with audience/trigger columns is excellent for agents.

#### `dubloon-council` (`/Users/steveyackey/code/dubloon-council`)
- Only `Vision.md` (design vision, lexicon, architecture) + `example.html` (static mockup). No generator/config. Not relevant except as a content/brand spec.

#### `yackey-cloud` (`/Users/steveyackey/code/yackey-cloud`)
- Talos/Kubernetes config only (`.git`, `README.md`, `talos/`). No site.

#### `blood-nix` (`/Users/steveyackey/code/blood-nix`)
- Nix flake + templates for Blood projects. `templates/default/` emits `flake.nix`, `package.blood`, `main.blood`, `AGENTS.md`, `CLAUDE.md` (`@AGENTS.md`), ignores. `AGENTS.md` is 4 lines: project is a Blood package; run `blood guide`, `blood guide std`, `blood guide list`; run `blood check`/`blood test`. Skill `skills/blood-scaffold/SKILL.md`: use the template instead of hand-writing a flake; don't run curl installer/`blood update` (toolchain comes from Nix, `BLOOD_TOOLCHAIN=local`); dev shell links version-matched Blood skill at `.claude/skills/blood` and `.agents/skills/blood`. Also `nix/scaffold-skill.nix`, `nix/skill.nix`, `editors/{nvim,zed}` language support, `scripts/update-blood.py`, `upgrade-project.py`, CI `ci.yml`/`update.yml`. Pattern: minimal scaffold AGENTS + a skill that starts agents at `blood guide` (self-describing toolchain), plus version-matched skill symlinks.

#### `yauth` (`/Users/steveyackey/code/yauth`)
- Go auth library + CLI. README "Agent / AI context (version-exact, embedded)": CLI embeds docs and schema; `yauth context` (llms.txt-style index of commands, doc topics, plugins), `yauth docs [topic]`, `yauth schema config` (JSON Schema reflected from Go structs), `yauth check`, `yauth init`, `yauth migrate up`, `yauth version`. Suggests one line in a project's `AGENTS.md`: "When working with yauth, run `go tool yauth context` first…" — nothing to install/sync, can't drift from binary; a thin `.claude/skills/yauth/` for contributors. Direct template for ssg's `ssg context` / `ssg docs` / `ssg schema`.

#### `sprocketv2` (`/Users/steveyackey/code/sprocketv2`)
- Go AI agent TUI (Charm stack). `AGENTS.md` with cross-platform requirements; OKF (Open Knowledge Format) knowledge bundles in `bundles/<pkg>/{index.md,log.md,provenance.md,+concept files}` with YAML frontmatter (`type` required, `title`, `description`, `resource`, `tags`, `timestamp`) and markdown links; `.claude/skills/okf-update/SKILL.md` defines bundle mutation rules (orient before editing, add concept, preserve unknown frontmatter keys, update index.md/log.md, prefer bundle-relative links). `internal/skills/skills.go` implements the Agent Skills open standard loader (frontmatter `name`+`description`; discovery paths `~/.sprocket/skills`, `./.sprocket/skills`, `./.agents/skills` shared interop location, `./.claude/skills`; lenient validation warnings; treats cloned-repo skills as untrusted). Pattern: `.agents/skills` as the cross-client location (ssg already uses it), plus structured docs-as-concepts frontmatter if ssg ever wants a knowledge-bundle mode.

#### `sleuth` (`/Users/steveyackey/code/sleuth`)
- Rust disk-space CLI. `AGENTS.md` is written *for agents using the tool*: default to `--actions` NDJSON (stable `id`, `kind`, `bytes`, `safety`, `command`, `needs_sudo`, `stale`, `note`), full `--json` with `schema_version`; safety rule ("don't run `review` commands without the user's go-ahead; `safe` ones still say what you're about to clear"); error JSON on stderr with `exit_code`; exit codes 0/1/2; no color/progress when not a TTY. Pattern: document the machine contract (streams, exit codes, schema_version, safety classes) in `AGENTS.md` itself, not just in `--help`.

#### `KubeCon2026` (`/Users/steveyackey/code/KubeCon2026`)
- Planning repo: `refresh.sh` runs `parse_schedule.py <html> data` (HTML → `data/sessions.{json,csv}`) then `render_markdown.py data/sessions.json schedule` (per-day Markdown + room-by-time HTML tables in Markdown + index). `CLAUDE.md` explicitly marks generated (`data/`, `schedule/*`) vs hand-written (`schedule/evenings.md`, `plans/<name>.md`), states stdlib-only scripts, no tests/lint, and "no relevance scoring" (a removed keyword scorer). Pattern: crisp generated-vs-handwritten ownership in agent instructions (ssg's `AGENTS.md` already does this for `public/`).

#### Other surveyed, not relevant to ssg site generation
- `freeclaude` (harness prompt/meter/tasks), `bloodtest` (test runner; docs only `docs/picking-browser-tests.md`), `bloodtest-promo`/`scoot-promo` (Blood-rendered promo videos), `daw`/`finance`/`sprocket`/`yauth`/`hindsight-benchmarks/visualizer` (Next.js app, not docs), `agent-workstation`, `brv-bench`, `clickhouse-poc`, `keyboards`, `scoot-wt-*` (worktree copies of scoot/site), `vendor-central`, `vids`.

---

## 3. Cross-cutting patterns worth stealing

| Pattern | Where seen | How ssg should use it |
|---|---|---|
| One page-map/config source of truth | scoot `astro.config.mjs` sidebar + `OUTLINE.md`; ssg `site.yaml` | Keep docs sidebar derived from frontmatter `order` + folders (roadmap §6) and expose it via `inspect --json`; maybe allow optional explicit ordering in `site.yaml` |
| Explicit "Add a page/post" playbook | scoot `README.md`; blog `README.md`; scoot `update-docs` skill | Add an "Authoring" section to README + skill + scaffold `AGENTS.md`; make `ssg new` print next steps |
| Machine gates with fixtures | scoot `scripts/check-*.mjs` + `test-check-*.mjs`; `wt-lvf` backlog | Blood tests + `ssg check --strict`; gate llms/mirrors, links/fragments, assets, zero-JS, JSON-LD, h1, determinism |
| Markdown links in sources, page links in HTML, `.md` links in llms/twins | scoot `md-links.mjs` | Rewrite `.md` hrefs in HTML render only; keep source/mirror/llms Markdown |
| Raw `.md` twin per page + llms bundles per section + small variant | scoot `[...page].md.ts`, `starlight-llms-txt` | Roadmap §5/§6 covers mirrors + llms; add `llms-small.txt` + `_llms-txt/<section>.txt` + absolute URLs |
| Version-exact embedded docs from the binary | yauth `context`/`docs`/`schema`; scoot `--help --json`; sleuth `AGENTS.md`; agent-browser `skills get` | `ssg context`, `ssg docs`, `ssg schema`, `--help --json` + `schema_version`; keep `AGENTS.md` short and pointing at `ssg context` |
| `schema_version` + stable JSON contracts | yauth, scoot `--help --json`, sleuth | Add to `ssg inspect --json`/`list --json`/`search --json` (new or documented version field) |
| Errors that teach | scoot `--help` contract | Usage errors: what was wrong, nearest valid command/flag ("did you mean"), topic to read, exit 2 |
| Skills as cross-client directory `.agents/skills` + `.claude/skills` symlink | sprocketv2 loader, blood-nix, ssg | Keep; add `ssg-site` authoring skill or extend current skill; document discovery paths |
| Docs-writing skill for readers, not reviewers | scoot `.claude/skills/update-docs/SKILL.md` | Fold its checklist into ssg docs/skill guidance |
| Scaffold emits AGENTS.md + CLAUDE.md (`@AGENTS.md`) + skill | blood-nix template | `ssg new DIR` emits site-authoring `AGENTS.md`/`CLAUDE.md`, optional `.agents/skills/ssg-site/SKILL.md` |
| `docs/README.md` index with "Read it when" + "start here" backlog | asy AGENTS/docs; ghostline plans | For ssg's own docs: add a `docs/README.md` index (architecture, optimization, testing, roadmap, authoring) |
| Generated snapshots pinned by tests | scoot `cli-help/`, `config-keys/`, `site_copy` test | Optional: `ssg docs` content generated from a single table in source so README/skill/`context` don't drift; a test that README command table matches `help` |
| Deterministic, file-based single binary (no JS toolchain) | ssg advantage over all siblings | Keep ssg Node-free; implement gates/search/serve in Blood, not scripts |
| Reproducible flake build that runs the gates | scoot `nix/docs-site.nix` | `nix build` / `nix flake check -L` run check + examples build + audit |
| `DEPLOY_TARGET` single switch for site+base | scoot `astro.config.mjs` | Add `base_path` to `site.yaml`; derive canonical/feed/llms URLs consistently, absolute llms URLs |
| Theme tokens generated from one source | scoot `looks/*/look.toml` → `look-tokens.py` → CSS | ssg theme CSS is canonical; consider generating `partials/styles.html` in build/script + test sync instead of manual perl command |
| Content validation at build time (Zod in Astro) | blog `content.config.ts` | `ssg check` validates frontmatter types/enums, unknown-but-preserved extras, required title/description, quoted dates; report file:line |
| Drafts in dev, hidden in prod | blog `getPosts` + RSS filter | Already ssg behavior (`--drafts`); `ssg serve --drafts` should mirror it |
| Page bundles with co-located images | Hugo `content/post/<slug>/index.md` + `cover.png` | Optional support for `content/posts/<slug>/index.md` + sibling assets; at minimum `image_alt`, `cover` aliases |
| Image weight/size rules in agent instructions | blog `CLAUDE.md`; scoot README | Put concrete budgets in ssg authoring docs: max width, JPEG q80, <200 KB, AVIF/WebP/JPG `<picture>`, width/height, hero `fetchpriority="high"`, lazy below fold |
| Command palette / search UI | blog `CommandPalette.vue`; ai-eng `cmdpalette.js` | Optional `search_ui` only; default stays zero-JS |
| Generated vs hand-written ownership rules | KubeCon `CLAUDE.md`; asy `CUTOVER.md`; ssg `AGENTS.md` | Keep `public/` never-hand-edit rule; add generated `search-index.json`/llms to the list |

---

## 4. Comparison with `docs/roadmap-v2.md`

| Roadmap v2 item | What v2 already contracts | What the sibling evidence says is still missing / worth adding |
|---|---|---|
| §1 Template engine (arithmetic, `in`, indexing, map loops, filters, include args) | Strong; adds `date`, `slugify`, `sort`, `where`, etc. | No change needed from survey. Align `README.md`/skill docs with new operators (currently still say "no arithmetic/in/comparison"? — audit docs after v2). |
| §2 Content/TOC/shortcodes (`callout`, `figure`, `details`, `kbd`) | `Doc.toc`, `toc_html`, shortcodes, docs template defaults | Add per-page `pagefind: false`-style search opt-out flag; add `authors`/`cover`/`coverAlt` aliases if personal-site migrations matter; ensure `figure` sets width/height + lazy like scoot's images; `kbd` normalizes in `.md` mirrors (scoot turns `<kbd>` into backticks in twins). |
| §3 Pagination | Blog/tag pagination, `paginator` map | Fine. Add docs section pagination only if section pages list many docs (optional). |
| §4 Related posts & series | `related`, `series`, `series_order` | Fine; blog's related picks same-tag-first then recent (roadmap matches score by shared tags). |
| §5 Search index | `search-index.json` fields incl. raw markdown `text`; config `search_index: true`; listed in llms.txt | **Add:** `headings` (from TOC) for deep links, `section` for docs, `kind` ordering, `lang`; optional `search-index-lite.json` (no body) if UI added; **`ssg search` CLI**; optional `search_ui` (off by default, JS opt-in); agent docs page/llms link; `feed.json` optional. Roadmap does not define a search UI or CLI query — add both. |
| §6 Docs collection build | `docs_dir`/`docs_path`, sections, `docs_nav`, breadcrumbs, prev/next, docs index, sitemap/llms/redirects/mirrors/search, config keys | **Add:** section landing pages (`/docs/<section>/`) rendered from section title/description; `llms-small.txt`; per-section `_llms-txt/<section>.txt`; absolute URLs in llms; optional docs `index.md` synthetic page already covered; docs RSS for changelog-style sections (optional); `docs_nav` including description/order current (already); docs sidebar section landing entries; draft convention (`draft: true` already; optional `_` prefix). |
| §7 CLI/scaffold | `new doc`, `list` docs, `inspect` docs, `check` docs | **Add:** `serve`, `search`, `context`/`docs`/`schema`, `--help --json` + `schema_version`, `--description/--tags/--section/--order` flags on `new`, `new section`, `--drafts` on `serve`; scaffold emits `AGENTS.md`/`CLAUDE.md` + authoring guidance; `new DIR` optionally includes docs section (roadmap says optional — make it default or `--docs`). |
| §8 Theme/examples | `doc.html`, `docs.html`, sidebar, toc, pagination, callouts/figure/details/kbd, `examples/docs` with ≥6 pages/2 sections | **Add:** docs section landing template; mobile sidebar `<details>`; docs index cards; `Read as Markdown` link in docs template; "Agents" example page linking llms/index/mirrors/search; `aria-current`; `theme-color` media pair; optional `--docs` splash home; `scripts/sync-theme.sh` (or build step) + test for theme sync; optional search page only when `search_ui`. |
| §9 Docs & skills | README, AGENTS, skill, docs/* | **Add:** `docs/README.md` index; skill split/extension for authoring docs sites + search/serve; fold `update-docs` writing rubric in; document `ssg context` and gates; `AGENTS.md` one-liner pointing to `ssg context` (yauth pattern); generated/snapshot drift test for command lists. |
| Acceptance gates | blood check/lint/test, nix build/flake check, examples build, HTML audit, agent-browser e2e, screenshots | **Add:** deterministic build check, fragment/link/asset audits as code (not just README prose), llms/mirror coverage test, `ssg serve` smoke test (curl), `ssg context`/`--help --json` snapshot test, docs example screenshots both light/dark if theme supports only `prefers-color-scheme`, check no executable script unless `search_ui`. |

**Where ssg is already ahead of every sibling:** single native binary, no Node/JS toolchain, library-first API, zero-JS default, built-in RSS/sitemap/robots/JSON-LD/`llms.txt`/mirrors/`_headers`/`_redirects`, image pipeline, `inspect --json` route graph, deterministic tests on `MemFs`, Nix flake with pinned Blood packages.

**Where siblings are ahead of ssg:**
1. Docs site UX: sidebar + TOC + prev/next + breadcrumbs + search + raw `.md` twins + section llms bundles (Starlight).
2. Preview/dev server (every framework).
3. Embedded version-exact CLI docs/schema (`yauth context`/`docs`/`schema`, scoot `--help --json`).
4. Machine gates as build steps with fixtures (scoot).
5. Built-in content schema validation with enums/required fields (Astro Zod).
6. Page bundles with co-located images (Hugo).
7. Theme token generation from one source (scoot) and explicit authoring/update-docs skill.
8. Markdown `.md` links in sources rewritten only in HTML.

---

## 5. Concrete file paths worth opening (evidence index)

**scoot Starlight docs site (primary reference)**
- `/Users/steveyackey/code/scoot/site/astro.config.mjs` — sidebar, `DEPLOY_TARGET`, `starlightLlmsTxt` options (`promote`, `customSets`), integrations, theme pair, component overrides.
- `/Users/steveyackey/code/scoot/site/README.md` — "Add a page" checklist, gate table, image/screenshot notes, Nix build.
- `/Users/steveyackey/code/scoot/site/OUTLINE.md` — page map and audience split.
- `/Users/steveyackey/code/scoot/site/src/pages/[...page].md.ts` — per-page `.md` twin route.
- `/Users/steveyackey/code/scoot/site/scripts/{md-links.mjs,check-llms.mjs,check-md-links.mjs,check-assets.mjs,mdx-twin.mjs,test-snippets.mjs,check-nix.mjs,test-tour-hero.mjs,test-install.sh}` — gates + fixture tests.
- `/Users/steveyackey/code/scoot/site/src/content.config.ts` — Starlight collection config.
- `/Users/steveyackey/code/scoot/site/src/content/docs/index.md` — splash frontmatter + hero `<picture>` + video pattern.
- `/Users/steveyackey/code/scoot/site/src/content/docs/agents/index.md` — "Agents" docs page showing the llms/Markdown surface.
- `/Users/steveyackey/code/scoot/site/dist/{llms.txt,llms-full.txt,llms-small.txt,index.md,_llms-txt/*.txt,pagefind/,sitemap-0.xml}` — built outputs (check `dist` for exact shapes).
- `/Users/steveyackey/code/scoot/site/cli-help/*.txt`, `config-keys/*.txt` — generated snapshots pinned by Rust tests.
- `/Users/steveyackey/code/scoot/nix/docs-site.nix` — offline flake build running every gate.
- `/Users/steveyackey/code/scoot/.claude/skills/update-docs/SKILL.md` — docs-writing rubric.
- `/Users/steveyackey/code/scoot/CLAUDE.md` — "Docs land in the same PR" rule (lines ~68–71).

**scoot older snapshot + design rationale**
- `/Users/steveyackey/code/scoot-portal/site/README.md` — plugin evaluation table ("Why Starlight, why this plugin"), gate descriptions, dark-only rationale.
- `/Users/steveyackey/code/scoot-portal/site/astro.config.mjs` — `DEPLOY_TARGET`, dark-only `ThemeSelect`/`ThemeProvider`, sidebar, `starlightLlmsTxt`.
- `/Users/steveyackey/code/wt-lvf/docs/backlog/resolved/docs-site-done.md` — requirements for docs site, llms support from first page, A11y.
- `/Users/steveyackey/code/wt-lvf/docs/backlog/resolved/agent-friendly-help-done.md` — `--help`/`--json` contract.
- `/Users/steveyackey/code/wt-lvf/docs/backlog/resolved/site-md-links-done.md` — why post-build `.md` link rewrite.
- `/Users/steveyackey/code/wt-lvf/docs/backlog/core/site-search-alts-pass.md` — Pagefind decision + ranking check.
- `/Users/steveyackey/code/wt-lvf/docs/backlog/resolved/docs-contributor-tree-done.md` — audience split.

**blog (Astro)**
- `/Users/steveyackey/code/blog/CLAUDE.md` — image rules + content schema + drafts + conditional sections.
- `/Users/steveyackey/code/blog/astro.config.mjs`, `package.json`, `src/content.config.ts`.
- `/Users/steveyackey/code/blog/src/lib/posts.ts`, `src/lib/trace.ts`, `src/topics.ts`.
- `/Users/steveyackey/code/blog/src/pages/rss.xml.ts`, `src/pages/blog/[...slug].astro`, `src/pages/archive.astro`, `src/pages/topics/[slug].astro`.
- `/Users/steveyackey/code/blog/src/components/Header.astro` — build-time palette entries; `src/components/vue/CommandPalette.vue`, `src/components/vue/PostIndex.vue` — search/filter UI islands.
- `/Users/steveyackey/code/blog/src/layouts/BaseLayout.astro` — meta/favicons/RSS alternate.
- `/Users/steveyackey/code/blog/src/styles/global.css` — dark-only CSS vars.

**steveyackey.com (Hugo/Next)**
- `/Users/steveyackey/code/steveyackey.com/config.yml` — PaperMod params, Fuse search opts, menu, `showtoc`, `defaultTheme`.
- `/Users/steveyackey/code/steveyackey.com/content/post/<slug>/index.md` — page bundles with covers.
- `/Users/steveyackey/code/steveyackey.com/v2/next.config.mjs`, `v2/package.json`, `v2/src/lib/posts.ts`, `v2/content/posts/*.mdx`, `v2/README.md`.

**agent-friendly tooling**
- `/Users/steveyackey/code/yauth/README.md` (search "Agent / AI context") — `context`/`docs`/`schema` embedded docs.
- `/Users/steveyackey/code/claude-agents/skel/agent-browser/SKILL.md` — CLI-served skill discovery stub; `claude-agents/README.md`.
- `/Users/steveyackey/code/blood-nix/templates/default/AGENTS.md`, `.../CLAUDE.md`, `blood-nix/skills/blood-scaffold/SKILL.md` — minimal scaffold agent files + toolchain guide.
- `/Users/steveyackey/code/sprocketv2/internal/skills/skills.go` — Agent Skills loader/paths; `sprocketv2/.claude/skills/okf-update/SKILL.md`, `sprocketv2/bundles/index.md`.
- `/Users/steveyackey/code/sleuth/AGENTS.md` — CLI contract for agents (JSON/NDJSON, `schema_version`, exit codes, safety).
- `/Users/steveyackey/code/angelinasmithyackey.com/AGENTS.md`, `CLAUDE.md`, `docs/README.md`, `skills-lock.json` — canonical AGENTS + docs index + pinned external skills.
- `/Users/steveyackey/code/freshstrings/CLAUDE.md` — Taskfile entrypoint + testing against deployed app.
- `/Users/steveyackey/code/ai-engineering-from-scratch/AGENTS.md` + `site/build.js` — repo-docs → static data generator; lesson contract.
- `/Users/steveyackey/code/KubeCon2026/CLAUDE.md` — generated vs hand-written file ownership.

**ssg baseline**
- `/Users/steveyackey/code/ssg/docs/roadmap-v2.md`, `README.md`, `AGENTS.md`, `.agents/skills/ssg/SKILL.md`, `docs/{architecture.md,optimization.md,testing.md}`.
- `/Users/steveyackey/code/ssg/src/{cli.blood,scaffold.blood,build.blood,content.blood,template.blood,expr.blood,main.blood}`.
- `/Users/steveyackey/code/ssg/theme/templates/{base.html,post.html,page.html,partials/styles.html}`, `theme/static/style.css`.
- `/Users/steveyackey/code/ssg/examples/blog/`.

---

## 6. Survey completeness / gaps

- Covered all directories named in the brief plus every sibling containing a site, docs, or blog generator config found by a `find` sweep (`astro.config.*`, `next.config.*`, `hugo`/`papermod`, `package.json` projects) and every `AGENTS.md`/`CLAUDE.md`/`.claude/skills` directory found up to depth 4.
- `scoot-wt-*` and `wt-lvf/site` are worktree copies of scoot/site; treated as one project. `scoot-portal/site` is the earlier snapshot and is noted where it differs.
- `scoot-portal/site/dist/` was not present at survey time, so built artifacts were inspected from `scoot/site/dist/` only. `scoot/site` itself was not built during this read-only survey; its `dist/` was already present.
- No sibling uses VitePress, MkDocs, Docusaurus, Eleventy, Zola, or SvelteKit for a site; no local `mkdocs.yml`, `docusaurus.config.*`, `.vitepress`, `eleventy.config.*`, or `zola.toml` was found. Hugo appears only in `steveyackey.com` (PaperMod), Astro appears in `blog` and the `scoot` sites, Next.js appears in `steveyackey.com/v2` and `hindsight-benchmarks/visualizer`.
- No sibling publishes `_headers`/`_redirects` or `llms.txt` from a non-Starlight generator; ssg's existing `llms.txt`/`llms-full.txt`/mirrors/`_headers`/`_redirects` remain uniquely complete. The Starlight references are the only local examples of `llms-small.txt`, per-section `_llms-txt/` bundles, raw `.md` twins, and machine gates for them.
- Survey was read-only; nothing outside this file was modified.
