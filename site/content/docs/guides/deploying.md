---
title: "Deploying"
description: "Put your site online with Cloudflare, GitHub Pages, Netlify, Vercel, GitLab, or your own server, and have every push update it."
order: 12
updated: "2027-01-01"
---

`redpen build` makes a folder of plain files, `public/`. Any host that serves files can show it: there is no server program or database to run. Most hosts can also run redpen for you, so that every push to Git puts the site online.

## Choose a host

| Host | Good to know |
| --- | --- |
| [Cloudflare](#cloudflare) | Works with private repositories, and can publish [scheduled posts](scheduling.md#let-cloudflare-do-it) on time. **Take this one if you have no preference.** Your own domain has to use Cloudflare's name servers |
| [GitHub Pages](#github-pages) | Nothing to sign up for when your site is on GitHub. With a free account the repository has to be public. Old addresses (`aliases`) don't redirect |
| [Netlify](#netlify) | Works with private repositories, and with a domain that stays where it is |
| [Vercel](#vercel) | Works with a domain that stays where it is. On the free plan, a private repository has to be your own, not one of an organization. Old addresses (`aliases`) don't redirect |
| [GitLab Pages](#gitlab-pages) | For a site that is on GitLab |
| [Your own server](#your-own-server) | nginx, Caddy, or a storage bucket |

To show somebody a first version, you need none of this: run `redpen build` and drag the folder `public/` into [Netlify Drop](https://app.netlify.com/drop) or [Cloudflare](https://developers.cloudflare.com/pages/get-started/direct-upload/).

## Get the site ready

These steps are the same for every host that builds from Git.

{{< steps >}}

1. **Set the address.** In `site.yaml`, set `base_url` to where the site will be, such as `https://www.example.com`. Feeds, the sitemap, and previews in chats and social networks use it. For a folder of a domain, see [under a path](#under-a-path).
2. **Add `build.sh`** next to `site.yaml`, unless you take GitHub Pages, which doesn't need it. The host runs it. It installs the redpen release that `site.yaml` names, builds the site, and stops when something is wrong, such as a link that leads nowhere:

   ```sh title="build.sh"
   set -eu
   version=$(sed -n "s/^redpen: *[\"']*\([0-9][0-9.]*\).*/\1/p" site.yaml)
   curl -fsSL https://github.com/steveyackey/redpen/releases/latest/download/install.sh | REDPEN_VERSION="$version" sh
   export PATH="$HOME/.local/bin:$PATH"
   redpen build
   redpen audit
   ```

3. **Keep the output out of Git.** Add the line `public/` to the file `.gitignore`.
4. **Try it** on your computer. `redpen update` comes first, so that you and the host use the same release:

   ```sh title="terminal"
   redpen update
   redpen build
   redpen audit
   ```

{{< /steps >}}

Then add the file for your host from below, and push. When a build fails, the site that is online stays as it was.

- **A site with [hooks](hooks.md)** needs `redpen build --hooks` in `build.sh`, or `hooks: true` [on GitHub](#the-github-action).
- **A site in a folder of the repository**, such as `site/`: put `build.sh` and the file for your host in that folder too, and name the folder in the settings of the host: **Root directory** at Cloudflare and Vercel, **Base directory** at Netlify. For GitHub and GitLab, the change is described below.

## Cloudflare

```json title="wrangler.jsonc"
{
  "name": "my-site",
  "compatibility_date": "2026-12-01",
  "assets": {
    "directory": "./public",
    "not_found_handling": "404-page"
  }
}
```

Change `name`, and push. Then, once, in the [Cloudflare dashboard](https://dash.cloudflare.com/):

{{< steps >}}

1. Under **Workers & Pages**, create an application from your repository. Give it the `name` from `wrangler.jsonc`.
2. The build command is `sh build.sh`, the deploy command `npx wrangler deploy`.
3. When the first build is done, open **Settings > Domains & Routes** and add your domain, the one in `base_url`.

{{< /steps >}}

**If you bought the domain elsewhere**, first [add it to Cloudflare](https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/) and enter the two name servers that Cloudflare shows at the company you bought it from. The domain stays yours and is still paid there. If it already has mail or other sites, check that Cloudflare has copied all of its DNS records before you change the name servers. If you can't change them, take another host from the list.

**A project on Cloudflare Pages** can stay there. Set its build command to `sh build.sh` and its output directory to `public`; it needs no `wrangler.jsonc`. `redpen:` in `site.yaml` has to say 0.39 or later, because the system of its build machines is too old for earlier releases. If redpen still doesn't start there, choose the newest build system version in the settings of the project.

## GitHub Pages

```yaml title=".github/workflows/pages.yml"
name: pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  deploy:
    runs-on: ubuntu-latest
    concurrency: pages
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/checkout@v7
      - uses: steveyackey/redpen@v0.39.0
      - run: redpen audit
      - uses: actions/upload-pages-artifact@v5
        with:
          path: public
      - id: deployment
        uses: actions/deploy-pages@v5
```

Before you push it, open the repository's **Settings > Pages** and choose **GitHub Actions** as the source.

- **`base_url`** is `https://<user>.github.io/<repository>` for most repositories, and `https://<user>.github.io` for the repository named `<user>.github.io`. With your own domain, it is that domain, which you enter on the same settings page.
- **For a site in the folder `site/`**, tell redpen's step [with `site: site`](#the-github-action), and use `redpen audit site` and `path: site/public`.
- **Scheduled posts** need [another workflow](scheduling.md#let-github-actions-do-it) in place of this one.

### The GitHub action

*New in 0.39*

`steveyackey/redpen` in the workflow above is redpen's own GitHub action. It installs the release that `site.yaml` names, checks the download, and builds your site. You can use it in any workflow, also to publish somewhere else. The steps after it can run `redpen` too.

```yaml
      - uses: steveyackey/redpen@v0.39.0
        with:
          site: site
```

| Setting | Default | What it does |
| --- | --- | --- |
| `site` | `.` | The folder with `site.yaml` in it |
| `hooks` | `false` | `true` runs the [hooks](hooks.md) of the site, which nobody can allow by hand there |
| `build` | `true` | `false` only installs redpen, for your own commands |

The version after the `@` is the one of the action, not of redpen: you don't have to change it when you update. When `site.yaml` names no version, or one that doesn't exist, the run fails and says so at the top. The action runs on GitHub's Linux, Windows, and Apple silicon Mac machines.

## Netlify

```toml title="netlify.toml"
[build]
  command = "sh build.sh"
  publish = "public"
```

Push it. Then open **Add new project** in Netlify, choose **Import an existing project**, and pick your repository. Netlify reads the rest from the file.

## Vercel

*New in 0.39: earlier releases don't start on Vercel's build machines*

```json title="vercel.json"
{
  "framework": null,
  "buildCommand": "sh build.sh",
  "outputDirectory": "public",
  "trailingSlash": true
}
```

Push it, with `redpen: 0.39.0` or later in `site.yaml`. Then add a new project in Vercel and import your repository. Vercel reads the rest from the file.

## GitLab Pages

```yaml title=".gitlab-ci.yml"
pages:
  image: buildpack-deps:curl
  script:
    - sh build.sh
  pages: true
  artifacts:
    paths:
      - public
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
```

Push it. The address of the site is under **Deploy > Pages**; put it in `base_url`. For a site in the folder `site/`, use `cd site && sh build.sh && mv public ..` as the script.

## Your own server

Build on your computer and copy the content of `public/`:

```sh title="terminal"
redpen build
redpen audit
rsync -av --delete public/ you@example.com:/var/www/my-site/
```

`--delete` removes files on the server that the site no longer has, so give the site a folder of its own. Tell the server to open `index.html` in a folder and to show `404.html` for an address that doesn't exist:

```nginx title="nginx"
server {
  server_name www.example.com;
  root /var/www/my-site;
  location / { try_files $uri $uri/ =404; }
  error_page 404 /404.html;
  location ~ \.md$ { default_type "text/markdown; charset=utf-8"; }
  location ~ \.txt$ { default_type "text/plain; charset=utf-8"; types { } }
}
```

Don't send unknown addresses to `index.html`, as people do for web apps.

## Which redpen builds your site

`build.sh` and the GitHub action read the line `redpen:` in `site.yaml`, so the host uses the release that you last updated the site to. A new release never changes your site by surprise. To move to a newer one, run this in the site, look at the result, and push:

```sh title="terminal"
redpen update
```

It changes the line in `site.yaml`, and the host follows with the next push. See [Updating](updating.md).

{{< callout type="note" title="A site without that line" >}}
`redpen new` writes the line since 0.20. Without it, `build.sh` takes the newest release each time, and the GitHub action stops. `redpen update` adds it.
{{< /callout >}}

The installer checks the download against its checksum. In a workflow of your own, `REDPEN_VERSION` chooses the release: see [Install](../start/install.md#macos-and-linux).

## Look at the live site

1. Open the front page, a post, and an address that doesn't exist. The last one should show your 404 page.
2. Look at `/sitemap.xml`: its addresses should start with your domain. If not, correct `base_url`.
3. If you moved pages and set `aliases`, open an old address.

## Redirects and headers

redpen writes two files that some hosts read. `_redirects` leads from `aliases` in the frontmatter, and from your own rules in `static/_redirects`, to the new addresses. `_headers` sets security headers and the type of Markdown and text files, and with `fingerprint: true` lets browsers keep `/_assets/` for a year. `headers_file: false` turns it off.

| Host | `_redirects` | `_headers` |
| --- | --- | --- |
| Cloudflare, Netlify | Yes | Yes |
| GitLab Pages | Yes | No |
| GitHub Pages, Vercel, your own server | No | No |

Without `_redirects`, old addresses lead to the 404 page until you set the same rules at the host. Without `_headers`, the site works, but the security headers are missing, and a host may send the Markdown copies as a download. On your own server, copy the rules you want from `public/_headers`, and let browsers ask for HTML each time (`Cache-Control: no-cache`). What they may keep longer is in [Caching](performance.md#caching).

## Under a path

To publish a site in a folder of a domain, put the folder in `base_url`:

```yaml title="site.yaml"
base_url: "https://example.com/handbook/"
```

Keep writing addresses from the top of your site, such as `/guides/setup/` and `/images/plan.png`. redpen adds `/handbook` when it writes the output: in Markdown, menus, templates, and components, for pages, pictures, styles, search, feeds, and the Markdown copies. This works with templates from any version and with your own. The exception is the search page of themes before 0.3.1, whose script looks for the search index at the top of the domain. Run [`redpen update-theme`](theming.md#updating-the-theme-of-a-site) for a new one. `redpen audit` tells you when a site needs it. The files in `public/` stay where they are, so upload the content of `public/` to the folder.

`redpen serve` and `redpen edit` show the site under the same path, at `http://127.0.0.1:8080/handbook/`.

**Which addresses get the path.** An address gets the path when your site has that page or file. Any other address stays as you typed it, and so does one that has the path already. `redpen audit` names each address that leads to nothing in the site. To link to another part of the domain, use its full address: `https://example.com/shop/`.

**When an address can mean two pages.** With `base_url: https://example.com/docs/` and a page at `/docs/setup/` in your site, the address `/docs/setup/` always means that page, which is published at `/docs/docs/setup/`. When your site has `/setup/` as well, `redpen audit` warns about each such link in your Markdown, templates, and `site.yaml`. The same goes for a home link typed as `/docs/` when the site has a docs section at `/docs/`. To say which page you mean, write its full address, such as `https://example.com/docs/`. In Markdown, you can also link to the `.md` file. The warning is then gone.

**Attributes that stay as you typed them.** redpen reads `href`, `src`, `srcset`, `imagesrcset`, `poster`, `action`, `formaction`, `cite`, `xlink:href`, `style`, `data` of `<object>`, and the Open Graph, Twitter, and refresh `<meta>` tags. Type the path yourself in others, such as `background`, `ping`, `longdesc`, and `content` of `<meta itemprop>`.

**Your own scripts.** redpen leaves scripts and `data-` attributes alone. In a script, use an address relative to the page, or read the path from a link in the page:

```js
const home = new URL(document.querySelector("a.brand").href);
fetch(new URL("data.json", home));
```

A script that reads `search-index.json` can use `permalink`, the full address of a page. `url` starts at the top of your site, without the path.

**robots.txt.** Crawlers read `robots.txt` only at the top of a domain. Add your rules and the line `Sitemap: https://example.com/handbook/sitemap.xml` to the file there.

**Headers and redirects.** Which files count depends on how the site gets its path:

| Host | `_headers` and `_redirects` |
| --- | --- |
| GitHub Pages and GitLab Pages project sites | GitHub Pages reads neither, so `aliases` do not redirect there. GitLab Pages reads `_redirects` |
| Cloudflare or Netlify, with a proxy that maps `/handbook/` to the top of the project | Both work as written |
| Cloudflare or Netlify, with `public/` copied into a folder of a larger project | The host reads only the files at the top of the project. Copy the redirects there, and the header rules with `/handbook` in front of their addresses |
| nginx, Caddy, or a storage bucket | Neither is read. Set the same rules in the configuration of the server |

Each alias gets a redirect from its address with the path and from the one without it, since some proxies take the path off. Rules in your own `static/_redirects` are copied as they are.

## With Docker or Nix

You need neither for the steps above. If your builds run in containers, the [Docker image](../start/install.md#with-docker) has redpen in it. Name a release, and change it when you update the site:

```sh title="terminal"
docker run --rm -v "${PWD}:/site" ghcr.io/steveyackey/redpen:0.38.0 build
docker run --rm -v "${PWD}:/site" ghcr.io/steveyackey/redpen:0.38.0 audit
```

The image has a small shell but not Bash or Git, so in GitHub Actions run it like this, not as the container of a job that needs them.

With Nix, `nix run github:steveyackey/redpen/v0.38.0 -- build` does the same.
