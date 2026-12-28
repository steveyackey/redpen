---
title: "Agent-Friendly Static Sites"
date: "2026-11-21"
description: "Search engines are no longer the only readers. Here is how llms.txt, Markdown mirrors, RSS, and structured data make a site legible to both people and software agents."
tags: [Agents, SEO, Web]
categories: [Publishing]
series: "Publishing on the open web"
series_order: 2
---

For twenty years, "SEO" meant making a page legible to a crawler that parsed HTML and followed links. That crawler still exists, but a growing share of readers arrive through language models, research agents, and command-line tools that would much rather read clean Markdown than reverse-engineer a navigation menu.

An agent-friendly site does not need new infrastructure. It needs the same content published in formats that are easy to fetch, parse, and cite.

## One source, several views

Every document in this site is written once as Markdown with YAML frontmatter. The build emits several views of that same source:

| Output | Path | Purpose |
| --- | --- | --- |
| HTML page | `/blog/<slug>/` | Reading in a browser |
| Markdown mirror | `/blog/<slug>/index.md` | Lossless text for agents and diffing |
| RSS feed | `/feed.xml` | Syndication with full content |
| Site index | `/llms.txt` | Compact map of every canonical page |
| Full corpus | `/llms-full.txt` | Every post and page as one plain-text file |
| Sitemap | `/sitemap.xml` | Canonical URLs and last-modified dates |

Because all of these come from the same source, they cannot drift apart. Add a post, and the feed, sitemap, `llms.txt`, and mirrors all update in the same build.

## Discovery hints in the head

Browsers and crawlers discover the alternative representations through standard `<link>` elements:

```html
<link rel="canonical" href="https://example.com/blog/agent-friendly-static-sites/">
<link rel="alternate" type="application/rss+xml"
      title="Field Notes" href="https://example.com/feed.xml">
<link rel="alternate" type="text/markdown"
      href="/blog/agent-friendly-static-sites/index.md">
```

The Markdown alternate is the single highest-leverage addition. An agent that respects it saves tokens, avoids boilerplate, and gets heading structure exactly as the author wrote it.

## Structured data without a framework

Posts carry a JSON-LD `BlogPosting` object with headline, description, publication and modification dates, author, word count, and keywords. Other pages describe the site itself as a `WebSite`. The data is generated from the same frontmatter as the visible page, so titles and dates never disagree.

For self-hosted or CDN deployments, a `_headers` file tells the host to serve Markdown mirrors with the right content type and to add conservative security headers:

```text
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY

/blog/agent-friendly-static-sites/index.md
  Content-Type: text/markdown; charset=utf-8
```

## Robots, deliberately

`robots.txt` allows everyone by default and adds explicit `Allow: /` blocks for the major AI crawlers. That is a policy decision, not a technical accident: if you want your writing cited by assistants, say so clearly, and if you do not, change a single setting in `site.yaml` instead of playing whack-a-mole with user-agent strings.

The result is a site that reads well in a browser, a feed reader, a terminal with `curl`, or an agent's context window — with no extra work at publish time.
