---
title: "Designing a Zero-JavaScript Blog"
date: "2026-12-10"
updated: "2026-12-18"
description: "Why the fastest, most accessible blog is still plain HTML and CSS — and how a few deliberate choices make it feel polished."
tags: [Performance, Design, Web]
categories: [Engineering]
series: "Publishing on the open web"
series_order: 1
---

A blog has one job: deliver words quickly, then get out of the way. Every kilobyte of script shipped to a reader is a tax on that job, and most blogs collect far more tax than they need.

This site ships **zero bytes of JavaScript on its content pages**. Not because scripts are bad, but because nothing here needs one: the text, the links, and the styles all work as plain HTML and CSS. The optional search page is the one place a small script earns its keep; the article you are reading stays plain HTML with its stylesheet inlined in the head.

## The page is the application

When the browser receives the HTML, it already has everything it needs to render. There is no framework boot sequence, no loading spinner, no layout shift after a late font or image arrives. First Contentful Paint and Largest Contentful Paint collapse into the same event.

The practical benefits show up everywhere:

- **One request per page.** The CSS lives inside `<style>` in the document head, so there is no render-blocking stylesheet fetch.
- **System fonts only.** Text renders immediately with the reader's preferred UI font.
- **No third parties.** Nothing to block on, nothing to consent to, nothing to leak visitor data.
- **Predictable output.** The build is deterministic, so a deploy is just a folder of files.

> The fastest request is the one you never make. The second fastest is the one the browser can cache forever.

## CSS that does the work

Without scripts, CSS carries the whole presentation layer. A small set of custom properties covers both color schemes, and the layout adapts to any viewport with grid and flexbox:

```css
:root {
  color-scheme: light dark;
  --bg: #fdfdfc;
  --text: #1b1b18;
  --accent: #1d4ed8;
  --wrap: 44rem;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #111210;
    --text: #e8e6e1;
    --accent: #8ab4ff;
  }
}

.container {
  width: min(100% - 2.5rem, var(--wrap));
  margin-inline: auto;
}
```

The whole theme is about twelve kilobytes minified. That is smaller than most JavaScript bundles' *loading states*.

## Accessibility is a performance feature

Semantic HTML pays for itself twice. A skip link, a `<header>`, a `<main>`, and a `<footer>` give keyboard and screen-reader users a map of the page, while also giving browsers and search engines the same structure. Each page has exactly one `<h1>`, every control has a visible `:focus-visible` outline, and colors are chosen to clear WCAG AA contrast in both light and dark modes.

A short checklist I keep coming back to:

- [x] Skip link as the first focusable element
- [x] One `<h1>` per page; headings never skip levels
- [x] Landmarks for header, navigation, main, and footer
- [x] Dark mode via `prefers-color-scheme`, not a toggle
- [x] No motion unless the reader asks for it
- [ ] Resist the urge to add a "tiny" script later

## What we gave up, and didn't miss

Static pages cannot do everything. There are no threaded comments and no reading-progress bar, and the search page still renders its full catalog with JavaScript disabled. In exchange, the site loads on slow connections, prints cleanly, and is trivially readable by tools that fetch the Markdown mirror instead of scraping HTML.

If a feature truly needs interactivity, it can be a separate page or a progressive enhancement. The article itself stays plain.
