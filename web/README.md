# The editor in a browser, without `redpen edit`

In development: it is not online, and no release has it. redpen's own code as WebAssembly (`src/web_editor.blood`) answers
what `redpen edit` answers, and GitHub's API takes the place of Git. `docs/architecture.md` says how it holds together.

To try it on your own computer, in the Nix dev shell:

```sh
scripts/build-web-editor.sh /tmp/web
python3 -m http.server 8000 --bind 127.0.0.1 --directory /tmp/web     # then open http://localhost:8000
```

A public site opens without an access token. Publish needs a fine-grained one for that repository, with "Contents:
read and write", and commits to the branch that is shown.

| File | What it does |
| --- | --- |
| `sw.js` | Answers the editor and the pages of the site |
| `_web/site.js` | The working copy: what is changed, publishing, and bringing in what others changed |
| `_web/store.js` | What is kept in the browser |
| `_web/github.js` | The requests to GitHub |
| `_web/rules.js` | `.gitignore` and `.gitattributes` |
| `_web/engine.js` | Runs redpen as WebAssembly |
| `_web/edit.js` | What the editor has more here: the list of branches |
| `_web/index.html`, `_web/start.js` | The page that opens a site |

What is missing, compared with `redpen edit`:

- The access token is pasted, and stays in the browser's storage until the site is closed on the first page.
- Hooks don't run, and the editor says so. The scripts of the site don't run in previews either.
- Earlier versions of pages are not kept, and newer themes are not offered.
- A branch can't be made here, and files in Git LFS can't be published.
- Safari deletes what a website stored after seven days of use without a visit to it, with what was not published.
