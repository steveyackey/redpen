# Spike: blood-web components without blood-web in redpen

Not for merging. The site's own Blood program (`templates/islands/`) turns components written with
blood-web into ordinary redpen components, and runs as a `before_build` hook. It works with redpen 0.37.0.
The first prototype, with the compiler step inside redpen, is in commit 1329f47.

To try it, with Blood 0.0.30 and `wasm-ld` on the `PATH`:

1. Run `redpen new my-site`, and copy `workspace.blood`, `package.lock`, `templates/`, and `content/` from here into it.
2. Add `estimate.css` to `static/style.css`, and this to `site.yaml`:

   ```yaml
   hooks:
     before_build:
       - blood run islands.main
   allowed_scripts: [/islands/blood-boot-prod.min.js]
   ```

3. Run `redpen build my-site --hooks` or `redpen edit my-site --hooks`.

`estimate.blood` is a component, `main.blood` lists them, `package.blood` has the blood-web version, and
`kit.blood` does the rest.

The change to `editor/` on this branch makes the editor show a component again when its template changed,
which helps any hook that writes components. Without it, a changed field shows only after the page is opened again.

Known gaps: text fields can't hold quotes or backslashes; only tags in `content/` are found; a tag that
`kit.blood` misses shows "Drawing…" and the build does not stop; translations, Windows, and Mac were not tried.
