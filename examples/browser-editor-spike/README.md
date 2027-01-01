# Spike: the editor in a browser, without a server

Not for merging. redpen's own code, compiled to WebAssembly (`src/web_editor.blood`), runs in a service worker that
answers the addresses that `redpen edit` answers. So the editor in `editor/` runs as it is, and so do previews, link
checks, and the shrinking of pictures. GitHub's REST API takes the place of Git.

To try it, serve this folder from your own computer, and open http://localhost:8000:

```sh
WASM_LD=/path/to/wasm-ld ./build.sh      # once; makes _web/redpen.wasm
python3 -m http.server 8000
```

A public site opens without a token. Publish needs a fine-grained token for that one repository, with "Contents: read
and write", and commits straight to the branch that is shown. Try it with a repository that may break.

`node check.mjs` goes the whole way in headless Chrome, with a small stand-in for GitHub over a bare repository.

| File | What it does |
| --- | --- |
| `sw.js` | Answers the editor, keeps the working copy in the browser's storage, publishes |
| `_web/engine.js` | Runs redpen as WebAssembly |
| `_web/github.js` | The GitHub calls. It never forces a branch |
| `_web/branch.js` | The branch in the bar, the one thing added to the editor |

Known gaps:

- The token is pasted, and stays in the browser's storage until the site's data is cleared.
- Hooks don't run. Earlier versions and site updates are off or were not tried.
- The site's own scripts don't run in previews: they would share an address with the editor and could read the token.
- The same page changed on both sides is a clash, even where `redpen edit` would bring the two together.
- Each text file is one request the first time. Pictures load when they are shown, only from a folder named `static`.
- `.gitignore` is not read, and a branch can't be made here.
- Publishing was tried only against the stand-in. Firefox and Safari were not tried.
