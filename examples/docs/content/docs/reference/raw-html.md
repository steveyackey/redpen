---
title: "Raw HTML opt-in"
description: "How to enable trusted raw HTML in Markdown with raw_html, why escaping is the default, and what still runs when raw HTML is allowed."
order: 4
raw_html: true
---

Markdown raw HTML is escaped by default: tags such as `<kbd>` or `<div>` appear as literal text instead of being interpreted. That keeps untrusted Markdown safe and keeps content pages free of executable markup by construction.

## Opt in per page or per site

Add `raw_html: true` to a page's frontmatter when its Markdown is trusted:

```yaml
---
title: "Raw HTML opt-in"
raw_html: true
---
```

The site-wide equivalent is `allow_raw_html: true` in `site.yaml`. Only enable either switch for content you control: raw HTML is passed through without sanitizing, so never turn it on for Markdown written by untrusted visitors.

{{< callout type="warning" title="Trusted content only" >}}
`raw_html` and `allow_raw_html` disable the Markdown HTML escaper. Prefer shortcodes or template markup for ordinary pages, and reserve raw HTML for a specific trusted page that needs it. The audit still checks one `<h1>`, metadata, JSON-LD, internal links, and the no-script rule.
{{< /callout >}}

Shortcodes, syntax highlighting, and the table of contents still run when raw HTML is enabled. Markdown mirrors, `llms*.txt`, and the search index `text` field keep the raw source as written.

## Rendered example

Inline raw HTML works alongside Markdown: press <kbd>Ctrl</kbd> + <kbd>K</kbd> to open search. This block is written directly as raw HTML in the Markdown source:

<div class="callout callout-tip" role="note">
  <p class="callout-title">Raw HTML block</p>
  <p>This box renders because the page opts in with <code>raw_html: true</code>. Without the opt-in, the tags would be shown as escaped text.</p>
</div>

Keep the same limits in mind as with template markup: no executable scripts, no inline event handlers, and no `javascript:` URLs.
