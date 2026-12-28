---
title: "Visual editor"
description: "Write posts, pages, and docs on the real page with redpen edit: blocks, images, components, tags, categories, and drafts, saved as plain Markdown."
order: 2
updated: "2026-12-27"
---

`redpen edit` opens your site in the browser and lets you write on the page itself, in your own theme. It saves ordinary Markdown files, so you can switch between the editor, a text editor, and an agent whenever you like.

```sh
redpen edit
redpen edit my-site -p 9000 --no-open
```

## Write

- Click any text and type. Markdown shortcuts work: `#` for a heading, `-` for a list, `>` for a quote.
- Press {{< kbd >}}/{{< /kbd >}} to insert a heading, list, table, code block, image, callout, or one of [your own components](components.md).
- Drag a block by its handle to move it.
- Use **Markdown** in the top bar to edit the source, and **Visual** to come back.
- Changes save as you type. If a published page has `updated:`, changing its text, title, or description sets that date to today.

## Add images

Drop, paste, or choose a file. Images are saved in `static/images/`. Large photos are turned upright, scaled to 1600 pixels, and stripped of location data first; the editor tells you how much smaller the file became. Describe each image for people who cannot see it, or mark it as only decoration. Select an image to change its description or caption. **Optimize** shrinks an image that was already in the site and keeps the original in `.redpen-trash/`.

## Organize

The side panel holds the title, description, date, draft status, tags, categories, series, address, and, for docs, the section and order.

**Tags and categories** at the bottom left lists every label with its pages. Renaming, merging, or removing one updates all of them. When you change the address of a published page, redpen adds a redirect from the old one.

## What happens to your files

- Only the blocks you change are rewritten. Everything else in the file stays exactly as it was, including frontmatter fields redpen does not know.
- If a file changed on disk since you opened it, the editor asks before replacing anything.
- Deleted pages move to `.redpen-trash/` in the site directory and can be restored. Add that directory to `.gitignore`.

{{< callout type="note" title="Local only" >}}
The editor listens on `127.0.0.1` and refuses requests from other websites. Nothing of it is written to the built site, which stays free of JavaScript.
{{< /callout >}}
