---
title: "Shortcodes"
description: "Add callouts, figures, collapsible details, and keyboard keys to Markdown with zero-JavaScript shortcodes."
order: 4
---

Shortcodes are small markers you write in Markdown. During rendering, ssg expands them into accessible HTML for the page; Markdown mirrors, `llms*.txt`, and the `text` field of `search-index.json` keep the original Markdown.

## Callouts

Use a callout to set off a note, tip, warning, or danger:

```markdown
{{< callout type="tip" title="Bring your own title" >}}
Markdown **body** text goes here.
{{< /callout >}}
```

Available types are `note`, `tip`, `info`, `warning`, `caution`, `important`, and `danger`. The type chooses the accent color; `title` is optional.

{{< callout type="note" >}}
This note has no title. The body is normal Markdown, including `inline code` and [links](writing.md).
{{< /callout >}}

{{< callout type="tip" title="Callouts are plain HTML" >}}
The rendered element is an `<aside class="callout callout-tip" role="note">` with an optional `<p class="callout-title">`. Screen readers announce it as a note, and no script is involved.
{{< /callout >}}

{{< callout type="info" title="Info callout" >}}
Use `info` for background that helps the reader understand a decision or a format.
{{< /callout >}}

{{< callout type="warning" title="Warning callout" >}}
Use `warning` when a step can lose data or break a build if done in the wrong order.
{{< /callout >}}

{{< callout type="danger" title="Danger callout" >}}
Use `danger` for destructive actions such as force-pushing or deleting content.
{{< /callout >}}

## Figures

The `figure` shortcode wraps an image in `<figure class="figure">` with a caption and explicit dimensions:

```markdown
{{< figure src="/images/build-pipeline.svg" alt="Build pipeline diagram" caption="One source tree, many outputs." width="720" height="260" loading="lazy" >}}
```

{{< figure src="/images/build-pipeline.svg" alt="Diagram showing Markdown, templates, and site.yaml flowing into ssg build and producing HTML, RSS, sitemap, llms.txt, Markdown mirrors, and search-index.json." caption="The same inputs produce pages for people, feeds for readers, and indexes for agents." width="720" height="260" loading="lazy" >}}

- `src` must be a relative, `http`, or `https` URL; unsafe schemes such as `javascript:` are rejected.
- `alt` is required for meaningful images. Leave it empty only for decorative images.
- `loading` defaults to `lazy`. Use `loading="eager"` for an image above the fold.
- Setting `width` and `height` lets the browser reserve space and avoid layout shift.

## Collapsible details

`details` renders a native `<details class="details">` element with a `<summary>`. It works without JavaScript and is keyboard accessible.

```markdown
{{< details summary="Show the full explanation" >}}
Hidden Markdown body.
{{< /details >}}
```

{{< details summary="Show the full explanation" >}}
This paragraph is only visible after the reader opens the disclosure. It can contain **bold text**, lists, code, and links.

1. First hidden step.
2. Second hidden step.
{{< /details >}}

## Keyboard keys

Wrap a key or shortcut in `kbd`:

```markdown
Press {{< kbd >}}Ctrl+K{{< /kbd >}} to open search.
```

Press {{< kbd >}}Ctrl+K{{< /kbd >}} to focus search, or {{< kbd >}}Ctrl+C{{< /kbd >}} to stop a preview server. The text inside is HTML-escaped and rendered as `<kbd>`.

## Nesting and escaping

Block shortcodes such as `callout` and `details` can contain other block shortcodes up to a safe nesting depth. Shortcodes inside fenced code blocks are left alone, which is how the examples on this page are shown. Unknown shortcode names stay as literal text instead of being dropped.

{{< callout type="caution" title="Do not put shortcodes in frontmatter" >}}
Frontmatter is YAML data, not Markdown. Shortcodes are expanded only in the Markdown body when HTML is rendered.
{{< /callout >}}

## Next

Read [Writing content](writing.md) for frontmatter and links, or [Templates and theme](templates.md) for the template language.
