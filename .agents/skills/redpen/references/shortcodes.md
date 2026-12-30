# Shortcodes and components

Shortcodes put more than Markdown on a page without raw HTML. Some are built in; a component is one that the site adds itself.

## Rules for all of them

- They work in Markdown bodies, not in frontmatter, fenced code, or inline code.
- A block goes with each tag on its own line and Markdown between the tags. Blocks can hold other shortcodes, up to 8 levels deep.
- A name that doesn't exist, or a tag that is never closed, stays on the page as text, `{{< like this >}}`. An unclosed `card` or component comes out empty, with its text after it. `redpen check` warns about these, with the file and the line.
- Attribute values are plain text, and escaped. Write `&quot;` and `&#39;` for quotes when a value has both kinds. `href` and `src` take relative, `http`, and `https` addresses.
- Markdown copies, `llms*.txt`, and search leave out the tags and keep what a reader sees, including what a component prints from its attributes.

## Built in

| Shortcode | Attributes | Use it for |
| --- | --- | --- |
| `callout` | `type` (`note`, `tip`, `info`, `warning`, `caution`, `important`, `danger`), `title` | A note beside the text |
| `details` | `summary` | Detail that most readers skip |
| `steps` | none | A numbered list of instructions |
| `tabs`, `tab` | `tabs`: `label`; `tab`: `title` | One of several choices, such as an operating system |
| `cards`, `card` | `card`: `title`, `href`, `icon`, `description` | A grid of boxes; `card` also works alone |
| `link-card` | `href` and `title` (both needed), `description`, `icon` | One large link |
| `figure` | `src` (needed), `alt`, `caption`, `width`, `height`, `loading` (`lazy`, `eager`) | A picture with a caption |
| `kbd` | none | A key, inside a sentence |

`link-card` and `figure` have no closing tag, and a `card` with a `description` needs none. A `link-card` without a title or a valid `href`, or a `figure` without a valid `src`, is left out without a message. `icon` is a character or a short text, not the name of an icon.

````markdown
{{< callout type="warning" title="Back up first" >}}
This **replaces** the database.
{{< /callout >}}

{{< steps >}}
1. Install it.
2. Press {{< kbd >}}Ctrl+K{{< /kbd >}}.
{{< /steps >}}

{{< tabs label="Operating system" >}}
{{< tab title="Debian" >}}
```sh
sudo apt install git
```
{{< /tab >}}
{{< tab title="macOS" >}}
Run `brew install git`.
{{< /tab >}}
{{< /tabs >}}

{{< cards >}}
{{< card title="Guides" href="/docs/guides/" >}}
Learn it **step by step**.
{{< /card >}}
{{< link-card href="/docs/reference/" title="Reference" description="Every setting." >}}
{{< /cards >}}

{{< details summary="Why?" >}}
The long answer.
{{< /details >}}

{{< figure src="/images/flow.png" alt="Three boxes in a row" caption="How it works." >}}
````

A `figure` with only `width="240"` (or `440`) is a small (or medium) picture, as the sizes in `redpen edit` are; the height follows. Don't make the file itself smaller for that.

Tabs need no script and bring their own styles; rules of yours for `.tabs`, `.tab > label`, and `.tab-panel` win over them. The other shortcodes are styled by the theme's stylesheet.

A title on a code block needs no shortcode: ```` ```toml title="site.yaml" ````.

## Make a component

A file `templates/components/NAME.html` is the shortcode `NAME`. There is nothing to register. Use one when the same HTML comes up twice, or when a page needs a layout that Markdown can't make.

`templates/components/pricing.html`:

```html
{#
label: Pricing card
description: A plan with a price
fields:
  plan: text
  price: text
  period: [month, year]
  featured: {type: toggle, label: Highlight it}
  href: link
#}
<section class="pricing{% if featured %} is-featured{% endif %}">
  <h3>{{ plan }}</h3>
  <p>{{ price }} per {{ period | default("month") }}</p>
  {{ content }}
  {% if href %}<a href="{{ href }}">Choose {{ plan }}</a>{% endif %}
</section>
```

```markdown
{{< pricing plan="Team" price="$20" featured="true" href="/signup/" >}}
Everything in **Free**, plus shared drafts.
{{< /pricing >}}
```

- The template gets the attributes as variables, `content` (the rendered Markdown between the tags), and `attrs` (a map of all attributes). It does not get `site` or `page`: pass what it needs as an attribute.
- `"true"` and `"false"` arrive as booleans. Everything else is text.
- The comment at the top is for the form in `redpen edit`, and may be left out. Field types: `text`, `lines`, `toggle`, `image`, `link`, `number`, `color`, or a list of choices. The long form is `{type: text, label: Plan name, default: Free}`; a `default` also applies on the page.
- A `link` field with a `javascript:`, `vbscript:`, or `data:` address is left empty, and `check` and `audit` name it.
- Keep the order of headings on the page: an `<h3>` in a component needs an `<h2>` before it, or `audit` warns.
- A component that never prints `content` needs no closing tag.
- [Template syntax](templates.md) works as everywhere, `include` too. Styles go in the site's own CSS file. The theme's `.prose p` and the like win over a single class there, so write `.pricing p.price` rather than `.price`. No scripts.
- For a grid, put your components between `{{< cards >}}` and `{{< /cards >}}`, or make an outer component that prints `content`.
- **The same list on two pages:** a component can't read `site.yaml`. Either repeat the calls on both pages, which keeps the text in search and the Markdown copies, or keep the list in `site.yaml` and loop over it in a partial (`{% for class in site.classes %}`), which keeps it in one place but out of search and the copies. Ask which matters more if the person will edit the list.
- A component with the name of a built-in shortcode replaces it, for every page of the site.
- An error in a component stops `check` and `build`, which name it.
