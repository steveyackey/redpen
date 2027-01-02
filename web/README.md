# The editor in a browser, without `redpen edit`

In development, at https://edit.use-redpen.dev. No release has it. redpen's own code as WebAssembly (`src/web_editor.blood`) answers
what `redpen edit` answers, and GitHub's API takes the place of Git. `docs/architecture.md` says how it holds together.

To try it on your own computer, in the Nix dev shell:

```sh
scripts/build-web-editor.sh /tmp/web
python3 -m http.server 8000 --bind 127.0.0.1 --directory /tmp/web     # then open http://localhost:8000
```

There it asks for an access token. A public site opens without one. Publish needs a fine-grained one for that
repository, with "Contents: read and write", and commits to the branch that is shown.

## Signing in with GitHub

`signin/` is a Cloudflare Worker written in Blood with blood-web, which also hands out the editor's files. GitHub gives a
token only to who has the app's secret, so this part can't be in the browser. It keeps nothing and never sees a site.
The long-lived token is in a cookie that no script can read, and works once: each renewal replaces it. The editor gets
the one that ends after eight hours, and renews it when GitHub refuses it. Signing out deletes both here, after a
Publish that is under way: that one ends as the person who began it. If the connection breaks right when GitHub answers a renewal, the new long-lived token is lost, and the person signs in again.

To put it online, run the workflow "web editor" on `main`. It needs, once:

1. A GitHub App with "Contents: read and write", expiring user tokens, no webhook, and the callback address
   `https://edit.use-redpen.dev/auth/callback`. Its name in addresses and its client ID go in `signin/wrangler.toml`.
2. The secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` of this repository. The token may edit Workers
   Scripts, and Workers Routes of `use-redpen.dev`. `pages.yml` uses the same one for the docs, with Cloudflare Pages.
3. After the first run, a client secret of the app as the secret `CLIENT_SECRET` of the Worker `redpen-editor` at
   Cloudflare (Settings, Variables and Secrets). It is needed nowhere else. Until then the editor says that it is missing.

| File | What it does |
| --- | --- |
| `sw.js` | Answers the editor and the pages of the site |
| `_headers` | Lets no script from elsewhere run where the sign-in is kept, also not the statistics that Cloudflare adds |
| `_web/site.js` | The working copy: what is changed, publishing, and bringing in what others changed |
| `_web/store.js` | What is kept in the browser |
| `_web/github.js` | The requests to GitHub |
| `_web/session.js` | The sign-in: renewing the access token, and signing out |
| `signin/` | The sign-in's own server: the Worker, and how it is put online |
| `_web/rules.js` | `.gitignore` and `.gitattributes` |
| `_web/engine.js` | Runs redpen as WebAssembly |
| `_web/edit.js` | What the editor has more here: the list of branches |
| `_web/index.html`, `_web/start.css`, `_web/start.js` | The page where one signs in and opens a site. Its pen and icon come from `site/static/` |

What is missing, compared with `redpen edit`:

- Hooks don't run, and the editor says so. The scripts of the site don't run in previews either.
- Earlier versions of pages are not kept, and newer themes are not offered.
- A branch can't be made here, and files in Git LFS can't be published.
- Safari deletes what a website stored after seven days of use without a visit to it, with what was not published.
