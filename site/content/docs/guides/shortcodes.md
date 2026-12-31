---
title: "Shortcodes"
description: "Add callouts, figures, collapsible details, tabs, keyboard keys, link cards, cards, steps, and titled code frames to Markdown without raw HTML."
order: 3
updated: "2026-12-30"
---

Shortcodes are small markers written in Markdown. At render time redpen expands them into accessible HTML. Markdown mirrors and `llms*.txt` leave out the tags and keep what a reader sees: the text inside, titles as bold lines, and links and images as Markdown. A callout without a title gets its type as a word, such as "Danger". The `text` field of `search-index.json` does the same, without the addresses.

A few rules apply to every shortcode:

- Shortcodes are not expanded inside fenced code blocks or inline code.
- Attribute values are plain text, and are HTML-escaped on the page. HTML entities work in them, except `&lt;`: write `title="The &quot;big&quot; one, it's here"` for a value with both kinds of quotes.
- `href` and `src` accept only relative, `http`, and `https` URLs. Protocol-relative `//` URLs and other schemes are rejected.
- Block shortcodes can nest up to 8 levels deep.
- An unknown shortcode name is left as literal text. `redpen check` warns about it, with the file and the line.

## Callouts

Wrap Markdown in a callout to set off a note, tip, warning, or danger. The type chooses the accent style; `title` is optional.

```markdown
{{< callout type="tip" title="Pro tip" >}}
Markdown **body** text goes here, including lists and code.
{{< /callout >}}
```

| Type | Use for |
| --- | --- |
| `note` | Neutral context (default when the type is missing or unknown) |
| `tip` | Helpful shortcuts and recommendations |
| `info` | Background that explains a decision or format |
| `warning` | Steps that can lose data or break a build |
| `caution`, `important` | Aliases styled with the warning/info accents |
| `danger` | Destructive actions |

{{< callout type="tip" title="Callouts are plain HTML" >}}
A callout renders as `<aside class="callout callout-tip" role="note">` with an optional `<p class="callout-title">`. Screen readers announce it as a note.
{{< /callout >}}

## Figures

`figure` wraps an image in `<figure class="figure">` with a caption and optional dimensions.

```markdown
{{< figure src="/images/diagram.png" alt="Build pipeline" caption="How inputs become outputs." width="720" height="260" loading="lazy" >}}
```

{{< figure src="/pen.svg" alt="The redpen logo: a red pen drawing a line." caption="Static files in static/ are copied to the output root, ready for figures and templates." width="210" height="84" loading="lazy" >}}

- `src` is required and must be a relative, `http`, or `https` URL.
- `alt` describes the image; leave it empty only for decorative images.
- `caption`, `width`, and `height` are optional.
- `loading` defaults to `lazy`, with `decoding="async"`. Set `loading="eager"` for an image above the fold.
- Width and height let the browser reserve space, so text does not move. `redpen build` fills them in from the file when you leave them out. To show a picture smaller than it is, give only `width`; the height follows.

A figure with a missing or unsafe `src` is omitted.

## Collapsible details

`details` renders a native `<details class="details">` element with a `<summary>`. It works without JavaScript and is keyboard accessible.

```markdown
{{< details summary="Show the full explanation" >}}
Hidden Markdown body with **formatting**, lists, and links.
{{< /details >}}
```

{{< details summary="Show the full explanation" >}}
This paragraph is visible only after the reader opens the disclosure. It can contain **bold text**, lists, code, and links.

1. First hidden step.
2. Second hidden step.
{{< /details >}}

If `summary` is omitted, the label defaults to "Details".

## Tabs

`tabs` shows one of several choices at a time, such as the steps for each operating system. Put each choice in a `tab` with a `title`:

````markdown
{{< tabs label="Operating system" >}}
{{< tab title="NixOS" >}}
```nix
programs.git.enable = true;
```
{{< /tab >}}
{{< tab title="Debian" >}}
```sh
sudo apt install git
```
{{< /tab >}}
{{< /tabs >}}
````

{{< tabs label="Operating system" >}}
{{< tab title="NixOS" >}}
```nix
programs.git.enable = true;
```
{{< /tab >}}
{{< tab title="Debian" >}}
```sh
sudo apt install git
```
{{< /tab >}}
{{< /tabs >}}

- The first tab is open when the page loads. Readers switch with a click, a tap, or the arrow keys.
- Tabs are radio buttons and CSS, so they need no JavaScript, and `page_script` can stay off.
- `label` on `tabs` is optional. Screen readers say it when a reader gets to the tabs.
- A link to a heading inside a tab shows that tab. On paper, every tab is printed.
- Markdown copies and `llms*.txt` have every tab, each with its title as a bold line.
- A page with tabs gets a small stylesheet that works in any theme. It uses the theme's `--border`, `--muted`, `--text`, and `--accent` colors, and is in a cascade layer, so your own rules for `.tabs`, `.tab`, and `.tab-panel` always win.
- For other HTML, such as tabs that remember the choice, add `templates/components/tabs.html`. A [component of your own](components.md) replaces the built-in shortcode of the same name.

## Keyboard keys

Wrap a key or shortcut in `kbd`:

```markdown
Press {{< kbd >}}Ctrl+K{{< /kbd >}} to open search.
```

Press {{< kbd >}}Ctrl+K{{< /kbd >}} to open search, or {{< kbd >}}Ctrl+C{{< /kbd >}} to stop a preview server. The text inside is HTML-escaped and rendered inside `<kbd>`.

## Link cards

`link-card` renders a single standalone link as `<a class="link-card">` with an optional icon and description.

```markdown
{{< link-card href="/docs/reference/cli/" title="CLI reference" description="Every command, flag, and exit code." icon="→" >}}
```

{{< link-card href="/docs/reference/cli/" title="CLI reference" description="Every command, flag, exit code, and JSON result shape." icon="→" >}}

`href` and `title` are required. `description` and `icon` are optional. Attributes are escaped and `href` is restricted to relative, `http`, and `https` URLs. A link card with a missing title or unsafe `href` is omitted.

## Cards and grids

Wrap one or more `card` blocks in a `cards` container to get a responsive grid. A card's title can link somewhere, and its body is rendered as Markdown.

```markdown
{{< cards >}}
{{< card title="Templates" href="/docs/guides/templates/" icon="▸" >}}
Layouts, includes, filters, and the template language.
{{< /card >}}
{{< card title="Docs sites" href="/docs/guides/docs-sites/" icon="#" >}}
Sections, ordering, sidebar, TOC, and the pager.
{{< /card >}}
{{< /cards >}}
```

{{< cards >}}
{{< card title="Templates" href="/docs/guides/templates/" icon="▸" >}}
Layouts, includes, filters, and the **template language**.
{{< /card >}}
{{< card title="Docs sites" href="/docs/guides/docs-sites/" icon="#" >}}
Sections, ordering, sidebar, TOC, breadcrumbs, and the pager.
{{< /card >}}
{{< /cards >}}

A single card can be written in self-closing form with a `description` attribute instead of a body:

```markdown
{{< card title="CLI reference" href="/docs/reference/cli/" description="Every command and flag." icon="▸" >}}
```

- `title` is optional. A card with no title, text, description, or icon is left out.
- `href` is optional. Without a valid URL the title renders as plain text instead of a link.
- `description` and `icon` are optional; card bodies are rendered recursively as Markdown.
- Nested shortcodes inside `cards` and `card` bodies are rendered up to depth 8.

## Steps

`steps` wraps an ordered list and styles each top-level item with a numbered badge. Items can contain nested lists and other Markdown.

```markdown
{{< steps >}}
1. Write the page in Markdown with YAML frontmatter.
2. Preview it with `redpen serve`.
3. Build and audit before publishing.
{{< /steps >}}
```

{{< steps >}}
1. Write the page in Markdown with YAML frontmatter.
2. Preview it with `redpen serve`.
   - Check the rendered page and table of contents.
   - Follow relative `.md` links to confirm they resolve.
3. Publish with `redpen build` and gate it with `redpen audit`.
   - `redpen audit` exits non-zero on broken links or fragments.
   - Fix findings before deploying.
{{< /steps >}}

## Titled code fences

Add a `title` to a fenced code block's info string to wrap it in a `<figure class="code-frame">` with a `<figcaption class="code-title">` caption bar. Syntax highlighting still uses the language after the fence; the title is HTML-escaped.

```toml title="site.yaml"
title: "Field Notes"
description: "Essays on fast, accessible static sites."
base_url: "https://example.com"
```

Title values may use double quotes, single quotes, or no quotes when there is no whitespace:

```sh title=build.sh
redpen build
redpen audit
```

Untitled fences render as a plain `<pre>` block. Titles are preserved in Markdown mirrors and llms bundles.

## Your own shortcodes

An HTML file in `templates/components/` becomes a shortcode with its own fields. See [Your own components](components.md).

## Which one to use

- **One of several choices:** `tabs`.
- **Extra detail that most readers skip:** `details`.
- **Multi-step workflows:** wrap an ordered list in `steps`.
- **Navigation:** use `cards` or `link-card`.
- **Keyboard hints:** use `kbd`.
- **Raw layout:** put it in a template, or opt in to raw HTML for a specific trusted document only.

{{< callout type="note" title="Shortcodes are Markdown-body only" >}}
Shortcodes are expanded only in Markdown bodies, never in YAML frontmatter. Inside fenced code blocks they are left alone, which is how the examples on this page stay readable.
{{< /callout >}}
