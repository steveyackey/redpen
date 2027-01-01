<p align="center"><img src="site/static/pen.svg" width="280" alt="A red fountain pen drawing a red line"></p>

# redpen

redpen is a static site generator for docs, sites, and blogs, with a visual editor, written in [Blood](https://github.com/anomalyco/blood).

![The redpen editor on a dark tech blog. The page list is on the left, a post with an open insert menu is in the middle, and the settings of the post are on the right.](docs/screenshots/editor-dark.webp)

You write Markdown, in the visual editor or in your own. redpen builds a folder of plain HTML and CSS that you can upload to any static host.

**[Documentation](https://use-redpen.dev/docs/)** · [Quickstart](https://use-redpen.dev/docs/start/quickstart/) · [Releases](https://github.com/steveyackey/redpen/releases)

## Install

On macOS 15 or later (Apple silicon) and Linux (x86_64 or arm64):

```sh
curl -fsSL https://use-redpen.dev/install.sh | sh
```

On 64-bit Windows, in PowerShell:

```powershell
irm https://use-redpen.dev/install.ps1 | iex
```

With Nix:

```sh
nix profile install github:steveyackey/redpen
```

With Docker, in the directory of your site:

```sh
docker run --rm -it -p 127.0.0.1:8080:8080 -v "${PWD}:/site" ghcr.io/steveyackey/redpen edit
```

Open the link it prints. Every other command, such as `new my-site` and `build`, works the same way.

On macOS and Linux, the installer puts `redpen` in `~/.local/bin`. If your shell cannot find it, run `export PATH="$HOME/.local/bin:$PATH"` and add that line to `~/.zshrc` or `~/.bashrc`.

To update redpen and your site, run `redpen update` in the site, or `nix profile upgrade redpen` for an install from Nix. The [install guide](https://use-redpen.dev/docs/start/install/) covers fixed versions, other directories, and Docker in more detail. You can also read the install script for [macOS and Linux](scripts/install.sh) or [Windows](scripts/install.ps1) first.

## Make your first site

```sh
redpen new my-site      # a starter blog and docs site
redpen edit my-site     # write in your browser
redpen build my-site    # HTML in my-site/public, ready to upload
```

`redpen edit` runs until you press Ctrl+C. The [quickstart](https://use-redpen.dev/docs/start/quickstart/) takes you from here to a published site.

## What it does

- **Writing:** a visual editor, GitHub-flavored Markdown, highlighted code, callouts, cards, and your own components.
- **Docs:** a sidebar, breadcrumbs, a table of contents, and previous and next links, all made from your folders.
- **Blogs:** tags, topics, series, archives, related posts, pagination, and RSS.
- **Design:** a default theme for phones and desktops in light and dark mode, a few lines in `site.yaml` to make it yours, and HTML templates that you can change.
- **Search:** a search page, search on every page, and `redpen search` in the terminal.
- **Discovery:** a sitemap, structured data, social cards, `llms.txt`, and a Markdown copy of each page.
- **Checks:** `redpen audit` finds broken links, missing metadata, and accessibility problems before you publish.

## Visual editor

`redpen edit` opens your site in the browser, and you write on the real page with your own theme.

- Type Markdown shortcuts, or press `/` to insert headings, lists, tables, images, and components.
- Drop in a photo. redpen turns it upright, scales it, and removes its location data.
- Set tags, categories, dates, and addresses in the side panel. When you change the address of a published page, redpen adds a redirect.

redpen saves plain Markdown files and rewrites only the blocks that you edit. The editor stays on your computer. To open it from a phone, or through a forwarded port, use `--host` or `--allowed-hosts`; both ask for a sign-in.

Read more in the [editor guide](https://use-redpen.dev/docs/guides/editor/).

## Writing and components

A page is a Markdown file with a few settings at the top:

```markdown
---
title: "Hello"
description: "My first post."
date: "2026-12-20"
tags: [notes]
---

{{< callout type="tip" >}}
Shortcodes add callouts, figures, cards, and steps.
{{< /callout >}}
```

To make your own component, put an HTML template in `templates/components/`. You can then use it in Markdown, and the editor shows a form for its fields. Raw HTML in Markdown is escaped by default; you can enable it for content you trust.

Read more about [writing](https://use-redpen.dev/docs/guides/writing/), [shortcodes](https://use-redpen.dev/docs/guides/shortcodes/), [components](https://use-redpen.dev/docs/guides/components/), and [templates](https://use-redpen.dev/docs/guides/templates/).

## Docs sites and blogs

| You write | redpen builds |
| --- | --- |
| `content/posts/hello.md` | `/blog/hello/` |
| `content/pages/about.md` | `/about/` |
| `content/pages/index.md` | `/` |
| `content/docs/guides/install.md` | `/docs/guides/install/` |

Folders in `content/docs/` become sections. You set their order and labels in the pages themselves. A single file, `site.yaml`, holds the settings of the site.

Read more about [docs sites](https://use-redpen.dev/docs/guides/docs-sites/), [blogs](https://use-redpen.dev/docs/guides/blogs/), [themes](https://use-redpen.dev/docs/guides/theming/), and [`site.yaml`](https://use-redpen.dev/docs/reference/site-config/). [`examples/docs`](examples/docs/) and [`examples/blog`](examples/blog/) are complete sites. If you come from Astro, see [Migrating from Starlight](https://use-redpen.dev/docs/guides/migrating-from-starlight/).

## Search

- `search_ui: true` adds a `/search/` page. New sites have it enabled.
- `page_script: true` adds a search box to every page, and copy buttons to code blocks.
- `redpen search` finds pages from the terminal, without a build.

JavaScript is opt-in: pages are plain HTML and CSS until you enable one of the first two. The search page also works as a plain list. Read more in the [search guide](https://use-redpen.dev/docs/guides/search/).

## SEO and agents

Each build writes canonical addresses, social cards, structured data, a sitemap, RSS, and `robots.txt`. For agents, it also writes `llms.txt`, a search index in JSON, and a Markdown copy next to each page. In `site.yaml`, you choose whether AI crawlers may use your site for training, for search, or for both.

The commands suit agents too: most of them print JSON with `--json`, and new sites come with an `AGENTS.md`. Read more in the [SEO and agents guide](https://use-redpen.dev/docs/guides/seo-and-agents/) and the [guide for agents](docs/agent-guide.md).

## Publishing

```sh
redpen build my-site
redpen audit my-site
```

Then, upload `my-site/public` to Cloudflare Pages, GitHub Pages, Netlify, or any static host. `redpen audit` exits with an error when it finds a problem, so your CI can stop a bad deploy. The [deploying guide](https://use-redpen.dev/docs/guides/deploying/) has a setup for each host.

## Commands

| Command | What it does |
| --- | --- |
| `redpen new DIR` | Make a new site |
| `redpen new post "Title"` | Make a post; also `page`, `doc`, and `section` |
| `redpen edit [DIR]` | Open the visual editor |
| `redpen serve [DIR]` | Preview the site, and reload it when files change |
| `redpen build [DIR]` | Build the site into `public/` |
| `redpen check [DIR]` | Check settings, templates, and content without a build |
| `redpen audit [DIR]` | Check the built pages |
| `redpen search QUERY [DIR]` | Search the content |
| `redpen list [DIR]` | List posts, pages, and docs |
| `redpen remove PAGE [DIR]` | Delete a post, page, or doc |
| `redpen inspect [DIR]` | Show the settings, content, and addresses of a site |
| `redpen optimize-images [DIR]` | Shrink PNG and JPEG files |
| `redpen bench [N]` | Time a build of `N` made-up posts |
| `redpen skill install [DIR]` | Add the redpen skill for coding agents to a site |
| `redpen update [DIR]` | Update redpen and the site. It shows what changes and asks; `--undo` puts the site back |
| `redpen update-theme [DIR]` | Update the templates and styles that you have not edited |

`DIR` is the current directory unless you name another. `redpen help` lists every option, and the [command reference](https://use-redpen.dev/docs/reference/cli/) explains them.

## Contributing

You need Nix with flakes enabled. The dev shell has everything else.

```sh
nix develop                      # enter the dev shell
blood run -- serve examples/docs # run redpen from the source
blood test                       # run the tests
scripts/check.sh                 # run every check before you push
```

- [Contributing](docs/contributing.md): ways to run redpen, the project layout, and the docs site.
- [Architecture](docs/architecture.md), [testing](docs/testing.md), and [performance](docs/optimization.md): how redpen works.
- [Roadmap](docs/roadmap.md): what is planned.
- [AGENTS.md](AGENTS.md): the rules for coding agents.

Commits follow [Conventional Commits](https://www.conventionalcommits.org/). Changes on `main` collect in a release pull request; merging it makes a release for macOS, Linux, Windows, and Docker. [Releasing](docs/releasing.md) describes the steps, and the [changelog](https://use-redpen.dev/docs/reference/changelog/) lists what changed.

## License

redpen is released under the [MIT License](LICENSE).
