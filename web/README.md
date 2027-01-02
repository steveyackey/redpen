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
token only to who has the app's secret, so this part can't be in the browser. It keeps nothing but
a trace of each request, which Cloudflare has for seven days: the address without its query, which can have the name of a
private repository, the status of each answer, and what Cloudflare knows about a visitor without the IP address, such as
the city, the network, the device, and the browser. Errors of the Worker itself are there too. That is how to see what GitHub said when a sign-in fails.
The long-lived token is in a cookie that no script can read, and works once: each renewal replaces it. The editor gets
the one that ends after eight hours, and renews it when GitHub refuses it. Signing out deletes both here, after a
Publish that is under way: that one ends as the person who began it. If the connection breaks right when GitHub answers a renewal, the new long-lived token is lost, and the person signs in again.

The Worker also passes files on, from GitHub to the browser. GitHub's API gives one file per request and allows 900 of them
a minute, so a site with 2,000 posts would not open. Git gives them all in one answer, and GitHub lets no web page speak
Git with it. So the editor asks the Worker, which hands GitHub's answer on while it comes in and keeps none of it. The
access token goes along, so this is only for who is signed in, and it can only read. 1,000 files take about 2 ms of
computing (measured in Cloudflare's runtime on a computer), and the free plan allows 10 ms. Publishing goes straight to GitHub's API.

Workers share their outgoing addresses with everybody else's, and GitHub refuses some of those with the status 429,
whatever the person did. That is the likely reason why signing in and large sites failed on 2027-01-02. So the Worker asks up to twice more
through Cloudflare’s cache, which others saw leave from other addresses. When that does not help, or there is no Worker, the browser asks
GitHub's GraphQL API itself, for 100 files at once. What that can't give, such as a file that is no text, is asked for
one by one, up to 600 files. With more, the person reads what GitHub said. Who is not signed in gets every file one by
one.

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
| `signin/git.js` | Passes on what the editor asks GitHub for in Git's own language |
| `_web/rules.js` | `.gitignore` and `.gitattributes` |
| `_web/engine.js` | Runs redpen as WebAssembly |
| `_web/edit.js` | What the editor has more here: the list of branches, and the way back from the site |
| `_web/index.html`, `_web/start.css`, `_web/start.js` | The page where one signs in and opens a site. Its pen and icon come from `site/static/` |
| `_web/newest.html`, `_web/newest.js` | `https://edit.use-redpen.dev/_web/newest` replaces any older version in a browser with the newest one. Send it to someone who is stuck with an old one |

The link to a live page that the editor shows after Publish ends in `#redpen-edit:` with the repository, the branch, and the
folder. The page script of the site (`client/loader.js`, with `page_script: true`) keeps that when it comes from this
address, and from then on shows **Edit this page** in that browser. It leads to `/_web/?repo=…&page=/blog/hello/`, which opens the site
and the page. Such an address may come from anyone, so it opens things and does nothing else.

What is missing, compared with `redpen edit`:

- Hooks don't run, and the editor says so. The scripts of the site don't run in previews either.
- Earlier versions of pages are not kept, and newer themes are not offered.
- Files in Git LFS can't be published.
- Safari deletes what a website stored after seven days of use without a visit to it, with what was not published.
