# Moving a site from Astro, Starlight, or similar

- **Raw HTML:** escaped by default. Convert `<kbd>` to `{{< kbd >}}`, `<Aside>`/`<aside>` to `{{< callout >}}`, `<details>` markup to `{{< details >}}`, `<LinkCard>`/card grids to `link-card`/`cards`/`card`; hero/terminal markup belongs in templates. Only for trusted content, opt in with frontmatter `raw_html: true` or site `allow_raw_html: true` — never for user-submitted Markdown. Then `<script>`, `<style>`, and `<iframe>` go through too, each from the start of a line; a script also needs `allowed_scripts` to pass the audit.
- **Tabs:** convert `Tabs`/`TabItem` to `{{< tabs >}}`/`{{< tab title="…" >}}`, each tag on its own line. No script is needed.
- **Steps:** wrap the ordered list in `{{< steps >}}…{{< /steps >}}` or leave a plain ordered list; CSS styles numbered steps inside `.steps`.
- **Cards:** `{{< cards >}}` wrapping `{{< link-card … >}}` and/or `{{< card … >}}…{{< /card >}}`; a Markdown link remains fine for simple lists.
- **Fence titles:** Starlight/Expressive Code ` ```toml title="file.toml" ` works directly (`.code-frame`/`.code-title`); bold code labels above fences are no longer needed.
- **Frontmatter:** singular `tag` merges into `tags`; extras like `readTime`/`tagColor` are available as `page.*`; set `list_posts: true` + `template: archive.html` for an archive; configure `topics` in `site.yaml` for topic hubs.
- **Several authors** (WordPress above all): put the display name in `author` of each post, and the people in `authors` in `site.yaml`; see `configuration.md`. Set the fields that every post must have in `post_fields` before you convert, and `redpen check` lists the posts where something got lost.
- **Docs sections without `index.md`** now render in nav with a derived title and link their first visible doc (no broken `/docs/<section>/` breadcrumbs); add a hidden section `index.md` for a custom `section_title` or route. `section_order` may also be set on a doc.
- **Homepage** is included in search/llms (no need to duplicate overview content). **Drafts** never leak into production outputs.
- **Redirects:** put the old rules in `static/_redirects`. `check` and `audit` read `*` and `:name` in them, so links to old addresses pass; a rule for `/*` does not count.
- **Heading slugs** can differ from Starlight/GitHub; run `redpen audit` to find stale `#fragment` links and fix them. To keep an id that other sites link to, write it at the end of the heading: `## Set it up {#setup}`.
- **WordPress addresses:** `tags_path: tag` and `categories_path: category` in `site.yaml` keep `/tag/<slug>/` and `/category/<slug>/`.
- **Stale outputs** are pruned via `.redpen-manifest.json`; removing templates/content takes effect on rebuild, and unknown files (e.g. `CNAME`) are preserved. On a site without posts, set `blog_path: ""` (the default menu then leaves out Blog and Tags) and rebuild: the old `/tags/` pages go.
