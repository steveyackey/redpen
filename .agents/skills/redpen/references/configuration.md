# Configuration (`site.yaml`)

| Key | Default | Notes |
| --- | --- | --- |
| `title`, `description`, `author`, `language` | `"My Site"`, `""`, `""`, `"en"` | Site metadata and `<html lang>` |
| `base_url` (or `url`) | `""` | Absolute address of the site, e.g. `https://example.com`, or `https://example.com/team/` for a site under a path (GitHub project pages). Write addresses from the top of the site (`/about/`); the build adds the path to those that lead to a page or file, also in old and custom templates. Scripts are left alone |
| `posts_dir` / `pages_dir` | `content/posts` / `content/pages` | Markdown collections |
| `docs_dir` | `content/docs` | Docs collection root; docs mode activates when it has Markdown |
| `templates_dir` / `static_dir` / `output_dir` | `templates` / `static` / `public` | Paths relative to site root |
| `languages`, `ui` | none | Languages of the site, the main one first: `[en, de]`, or `{code: de, name: Deutsch}`. Let `redpen new translation` write it; see [Translations](content.md#translations). `ui` changes words of the theme on such a site; for one language, `languages: [de]` turns them on |
| `redpen` | none | The release the site was last updated to. Only `redpen update` changes it: don't raise or delete it to get a build through, update redpen instead. A deploy workflow needs this version or a newer one; on GitHub, `uses: steveyackey/redpen@v0.39.0` installs this one |
| `hooks` | none | Programs to run before and after a build; see [Hooks](#hooks) |
| `blog_path` | `blog` | URL prefix for posts and the blog index; empty disables the blog index |
| `blog_title` | `Blog` | Synthetic blog index title |
| `docs_path` | `docs` | URL prefix for docs pages |
| `docs_title` | `Docs` | Docs index title / site docs label |
| `docs_sidebar` | `auto` | `full` lists every page in every sidebar; `section` lists only the current section's pages and links the others; `auto` is `full` up to 60 visible docs, then `section` if the templates use `section.collapsed` |
| `docs_versions` | none | Versions of the docs, the current one first: `["2.0", "1.0"]`. Older ones are in `content/docs-versions/<name>/`. Let `redpen new version` write it; see [Versions](content.md#versions-of-the-docs) |
| `docs_description` | `Documentation` | Fallback docs index description |
| `edit_url` | none | "Edit this page" on docs pages: where the repository is edited, with the folder of the site at the end, such as `https://github.com/you/app/edit/main/website/`. In frontmatter, another address or `false`, for example on pages that a hook writes |
| `feed_path` | `feed.xml` | Empty disables the feed |
| `excerpt_length` | `240` | Auto-excerpt length in bytes |
| `drafts` | `false` | Include drafts in builds |
| `posts_per_page` | `10` | Blog/tag page size (`0` disables splitting) |
| `paginate_tags` | `true` | Paginate tag and category pages too |
| `tags_path` | `tags` | Where tag pages are; `tag` keeps WordPress addresses |
| `categories_path` | empty | Makes category pages there, such as `category`; needs `category.html` |
| `related_count` | `3` | Related posts shown on a post page |
| `toc` | `true` | Build TOC from `h2`–`h6` headings |
| `search_index` | `true` | Write `/search-index.json` |
| `search_ui` | `false` (true in scaffold/examples) | Emit `/search/` page with one small inline enhancement |
| `page_script` | `false` | One deferred script: search panel on every page, copy buttons, and **Edit this page** for who came from the editor at edit.use-redpen.dev after a Publish (0.41; readers never see it; `#redpen-edit:` at the end of an address removes it) |
| `allowed_scripts` | `[]` | Script files that `redpen audit` accepts besides redpen's own: `/js/tabs.js` or full `https://` addresses. Never inline code |
| `fingerprint` | not set | Pages load CSS, JS, icons, and images with a version that follows the content (`/style.css?v=HASH`), so a changed file with the same name reaches readers; never write such versions by hand. Not covered: files that a stylesheet names, modules, fonts, and videos: rename those when they change. `false` turns it off. `true`: from `/_assets/` under content-hashed names, cached for a year via `_headers` |
| `phone_images` | `true` | Builds make copies of wide images for phones (828 and 1320 pixels) in `/_assets/` of the output, never in `static/`. Images with a class, id, style, or `data-` attribute of their own get none; a script that changes `src` of another image must remove its `srcset`. `false` turns it off |
| `sitemap`, `robots`, `llms`, `markdown_mirrors`, `headers_file` | `true` | Toggle generated outputs |
| `allow_ai_crawlers` | `true` | `false` disallows AI crawlers in `robots.txt`; `allow_ai_training` and `allow_ai_search` override it for one kind |
| `image`, `image_alt` | `""` | Social card for pages without their own |
| `allow_raw_html` | `false` | Raw HTML in all Markdown for this build (security: trusted content only; prefer per-page `raw_html: true`/shortcodes) |
| `formulas` | `false` | `true`: `$x$` in text and `$$x$$` on lines of its own are TeX, drawn without a script. Then write `\$` where a dollar sign of the text could pair up with another, as in `$5 or 10$`, and `\|` for a `|` of a formula in a table. Android has no font for formulas: the docs say how to add one |
| `diagrams` | `false` | `true`: code in the language `mermaid` is drawn without a script: `flowchart`, `sequenceDiagram`, `stateDiagram-v2`, `classDiagram`, `pie`. Other kinds, and `click`, `linkStyle`, or `classDef` in a class diagram, stop the build. Colors come from the theme |
| `topics` | `[]` | Topic groups `{slug, name, tags: [str]}`; adds `topics` context and `/topics/` + `/topics/<slug>/` routes when templates exist |
| `organization` | none | For a company, club, or project: a name alone, or `name`, `url`, `logo` (112 by 112 pixels or more), `same_as` (full addresses of its profiles). Goes into the data for search engines. Ask for the profiles; don't guess them |
| `authors` | none | People who write posts; see [Authors and required fields](#authors-and-required-fields) |
| `post_fields` | none | Fields that every post has, which are required, and what they may be; see the same part |

Unknown keys are preserved and exposed to templates as `site.<key>`.

The keys that set the look (`theme`, `nav`, `links`, `footer`, `logo`, `icon`) are in **Change the look** in `SKILL.md`.

## Authors and required fields

```yaml
authors:
  - name: Ann Lee               # as posts write it: author: Ann Lee, or [Ann Lee, Bob Ray]
    image: /images/ann.jpg      # optional, like url; other keys are for templates
    url: /about/ann/
    same_as: https://github.com/annlee   # or a list: profiles elsewhere, for search engines
post_fields:                    # posts only, not pages or docs
  author:
    required: true              # its values are the names in authors
  category:
    required: true
    values: [News, Guides]
```

- `redpen check` fails for a published post that breaks these rules, and names up to five files for each fault. `build`, `serve`, and `edit` go on without a word, so run `check` before you finish, and have the deploy workflow run it before `build`.
- When `check` says that a value is missing, look for it in the post or ask. Don't make up an author, and don't take a rule out of `site.yaml` to get a `check` through.
- `redpen new post` writes an empty line for each field: fill it.
- When a site gets such a rule later, all older posts have to follow it. Find out what they have before you add it.

## Hooks

Programs that run before and after a build, for what redpen has no feature for (Tailwind, pages from code, a PDF). Use redpen's own features first.

```yaml
hooks:
  before_build:   # also in serve and edit, at the start and after each change
    - npx @tailwindcss/cli -i styles/site.css -o static/site.css
  after_build:    # only after a real build; {output} is the output folder
    - node scripts/pdf.mjs {output}
```

- **You can't answer the question** that redpen asks in a terminal, so every `build`, `serve`, and `edit` of such a site stops or leaves the hooks out until you pass `--hooks`. Read the commands and the scripts they call first, and ask the person before you run ones that neither of you wrote. A deploy workflow needs `--hooks` too.
- One line per hook, in a list with dashes. There is no shell: put pipes, `&&`, and variables in a script and call that.
- A file that a hook writes is overwritten at the next run. Change its source or the script, not the file.
- redpen watches content, templates, `static/`, `site.yaml`, and files that a command names, not what those import. After a change to a script, touch a page or start again.
- A part that reacts to the reader, or an animation, written in Blood with blood-web, Blood UI, or a library such as SerumUI: follow <https://use-redpen.dev/docs/guides/blood-components/>. It is experimental, so say that to the person first. Don't edit what its hooks make: a component with `Made by templates/islands` in it (change `templates/islands/`), `static/blood-ui/`, and `templates/partials/blood-ui.html` (change `templates/blood-ui/`).
- Reference pages from the comments in Go, .NET, or TypeScript code: follow <https://use-redpen.dev/docs/guides/code-docs/>, which has tested commands and a script to copy. Don't edit pages with `made_from_code: true`; change the comment in the code.
- Tailwind: import only `tailwindcss/theme` and `tailwindcss/utilities`, because the theme has its own reset, name `../content` and `../templates` with `@source`, and load the result with `theme: css: [/site.css]`.
- Changing a file with a hash in its name in `after_build` fails the build. Do it in `before_build`.
