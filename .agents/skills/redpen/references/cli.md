# Commands

`redpen help COMMAND` prints the options of the installed version.

| Command | Purpose |
| --- | --- |
| `redpen build [DIR] [-o OUT] [--drafts] [--hooks] [--json]` | Build a site (default `.`; output defaults to `<DIR>/public`) |
| `redpen serve [DIR] [-o/--out OUT] [-p/--port 8080] [--drafts] [--hooks] [--json]` | Live preview from memory with hot reload; writes nothing. Edits show on save, build errors show in the browser, `X-Redpen-Source` names the Markdown file. `-o OUT` builds once and serves those exact files instead |
| `redpen edit [DIR] [-p/--port 8080] [--host [ADDR]] [--allowed-hosts NAMES] [--no-open] [--hooks] [--allow-publish] [--json]` | Visual editor for people, on `127.0.0.1`; saves plain Markdown. Also arranges docs sections and changes several pages at once, with undo. In a sandbox whose port is forwarded to a web address, pass `--allowed-hosts <name>` (or `.suffix`) and give the user the printed sign-in link. Agents should edit the files directly: an open editor picks the change up |
| `redpen check [DIR] [--json]` | Validate config, templates, and content (including docs) without writing output; it fails for posts that break `post_fields`; broken links and misspelled code languages are warnings; `problems` in `--json` lists the links |
| `redpen audit [DIR] [-o OUT] [--strict] [--json]` | Audit existing built HTML output (`--strict` fails on warnings too): one `<h1>`, meta description, canonical (except 404), JSON-LD parses, no stray executable `<script>`, internal links/fragments/duplicate ids; `{ok, files, links_checked, problems, warnings}`; non-zero exit on problems |
| `redpen search <query> [DIR] [--json] [--kind post\|page\|doc] [--tag TAG] [--limit N]` | Search content locally without building; ranking title > headings > tags > description > body; `--json` → `{query, count, results}`; exits 0 on empty |
| `redpen new DIR [--json]` | Scaffold a starter site (`search_ui: true`, starter docs section, `AGENTS.md`, `CLAUDE.md`, authoring notes) |
| `redpen new post\|page\|doc "Title" [--draft] [--description TEXT] [--tags a,b] [--section SEC] [--order N] [--json] [DIR]` | Create a post/page/doc; `doc` writes docs frontmatter and honors `--section`/`--order`. The file gets today's date in the local time zone (`TZ`) |
| `redpen new section "Title" [--order N] [DIR]` | Create `content/docs/<slug>/index.md` |
| `redpen new version NAME [--from OLD] [--json] [DIR]` | Keep the present docs as version OLD and go on with NAME; see [Versions](content.md#versions-of-the-docs) |
| `redpen new translation CODE [PAGE] [--json] [DIR]` | Start a language, or copy PAGE as a draft to translate; see [Translations](content.md#translations) |
| `redpen new api FILE [--json] [DIR]` | Show the API in an OpenAPI file in the docs; see [An API](content.md#an-api) |
| `redpen list [DIR] [--scheduled] [--json]` | List posts, pages, and docs (`kind: "doc"`). `--scheduled`: only drafts that wait for their `publish_at`, soonest first |
| `redpen remove <slug\|url\|source> [DIR] [--json]` | Remove a post, page, or doc (confirm before destructive use) |
| `redpen inspect [DIR] [--json]` | Show the site, config (incl. docs keys), content metadata, tag graph, and route plan (docs/paginated routes) without writing output |
| `redpen bench [N] [--json]` | Synthetic build benchmark (default 200 posts) |
| `redpen optimize-images [DIR] [--max-width N] [--quality N] [-n\|--dry-run] [--json]` | Shrink PNG/JPEG files in `<DIR>/static/images` (or `<DIR>/static`) in place |
| `redpen update [DIR] [--check] [--yes] [--undo] [--force] [--json]` | Update redpen and the site; see below |
| `redpen update-theme [DIR] [--apply] [--diff] [-o OUT] [--all] [--json]` | Show, and with `--apply` update, templates and styles that nobody edited |
| `redpen version` / `redpen help` | Version / usage text |

`redpen edit --host [ADDR]` and `redpen serve --host [ADDR]` let other devices reach the preview. `redpen skill print [FILE]` prints this skill or one of its files, and `redpen skill install [DIR]` puts it into a site.

Exit codes: `0` success, `1` build/runtime failure, `2` usage error. With `--json`, failures print `{"ok":false,"error":"…"}` on stdout.

## Install and update

- Prebuilt install: `curl -fsSL https://github.com/steveyackey/redpen/releases/latest/download/install.sh | sh` (installs to `~/.local/bin` or `$REDPEN_INSTALL_DIR`; supports Linux x86_64 and arm64 with glibc 2.34 or later, which before 0.39 was 2.36, macOS arm64 from macOS 15). Windows x86_64, in PowerShell: `irm https://github.com/steveyackey/redpen/releases/latest/download/install.ps1 | iex` (installs to `%LOCALAPPDATA%\Programs\redpen`).
- Update redpen and a site: `redpen update` in the site asks in a terminal, which you can't answer. So run `redpen update --check` (add `--json` for every page and file), tell the person what it says, above all lost addresses and "changes in the text", and after their yes `redpen update --yes`. A `build.sh` from the deploying guide reads the version from `site.yaml`, and so does `uses: steveyackey/redpen@…` on GitHub, whose tag can stay as it is. If the site's deploy workflow names a version of redpen in another way, set it to the one that `site.yaml` names now, because an older redpen may refuse the site. Build, and let them look before it goes online. `redpen update --undo` puts the site's files back, as long as `.redpen-trash/` is there. Without `--yes` and a terminal, only redpen is updated.
- It says that the site does not build now: fix that first. It says that the site would have a new problem: nothing was changed; show the person the problem. A redirect (`aliases` in the frontmatter of a page) keeps a lost address alive.
- Nix-managed installs can't replace themselves (`nix profile upgrade redpen` / `nix flake update`), and neither can the Docker image; `redpen update` still updates the site there.
- Files of the theme that the person edited, or the theme alone: `redpen update-theme [DIR]` lists templates and styles with a newer version and writes nothing; `--apply` updates those nobody edited (old versions go to `.redpen-trash`). For edited files, show the user `--diff`, or use `-o NEW_DIR` and `git apply NEW_DIR/theme.patch`; never overwrite an edited template. If it says that `style.css` is the user's own or gone and others wait for it, write redpen's version with `-o` and add the missing rules to theirs. If it says that the site does not build now, fix that error first.

## Check a site over HTTP

1. Build the site and run `redpen audit`. It must report `ok` with zero problems: one `<h1>`, meta description, canonical (except 404), JSON-LD that parses, no executable scripts except those redpen writes or `allowed_scripts` names, internal links, assets, and fragments that resolve, no duplicate ids. It does not read mirrors, `llms*.txt`, or `search-index.json`; step 2 looks at those.
2. Start `redpen serve [DIR] -p 8080` in the background and fetch pages: `/path/` addresses, `.md` mirrors served as `text/markdown; charset=utf-8`, `/search-index.json`, `/llms*.txt`, a missing page (404), and `/search/`, which works without JavaScript.
3. With a browser, look at the sidebar, `aria-current`, table of contents, previous/next links, breadcrumbs, pagination, shortcodes, search, light and dark, focus styles, and the console.
4. Stop the server.
