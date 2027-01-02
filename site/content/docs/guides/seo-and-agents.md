---
title: "SEO and agents"
description: "Help people find your site in search engines and AI assistants: what each company documents, which redpen setting it maps to, and the files redpen writes."
order: 8
sidebar_label: "SEO & agents"
updated: "2027-01-02"
---

Search engines and AI assistants find a page the same way: a crawler fetches it, an index stores it, and an answer may quote it. redpen takes care of the technical part by default. This page says what each company documents, what is not confirmed, and what is left for you to do. Nobody can promise a ranking or a citation.

## Search engines and AI assistants

| Product | How it finds pages | redpen setting | What you can do |
| --- | --- | --- | --- |
| Google Search, AI Overviews, AI Mode | [Googlebot and the Search index](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide). A page must be indexed and allowed to show a snippet | `robots` on a page | Verify the site in Search Console, submit the sitemap, and check that it is included under generative AI features |
| Gemini app | [Google's index; `Google-Extended` decides](https://developers.google.com/crawling/docs/google-extended) whether Gemini may train on your text and use it in answers outside Search. It has no effect on Google Search | `allow_ai_training` | Leave it on to be used in Gemini |
| Microsoft Copilot, Bing | [The Bing search service](https://learn.microsoft.com/en-us/microsoft-365-copilot/manage-public-web-access), so Bingbot | `robots` on a page | Add the site to Bing Webmaster Tools, submit the sitemap, and read the [AI Performance report](https://blogs.bing.com/webmaster/February-2026/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview) |
| ChatGPT search | [`OAI-SearchBot`](https://developers.openai.com/api/docs/bots); `ChatGPT-User` opens pages people ask about | `allow_ai_search` | Check that your host or firewall lets the bot in |
| Claude | [`Claude-SearchBot` and `Claude-User`](https://support.claude.com/en/articles/8896518) | `allow_ai_search` | Same |
| Perplexity | [`PerplexityBot` and `Perplexity-User`](https://docs.perplexity.ai/docs/resources/perplexity-crawlers) | `allow_ai_search` | Same |
| Meta AI | [`meta-webindexer` and `meta-externalfetcher`](https://developers.facebook.com/docs/sharing/webmasters/web-crawlers/) | `allow_ai_search` | Same |
| Alexa | [`Amzn-SearchBot` and `Amzn-User`](https://developer.amazon.com/amazonbot) | `allow_ai_search` | Same |
| Mistral | [`MistralAI-Index` and `MistralAI-User`](https://docs.mistral.ai/robots) | `allow_ai_search` | Same |
| DuckDuckGo's answers | [`DuckAssistBot`](https://duckduckgo.com/duckduckgo-help-pages/results/duckassistbot) | `allow_ai_search` | Same |

### What is confirmed, and what is not

- Google says there is [no special markup, file, or way of writing](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) for its AI features. It ignores `llms.txt` and Markdown copies, and content does not need to be cut into small pieces.
- We found no statement from an AI company that its search or assistant reads `llms.txt`. In [a study by Ahrefs](https://ahrefs.com/blog/llmstxt-study/), 97% of such files got no request in a month. redpen writes them because they are handy for coding agents and people who paste docs into a chat.
- Structured data makes [rich results](https://developers.google.com/search/docs/appearance/structured-data/intro-structured-data) possible in Google Search. [Another study](https://ahrefs.com/blog/schema-ai-citations/) found no major effect on AI citations.
- Bing and Google both use the sitemap's `lastmod` when it is accurate.

### Write pages that are easy to quote

- **Write what only you can.** Google names first-hand experience and content that is not already everywhere as what matters most.
- **Answer the question early,** then explain. This helps readers first; no company promises more for it.
- **Use descriptive headings.** Bing's [advice](https://blogs.bing.com/webmaster/February-2026/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview) is clear headings, tables, and evidence such as data and cited sources.
- **Keep facts current,** and set `updated:` when you change them. See [dates](#dates).

### A title for search results

*New in 0.41*

`seo_title` in the frontmatter is the whole `<title>` of a page, without the name of the site after it. The page, its cards, and the link previews keep `title`:

```yaml
title: "Payroll, explained"
seo_title: "How to run payroll for a small business | Acme"
```

Most pages don't need one. Google [may show the heading instead](https://developers.google.com/search/docs/appearance/title-link) when the two don't match, and cuts long titles.

### Who is behind the site

*New in 0.41*

Search engines tell people and companies of the same name apart by their profiles elsewhere. For a company, club, or project, say so in `site.yaml`:

```yaml title="site.yaml"
organization:
  name: Acme                       # the title of the site without it
  logo: /images/logo.png           # at least 112 by 112 pixels
  same_as:
    - https://www.linkedin.com/company/acme
    - https://github.com/acme
```

With only a name, `organization: Acme` is enough. The home page then has the [`Organization` data](https://developers.google.com/search/docs/appearance/structured-data/organization) that Google reads for its logo and knowledge panel, and posts name it as their publisher. `url` is the home page unless you write another.

For a person, put `same_as` into their entry in [`authors`](../reference/site-config.md#authors). Google [uses it, or `url`](https://developers.google.com/search/docs/appearance/structured-data/article), to know who wrote a post.

### Tell search engines about a change

Google and Bing find changes through the sitemap. Bing, which Copilot answers from, also takes single addresses at once through [IndexNow](https://www.indexnow.org/documentation), and passes them on to Yandex, Naver, Seznam, Yep, and Amazon. Google does not take part.

Make up a key of 8 to 128 letters and digits, and put it into a file with the same name, such as `static/3f9a1c7e5b2d.txt`, with the key as its only text. When a page is online that is new, changed, or gone, send its address:

```sh title="terminal"
curl "https://api.indexnow.org/indexnow?url=https://example.com/blog/hello/&key=3f9a1c7e5b2d"
```

For a site under a path, such as `https://example.com/team/`, add `&keyLocation=https://example.com/team/3f9a1c7e5b2d.txt`. Cloudflare's [Crawler Hints](https://developers.cloudflare.com/cache/advanced-configuration/crawler-hints/) send addresses by themselves, but not those of HTML pages unless you set up a cache rule for them, and not where a Worker answers.

Send only what changed, not the whole site after each build. The sitemap covers the rest.

### Keep a page out

`robots` in a page's frontmatter becomes its robots meta tag:

```yaml
robots: "noindex"      # not in search results, and not in sitemap.xml
robots: "nosnippet"    # listed, but not quoted, also not in AI Overviews and AI Mode
```

For Copilot and Bing's answers, `noarchive` and `nocache` are [on their way out](https://blogs.bing.com/search/2026/10/your-content-your-choice-clearer-preferences-for-training-and-grounding/):

- **From February 1, 2027,** Microsoft follows a new tag, as it visits each page again.
- **After March 1, 2027,** it no longer reads the old ones as a choice about AI. If your pages had one of them on December 15, 2026, add the new tag and also record a temporary preference in Bing Webmaster Tools before that day. Otherwise those pages count as allowed until the next visit.

The new tag goes into a template. This one is for every page with `no_copilot: true` in its frontmatter, and leaves the page in Bing's results:

```html title="templates/partials/custom-head.html"
{% if page.no_copilot %}<meta name="Bingbot" content="ai-grounding:disallow">{% endif %}
```

Without it, redpen writes `max-snippet:-1, max-image-preview:large, max-video-preview:-1`, which [lets search engines choose](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag) the length of a quote and show large images. A crawler has to be able to fetch the page to see the tag, so do not also block it in `robots.txt`.

## Outputs at a glance

| Output | Toggle (default) | Purpose |
| --- | --- | --- |
| `feed.xml` | `feed_path: "feed.xml"` | RSS 2.0 feed with full post content |
| `sitemap.xml` | `sitemap: true` | Every indexable page, with `lastmod` where known |
| `robots.txt` | `robots: true` | Crawler rules, AI crawler allowances, sitemap URL |
| `llms.txt` | `llms: true` | Index of posts, docs, pages, and tools |
| `llms-full.txt` | `llms: true` | Full Markdown bodies of every published item |
| `llms-small.txt` | `llms: true` | Abridged digest without full bodies |
| `/_llms-txt/docs*.txt` | `llms: true` | Per-section docs bundles with full Markdown |
| `search-index.json` | `search_index: true` | Structured entries for search and tooling |
| `<url>index.md` | `markdown_mirrors: true` | Markdown copy beside every content page |
| `_headers` | `headers_file: true` | Security headers and content types for hosting |
| `_redirects` | Always when aliases exist | 301 rules from frontmatter `aliases` |

Exact paths and content details are in the [outputs reference](../reference/outputs.md).

## RSS, sitemap, and robots

### RSS feed

`feed.xml` is RSS 2.0 with channel title, home link, description, language, managing editor (when `author` is set), `atom:link`, `lastBuildDate` (the newest post date), and one item per published post with `title`, `link`, `guid`, `pubDate`, excerpt `description`, full `content:encoded`, and tag `category` elements. URLs are absolute using `base_url`. *New in 0.41:* those of the links and pictures in a post are too, so that they work in an email. Only links within the post, such as those of footnotes, stay short. Set `feed_path: ""` to disable it.

Services can send your posts by email or share them from the feed: see [Email and social media](sharing.md).

### Sitemap

`sitemap.xml` lists every page a search engine may show, at exactly its canonical address: home, blog index, posts, standalone pages, docs, tags, topics, and [each page of a long listing](https://developers.google.com/search/docs/specialty/ecommerce/pagination-and-incremental-page-loading). It leaves out drafts, hidden docs, pages with `robots: "noindex"`, `/search/`, `404.html`, redirects, and Markdown mirrors.

A file may hold [50,000 addresses or 50 MB](https://www.sitemaps.org/protocol.html). A larger site gets `sitemap-1.xml`, `sitemap-2.xml`, and so on, and `sitemap.xml` becomes a list of them, so the address you submit stays the same.

#### Dates

`lastmod` is the page's `updated`, else its `date`. Tag, topic, and blog pages use the date of the newest post they list. A page without a date has no `lastmod`: redpen never makes one up, because [Google uses the date only if it is consistently accurate](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap), and Bing uses it to [decide what to crawl again](https://blogs.bing.com/webmaster/July-2025/Keeping-Content-Discoverable-with-Sitemaps-in-AI-Powered-Search).

Set `updated:` when the content really changes, not for a typo or a new tag. On a published page that already has `updated:`, the [visual editor](editor.md) sets it to today when you change the text, title, or description.

### robots.txt

`robots.txt` allows all crawlers and names the sitemap. Two settings decide about AI crawlers, and both are on by default:

| Setting | Crawlers | `false` means |
| --- | --- | --- |
| `allow_ai_training` | `GPTBot`, `ClaudeBot`, `Google-Extended`, `Applebot-Extended`, `CCBot`, `meta-externalagent`, `Amazonbot`, `MistralAI-Training`, and the shared `__usage_ai-training` | Do not train models on this site. Also keeps it out of Gemini answers outside Google Search |
| `allow_ai_search` | `OAI-SearchBot`, `ChatGPT-User`, `Claude-SearchBot`, `Claude-User`, `PerplexityBot`, `Perplexity-User`, `meta-webindexer`, `meta-externalfetcher`, `Amzn-SearchBot`, `Amzn-User`, `MistralAI-Index`, `MistralAI-User`, `DuckAssistBot` | Do not find or open this site to answer questions |

`allow_ai_crawlers: false` turns both off; either setting can turn its half on again. For example, to appear in AI search but stay out of training:

```yaml title="site.yaml"
allow_ai_training: false
```

- `__usage_ai-training` is not a crawler, and is there only if you set `allow_ai_training`, or `allow_ai_crawlers: false`. It is [one name for "do not train on this"](https://datatracker.ietf.org/doc/draft-kelley-aipref-training-preference-signal/), still a draft. [Anthropic](https://support.claude.com/en/articles/8896518) has read it since October 2026, [Microsoft](https://blogs.bing.com/search/2026/10/your-content-your-choice-clearer-preferences-for-training-and-grounding/) does from February 2027, and [Google](https://developers.google.com/crawling/docs/google-extended) and [OpenAI](https://openai.com/index/helping-websites-express-ai-training-preferences/) have said that they will. It is the only name here that Microsoft reads. *New in 0.41, like the crawlers of Meta, Amazon, Mistral, and DuckDuckGo.*
- Googlebot and Bingbot are never blocked, so these settings do not affect Google's AI Overviews or Copilot. Use `robots` on a page for those.
- `robots.txt` is a request. OpenAI, Perplexity, Meta, and Amazon say that `ChatGPT-User`, `Perplexity-User`, `meta-externalfetcher`, and `Amzn-User` may ignore it, because a person asked for the page.
- Ad review is separate, and redpen never blocks it. If you advertise in ChatGPT, OpenAI [requires that `OAI-AdsBot` can visit](https://help.openai.com/en/articles/20001243) your landing page; `AdsBot-Google` [ignores rules for `*`](https://developers.google.com/crawling/docs/crawlers-fetchers/google-special-case-crawlers) and has to be named to be blocked.

## Share image

The share image is the picture that chat apps and social networks show with a link. Set it in a page's frontmatter, or in `site.yaml` for every page without its own:

```yaml
image: "/images/card.png"
image_alt: "What the picture shows"
```

A picture of 1200 by 630 pixels suits most of them. The path starts at the root of your site; redpen turns it into the absolute address that they need, so `base_url` has to be right. `redpen audit` warns about a share image of your site that has no file.

## Metadata and JSON-LD

The default theme's `base.html` emits:

- `<title>` as `Page · Site`, or only `Site` on the home page when titles match. [`seo_title`](#a-title-for-search-results) replaces all of it.
- Meta description: that of the page, else its excerpt unless that is raw HTML or a table, else that of the site. On the home page, that of the site comes second. Also a robots tag, canonical URL (except `404.html`), favicon, and RSS autodiscovery.
- A `<link rel="alternate" type="text/markdown">` pointing at the page's Markdown mirror when mirrors are enabled.
- Open Graph (`og:site_name`, `og:title`, `og:description`, `og:type`, `og:url`) and Twitter card tags. With a [share image](#share-image), also `og:image` and `og:image:alt`.
- For posts: `article:published_time`, `article:modified_time` when `updated` is set, and one `article:tag` per tag.
- JSON-LD: `BlogPosting` on posts (with dates, URL, `mainEntityOfPage`, author, publisher, language, word count, reading time, keywords, optional image), `TechArticle` on docs pages, `BreadcrumbList` on docs pages below the landing page, and on the home page `WebSite`, with [`Organization`](#who-is-behind-the-site) if you describe one, where [Google reads the site name](https://developers.google.com/search/docs/appearance/site-names).

Custom themes own their JSON-LD. Whatever template emits it must escape values correctly:

```html
{{ page.title | json | replace("<", "\\u003c") | safe }}
```

{{< callout type="danger" title="JSON-LD is raw text" >}}
HTML entities are not decoded inside `<script type="application/ld+json">`. Emit every value with `| json | replace("<", "\\u003c") | safe` so quotes stay valid JSON and `</script>` can never close the block early. `redpen audit` verifies that every JSON-LD block parses as JSON.
{{< /callout >}}

## Files for language models

These are a convenience for coding agents and for people who paste docs into a chat. They are not known to help a site appear in search or AI answers.

### llms.txt

`llms.txt` follows the llmstxt.org convention: an H1 site title, a blockquote description, then sections for Posts, Docs, Pages, and Feeds & tools. A section with nothing in it is left out. Docs entries include a per-section bundle link followed by nested page links.

```text
# redpen

> redpen is a static site generator written in Blood. Markdown and templates in; static docs, sites, and blogs out.

This file lists the canonical pages of this site for language models and agents. …

## Docs

- [Get started docs bundle](https://use-redpen.dev/_llms-txt/docs-start.txt)
  - [Install redpen](https://use-redpen.dev/docs/start/install/): Install redpen from a prebuilt release binary, …

## Pages

- [redpen](https://use-redpen.dev/): redpen is a static site generator for docs, sites, and blogs, written in Blood.

## Feeds & tools

- [Sitemap](https://use-redpen.dev/sitemap.xml)
- [Full text (llms-full.txt)](https://use-redpen.dev/llms-full.txt)
- [Abridged digest (llms-small.txt)](https://use-redpen.dev/llms-small.txt)
- [Search index (search-index.json)](https://use-redpen.dev/search-index.json)
```

All links in `llms.txt`, `llms-full.txt`, `llms-small.txt`, and bundles use absolute URLs built from `base_url`.

### llms-full.txt

`llms-full.txt` contains the full Markdown body of every published post, page (including the home page when it has a source `index.md`), and docs page, each preceded by its title, canonical URL, and date/tags or description.

### llms-small.txt

`llms-small.txt` is the abridged digest for tight context budgets. For each post, doc, and page it lists a linked heading, description (or excerpt), and no full body. It also depends on `base_url` for canonical links.

### Per-section docs bundles

Each docs section with visible docs gets a full-Markdown bundle under `/_llms-txt/`:

| Docs section | Bundle path |
| --- | --- |
| Root (`""`) | `/_llms-txt/docs.txt` |
| `start` | `/_llms-txt/docs-start.txt` |
| `guides/advanced` | `/_llms-txt/docs-guides-advanced.txt` |

Bundles contain a site/section heading, description, canonical site line, and each doc's title, URL, description, and raw body separated by horizontal rules.

### Exclusions

- Drafts are excluded from every llms output.
- Docs with `hidden: true` or `sidebar: false` are excluded from llms outputs.
- Any document with `llms: false` is excluded from `llms.txt`, `llms-full.txt`, `llms-small.txt`, and bundles.
- The home page is included when `content/pages/index.md` exists; a synthetic home page is not included.
- Docs landing pages and section pages are included in their section's bundle when they are visible.

## Markdown mirrors

With `markdown_mirrors: true` (default), every content page gets a Markdown mirror next to its HTML:

| Page | HTML | Markdown mirror |
| --- | --- | --- |
| Home | `/index.html` | `/index.md` |
| Post | `/blog/hello/index.html` | `/blog/hello/index.md` |
| Page | `/about/index.html` | `/about/index.md` |
| Docs page | `/docs/guides/install/index.html` | `/docs/guides/install/index.md` |
| Docs landing | `/docs/index.html` | `/docs/index.md` when `content/docs/index.md` exists |

- A mirror is the title as a `#` heading, the description as a blockquote, and the Markdown body. Fence `title=` metadata stays as written. In Markdown mirrors and `llms*.txt`, links to other pages and to files next to the page become addresses from the top of the site, such as `/docs/start/install/`, so they work from every copy. Add `index.md` to such an address to get the Markdown of that page.
- The tags of [shortcodes](shortcodes.md) and [components](components.md) are left out, and what a reader sees of them stays: the text inside as you wrote it, titles as bold lines, and links and images as Markdown. Code samples that show a shortcode stay as they are.
- The docs home mirror comes from `content/docs/index.md`; a synthetic docs landing page has no mirror.
- The home mirror comes from `content/pages/index.md` when present and non-empty; otherwise it falls back to the site title and description.
- Synthetic routes (`blog.html`, `tags.html`, tag pages, topic pages, `/search/`, `404.html`) have no mirrors.
- The default theme links each mirror with `<link rel="alternate" type="text/markdown">` and a `Read as Markdown` footer link. Hidden docs still get mirrors; drafts do not.

## Markdown link rewriting

Write internal links as relative `.md` paths:

```markdown
See [Shortcodes](shortcodes.md) and the [CLI reference](../reference/cli.md#update).
```

In built HTML, redpen rewrites relative and root-relative `.md` `href` values to directory-style page URLs, resolving `.`/`../` against the current page and preserving `#fragment`. External URLs, `mailto:`, protocol-relative links, fragment-only links, and links with query strings are left alone. Template links and search `text` are never rewritten. Markdown mirrors and `llms*.txt` get the same page addresses, also for links with a query and for files next to the page. When `base_url` has a path, such as `https://example.com/team/`, these addresses start with it.

## Host headers and redirects

### `_headers`

`_headers` uses Cloudflare Pages / Netlify syntax. It contains:

- `/*` security headers: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- Markdown mirrors with `Content-Type: text/markdown; charset=utf-8` and a `Link` header that names the HTML page as canonical.
- Text files (`llms*.txt` and docs bundles) with `Content-Type: text/plain; charset=utf-8`.
- `/search-index.json` with `Content-Type: application/json; charset=utf-8` when `search_index: true`.
- `/_assets/*` with a one-year `Cache-Control` when `page_script` or `fingerprint` is enabled. See [caching](performance.md#caching).

See the [outputs reference](../reference/outputs.md#_headers) for the exact rules and a note on Netlify.

Disable the file with `headers_file: false`, for example when your host does not read `_headers`.

### `_redirects`

Frontmatter `aliases` generates 301 rules, written only when at least one alias exists:

```text
/old-install/ /docs/guides/install/ 301
```

Aliases work on posts, pages, and docs. Drafts are excluded, and so are aliases that a page has as its own address. Hosts that support `_redirects` (Cloudflare Pages, Netlify) apply it automatically; configure equivalent redirects elsewhere.

## The audit gate

Run the built-site audit after building and before deploying:

```sh title="terminal"
redpen build
redpen audit
```

`redpen audit` also compares the sitemap with the pages and warns about missing labels, alt text, and unclear links. It checks every HTML file for one `<h1>`, meta description, canonical URL, parseable JSON-LD, script policy, internal links and `#fragment` targets, duplicate ids, inline event handlers, and `javascript:` URLs. See the [audit reference](../reference/audit.md).

## Checklist

1. Set `base_url` to your absolute origin.
2. Give every page a real `description`.
3. Link internally with relative `.md` paths.
4. Run `redpen build`, `redpen audit`, and optionally `redpen search` before publishing.
5. Submit `sitemap.xml` in [Google Search Console](https://search.google.com/search-console) and [Bing Webmaster Tools](https://www.bing.com/webmasters).
6. Check `/llms.txt`, `/search-index.json`, and a `.md` mirror after deploying.
7. Keep hidden pages out of navigation and discovery with `hidden: true` or `search: false` / `llms: false`.
