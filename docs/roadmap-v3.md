# redpen v3 gap-fill contract

> **Shipped.** Everything here is in the current release. For behavior today, read the [documentation site](https://use-redpen.dev/docs/) and [`architecture.md`](architecture.md); [`roadmap.md`](roadmap.md) lists what is planned.

Fills conversion + personal-blog gaps while keeping builds fast and default output safe/zero-JS.

## 1. Content / Markdown / shortcodes (`src/content.blood`, `src/shortcodes.blood`, new `src/code_meta.blood`)

- **Raw HTML opt-in:** Markdown raw HTML remains escaped by default. `raw_html: true` in frontmatter or `allow_raw_html: true` in `site.yaml` enables `md.Options.unsafe_html` for that document/build (trusted content only). Add `render_markdown_flags(body: str, unsafe_html: bool) -> str`; keep `render_markdown(body)` = escaped. Add `load_collection_with(root, rel_dir, kind, blog_path, excerpt_len, allow_raw_html)` and `load_docs_with(root, docs_dir, docs_path, excerpt_len, allow_raw_html)`; old `load_collection`/`load_docs` delegate with `false`. Shortcodes/highlighting/TOC still run for unsafe HTML.
- **Code fence titles:** fenced code info `lang title="filename"` (single/double/unquoted `title=` accepted) renders a titled frame:
  `<figure class="code-frame"><figcaption class="code-title">escaped title</figcaption><pre>...</pre></figure>` (exact classes required); strip metadata from the language before md rendering so highlighting sees `lang`; nth code block alignment with titles tracked; untitled blocks unchanged; UTF-8/HTML escaped titles.
- **New shortcodes (all attrs HTML-escaped; href/src relative/http/https only):**
  - `{{< link-card href="..." title="..." description="..." icon="..." >}}` renders `<a class="link-card" href="...">` with optional icon span, title span, description span.
  - `{{< card title="..." description="..." href="..." icon="..." >}}...markdown body...{{< /card >}}` renders `<article class="card">` with optional linked title and rendered body (self-closing form allowed).
  - `{{< cards >}}...{{< /cards >}}` renders `<div class="cards">` wrapping recursively rendered body (supports nested card/link-card/other shortcodes).
  - `{{< steps >}}...{{< /steps >}}` renders `<div class="steps">` wrapping rendered body (CSS styles ordered list steps).
  - Existing `callout`/`figure`/`details`/`kbd` unchanged; nested shortcode blocks and code-fence skipping must still work.
- **Singular `tag`:** frontmatter `tag: "AI"` merges into `Doc.tags` if nonempty/not already present (append after `tags`); `tags` list takes precedence/order; `tagColor`/`readTime` stay in extra fields accessible on `page.*`. Empty/blank ignored.

## 2. Build/CLI/scaffold (`src/build.blood`, `src/cli.blood`, `src/scaffold.blood`, tests)

- Config `allow_raw_html` default false wired into build's `load_collection_with`/`load_docs_with`.
- **Homepage included in search + llms:** if `content/pages/index.md` exists, include it in `search-index.json`/`search_entries` (pages order: home first), `llms.txt` Pages, `llms-full.txt`, `llms-small.txt`; no duplicate; no-index synthetic homepage need not be indexed.
- **Virtual docs sections:** sections derive from all doc source folders even without `index.md`; title from section index `section_title` or Title Case of last slug segment; order from section index `section_order`, else first doc in section with `section_order`, else 1000 (root order 0/title "Overview"); section card/breadcrumb/nav URL = section index doc URL if present else first visible doc URL; ordering/pager works without section `index.md`.
- **Manifest prune:** every build records all output relative paths (HTML, mirrors, feeds, sitemap, robots, llms files, bundles, search index/page, headers, redirects, static files) and writes `.redpen-manifest.json` (deterministic JSON array). On next build, delete prior manifest paths not written this build (files only; reject unsafe paths; ignore missing; never touch unknown files like `CNAME`; exclude manifest itself). Works on MemFs + TempDir; stale tags/posts/templates removed.
- **Blog parity contexts:**
  - `posts_by_year`: list `{year: str, posts: [summaries]}` sorted year desc, posts newest-first within year; available on home and any page with frontmatter `list_posts: true`.
  - `topics`: config `site.yaml` list of `{slug, name, tags: [str]}`; each topic collects posts whose tags include any group tag (case-sensitive), preserving post order; summary list `{name, slug, url: "/topics/<slug>/", count, tags}`; available on home and `list_posts` pages.
  - Pages with `list_posts: true` also get `posts` (all published summaries).
  - If config topics exist and templates exist: render `/topics/` (`topics.html`; context `page` synthetic Topics, `topics`), `/topics/<slug>/` (`topic.html`; context `page` synthetic topic name/description, `topic` map `{name, slug, url, count}` plus `tags`, `posts` filtered summaries); add to sitemap; hidden drafts excluded.
- **Drafts:** verify/test drafts are excluded (unless `--drafts`) from HTML, home/blog/tag/topic pages, RSS, sitemap, search index/page, llms/full/small/bundles, `_redirects`.
- CLI: `inspect` includes allow_raw_html/topics config/routes (topics, list_posts pages as normal); `check`/`list`/`search` continue working; scaffold `site.yaml` includes no topics (docs maybe) and scaffold CSS covers new classes (`code-frame`, `code-title`, `link-card`, `cards`, `card`, `steps`); scaffold examples/docs templates can stay minimal.

## 3. Theme/examples (`theme/**`, `examples/blog/**`, `examples/docs/**`, `scripts/sync-theme.sh`)

- CSS (light/dark accessible): code frame/title, link-card, cards grid, card, steps counter list; keep minified inline CSS reasonably small (target ≤ ~13 KB); sync via `scripts/sync-theme.sh`.
- New optional templates `topics.html`, `topic.html`, `archive.html` (uses `page.posts_by_year` or `posts_by_year`; groups by year with `<time>` and post links); follow existing theme base/head/style patterns.
- Update `examples/blog`: config `topics` groups; `content/pages/archive.md` with `template: archive.html`, `list_posts: true`; demonstrate code fence title + new shortcodes (for example markdown-kitchen-sink); sync theme.
- Update `examples/docs`: use titled code fences, link-card/cards/steps in shortcodes page; maybe raw_html example page; sync theme. Builds + `redpen audit` must pass.

## 4. Docs/skill (`README.md`, `AGENTS.md` keep concise, `.agents/skills/redpen/SKILL.md`, `docs/*`)

- Document raw HTML opt-in + security caveat; fence titles; new shortcodes + tabs-to-details guidance; singular `tag` + extras; `list_posts`/`posts_by_year`/`topics` config & routes; manifest prune + CNAME safety; homepage in search/llms; virtual docs sections/fallback; heading slug caveat; drafts excluded unless `--drafts`; blog-parity notes.
- Run `scripts/sync-skill.sh` after skill edit; `scripts/sync-theme.sh`; update docs/roadmap-v2 note if needed; keep AGENTS ≤ ~5 KB (link to README/docs/skill).
- Gates: `scripts/check.sh` (fast gate), `blood check/test/test --release/lint`, `bloodtest`, `nix build`, `nix flake check -L`, build+audit both examples, sync checks; benchmark `redpen bench 200` and report; conversion site retest optional (read-only reference).
