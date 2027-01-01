---
title: "Your own components"
description: "Turn an HTML template into a shortcode with typed fields that also shows up as a form in the visual editor."
order: 3
updated: "2026-12-30"
---

A file in `templates/components/` is a component. Its name is the shortcode, its variables are the attributes, and there is nothing to register.

## Example

The file `templates/components/pricing.html`, and how to use it in Markdown:

```html
{#
label: Pricing card
description: A plan with a price
fields:
  plan: text
  price: text
  featured: {type: toggle, label: Highlight it}
  period: [month, year]
#}
<section class="card{% if featured %} is-featured{% endif %}">
  <h3>{{ plan }}</h3>
  <p>{{ price }} per {{ period }}</p>
  {{ content }}
</section>
```

```markdown
{{< pricing plan="Team" price="$20" period="month" featured="true" >}}
Everything in **Free**, plus shared drafts.
{{< /pricing >}}
```


In [`redpen edit`](editor.md) the component is in the {{< kbd >}}/{{< /kbd >}} menu, shows as it will look on the page, and has a form for its fields. When its template changes, the open page follows. Some show the change once you open the page again, such as components around text of the page, in a quote, in a block of HTML, or with another outermost element than before.

## Template

- Attributes are variables. They are escaped like any other value.
- `content` is the rendered Markdown between the tags. A component that does not use it needs no closing tag.
- The usual [template syntax](../reference/template-syntax.md) works, including `include`.
- Put the styles in your stylesheet. Component templates hold HTML; `redpen audit` rejects scripts in them, except files you [allow by name](../reference/audit.md#allow-your-own-scripts).

For a part that reacts to the reader, such as a calculator, see [Components written in Blood](blood-components.md), and for animations and parts from a library such as SerumUI, [Blood UI on a page](blood-ui.md). Both are experimental.

## Fields

The comment at the top is optional. Without it the fields are read from the template, and names such as `image`, `href`, or `color` get a matching input.

| Field | Input |
| --- | --- |
| `plan: text` | One line |
| `notes: lines` | Several lines |
| `featured: toggle` | On or off |
| `period: [month, year]` | One of the choices |
| `photo: image` | Image picker with upload |
| `href: link` | Address |
| `count: number` | Number |
| `accent: color` | Color |
| `plan: {type: text, label: Plan name, default: Free}` | With a label and a default |

## A whole page

A page can be made of components, so its layout stays in the templates and its words stay in one Markdown file. Give each part of the page a component, put them in the page in order, and let the page template print `{{ page.content }}`.

```markdown
{{< band >}}
## What you can build

{{< features >}}
{{< feature >}}
### [Blogs](../docs/guides/blogs.md)

Posts with tags, series, and RSS.
{{< /feature >}}
{{< /features >}}
{{< /band >}}
```

In `redpen edit`, click any text to change it, or select a part to change its fields. The home page of this site is made this way: see its [Markdown](https://github.com/steveyackey/redpen/blob/main/site/content/pages/index.md) and its [components](https://github.com/steveyackey/redpen/tree/main/site/templates/components).

## In the Markdown copy

The [Markdown copy](seo-and-agents.md) of a page, the `llms` files, and search leave out the tags of components and keep what a reader sees. The text between the tags stays as you wrote it. The rest comes from the HTML of your template:

- Headings, lists, and code in the template become Markdown. Other text becomes plain paragraphs.
- Links, images, videos, and frames keep their addresses. A link without text uses its `aria-label`.
- Hidden parts are left out: `hidden`, `aria-hidden="true"`, inline SVG, and styles.

Fields that the template uses only for a class or a style are not in the copy.

## Rules

- A `link` field that holds a `javascript:`, `vbscript:`, or `data:` address is left empty. `redpen check` and `redpen audit` name the page and the field.
- Components work in the middle of a sentence and inside other components.
- A component with the name of a [built-in shortcode](shortcodes.md) replaces it.
- A template error in a component stops `redpen check` and `redpen build` and names the template or the page that uses it.
