---
title: "Your own components"
description: "Turn an HTML template into a shortcode with typed fields that also shows up as a form in the visual editor."
order: 3
updated: "2026-12-27"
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


In [`redpen edit`](editor.md) the component is in the {{< kbd >}}/{{< /kbd >}} menu, shows as it will look on the page, and has a form for its fields.

## Template

- Attributes are variables. They are escaped like any other value.
- `content` is the rendered Markdown between the tags. A component that does not use it needs no closing tag.
- The usual [template syntax](../reference/template-syntax.md) works, including `include`.
- Put the styles in your stylesheet. Component templates follow the same rule as the rest of the site: no scripts.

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

## Rules

- Components work in the middle of a sentence and inside other components.
- A component with the name of a [built-in shortcode](shortcodes.md) replaces it.
- A template error in a component stops `redpen check` and `redpen build` and names the template or the page that uses it.
