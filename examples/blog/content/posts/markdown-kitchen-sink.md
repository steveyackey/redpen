---
title: "Markdown Kitchen Sink"
date: "2026-10-08"
description: "A reference post that exercises every feature the default theme styles: Markdown syntax, tables, task lists, code blocks, quotes, images, shortcodes, and Unicode."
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

Fenced code blocks are escaped and scroll horizontally on narrow screens. Add `title="filename"` to the info string to render a titled frame with a caption bar. A Blood snippet:

```blood title="word_count.blood"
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
redpen new my-site
cd my-site
redpen build
redpen bench 100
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

![Diagram: Markdown, templates, and site.yaml flow into redpen build, which emits HTML pages, RSS, Markdown mirrors, llms.txt, a sitemap, headers, and static assets.](/images/pipeline.svg)

*Figure: one source tree, many outputs — all written in a single build pass.*

## Callouts, details, and Keys

Shortcodes add a little structure without raw HTML:

{{< callout type="tip" title="Shortcodes are optional" >}}
Callouts, figures, collapsible details, and keyboard keys are written as double-brace shortcode markers and expanded only in the rendered HTML. Markdown mirrors keep the original source.
{{< /callout >}}

{{< details summary="What is inside this disclosure?" >}}
A native `<details>` element, which works with JavaScript disabled and is announced correctly by screen readers. Press {{< kbd >}}Enter{{< /kbd >}} or {{< kbd >}}Space{{< /kbd >}} to toggle it.
{{< /details >}}

{{< figure src="/images/pipeline.svg" alt="Diagram: Markdown, templates, and site.yaml flow into redpen build, which emits HTML pages, RSS, Markdown mirrors, llms.txt, a sitemap, headers, and static assets." caption="The figure shortcode wraps an image with a caption and optional dimensions." width="720" height="360" loading="lazy" >}}

## Link cards, cards, and steps

A `link-card` turns one link into a scannable card with an optional icon, title, and description:

{{< link-card href="/blog/agent-friendly-static-sites/" title="Agent-Friendly Static Sites" description="How llms.txt, Markdown mirrors, RSS, and structured data make a site legible to both people and software agents." icon="🤖" >}}

Wrap several `card` blocks in `cards` for a responsive grid. Each card can carry Markdown in its body:

{{< cards >}}
{{< card title="Designing a Zero-JavaScript Blog" href="/blog/designing-a-zero-js-blog/" icon="⚡" >}}
Why plain HTML and CSS still make the fastest, most accessible blog — and the few deliberate choices that keep it feeling polished.
{{< /card >}}
{{< card title="Writing Tools in Blood" href="/blog/writing-tools-in-blood/" icon="🧰" >}}
Notes from building a static site generator in **Blood**: explicit effects, predictable performance, and a library-first build pipeline.
{{< /card >}}
{{< /cards >}}

For procedures, `steps` adds CSS-numbered badges around an ordered list while nested Markdown stays readable:

{{< steps >}}
1. Write the draft in Markdown with YAML frontmatter.
2. Run `redpen build` to render HTML, feeds, and agent-facing files.
   - Check the Markdown mirror in `public/`.
   - Inspect `/llms.txt` and `/search-index.json`.
3. Run `redpen audit` and fix any reported links or metadata before publishing.
{{< /steps >}}
