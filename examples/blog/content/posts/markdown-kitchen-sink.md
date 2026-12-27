---
title: "Markdown Kitchen Sink"
date: "2026-10-08"
description: "A reference post that exercises every Markdown feature the default theme styles: headings, lists, tables, task lists, code blocks, quotes, images, and Unicode."
tags: [Markdown, Reference]
categories: [Reference]
---

This post is a living test page. It renders every construct the default theme knows how to style, so a theme change can be checked in one place.

## Text and inline formatting

Regular text, *emphasis*, **strong emphasis**, ***both at once***, ~~strikethrough~~, and `inline code`. Links look like [this one to the about page](/about/), and bare URLs such as https://example.com autolink themselves.

Unicode should survive every step of the pipeline: café, naïve, Zürich, 東京, Ελληνικά, emoji 🚀✨, math ∑ ∫ ≈ ≠, arrows → ⇒, dashes — and ellipses… All of it is UTF-8, from the Markdown source through the Markdown mirror to the HTML.

## Lists

Unordered lists nest cleanly:

- First item
- Second item
  - Nested item
  - Another nested item
- Third item

Ordered lists count up:

1. Write the draft in Markdown.
2. Add frontmatter: title, date, description, tags.
3. Run the build.
4. Read the output and fix what looks wrong.

### Task lists

- [x] Frontmatter parsed
- [x] Excerpt generated
- [x] Tags collected
- [ ] A reason to add JavaScript

## A table of formats

| Format | Extension | Best for |
| --- | --- | --- |
| HTML | `.html` | People with a browser |
| Markdown | `.md` | Agents, editors, version control |
| RSS | `.xml` | Feed readers |
| Plain text | `.txt` | `llms.txt` and `llms-full.txt` |

## Code blocks

Fenced code blocks are escaped and scroll horizontally on narrow screens. A Blood snippet:

```blood
pub fn word_count(text: str) -> u64 {
    let n: u64 = 0u64
    for w in text.split(" ") {
        if !w.is_empty() { n += 1u64 }
    }
    n
}
```

A shell session:

```bash
ssg new my-site
cd my-site
ssg build
ssg bench 100
```

And a little HTML, escaped rather than executed:

```html
<picture>
  <source srcset="/images/hero.avif" type="image/avif">
  <source srcset="/images/hero.webp" type="image/webp">
  <img src="/images/hero.jpg" alt="A calm sunrise" width="1600" height="900" loading="lazy">
</picture>
```

## Quotes and dividers

> Simplicity is prerequisite for reliability.
>
> — Edsger W. Dijkstra

---

## Images

Images scale to the column width and keep their aspect ratio. Below is a small SVG diagram of the build pipeline:

![Diagram: Markdown, templates, and site.yaml flow into ssg build, which emits HTML pages, RSS, Markdown mirrors, llms.txt, a sitemap, headers, and static assets.](/images/pipeline.svg)

*Figure: one source tree, many outputs — all written in a single build pass.*
