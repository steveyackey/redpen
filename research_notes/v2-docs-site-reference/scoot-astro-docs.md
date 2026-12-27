# Reference audit: scoot's Astro/Starlight docs site

Inspected 2026-12-27 for the `ssg` v2 docs-site workstream (`/Users/steveyackey/code/ssg/docs/roadmap-v2.md`).

**Caveat on generated output:** `scoot/site/dist/` is stale (built Oct 31, generator meta says Astro `7.3.5` / Starlight `0.42.5`; `site/package.json` currently declares Astro `7.4.14` / Starlight `0.43.3` / `starlight-llms-txt` `0.12.0`). `dist/` has 77 Pagefind pages and 12 `_llms-txt` sets, while current sources have **85 docs files** (83 `.md` + 2 `.mdx`; 84 sidebar pages + `404.md`) and config declares **14 customSets**. Treat `dist/` evidence as shape/format evidence, not as a fresh build. No build was run (read-only audit; pnpm/node_modules are partial and network is not needed).

---

## 1. Where the site lives / stack

| Piece | Path |
| --- | --- |
| Astro/Starlight config (all-in-one) | `/Users/steveyackey/code/scoot/site/astro.config.mjs` (399 lines) |
| Package + scripts | `/Users/steveyackey/code/scoot/site/package.json` |
| Workspace overrides | `/Users/steveyackey/code/scoot/site/pnpm-workspace.yaml` |
| Content collection schema | `/Users/steveyackey/code/scoot/site/src/content.config.ts` |
| Docs content | `/Users/steveyackey/code/scoot/site/src/content/docs/**/*.{md,mdx}` |
| Per-page `.md` twin route | `/Users/steveyackey/code/scoot/site/src/pages/[...page].md.ts` |
| Processed images/fonts | `/Users/steveyackey/code/scoot/site/src/assets/` |
| Static passthrough assets | `/Users/steveyackey/code/scoot/site/public/` |
| Styles | `/Users/steveyackey/code/scoot/site/src/styles/{look-tokens.css,custom.css}` |
| Build/gate scripts | `/Users/steveyackey/code/scoot/site/scripts/*` |
| Site map / brand rules | `/Users/steveyackey/code/scoot/site/OUTLINE.md` |
| Site README / add-a-page / gates | `/Users/steveyackey/code/scoot/site/README.md` |
| Nix derivation (offline build + gates) | `/Users/steveyackey/code/scoot/nix/docs-site.nix` |
| Deploy workflow | `/Users/steveyackey/code/scoot/.github/workflows/docs-site-deploy.yml` |
| Project agent instructions | `/Users/steveyackey/code/scoot/CLAUDE.md` (no `site/AGENTS.md`) |
| Docs-writing skill | `/Users/steveyackey/code/scoot/.claude/skills/update-docs/SKILL.md` |
| Repo fixtures (truth for snippet gate) | `/Users/steveyackey/code/scoot/site/{cli-help,config-keys}/` |

**Stack:** Astro 7 + `@astrojs/starlight` (pinned exact versions), `starlight-llms-txt` 0.12.0, `sharp`, pnpm `11.25.0`, TypeScript config, no React/Vue, no custom Astro components in `src/`. All site UI comes from Starlight + one CSS file; the only first-party site code is the `.md` twin route and build scripts. Built offline via Nix and deployed to GitHub Pages.

`package.json`:

```json
"packageManager": "pnpm@11.25.0",
"scripts": {
  "dev": "astro dev", "build": "astro build", "preview": "astro preview",
  "check": "node ./scripts/check-llms.mjs",
  "check-lockfile": "node ./scripts/check-lockfile.mjs",
  "check-md-links": "node ./scripts/check-md-links.mjs",
  "test-check-md-links": "node ./scripts/test-check-md-links.mjs",
  "check-assets": "node ./scripts/check-assets.mjs",
  "test-check-assets": "node ./scripts/test-check-assets.mjs",
  "test-snippets": "node ./scripts/test-snippets.mjs",
  "test-snippet-names": "node ./scripts/test-snippet-names.mjs",
  "test-mdx-twin": "node ./scripts/test-mdx-twin.mjs",
  "test-nix": "node ./scripts/check-nix.mjs",
  "test-tour-hero": "node ./scripts/test-tour-hero.mjs",
  "verify": "astro build && ... all of the above && sh ./scripts/test-install.sh"
}
```

`pnpm-workspace.yaml` pins `@astrojs/mdx` 8.1.6 and `@astrojs/vite-plugin-astro` 0.1.4 plus `postcss-selector-parser >=7.1.6` so `.md` and `.mdx` pages share one markdown pipeline (`check-lockfile` enforces this).

`src/content.config.ts` is the stock Starlight collection:

```ts
export const collections = {
  docs: defineCollection({ loader: docsLoader(), schema: docsSchema() }),
};
```

---

## 2. Docs content structure, URLs, slugs

**Layout:** `site/src/content/docs/<section>/<page>.md` (flat per-app directory, 1 level deep). No versioned dirs, no locale dirs.

| Source dir | Files | Sidebar label |
| --- | ---: | --- |
| `(root)` (`index.md`, `404.md`) | 2 | root page is in "Start"; `404.md` is off-sidebar |
| `start/` | 4 | Start |
| `desktop/` | 17 | The scoot desktop |
| `looks/` | 1 | Looks |
| `scoot/` | 13 | scoot |
| `msg/` | 6 | scoot msg / IPC |
| `scootbar/` | 6 | scootbar |
| `scootbg/` | 9 | scootbg |
| `scootlaunch/` | 5 | scootlaunch |
| `scootnotify/` | 5 | scootnotify |
| `scootgreet/` | 3 | scootgreet |
| `scootlock/` | 1 | scootlock |
| `agents/` | 2 | Agents & webtop |
| `troubleshooting/` | 1 | Troubleshooting |
| `reference/` | 10 | Reference |

**Slugs/URLs:** Starlight content-collection routing:
- `index.md` → `/` (home landing, `template: splash`)
- `foo.md` → `/foo/`; `section/index.md` → `/section/`; `section/page.md` → `/section/page/`
- `404.md` → `/404.html` (Starlight custom 404)
- `.md` twins at stable `/<slug>.md`: `index.md` → `/index.md`, `scoot/keybindings.md` → `/scoot/keybindings.md`, `404.md` → `/404.md`
- No `slug`, `order`, `draft`, `aliases`, or `tags` frontmatter used; ordering is entirely editorial in `astro.config.mjs`.

**Authoring conventions** (`site/README.md` "Add a page", `OUTLINE.md`):
- Plain `.md` by default; only `start/install.mdx` and `start/compose.mdx` use MDX because they need `Tabs`, `Steps`, `Aside`, `LinkCard`.
- Untitled `_*.md` files are drafts (Starlight `docsLoader` pattern `**/[^_]*`); excluded from routes, twins and llms checks.
- Lead with the task; options as tables (type, default, live reload, example); config keys one feature per doc.
- Every `toml`/`nix`/`sh` block titles its file: ```` ```toml title="config.toml" ````, ```` ```nix title="configuration.nix and home.nix" ````; intentional-bad snippets take `unchecked` (documented; not found in current content).
- Troubleshooting boxes are plain blockquotes opening with `> **Symptom:** …`, styled by CSS `blockquote:has(> p > strong:first-child)` rather than a component, "keeps the Markdown twin clean" (`custom.css`).
- Key combos are inline `<kbd>Super</kbd>+<kbd>Return</kbd>`; the twin route rewrites these to backticked keys.
- Wording enforced by `test-snippets.mjs`: never "window manager" (say "compositor"); repo-wide "color" spelling.
- Internal content links are written **relative to the `.md` source**, e.g. `[Install](./start/install.md#use-it-every-day)`, `[Theming](../scoot/theming.md#retired-looks)`, `[Drive scoot over IPC](../msg/index.md)`. In built HTML, a post-build pass rewrites `.md` links to page URLs; twins and llms bundles keep `.md` links (see §7).
- `site/OUTLINE.md` has a "Where a change is documented" table mapping product change → page, a list of unpublished paths (`dev/`, stubs, design READMEs), brand rules (two looks, tokens, shape, spacing, type, art, voice).

**Frontmatter actually used** (85 files): every page has `title` + `description`; home additionally:

```yaml
---
title: knocks your windows sideways.
description: "A scrolling-tiling Wayland compositor that runs without a GPU."
template: splash
pagefind: false
hero:
  title: knocks your windows sideways.
  tagline: A scrolling Wayland compositor. ...
  image:
    html: '<picture class="hero-art">...AVIF/WebP/JPG srcset...<img ... width="960" height="640" fetchpriority="high" decoding="async" alt="..."></picture>'
  actions:
    - text: Try it in Docker
      link: '#try-it-now'
      icon: rocket
    - text: Install
      link: start/install/
      icon: download
      variant: minimal
---
```

Starlight's `docsSchema()` also supports the standard fields not currently used (`sidebar.label/order/hidden/badge`, `tableOfContents`, `editUrl`, `lastUpdated`, `draft`, `slug`, `head`, `banner`). Sidebar label differs from page title on home only ("What is scoot" in sidebar vs `knocks your windows sideways.` title).

---

## 3. Sidebar / navigation shape

**Fully manual sidebar** in `astro.config.mjs` (no `autogenerate`, no frontmatter ordering): **14 groups, 84 slug-linked pages + 1 link entry** (`{ label: 'Design lab', link: '/lab/' }`, an external static app not in the collection, not in llms/search).

Shape (from config comments and items):
1. **Start** (5): What is scoot (`index`), Install (`start/install`), Use the binary cache, First run, Build your desktop.
2. **The scoot desktop** (17): Desktop profile, Look and theme, Idle and lock, Notifications, Clipboard, Launcher, Screenshots and sharing, Sound and brightness, Night light, Privilege prompts and keyring, Terminal/files/media, WiFi and Bluetooth, Hardware keys, Power, Displays, Login screen, Input method.
3. **Looks** (2): Pick and apply (`looks`) + Design lab link (`/lab/`).
4. **scoot** (13): Overview, Configure, Layout, Appearance, Outputs, Keybindings, Windows, Backends and rendering, XWayland, Remote desktop, Theming, Protocols, Troubleshooting.
5. **scoot msg / IPC** (6): Overview, Requests, Actions, Events, Screenshots, Troubleshooting.
6. **scootbar** (6): Overview, Configure, Modules, Theming, CLI reference, Troubleshooting.
7. **scootbg** (9): Overview, Images and color, Outputs, Wallpaper from a link, Restore, Transitions, A wallpaper per workspace, CLI reference, Troubleshooting.
8. **scootlaunch** (5): Overview, The panel, The look picker, CLI reference, Troubleshooting.
9. **scootnotify** (5): Overview, Configure, Notification center, CLI reference, Troubleshooting.
10. **scootgreet** (3): Overview, The login screen, `scootgreet login`.
11. **scootlock** (1): Overview.
12. **Agents & webtop** (2): Agents, Webtop.
13. **Troubleshooting** (1): Symptom index (`troubleshooting`).
14. **Reference** (10): Reference hub, Look format, Look targets, Builds and renderers, Nix flake reference, Versions and compatibility, Releases, Cut a release, Package scoot offline, Generated CLI pages.

Ordering logic:
- Cross-cutting Start first, then the primary desktop path, then each app in a consistent shape (`overview → configure → layout/reference → troubleshooting`), then Agents & webtop, Troubleshooting, Reference hub. Looks sits between desktop and scoot; order is editorial, not alphabetical.
- Slugs nest under app (`scoot/keybindings`, `msg/requests`, `reference/look-format`).
- Each group has one matching `starlightLlmsTxt` `customSets` entry.
- Group/section order is not encoded in content; adding a page requires editing `astro.config.mjs` sidebar, maybe `promote`, maybe `customSets` (`README.md` checklist).

Example entry:

```js
{
  label: 'Start',
  items: [
    { label: 'What is scoot', slug: 'index' },
    { label: 'Install', slug: 'start/install' },
    ...
  ],
},
```

---

## 4. Landing page (`site/src/content/docs/index.md`)

- Starlight `template: splash`, `pagefind: false`.
- Hero: text title/tagline, custom `<picture>` art in `hero.image.html` (AVIF + WebP + JPG fallback; `srcset` 960w/1440w; `sizes`; `width`/`height`; `fetchpriority="high"`; `decoding="async"`; descriptive alt), two actions (primary "Try it in Docker" anchor `#try-it-now`, minimal "Install" to `start/install/`), icons `rocket` / `download`.
- Immediately after hero, a raw HTML `<figure class="home-tour">` with `<video controls muted loop playsinline preload="none" width="1280" height="720" poster="./tour/tour-poster.webp" aria-label="...">`, WebM then MP4 sources, `<figcaption>` crediting wallpaper + commit. No `autoplay`; a small inline script starts playback only when in view and not `prefers-reduced-motion`, respects visitor pause, uses `IntersectionObserver` (source-visible JS — incompatible with ssg's zero-JS rule).
- "Try it now" section with a single `docker run` block.
- "Looks" strip: raw HTML `<div class="looks">` of linked images (`./looks/afterglow-480.webp`, `linen`, `evergreen`) with alt text, `loading="lazy"`, `decoding="async"`, captions, linking to `./scoot/theming/`.
- Desktop screenshot via Markdown image `![...](../../assets/afterglow-desktop.webp)`.
- Bullet value props, credits/licensing paragraph, links written `.md` and rewritten in HTML.
- `public/tour/tour.json` records commit + credits; `test-tour-hero.mjs` checks attributes, reduced-motion script behavior, source order, and size budgets (≤3 MB/video, ≤250 KB poster).

---

## 5. Page anatomy & UI features

Starlight defaults:
- **Header:** site title/logo + wordmark (logo image `cat-head.png` 64×64, alt), search button, social link (GitHub), theme selector (per config comments: Starlight `ThemeProvider`/`ThemeSelect` Auto/Light/Dark; stale dist shows old forced-dark markup so verify in a fresh build), mobile menu.
- **Sidebar:** collapsible `<details>` groups; current page highlighted; sidebar scroll position persisted in `sessionStorage`; hidden on mobile behind menu.
- **TOC:** "On this page" right-column desktop TOC from h2/h3 (`starlight-toc`); mobile `MobileTableOfContents`; heading anchors (`sl-anchor-link` with visually-hidden "Section titled …" text, `data-pagefind-ignore`); html `data-has-toc`, `data-has-sidebar`/`data-has-hero`.
- **Breadcrumbs:** **none** (no breadcrumb markup/config in source or dist).
- **Prev/next:** auto linear pagination at bottom of every doc page using sidebar order: `<a rel="prev">` / `<a rel="next">` with icons, classes `pagination-links print:hidden`. No numeric pagination on docs (blog-style pagination absent; no blog here).
- **Edit this page / last updated:** **none** (`editLink`, `lastUpdated`, git links not configured).
- **Print stylesheet:** Starlight `print.css`, `print:hidden` on chrome.
- **404:** custom `src/content/docs/404.md` (title "Knocked off the table", description, raw HTML terminal-bar/body, friendly copy + links to home/keybindings). No `noindex` meta observed in stale dist; canonical emitted `/404/`.

### Code highlighting
Starlight's built-in Expressive Code (client JS `ec.*.js`, CSS `ec.*.css`) configured in `astro.config.mjs`:

```js
expressiveCode: {
  themes: ['starlight-dark', 'starlight-light'],
  useStarlightUiThemeColors: true,
  styleOverrides: { borderRadius: 'var(--scoot-radius-surface)' },
  defaultProps: { wrap: true },
},
```

- Dual themes follow light/dark; frame colors use Starlight UI tokens; surface radius token.
- `wrap: true` wraps long commands on narrow screens; copy still copies the original line (copy button is JS-provided).
- Fenced titles: 94 `toml title=`, 66 `nix title=`, 8 `text title=`, 1 `ini title=`. Titles are required by gates for toml/nix (`test-snippets`, `check-nix`).
- Languages in use: `toml`, `nix`, `sh`, `text`, `ini` (plus likely `json`/`bash`; not counted if untitled).
- An `unchecked` marker exists in README conventions for intentionally-wrong snippets.

### Callouts / asides / tabs / steps / cards / shortcodes
Only MDX components from `@astrojs/starlight/components` (no custom components):
- `Tabs` + `TabItem` with `syncKey`: `start/install.mdx` (`syncKey="distro"`, labels "NixOS", "Nix on another Linux", "Any Linux", "From source"), `start/compose.mdx` (`syncKey="distro"`, labels "Debian / Ubuntu", "Fedora / openSUSE", "Arch", "Other Linux (Nix)"). Tabs are JS (`starlight-tabs`, accessible `role="tablist"`/`tab`/`tabpanel`).
- `Steps`: 6 occurrences (ordered step lists with nested fenced code).
- `Aside`: 1 occurrence, `<Aside type="tip" title="Bring your own">` in `start/compose.mdx`; Starlight styles note/tip/caution/danger.
- `LinkCard`: 1 occurrence in `start/compose.mdx`: `<LinkCard title="The two looks" description="afterglow (dark, the default) and linen (light)" href="../../scoot/theming/" />`.
- `CardGrid`/`Badge`/`Icon`/`FileTree`/`Code`/`Image`/`MarkdownContent`: not used.
- Callout-like convention outside MDX: plain blockquote `> **Symptom:** …` tinted with urgent border via CSS `:has()`, to avoid MDX and keep twins plain.
- `<kbd>` used heavily in `scoot/keybindings.md`, `desktop/keys.md`, etc.; styled as pressed keys in `custom.css` and converted to backticks in `.md` twins.
- Raw HTML accents (allowed sparingly for things Markdown can't do): hero `<picture>`, tour `<figure>`/`<video>`, looks strip `<div>`, terminal 404, and table-of-keys in Markdown.

MDX-to-twin converter (`scripts/mdx-twin.mjs` + `src/pages/[...page].md.ts`): strips imports; `Tabs/TabItem` → `### <label>` headings; `Steps` → ordered list as-is; `Aside` → `> **Type:** Title` blockquote with every line prefixed; `LinkCard` → `- [title](href) — description`; leaves fences/inline code untouched; emits explicit sentinels (`<TAG-UNCLOSED>`, `UNTERMINATED-FENCE`) so broken MDX fails the twin gate; CRLF normalized; anything else matching `<[A-Z]` fails the gate.

---

## 6. Images, assets, fonts, CSS

**Two asset roots:**
- `site/src/assets/` — content images referenced from Markdown by relative path (`../../../assets/foo.png`, `../../assets/afterglow-desktop.webp` from root docs), processed/optimized by Astro+sharp into hashed `dist/_astro/*` (e.g. `.webp` outputs). Fonts live at `src/assets/fonts/{inter-latin-wght-normal.woff2,league-spartan-latin-900.woff2}` (OFL, self-hosted, `font-display: swap`, unicode-range in CSS).
- `site/public/` — copied as-is at site root: `hero-cat-{960,1440}.{avif,webp,jpg}`, `looks/*-480.webp`, `tour/tour.{webm,mp4}`, `tour/tour-poster.webp`, `tour/tour.json`, `og-cat.jpg`, `cat-favicon-32.png`, `apple-touch-icon.png`, `install.sh`. Referenced page-relative from the home (`./looks/...`, `./tour/...`) or root-absolute from `head`.
- Content-relative Markdown images work; all images have descriptive alt text; some responsive `<picture>`/srcset only in the home hero raw HTML. No figure shortcode on reference.
- `src/styles/look-tokens.css` is **generated** by `scripts/look-tokens.py` from `looks/afterglow/look.toml`, `looks/linen/look.toml`, and scootui surface constants (`crates/scootui/src/surface.rs`). Do not edit by hand; CI fails if stale; derived text colors checked ≥4.5:1 contrast on grounds incl. aside/card tints (`scripts/test-look-tokens.py`). `custom.css` may use only those tokens (no hex/color functions/named colors) except marked "not a look color" exceptions (logo black, 404 traffic lights).
- Tokens cover spacing (`--scoot-gap 12px`, `--scoot-step 8px`, `--scoot-pad 16px`), radii (`surface 8px`, `row 8px`, `control 7px`, `window 16px`), dark "afterglow"/light "linen" palettes mapped onto Starlight `--sl-color-*` (`--sl-color-bg`, `-white`, `-gray-*`, `-accent*`, etc.), fonts, selection, focus, urgent/match.

`custom.css` notable rules:
- `:focus-visible { outline: 2px solid var(--scoot-focus); outline-offset: 2px; }`
- `kbd` pressed-key styling.
- `.starlight-aside`, `.card`, `.sl-link-card` surface radius/padding; `.card-grid` gap; sidebar links row radius; search button control radius.
- `blockquote:has(> p > strong:first-child)` → urgent left border (symptom boxes).
- Option tables: first column mono, nowrap on desktop; `<wbr>` after dots in inline code (injected post-build) disabled on desktop, enabled narrow screens; responsive rules for tables: 4–5 col reference tables become stacked cards (`.mtable-card`, injected post-build `data-label`s; thead visually hidden but still in a11y tree with explicit roles), ≥6-col matrices keep table with sticky first column and CSS-only scroll shadow cues (`background-attachment: local/scroll`); cell padding tightened on mobile.
- Hero/hero-art/tour/looks/404 terminal styling; no entrance animation to protect LCP; video fixed 16:9 box; `prefers-reduced-motion` handled by inline script; `@media (min-width: 1100px)` caps hero art to 42vh.

---

## 7. Metadata, SEO, outputs (sitemap / robots / RSS / llms / twins)

### Meta / OG / JSON-LD
- Per-page generated head (e.g. `dist/scoot/keybindings/index.html`): `<title>Keybindings | scoot</title>`, meta description (frontmatter), canonical `https://www.scoot.sh/scoot/keybindings/`, `og:title`, `og:type=article`, `og:url`, `og:locale=en`, `og:description`, `og:site_name=scoot`, custom `og:image=https://www.scoot.sh/og-cat.jpg`, `og:image:alt`, `twitter:card=summary_large_image`, favicons + apple-touch-icon, `<link rel="sitemap" href="/sitemap-index.xml">`, generator metas.
- `head` in config adds theme-color pairs for dark/light media (`#15131a` / `#f5f1f4`), apple-touch-icon with `${base}`, OG image absolute `${site}og-cat.jpg` + alt, twitter card. (Stale dist shows old single `theme-color #000000`; trust config for current.)
- **No JSON-LD on any page** (zero `application/ld+json` in `dist/`), no Twitter site/handle, no `og:image` per page.
- HTML `lang="en" dir="ltr"`; no hreflang/alternates (single locale).
- 404: title/description/canonical in stale dist, no robots noindex.

### Sitemap / robots / RSS
- Sitemap: Starlight-generated `sitemap-index.xml` + `sitemap-0.xml` (`<loc>` per page; absolute URLs). Linked via `<link rel="sitemap">`.
- `robots.txt`: **absent** (not in `public/`, not in `dist/`, no config).
- RSS/Atom: **none** (docs site only, no blog/feed).
- Design lab (`/lab/`) is built separately and copied to `dist/lab/` after `astro build`; intentionally not in sitemap? (sitemap is generated by Astro before copy, so no `/lab/`), not in Pagefind, not in llms sets, not in check-assets until after copy (it then checks its assets).

### llms.txt surface (`starlight-llms-txt`)
Config (`astro.config.mjs` `plugins: [starlightLlmsTxt({ ... })]`):
- `projectName: 'scoot'`, `description`, `details` (task-first guides + per-app references; commands in fenced blocks; nothing meaningful only in an image), `promote: ['index','start/install','start/binary-cache','start/first-session','start/compose','desktop','scoot/keybindings']` (selects/pushes pages in the small/abridged bundle).
- `customSets`: one per sidebar group with `{ label, paths, description }`, e.g.:

```js
{
  label: 'scoot',
  paths: ['scoot', 'scoot/**'],
  description: 'The scoot compositor: configure, keybindings, backends, theming, protocols.',
},
```

- Outputs in stale dist: `/llms.txt`, `/llms-full.txt`, `/llms-small.txt`, and per-set `/_llms-txt/<label-slug>.txt` (`start.txt`, `the-scoot-desktop.txt`, `looks.txt`, `scoot.txt`, `scoot-msg--ipc.txt`, `scootbar.txt`, `scootbg.txt`, `scootlaunch.txt`, `scootnotify.txt`, `agents--webtop.txt`, `troubleshooting.txt`, `reference.txt`; current config would add `scootgreet`, `scootlock`).
- `llms.txt` shape: `# scoot`, `> description`, details paragraph, `## Documentation Sets` listing absolute URLs for Abridged (`llms-small.txt`), Complete (`llms-full.txt`), and each set with its description, then `## Notes` ("complete documentation includes all content...", "automatically generated from same source").
- Config comments: `site` must be absolute because bundle links are full URLs; `base` must match `site`'s path because plugin builds URLs from `new URL(base, site)`; otherwise links point to domain root. `llms.txt`, `llms-full.txt`, `llms-small.txt` include every page by `# <title>` heading (gate-enforced).
- The plugin has no per-page Markdown, hence the custom twin route.

### Per-page Markdown twins (`src/pages/[...page].md.ts`)
- `import.meta.glob('../content/docs/**/*.{md,mdx}', '!**/_*.{md,mdx}', { query: '?raw', import: 'default', eager: true })` — drafts `_*` excluded to mirror `docsLoader`.
- `GET` route: `slugOf(path)` strips `src/content/docs/` and `.mdx?`; `GET` returns `text/markdown; charset=utf-8`, 404 for unknown.
- Twin body:

```ts
return `# ${title}\n\n${description}\n\n${body}\n`;
```

  where frontmatter is stripped, body trimmed, `.mdx` converted via `mdxToTwinMarkdown`, and `<kbd>X</kbd>` → `` `X` ``. Raw `.md` body is preserved byte-for-byte (so source `.md` links and fenced code stay).
- Output paths: `/index.md`, `/404.md`, `/scoot/keybindings.md`, etc.; mirrors page tree exactly (nested).
- `mdLinksToPages()` Astro integration (`scripts/md-links.mjs`) runs at `astro:build:done`: rewrites relative `.md` hrefs **only in `dist/**/*.html`** to page URLs (`foo/bar.md` → `foo/bar/`, `index.md` → `./`, preserving `#`/`?`; self-links stay on page; 404 relative to root; relative href computed so base path works). Deliberately post-build, not remark/rehype, because llms bundles render through the same markdown pipeline and agents should keep following `.md` links; twins keep `.md` links. Links escaping docs tree stay untouched so `check-md-links` fails loudly.
- Wording for agents (`agents/index.md`): the docs as plain Markdown, llms.txt sets, `--help --json` machine-readable CLI, headless IPC loop; `reference/cli.md` describes `--help --json` `schema_version` and exit codes.

### HTML-only post-build transforms (`scripts/wbr-code.mjs`)
- `wbrDottedCode()` inserts `<wbr>` after intra-token dots in inline `<code>` (outside `<pre>`, scripts, styles, comments, nested-markup spans); inert on desktop, wraps at dots on narrow screens; contributes no characters so copy/paste, Pagefind text, screen readers, heading slugs unchanged; twins/llms untouched.
- `tableCardLabels()` adds `data-label` + explicit ARIA roles for 4–5 column reference tables for mobile card stacking; HTML-only, no text change.
- Rationale repeated in comments: keep twins and llms bundles byte-identical to HTML transforms (checked by `check-llms` pins).

---

## 8. Search

- **Pagefind** (Starlight default; no custom Pagefind config, no Algolia, no external search). Static index emitted at `dist/pagefind/` (`pagefind.js`, `pagefind-ui.js`, `pagefind-ui.css`, `pagefind-component-ui.*`, `wasm.en.pagefind`, `wasm.unknown.pagefind`, per-language `en_*.pf_index`, `fragment/en_*.pf_fragment`, `pagefind-entry.json` with `"version":"1.5.2","languages":{"en":{"hash":"...","wasm":"en","page_count":77}}`). Built at post-build by Starlight.
- UI: header `<site-search>` button with `aria-label="Search"`, `aria-keyshortcuts="Control+K"`, inline script swaps to `⌘` on Mac and sets `Meta+K`; `Search.astro...js` opens modal; keyboard shortcut; `pagefind: false` on home excludes it from index (stale dist: 77 pages, not 85 — reflects older build).
- ssg v2 contract only specifies `search-index.json` (deterministic JSON of posts/pages/docs with title/url/permalink/kind/description/excerpt/tags/date/reading_time/text raw markdown override) and listing it in llms.txt Feeds. There is **no client search UI** in contract and ssg forbids executable JS (only JSON-LD `<script>` allowed).

---

## 9. Dark/light, accessibility patterns

- **Dark/light:** two product looks: dark `afterglow` (default), light `linen`; generated tokens map both palettes onto Starlight color vars; code themes paired dark/light; config comments say Starlight follows OS preference via `ThemeProvider` and lets visitor pick Auto/Light/Dark in header; mobile browser chrome uses theme-color meta per scheme; selection colors; focus ring; logo card stays black in both themes.
- **Accessibility:**
  - Skip link (`sl-skip-link`, "Skip to content"), `<header>`, `<nav aria-label="Main">`, main landmark, sidebar `<nav>`, search button `aria-label` + `aria-keyshortcuts`, social icon `<span class="sr-only">GitHub</span>` + SVG `aria-hidden="true"`, theme select labelled.
  - One h1 per page; headings get anchor links with `sr-only` "Section titled …"; TOC labelled "On this page"; `rel="prev"`/`rel="next"`; current sidebar item visually highlighted (Starlight).
  - `:focus-visible` 2px ring everywhere; `prefers-reduced-motion` respected by tour video script; video has `controls`, `muted`, `loop`, `playsinline`, no `autoplay`, `preload="none"`, poster, descriptive `aria-label`, figcaption credits.
  - Images all have descriptive alt text; SVG icons decorative `aria-hidden`; `kbd` semantic; `<details>` for sidebar groups; `<aside>` callouts via Starlight.
  - Tables: responsive strategies preserve semantics (`role=table/row/cell`, thead visually hidden with clip-path not display:none; `<wbr>` dots; sticky first column; no page horizontal scroll; scroll cue CSS only).
  - Print stylesheet; no entrance animations (LCP); inline code wrap.
  - No automated a11y audit (axe/Lighthouse) found; `test-look-tokens.py` enforces 4.5:1 contrast for derived tokens. No HTML validator gate; JS-dependent UI (search modal, tabs, theme select, sidebar state) is inherent to Starlight.

---

## 10. Versioning, i18n, edit links, redirects

- **Versioning:** none on the site (no docs versions, no version switcher). `reference/versions.md` is product version/compat documentation only.
- **i18n:** none (`lang="en"`, no `locales`, no translations).
- **Edit this page / git source links / last updated:** not configured (Starlight supports `editLink`, `lastUpdated`; unused).
- **Breadcrumbs:** not rendered.
- **Redirects:** none in config/site (`_redirects` not present). Domain move handled via `DEPLOY_TARGET` switch + Cloudflare DNS rule / GitHub Pages custom domain notes in `site/README.md`.
- **Base path / deployment:** single switch derives site+base together:

```js
const DEPLOY_TARGET = 'www';
const { site, base } =
  DEPLOY_TARGET === 'www' ? { site: 'https://www.scoot.sh/', base: '/' }
  : DEPLOY_TARGET === 'apex' ? { site: 'https://scoot.sh/', base: '/' }
  : { site: 'https://scoot-sh.github.io/scoot/', base: '/scoot/' };
```

  `nix/docs-site.nix` builds offline with `fetchPnpmDeps` (hash pinned; x86_64-linux only due to hash), `pnpmConfigHook`, runs `pnpm build`, copies design lab into `dist/lab`, then runs gates (`pnpm check`, `check-lockfile`, `check-md-links`, `test-check-md-links`, `check-assets`, `test-check-assets`, `test-snippets`, `test-snippet-names`, `test-mdx-twin`, `test-nix`, `test-tour-hero`). `src` filter excludes `node_modules` and stale `dist`. `.github/workflows/docs-site-deploy.yml`: push to `main` on docs-relevant paths (`site/**`, `nix/docs-site.nix`, `lab/**` except md, `looks/**`, example config files, `nix/design-lab.nix`, workflow) or `workflow_dispatch`; Ubuntu + Determinate Nix; `nix build -L --out-link site-out .#docs-site`; upload Pages artifact; deploy job with `pages: write`/`id-token: write`, concurrency group `docs-site-pages`, `cancel-in-progress: false`.
- `public/install.sh` is served at `/install.sh` and tested by `scripts/test-install.sh` against a fake release tree; `test-snippets` reads `cli-help/` and `config-keys/` generated by Rust tests (`SCOOT_UPDATE_SITE=1 cargo nextest run --workspace site_copy`).

---

## 11. Scripts, tests, gates (what makes it polished and hard to rot)

| Gate / script | What it enforces |
| --- | --- |
| `scripts/check-llms.mjs` | `llms.txt`, `llms-full.txt`, `llms-small.txt` exist; `llms.txt` links both full/small; every non-`_` source page appears in full **and** small bundles by `# <title>`; every page has non-empty `dist/<slug>.md` twin; `.mdx` twins contain no JSX (`<[A-Z]`, fenced/inline code exempt; unterminated fence/unclosed wrapper findings line-numbered); every `.md`/`.txt` link in sources resolves (relative to source page; root-absolute to `dist/`); absolute `.md`/`.txt` links in bundles/sets resolve in `dist/`; every `_llms-txt/*.txt` set matches ≥1 page. |
| `scripts/check-md-links.mjs` | After build: no built HTML page links a raw `.md` twin; every rewritten relative page link resolves to a `dist/` page; every `#fragment` (page link or in-page) matches an `id` in target built HTML (rendered ids, so slugger/explicit anchors/duplicate `-1` are right); external links out of scope. Exports `checkLinks(dist)`; fixture tests in `test-check-md-links.mjs` (broken/ok fixtures) prove it can fail. |
| `scripts/check-assets.mjs` | Every CSS `url()` (in CSS, `<style>`, `style=""`) and every HTML `src`/`href`/`srcset`/`poster` naming an asset exists in `dist/`; base-aware (infers base from `/_astro/` prefix); handles srcset lists/poster; skips `.md` twins, `.txt` bundles, feeds, page links, external/data URLs. Fixture tests (`test-check-assets.mjs`) with missing font/image/video. |
| `scripts/test-snippets.mjs` + `snippet-names.mjs` | All fenced blocks across `.md`/`.mdx`: `toml` parses with `smol-toml`; `sh` passes `bash -n`; scoot commands in sh use real subcommands/long flags per `cli-help/`; `toml` blocks name their file and use real keys per `config-keys/`; prose bans "window manager". Fixture test `test-snippet-names.mjs`. |
| `scripts/check-nix.mjs` | Every fenced `nix` block parses (`nix-instantiate --parse`) and is titled with its file (`flake.nix`, `configuration.nix`, `home.nix`, or both). Needs `nix` binary (provided in Nix derivation). |
| `scripts/test-mdx-twin.mjs` + fixtures | Good/broken `.mdx` fixtures for converter (imports stripped, Tabs→headings, Aside→blockquote incl. multiline/multiline attrs, Steps, LinkCard, inline-code exemption, CRLF, unclosed sentinels, JSX leak detection); also compares all-sources conversion byte-for-byte. |
| `scripts/check-lockfile.mjs` | pnpm-lock resolves single copy of `@astrojs/markdown-satteri` and `@astrojs/internal-helpers` (one markdown pipeline for .md and .mdx). |
| `scripts/test-tour-hero.mjs` | Home page tour video attributes/sources/reduced-motion script/size budgets/caption credit + commit in `tour.json`. |
| `scripts/test-look-tokens.py` | `look-tokens.css` matches generated output; derived token contrast ≥4.5:1; `custom.css` uses only tokens (no raw color literals outside marked exceptions). |
| `scripts/test-install.sh` | `public/install.sh` against fake release tree. |
| `scripts/test-snippet-names.mjs`, `test-check-assets.mjs`, `test-check-md-links.mjs` | Fixture tests proving each gate catches its target failures (tests-of-tests). |
| `scripts/wbr-code.mjs`, `scripts/md-links.mjs`, `scripts/look-tokens.py` | Post-build HTML-only transforms and token generation (no JSON schema validator, no external link checker, no HTML validation, no automated a11y audit). |

The `verify` script chains build + all gates + install test; Nix build runs the same gates in sandbox. Docs README includes a **Gates** table explaining exactly when each fails.

---

## 12. What makes it easy for agents/contributors

- **`site/README.md`:** stack, machine-readable surface, "Add a page" 5-step checklist (write under `src/content/docs`, add to sidebar/promote/customSets, task-first writing rules, code fence titles/`unchecked`, `pnpm verify`), name-check regeneration command, full gates table, look screenshot instructions, Nix build notes, domain/DNS notes.
- **`site/OUTLINE.md`:** live docs map (sidebar is canonical), "Where a change is documented" table (changed thing → page), unpublished trees, brand/art/voice rules, token generation/contrast constraints.
- **`CLAUDE.md`:** "Docs land in the same PR as the feature: every new or changed config option, keybinding, CLI flag or IPC request goes on the site (`site/OUTLINE.md` maps the sections)" and references the `update-docs` skill.
- **`.claude/skills/update-docs/SKILL.md`:** audience-per-file, cut defensive constructions, evidence in PR not doc, enumerating prose → tables, relocate never drop (diff documented options/flags/keys/commands), add missing screenshots/credibility/why-switch/"not yet", verify claims against HEAD, checklist.
- **Machine-truth loops:** `cli-help/` + `config-keys/` generated from Rust tests and checked against documented snippets; fixtures for gates.
- **No `AGENTS.md`** in `site/` (project uses `CLAUDE.md` + `.claude/skills/`). No `CONTRIBUTING.md`; README/OUTLINE serve that role.

---

# Mapping to `ssg` v2 contract (`docs/roadmap-v2.md`)

Legend: **✅ covered** / **◐ partial (context exists, theme/CLI/behavior left to workstreams)** / **➕ not in v2 contract (new gap)** / **⛔ conflicts with ssg zero-JS rule or deliberate divergence**.

| Reference feature | v2 contract coverage | Gap / action |
| --- | --- | --- |
| Astro/Starlight framework, MDX, client JS (search modal, tabs, theme select, copy button, sidebar state) | ssg is static zero-JS; contract §8 theme uses templates + CSS | ⛔ not portable; replace with static/CSS equivalents or omit. Zero executable JS is an AGENTS hard rule. |
| Manual sidebar groups w/ custom labels + order, 84 pages, external `/lab/` link, sidebar label ≠ title | §6/§8 derive sections from dirs; root first, sections alphabetical by slug; pages by `order` then title; `docs_nav` has title/slug/url/pages | ➕ **section ordering/labels not controllable** (alphabetical only), no section-level label override (`desktop` → "The scoot desktop"), no `sidebar_label`, no external nav links, no hidden/unlisted page (404). Add optional frontmatter/config `docs_order`/section titles/nav override or `sidebar_label`; keep auto default. |
| Nested `section/index.md` → `/section/` (e.g. `desktop/index.md` → `/desktop/`, `msg/index.md` → `/msg/`) | §2 `load_docs`: URLs `/<docs_path>/<rel-without-.md>/`, root `index.md` → `/<docs_path>/` only | ➕/ambiguity: nested `index.md` must map to `/docs/<section>/` (not `/docs/<section>/index/`) and act as section landing + first nav item; contract should state this explicitly. Reference has 10+ section index pages. |
| Frontmatter: title/description required; `template: splash`, `pagefind: false`, `hero`; Starlight `sidebar.*`, `tableOfContents`, `editUrl`, `draft`, `slug`; no order/tags/date | §2 docs frontmatter: `url`/`slug` overrides, draft, toc, aliases, tags, order; §6 `doc_section`, `doc_section_title`, `breadcrumbs`, etc.; `toc: true` config; `search_index: true` config | ◐ covered core; ➕ per-page search opt-out (`search_index: false`/`pagefind: false` equivalent, reference excludes home from search), splash/hero/landing template, published/draft via `_` prefix convention? Contract says `draft` frontmatter; optional `hidden`/unlisted. |
| Landing/splash page with hero picture (AVIF/WebP/JPG srcset, fetchpriority), actions, video tour, looks strip, license credits | §8 offers `docs.html`/`doc.html`; docs index uses `content/docs/index.md` or synthetic | ➕ no hero/splash template, no actions/cards/feature grid, no `<picture>`/video figure, no responsive-image helper. Build a `home.html`/`splash` option or demonstrate in `examples/docs/index.md` with raw HTML; zero-JS means static poster/video with `controls` (no autoplay script). |
| TOC: Starlight desktop "On this page" + mobile collapsible | §2 TOC entries/`toc_html`/`toc` default + `toc:false`; §8 partials/toc.html in post/page/doc; `toc_html` emits `<nav class="toc" aria-label="On this page">` | ✅ core covered; ➕ heading anchor links (hover permalink + sr-only label), mobile collapsible TOC via `<details>` (zero JS), TOC active state not possible without JS, TOC `aria-current` maybe optional. Contract excludes h1 from TOC (h2..h6) — matches Starlight (h2/h3). |
| Shortcodes: callouts, tabs, steps, cards, kbd, details, figures | §2 `callout` (note/tip/info/warning/danger + title), `figure` (src/alt/caption/width/height/loading), `details` (summary), `kbd`; unknown literal; escaped attrs; URL allowlist; depth limit | ◐ core covered. ➕ **tabs** (reference uses synced distro tabs on install/compose; could be CSS-only via `<details>` or omit), **steps** (CSS counter list / `<ol class="steps">`), **cards/link-card/cards grid** (reference `LinkCard`; contract has include-with-args partials as manual route, no built-in shortcode), `badge`/`icon`/`file-tree` unused, callout aliases (`caution`/`important`; reference `tip` with title matches), `unchecked` code fence marker, `kbd` inline HTML in markdown vs shortcode; symptom blockquote styling (`blockquote:has`) already plain markdown. Ensure shortcodes run on markdown → HTML but do NOT alter search-index raw `text`/llms raw source semantics (see §7 reference lesson). |
| Code highlighting, dual theme, wrap, titles, copy button | No syntax highlighting in v2 contract (existing `src/highlight.blood`? check current); CSS/styling in §8 mentions callouts etc. not code titles | ➕ code fence `title="..."` support, language label, wrap on narrow screens, `unchecked` variant; copy button would need JS (omit or optional). Check whether current ssg `highlight.blood` already handles highlighting and use CSS tokens for light/dark. |
| Search: Pagefind static index + modal UI + Ctrl/⌘ K + pagefind opt-out | §5 `search-index.json` (entries title/url/permalink/kind/description/excerpt/tags/date/reading_time/text raw markdown), deterministic order, `search_index` config, listed in llms.txt Feeds; §6 docs included | ◐ index covered; ➕ no UI/consumer. ⛔ interactive search requires JS. Add no-JS `/search/` HTML index page (grouped by kind/section, descriptions, tags, link to JSON) and per-page opt-out; document JSON as agent/tooling surface. Keyboard shortcut/modal out of scope unless policy changes. |
| Images: processed content-relative `src/assets`, public passthrough, responsive picture, self-hosted fonts, generated tokens/contrast gate | §2 figure; §8 CSS/theme + `examples/docs` static css/favicon; existing `scripts/optimize-images.sh` | ◐ figure covered; ➕ content-relative image resolution for docs/pages (reference `../../../assets/...` from content dir), responsive `<picture>`/srcset helper, image asset validation, font/tokens setup guidance, contrast/token discipline; docs images in mirrors/llms should not break. |
| Metadata/SEO: canonical, description, OG/Twitter, og:image default, sitemap-index, no robots.txt, no RSS on docs, no JSON-LD on reference | ssg theme already has meta/OG/JSON-LD; §6 docs routes in sitemap; AGENTS requires one h1/meta/canonical/skip link/focus/dark+light; all pages JSON-LD | ✅ mostly existing; ➕ docs-specific `TechArticle`/`BreadcrumbList` JSON-LD (new for ssg docs), `og:image` default, `twitter:card`, per-scheme `theme-color`; canonical for docs + noindex for 404 (reference missing—do better); sitemap for docs routes covered; alias redirects to `_redirects` covered better than reference. |
| llms surface: llms.txt + llms-full.txt + llms-small.txt, per-section `_llms-txt/<set>.txt`, promote list, absolute URLs, `## Documentation Sets` | §5/§6: `llms.txt` with separate `## Docs`, `llms-full.txt`, docs markdown mirrors, search-index in Feeds, docs aliases to `_redirects`; `docs_title`/`docs_description`; `site.has_docs/docs_url` | ◐ covered basic; ➕ **llms-small.txt** (abridged/promote selection), **per-section llms bundles** (`/_llms-txt/<section>.txt`) linked from llms.txt, explicit `## Documentation Sets` / `## Feeds` shape, absolute site URLs honoring base path; gate that every doc appears in llms-full and mirror. Contract does not mention mirrors content format: adopt `# Title\n\nDescription\n\n<body>` with frontmatter stripped, raw `.md` body, `<kbd>` → backticks, `text/markdown` static files. |
| Per-page `.md` twins at `/<slug>.md` incl. `/index.md`, `/404.md`; `.md` source links kept in twins/llms, rewritten in HTML only; MDX flattening | §6 docs markdown mirrors; no mention of link rewriting or twin format; ssg source markdown likely `.md` only (no MDX) | ➕ define mirror URLs exactly (root `/docs/index.md`? or `/docs.md`? reference home is `/index.md`), link format in mirrors/HTML, stripping frontmatter/shortcodes conversion (shortcodes in reference twins stay generated from source; ssg docs with shortcodes should perhaps keep shortcodes or expand? decide and gate). Add coverage gate. |
| Breadcrumbs, prev/next docs pager, edit link | §6 context `breadcrumbs`, `prev_doc`, `next_doc`; §8 `doc.html`/`docs-sidebar.html`; §3 pagination for blog/tag only | ✅ context covered (reference actually lacks breadcrumbs and edit links); ensure theme renders `<nav aria-label="Breadcrumb">`, `rel="prev"/"next"` pager with `aria-current` docs nav; do not confuse docs pager with numeric pagination partial. Optional `edit_url` config + `repo` link low priority (reference doesn't have). |
| Versioning / i18n | none in reference, none in contract | Not needed for v2; note as future (`docs_versions`/`locales` out of scope). |
| Base path / deploy / redirects / Nix offline build | ssg has Nix flake, `nix build`, `nix flake check -L`; contract acceptance; site config `base_url` exists presumably | ◐ no v2 gap; ➕ deploy docs recipe (site+base coupled, absolute `llms.txt` URLs base-aware, pages-relative links in docs), alias redirects covered by `_redirects` (better than reference); test base-path builds in gates. |
| Gates/tests: link+fragment check, asset check, llms coverage/twin/JSX, snippet validation, nix parse, token contrast, fixture tests-of-tests | §9 acceptance gates: blood check/test/lint, nix build/flake check, HTML audit (one h1, JSON-LD parses, zero scripts, no broken internal links, TOC anchors, pagination, sidebar links), agent-browser e2e + screenshots | ◐ acceptance is manual/audit + Blood tests; ➕ ship an automated built-site validator (`ssg check` enhancement or `scripts/check-site.mjs`-style) for internal links + fragments, missing assets (CSS url/src/srcset/poster), duplicate ids, one h1, JSON-LD parse, zero executable scripts, alt text, llms/mirror/search-index coverage, TOC anchors, sidebar links; fixture tests proving gates fail. Reference has no snippet validation analog; optional `ssg check` content lint (frontmatter title/description, duplicate slugs, code fence titles for yaml/toml/sh? overkill). |
| Wording/style rules (`window manager` banned, color spelling), outline/audit maps | Not in contract | ➕ optional docs lint config (forbidden words, required frontmatter) and a docs authoring guide; at minimum `examples/docs` + `OUTLINE`-style map in docs/skill. |

---

# Top 10 actionable changes / additions for `ssg`

1. **Make docs navigation editorial, not just alphabetical.** Add optional section ordering/labels and a page `sidebar_label` (and nested `index.md` → `/docs/<section>/`), e.g. config `docs_nav: [{section, title, order}]`, frontmatter `sidebar_label`/`section_order`, or a `nav` list. Default stays §6 auto-order. Reference's 14 groups, per-app Overview→Configure→Reference→Troubleshooting shape, and label≠title (home "What is scoot" vs page title) cannot be expressed by `order` + alphabetical sections alone.
2. **Ship the docs layout templates + CSS** (`docs.html`, `doc.html`, `partials/docs-sidebar.html`, `partials/toc.html`, `partials/docs-pager.html`): sidebar sections with `<details>` on mobile, main content, right sticky TOC, `<nav aria-label="Breadcrumb">`, `aria-current="page"` on current sidebar item, prev/next `rel="prev"/"next"` pager, heading anchor permalinks with sr-only text, and mobile `<details>` TOC (no JS). Render `page.breadcrumbs` from contract; do not wait on a client bundle.
3. **Extend shortcodes/code blocks toward reference coverage without JS:** keep callout/figure/details/kbd; add CSS-only/`details`-based `steps` and `tabs` (or document tabs omitted), `cards`/`link-card` (or make include-with-args card partial first-class in example), callout synonyms (`caution`, `important`), and code fence `title="..."` + language label + `unchecked` + wrap on narrow screens. Style symptom blockquotes (`blockquote:has(> p > strong:first-child)`) and `kbd` in theme CSS. Ensure shortcode/fence processing only affects rendered HTML — keep raw `text` for `search-index.json` and raw markdown mirrors/llms like the reference's HTML-only transforms.
4. **Define a zero-JS search deliverable.** Keep `search-index.json`; add a generated `/search/` HTML page (template or synthetic route) listing all pages/posts/docs grouped by kind/section with title, description, tags, and link to `search-index.json`; support per-page opt-out (`search: false` / `index: false` in frontmatter) that excludes from index/sitemap/search page like reference `pagefind: false`. Link the search page in header/footer and `search-index.json` in llms.txt Feeds. Explicitly document that Pagefind-style Ctrl/⌘-K modal is not shipped because ssg output has zero executable JS (product decision if ever changed).
5. **Broaden the agent-friendly output surface to match reference parity:** add `llms-small.txt` with a `promote`-like selection, per-section `llms` bundles (e.g. `/_llms-txt/<section>.txt` or `/llms/<section>.txt`) linked from `llms.txt` under `## Documentation Sets`, ensure absolute URLs honor base path, and pin the per-page mirror shape (`# Title`, description, raw body, frontmatter stripped, raw `.md` links; `.md` source links rewritten to page URLs only in built HTML). Add a gate that every doc appears in `llms-full.txt` and has a non-empty mirror (and in `llms-small` under configured promote set).
6. **Automate the acceptance HTML audit as a real gate** (extend `ssg check` or ship a built-site checker): internal links + `#fragment` ids, base-aware missing assets (`src`/`href`/`srcset`/`poster`/CSS `url()`), duplicate ids, exactly one `<h1>`, meta description/canonical, JSON-LD parses, **zero executable `<script>`** (only `application/ld+json`), all images have alt, TOC anchors resolve, docs sidebar/pager links resolve, mirrors + search-index + llms coverage, no `.md` links leaked into HTML. Add fixture tests that assert the gate fails on broken inputs (reference tests every gate with fixtures). This replaces the roadmap's manual agent-browser audit as a repeatable CI gate.
7. **Add a real docs landing/splash experience** (`template: splash`/`home` layout or `docs.html` landing support): hero title/tagline/actions, `<picture>` responsive art helper (AVIF/WebP/fallback + width/height/fetchpriority), linked feature/look image strip, and a static media figure with `controls muted loop playsinline preload="none" poster` (no autoplay JS, respects reduced motion by not autoplaying at all). Build this into `examples/docs/` home so the example is a polished showcase.
8. **Raise the theme polish level:** product-style design tokens with dark/light palettes mapped cleanly (reference's generated `look-tokens.css` + contrast checker is a strong model), `:focus-visible` ring, `kbd`, callout/aside/card/figure/details styles, light/dark code frames, responsive table modes (stacked cards for 4–5 col reference tables + sticky first column/scroll cues for wide matrices, CSS-only, semantic roles preserved), `<wbr>` after dots in long inline code, print stylesheet, self-hosted variable font optional, per-scheme `theme-color` metas. Keep it in canonical `theme/static/style.css` + minified `partials/styles.html` + copies per AGENTS.
9. **Complete docs metadata/SEO:** canonical + meta description on every doc (site fallback), OG/Twitter tags, default `og:image` + alt, `theme-color` dark/light, docs `JSON-LD` (`TechArticle`/`CollectionPage` + `BreadcrumbList`, escaped with the `<` → `\u003c` rule), sitemap includes docs/paginated routes, `_redirects` from docs aliases, and **do better than reference on 404** (`noindex`, no canonical or correct canonical, excluded from sitemap/search-index). Also make sure docs `llms` URLs are absolute with the configured base path.
10. **Make docs easy for agents/contributors to extend:** update `README.md`, `AGENTS.md`, `.agents/skills/ssg/SKILL.md`, and add a docs authoring guide (reference's `site/README.md` "Add a page" + Gates table + `OUTLINE.md` "where a change is documented" are excellent templates). Add `examples/docs` with ≥2 sections / ≥6 pages (landing + section index + components + code titles + images + TOC + breadcrumbs + pager + aliases) and verify `blood run -- build examples/docs`. Add `OUTLINE`-style page map, writing conventions (lead with task, tables for options, code fence titles, kbd, shortcodes, image alt), and regenerate any generated theme/token files from a source of truth with a stale check.

---

# Blockers / decisions / risks for ssg v2

1. **Zero-JS rule vs Starlight interactivity (biggest divergence).** Starlight's search modal (Pagefind), theme selector, synced tabs, copy buttons, sidebar scroll persistence, mobile TOC script, and home tour autoplay all use executable JS. ssg's AGENTS rule allows no executable JS (only `application/ld+json`). The v2 contract wisely specifies only `search-index.json`, no UI. Confirm product decision: ship no-JS search page + JSON index; no copy button; CSS/`<details>` tabs/TOC; OS-driven dark/light (or decide if a tiny inline theme toggle script is an exception — currently it would violate the rule). Do not silently add Pagefind-style JS to `examples/docs`.
2. **Nested index slug ambiguity in contract §2/§6.** The reference serves every `section/index.md` at `/section/`. Contract only explicitly maps root `index.md` → `/<docs_path>/`. Without clarification, implementers may emit `/docs/desktop/index/` and duplicate nav entries. Settle URL mapping and ordering of section index first in `docs_nav`, and whether nested section index contributes a synthetic section title/description.
3. **Navigation customisation is under-specified for a real docs site.** Reference has editorial group order, renamed labels, an external `/lab/` link, and hidden 404 page. Contract's alphabetical sections + `order`/title sorting can't reproduce the "Start → desktop → apps → agents → troubleshooting → reference" shape. Decide minimal extension (section order/label override, `sidebar_label`, `hidden`, maybe external links) now so theme/sidebar work isn't reworked.
4. **No user-facing search UI in v2 contract.** `search-index.json` + llms Feeds is agent/tooling-only. If human search is expected from docs mode, it conflicts with zero-JS; either accept browser Ctrl-F/search page or scope it out explicitly.
5. **Raw vs rendered markdown for mirrors/search/llms/shortcodes.** Reference twins are raw source bodies (frontmatter stripped) and llms bundles are rendered then re-markdowned; HTML-only transforms are deliberately kept out of both. ssg needs a clear rule: mirrors and `search-index.text` should be raw source (shortcodes unexpanded? or stripped?) and HTML link rewriting must not leak into Markdown outputs. Contract doesn't say; add to docs/tests.
6. **Reference `dist/` is stale; don't trust counts/runtime HTML details** (theme selector markup, Pagefind page_count 77 vs 85 sources, 12 vs 14 customSets, old Starlight/Astro versions). If exact current markup is needed, rebuild `site/` (network/pnpm install required) or rely on config/source (done here).
7. **No reference precedent for JSON-LD, RSS, robots.txt, edit links, i18n, versioning, redirects, breadcrumbs.** Those are either absent or handled outside the site. ssg's existing JSON-LD/sitemap/_redirects work already exceeds reference; don't treat their absence in reference as a reason to drop them.
8. **Reference's gate philosophy is "tests for gates."** Adopting link/asset/llms checks without fixtures risks gates that silently pass. Budget test work for fixtures; roadmapped agent-browser e2e/screenshots can supplement but not replace deterministic gates.
