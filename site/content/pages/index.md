---
title: "redpen"
description: "redpen is a static site generator for docs, sites, and blogs, written in Blood."
updated: "2027-01-01"
---

{{< hero >}}
{{< hero-copy title="markdown in." accent="plain html out." >}}
redpen is a static site generator written in [Blood](https://blood-lang.org/). It can build docs, sites, and blogs from Markdown, YAML, and HTML templates. Your content is generated as plain HTML and CSS. **JavaScript is optional** within redpen templates, making search capabilities more reactive. Each page is also published in Markdown for easy agent consumption.

{{< buttons first="Get started" first_link="/docs/start/quickstart/" second="All install options" second_link="/docs/start/install/" >}}

{{< tabs label="How to install redpen" >}}
{{< tab name="macOS and Linux" group="install" open="true" >}}
```
curl -fsSL https://use-redpen.dev/install.sh | sh
```
{{< /tab >}}
{{< tab name="Windows" group="install" >}}
```
irm https://use-redpen.dev/install.ps1 | iex
```
{{< /tab >}}
{{< tab name="Nix" group="install" >}}
```
nix profile install github:steveyackey/redpen
```
{{< /tab >}}
{{< tab name="Agent" group="install" whole="true" >}}
```
Install redpen with the steps at https://use-redpen.dev/docs/start/install/index.md. Run `redpen skill print` and read what it says. Then ask me what kind of site I want, and build it with me.
```

Paste this into your coding agent. It installs redpen, reads its skill, and asks what you want to make.
{{< /tab >}}
{{< /tabs >}}
{{< /hero-copy >}}

{{< hero-picture alt="The redpen visual editor on a dark tech blog. A menu for inserting headings, lists, images, and tables is open above a picture of a circuit board, and a red pen underlines the title, The slow query." >}}

{{< hero-more >}}
Then, make a site and open the editor

```
redpen new my-site
redpen edit my-site
```

{{< small-print >}}
For macOS 15 or later on Apple silicon, Linux on x86_64 or arm64, and 64-bit Windows. Read the install script for [macOS and Linux](https://github.com/steveyackey/redpen/blob/main/scripts/install.sh) or [Windows](https://github.com/steveyackey/redpen/blob/main/scripts/install.ps1). You can also run it with [Docker](../docs/start/install.md#with-docker).
{{< /small-print >}}
{{< /hero-more >}}
{{< /hero >}}

{{< band >}}
## write on the page itself.

`redpen edit` opens your site in a visual editor. Write on the page, add your own components from a menu, and fill in a form beside them. redpen saves plain Markdown files, ready for git. [Visual editor guide](../docs/guides/editor.md)

{{< editor-clip alt="A short clip of the redpen visual editor, without sound. Someone types a sentence in a post, types a slash to insert a component, and fills in its form while the card on the page changes. Then the Markdown button shows the same post as a plain text file." caption="Type a sentence, insert a component with /, fill in its form, and look at the Markdown behind it." >}}

{{< star >}}
redpen is free and open source. A star helps other people find it.
{{< /star >}}
{{< /band >}}

{{< band >}}
## what you get. {#what-you-can-build}

{{< features >}}
{{< feature icon="layers" >}}
### [Docs from folders](../docs/guides/docs-sites.md)

Folders become sections. The sidebar, breadcrumbs, table of contents, and previous/next links are made for you, and frontmatter sets order and labels.

```
content/docs/guides/theming.md
/docs/guides/theming/
```
{{< /feature >}}

{{< feature icon="rss" >}}
### [Blogs](../docs/guides/blogs.md)

Build once, and automatically create posts with tags, topics, yearly archives, pagination, related posts, series, drafts, and RSS.

```
redpen new post "Hello, world" my-site
/blog/hello-world/
```
{{< /feature >}}

{{< feature icon="code" >}}
### [Your own templates](../docs/guides/templates.md)

Every part of the default theme is a small file you can replace. Write HTML templates with inheritance, loops, and filters, and components that the visual editor can insert.
{{< /feature >}}

{{< feature icon="bolt" >}}
### [Fast builds](../docs/guides/performance.md)

Each template is parsed once and each file is written once, so a typical doc site builds in under a second.
{{< /feature >}}

{{< feature icon="list" >}}
### [A check before you publish](../docs/reference/audit.md)

`redpen audit` finds broken links and anchors, missing assets, duplicate ids, and invalid JSON-LD. It exits non-zero on a problem, so CI can block the deploy.
{{< /feature >}}
{{< /features >}}
{{< /band >}}

{{< band panel="true" >}}
## one theme, any look.

A new site looks finished, in light and dark mode, on a phone and on a desktop. Then change a few lines in `site.yaml` to make it yours. These are all the same site.

{{< tabs label="Looks" >}}
{{< tab name="Default" group="look" open="true" >}}
{{< look picture="default" alt="A documentation home page in the default look: black text on white, blue buttons, and a search box in the top bar." >}}
```yaml title="site.yaml"
theme:
  scheme: auto
```
{{< /look >}}
{{< /tab >}}
{{< tab name="Editorial" group="look" >}}
{{< look picture="editorial" alt="The same page with serif headings on warm paper white, and rust-colored buttons with small corners." >}}
```yaml title="site.yaml"
theme:
  accent: "#b4532a"
  gray: warm
  heading_font: serif
  corners: small
```
{{< /look >}}
{{< /tab >}}
{{< tab name="Friendly" group="look" >}}
{{< look picture="friendly" alt="The same page with rounded letters, a centered headline, and round purple buttons." >}}
```yaml title="site.yaml"
theme:
  accent: "#7c3aed"
  gray: cool
  font: rounded
  corners: large
  hero: center
  nav_align: center
```
{{< /look >}}
{{< /tab >}}
{{< tab name="Terminal" group="look" >}}
{{< look picture="terminal" alt="The same page in dark mode with fixed-width letters, square corners, and green buttons." >}}
```yaml title="site.yaml"
theme:
  accent: "#22c55e"
  scheme: dark
  font: mono
  corners: none
  posts: list
```
{{< /look >}}
{{< /tab >}}
{{< /tabs >}}

[Theming guide](../docs/guides/theming.md)
{{< /band >}}

{{< band split="true" >}}
{{< column >}}
## the same content, for agents.

redpen also makes your site easy for AI agents to read. Each build creates a Markdown copy of every page, and an `llms.txt` file that lists them. You choose which pages to include in `llms.txt`.

[SEO and agents guide](../docs/guides/seo-and-agents.md)
{{< /column >}}

{{< outputs >}}
{{< output name="Pages" files="docs/guides/templates/index.html" >}}
{{< output name="Markdown" files="docs/guides/templates/index.md" >}}
{{< output name="For agents" files="llms.txt, llms-full.txt, llms-small.txt" >}}
{{< output name="Search" files="search-index.json" >}}
{{< output name="Feeds" files="feed.xml, sitemap.xml, robots.txt" >}}
{{< output name="Hosting" files="_headers, _redirects" >}}
{{< /outputs >}}
{{< /band >}}

{{< band split="true" >}}
{{< column >}}
## publish anywhere.

Publish your static site as a folder that can be uploaded to Cloudflare Pages, GitHub Pages, or any static host.

{{< buttons first="Get started" first_link="/docs/start/quickstart/" second="Deploying guide" second_link="/docs/guides/deploying/" >}}
{{< /column >}}

{{< install >}}
Build the site, then check it

```
redpen build my-site
redpen audit my-site
```
{{< /install >}}
{{< /band >}}
