# Spike: components written in Blood

Not for merging. To try it, with Blood 0.0.30 and `wasm-ld` on the `PATH`:

1. Build redpen from this branch, and run `redpen new my-site`.
2. Copy `templates/` and `content/` from here into it, and add `estimate.css` to `static/style.css`.
3. Run `redpen build my-site` or `redpen edit my-site`.

The code is in `src/islands.blood`. Known gaps: `serve` and `edit` compile and draw only when they
start, so a changed field or a new tag fails until a restart; only tags in `content/` are found;
`base_url` with a path and translations were not tried; generated files go to `static/_islands/` and
`.redpen-islands/`, which Git should ignore.
