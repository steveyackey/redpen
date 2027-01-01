---
title: "Deploying"
description: "Publish redpen output to Cloudflare Pages, GitHub Pages, or any static host, using Nix or prebuilt binaries, and keep it updated."
order: 12
updated: "2026-12-31"
---

A build produces a directory of static files, so any host that serves files will work. There is no server runtime or database to run.

When your site is published on every push to Git, [the visual editor can push for you](editor.md#put-the-site-online). For posts that go online at a set time, and a complete setup on Cloudflare without GitHub Actions, see [Scheduled posts](scheduling.md#let-cloudflare-do-it).

## Before you deploy

1. Set `base_url` in `site.yaml` to the address of your site, for example `https://use-redpen.dev`. For a site in a folder of a domain, include the folder: `https://example.com/docs/`. See [under a path](#under-a-path). Canonical URLs, feeds, the sitemap, Open Graph, and `llms*.txt` links depend on it.
2. Set a real `title` and `description`; they feed metadata and feeds.
3. Build and audit the exact output you will upload:

```sh title="terminal"
redpen build site
redpen audit site
```

`redpen build site` writes to `site/public`, since `output_dir` (default `public`) is relative to the site root. Use `-o OUT` to write elsewhere. A site with [hooks](hooks.md) needs `--hooks` where nobody can answer a question. `redpen audit site` audits the configured `output_dir`; pass `-o OUT` if you built to a custom path. The audit exits non-zero on broken links, missing fragments, duplicate ids, invalid JSON-LD, or disallowed scripts.

{{< callout type="warning" title="Never edit generated output" >}}
Treat `public/` as disposable. Change Markdown, `site.yaml`, templates, or `static/`, then rebuild. Rebuilds prune stale generated files through `.redpen-manifest.json` while leaving unknown files such as `CNAME` untouched.
{{< /callout >}}

## Cloudflare Pages via GitHub Actions

This documentation site deploys with Cloudflare Pages from `.github/workflows/pages.yml`. The workflow runs on pushes to `main` that touch `site/**` or the workflow file, and on manual `workflow_dispatch`.

| Setting | Value |
| --- | --- |
| Workflow | `.github/workflows/pages.yml` |
| Secrets | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` (plus `CACHIX_AUTH_TOKEN` for the Nix cache) |
| Pages project | `redpen-docs` |
| Build | Nix package `.#packages.x86_64-linux.default`, then `redpen build site -o site/public` |
| Audit | `redpen audit site -o site/public --json` |
| Deploy | `wrangler pages deploy site/public --project-name=redpen-docs --branch=main` |
| Custom domain | `use-redpen.dev` |
| Base URL | `https://use-redpen.dev` |

Add `CLOUDFLARE_API_TOKEN` (a Cloudflare API token with Pages edit permission) and `CLOUDFLARE_ACCOUNT_ID` as repository Actions secrets. Create the Pages project once, or the deploy step fails: `npx wrangler pages project create redpen-docs --production-branch=main`. If either secret is missing, the workflow still builds and audits the site but skips the deploy step and emits a notice. `CACHIX_AUTH_TOKEN` authenticates uploads to the `redpen` Cachix cache.

```yaml title=".github/workflows/pages.yml"
name: deploy-site

on:
  push:
    branches: [main]
    paths:
      - "site/**"
      - ".github/workflows/pages.yml"
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: deploy-site
  cancel-in-progress: true

jobs:
  deploy:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v7

      - name: Install Nix
        uses: cachix/install-nix-action@v32
        with:
          extra_nix_config: |
            experimental-features = nix-command flakes
            sandbox = false

      - name: Set up Cachix
        uses: cachix/cachix-action@v18
        with:
          name: redpen
          authToken: ${{ secrets.CACHIX_AUTH_TOKEN }}

      - name: Enable bubblewrap user namespaces (Linux)
        run: sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0

      - name: Build official docs site
        run: |
          set -euo pipefail
          nix build .#packages.x86_64-linux.default -L --accept-flake-config
          ./result/bin/redpen build site -o site/public
          ./result/bin/redpen audit site -o site/public --json

      - name: Check Cloudflare credentials
        id: creds
        env:
          CF_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CF_ACCOUNT: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
        run: |
          if [ -n "$CF_TOKEN" ] && [ -n "$CF_ACCOUNT" ]; then
            echo "configured=true" >> "$GITHUB_OUTPUT"
          else
            echo "configured=false" >> "$GITHUB_OUTPUT"
            echo "::notice::Add CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID repository secrets to deploy to Cloudflare Pages (project redpen-docs)."
          fi

      - name: Deploy to Cloudflare Pages
        if: steps.creds.outputs.configured == 'true'
        uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          command: pages deploy site/public --project-name=redpen-docs --branch=main
```

For a site of your own, you can replace the three Nix steps with the [release installer](#pinning-redpen-in-ci).

Attach the custom domain `use-redpen.dev` to the `redpen-docs` project in the Cloudflare Pages dashboard (under Custom domains, choose Set up a custom domain). The site's `site.yaml` already sets `base_url: "https://use-redpen.dev"`, so links and metadata use the custom domain rather than the `pages.dev` hostname.

### Cloudflare `_headers` and `_redirects`

Cloudflare Pages reads `_headers` and `_redirects` automatically when they exist at the root of the deployed output; redpen writes both into `public/`.

- `_headers` sets security headers and the correct `Content-Type` for Markdown mirrors (`text/markdown; charset=utf-8`), `llms*.txt` and docs bundles (`text/plain; charset=utf-8`), and `search-index.json` (`application/json; charset=utf-8`). With `fingerprint: true` it also lets browsers keep `/_assets/` for a year. Disable it with `headers_file: false` if you manage headers another way.
- `_redirects` contains `301` rules for frontmatter `aliases` and any rules of your own from `static/_redirects`.

Deploy the whole output directory, including these two files. If you use a different host, replicate their behavior.

### Pinning redpen in CI

The installer fetches the latest release by default. To pin a version, set `REDPEN_VERSION`:

```yaml
      - name: Install redpen
        env:
          REDPEN_VERSION: v0.7.1
        run: |
          curl -fsSL https://github.com/steveyackey/redpen/releases/latest/download/install.sh | sh
          echo "$HOME/.local/bin" >> "$GITHUB_PATH"
```

For reproducible builds, use Nix instead of the release installer:

```yaml
      - uses: cachix/install-nix-action@v32
      - run: nix run github:steveyackey/redpen -- build site
```

The flake pins Blood and all package dependencies in `flake.lock` and `package.lock`; builds are cached on Cachix `redpen`.

## Building with Nix

```sh title="terminal"
nix build                                # ./result/bin/redpen
./result/bin/redpen build site           # output: site/public
./result/bin/redpen audit site

# Or build and run in one step
nix run github:steveyackey/redpen -- build site
nix run github:steveyackey/redpen -- audit site
```

Inside a clone, `nix develop` gives you the pinned toolchain and `scripts/check.sh` runs sync checks, type checks, tests, lint, and fresh builds plus audits of the example sites.

## The GitHub action

*New in 0.39*

In a GitHub workflow, one step installs redpen and builds your site:

```yaml
- uses: actions/checkout@v7
- uses: steveyackey/redpen@v0.39.0
- run: redpen audit
```

It installs the release that [`redpen:` in `site.yaml`](updating.md#the-version-in-siteyaml) names and checks the download. So after `redpen update`, your workflow follows when you push. The version after the `@` is the one of the action itself: you don't have to change it. The steps after it can use `redpen` too.

| Setting | Default | What it does |
| --- | --- | --- |
| `site` | `.` | The folder with `site.yaml` in it |
| `hooks` | `false` | `true` runs the [hooks](hooks.md) of the site, which nobody can allow by hand there |
| `build` | `true` | `false` only installs redpen, for your own commands |

Settings go under `with:`, as in the example for GitHub Pages below. The action runs on GitHub's Linux, Windows, and Apple silicon Mac machines. When `site.yaml` names no version or one that doesn't exist, the run fails and says so at the top.

## GitHub Pages

GitHub Pages serves static files from a branch or a Pages artifact. A typical workflow builds the site and uploads the output directory:

```yaml title=".github/workflows/pages.yml"
name: pages

on:
  push:
    branches: [main]

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/checkout@v7
      - uses: steveyackey/redpen@v0.39.0
        with:
          site: site
      - run: redpen audit site
      - uses: actions/upload-pages-artifact@v5
        with:
          path: site/public
      - id: deployment
        uses: actions/deploy-pages@v5
```

The workflow expects the site in the directory `site/`. When `site.yaml` is at the top of the repository, leave out `with:` and `site: site`, run `redpen audit`, and set `path: public`. In the repository settings, under Pages, choose **GitHub Actions** as the source.

Notes for GitHub Pages:

- Set `base_url` to the final address of the site. For a project site, that is `https://<user>.github.io/<repository>/`, and every link in the site gets `/<repository>`. For a repository named `<user>.github.io`, it is `https://<user>.github.io`. With a custom domain, it is that domain.
- If you use a custom domain, add a `CNAME` file to `static/`. redpen copies it to the output root, and manifest pruning never deletes unknown files such as `CNAME`.
- GitHub Pages does not read `_headers` or `_redirects`. Configure redirects through your own mechanism if you rely on `aliases`, and set content types in your host/CDN settings.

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
| Cloudflare Pages or Netlify, with a proxy that maps `/handbook/` to the top of the project | Both work as written |
| Cloudflare Pages or Netlify, with `public/` copied into a folder of a larger project | The host reads only the files at the top of the project. Copy the redirects there, and the header rules with `/handbook` in front of their addresses |
| nginx, Caddy, or a storage bucket | Neither is read. Set the same rules in the configuration of the server |

Each alias gets a redirect from its address with the path and from the one without it, since some proxies take the path off. Rules in your own `static/_redirects` are copied as they are.

## With the Docker image

The [Docker image](../start/install.md#with-docker) needs no setup step. In GitHub Actions, run it on the checked-out files:

```yaml title=".github/workflows/build.yml"
name: build

on:
  push:
    branches: [main]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: docker run --rm -v "${PWD}:/site" ghcr.io/steveyackey/redpen build
      - run: docker run --rm -v "${PWD}:/site" ghcr.io/steveyackey/redpen audit
      - uses: actions/upload-pages-artifact@v5
        with:
          path: public
```

It also works as a job container (`container: ghcr.io/steveyackey/redpen`) with `run: redpen build`. The image has a small shell but not Bash or Git, so actions that need those belong in another job.

GitLab Pages:

```yaml title=".gitlab-ci.yml"
pages:
  image: ghcr.io/steveyackey/redpen
  script:
    - redpen build
    - redpen audit
  artifacts:
    paths:
      - public
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
```

Use a version tag such as `ghcr.io/steveyackey/redpen:0.7.1` to keep builds repeatable.

## Other static hosts

redpen output works on Netlify, S3/CloudFront, object storage behind a CDN, nginx, Caddy, or any static file server.

- **Clean URLs:** pages are written as `<path>/index.html`. Configure the host to serve directory indexes (`try_files $uri $uri/ =404` in nginx, or equivalent).
- **404 page:** upload `404.html` and configure it as the not-found document. Do not add a SPA fallback that serves `index.html` for unknown paths; the site is static.
- **Headers and redirects:** Netlify reads `_headers` and `_redirects` directly. For other hosts, configure equivalent `Content-Type` rules for `.md`, `.json`, and `.txt` files and map `aliases` to 301 redirects.
- **Everything is a file:** functions, image resizing, and rewrites are up to your host. Shrink images before building with `redpen optimize-images`.
- **Static assets:** everything in `static/` is copied to the output root on every build. Pages load styles, scripts, and images with a version that changes with the file, so readers never keep an old one. HTML has none: let browsers ask for it each time (`Cache-Control: no-cache`). See [caching](performance.md#caching).

## Updating

**Content updates:** commit Markdown, templates, or `site.yaml`; push to `main`; CI rebuilds, audits, and deploys. Rebuilds remove stale pages, mirrors, tags, and bundles recorded in the previous manifest.

**redpen updates:**

```sh title="terminal"
redpen update --check     # show what is new, and change nothing
redpen update             # update redpen and the site you are in
```

It asks before it changes your site, and `redpen update --undo` puts the site back. Then use the version that `site.yaml` names in your deploy workflow too: an older redpen stops there instead of building something else. See [Updating](updating.md).

## Deployment checklist

1. `base_url` matches the deployed address, with its path if there is one; `title` and `description` are set.
2. `redpen build site` and `redpen audit site` pass locally or in CI.
3. Output directory (including `_headers`, `_redirects`, `404.html`, `robots.txt`, and `sitemap.xml`) is uploaded as-is.
4. Custom domain DNS points to the host; HTTPS is enabled.
5. `/llms.txt`, `/search-index.json`, `/search/`, a `.md` mirror, and a missing path (404) behave correctly on the live site.
