# Design rules

The rules for everything redpen shows: the default theme (`theme/`), which is also what new sites get, use-redpen.dev (`site/`), and the editor (`editor/`), with the page where one signs in to it in a browser (`web/_web/start.css`). Each has its own look. They share these rules, and the same names for sizes. The colors of the editor can be chosen, so a new color token in `editor/app.css` also needs a line in `themeColors` of `editor/colors.js`. A ready theme there has the colors of its makers in light and dark, and `themeColors` moves only those that can't be read. Red stays for what is wrong or deletes something: what is chosen or can be pressed is `--accent`. On a middle tone, only a very dark or very light red can be read, so the words must say what a red button does. What lies on the page uses the `--page-` tokens, because the page follows the computer.

## Tokens

Set colors, text sizes, corners, and control heights once, in `:root` at the top of the stylesheet. Every other rule uses them.

| Token | What it sets |
| --- | --- |
| `--t-xs` to `--t-2xl` | Text sizes. `--t-m` is body text, `--t-code` is code blocks |
| `--measure` | Width of the column of text in docs, 80 to 85 characters. Posts and pages use `--wrap`, which is as wide in the default theme |
| `--wrap`, `--gutter` | Width of the page, and the space beside it. The top bar, docs columns, and footer all use them |
| `--control` | Height of buttons and fields: 44 px on sites; 32 px in the editor, 44 px for touch |
| `--control-s` | In the editor, height of small buttons: 28 px, 44 px for touch. `--row` is the height of rows in the page list: 28 px, 40 px for touch. Buttons have no other heights, except inside of a field, and Publish for touch: it looks 36 px high, so that it does not fill the bar, and is pressed on 44 |
| `--radius-s`, `--radius`, `--radius-l`, `--pill` | Corners: of small things, boxes, large panels, and tags |
| `--page`, `--bar` | In the default theme, the width of the top bar and home page, and the height of the top bar. In the editor, `--bar` is the height of its bar, with room around the buttons |
| `--field` | Edge of a text field. `--border` is for lines that only decorate |

Margins, padding, and gaps are multiples of 2 px. In the default theme, keep the token names: people override them, in `theme.tokens` and in CSS of their own. A color has a value for light and one for dark mode in one place, with `light-dark()`.

## Checklist

| Rule | Limit | Why |
| --- | --- | --- |
| Text contrast | 4.5:1, large text 3:1 | [WCAG 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) |
| Field edges | 3:1 | [WCAG 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) |
| Targets | 24 × 24 px, or as much space around them | [WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) |
| Focus | A 2 px ring with 2 px of space, never covered | [WCAG 2.4.13](https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html), [2.4.11](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html) |
| Narrow windows | Nothing scrolls sideways at 320 px except code and tables | [WCAG 1.4.10](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) |
| Edges | The top bar, docs columns, and footer start and end within 1.5 px of each other, at every width | They read as a single page |
| Scrolling | Only the page scrolls up and down: no scroll area of its own for the page list or "On this page" | Every link is reached the same way |
| Wider text spacing | Nothing is cut off | [WCAG 1.4.12](https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html) |
| Line length | 85 characters at most, on average over a paragraph's full lines | A little over the 50 to 75 that [Baymard](https://baymard.com/blog/line-length-readability) found best, so tables and code have room |
| A column of text | Everything in it starts and ends at the same two edges | Different widths in a column look like mistakes |
| Text size and line height | 12 px at least; running text 1.5 at least | Our own limits |
| Text size on phones | `text-size-adjust: 100%` on `html` of a site, with `-webkit-` too | Safari on iPhones enlarges some code with long lines without it |
| Reader settings | Follow light or dark, reduced motion, more contrast, and forced colors | [NN/g on dark mode](https://www.nngroup.com/articles/dark-mode/) |

## Patterns

- **Table of contents:** under the title as a closed list on small screens; a plain column that stays in view on wide ones ([NN/g](https://www.nngroup.com/articles/table-of-contents/)). It is the `.toc-box` element in `doc.html` and needs no JavaScript. More than 24 entries, or a window less than 720 px high, and it scrolls with the page instead.
- **Page list of a docs site:** part of the page, not pinned. A pinned list that is taller than the window hides its last links.
- **Column of text:** set the width on the column, never on a paragraph, list, or table inside it. Tables fill it. Tables with four or more columns wrap long paths; on phones a table that cannot fit scrolls in its own box.
- **Navigation on small screens:** one plain button with three lines at the far right of the top bar opens a sheet at the bottom of a phone, near the thumb, or a card on a tablet. It has the links of the top bar and the whole page list. It is a popover, so it needs no JavaScript, closes with Escape or a tap outside, and gives the focus back. The sheet may scroll by itself; the page behind it does not.
- **Options before templates:** what people often want to change is a setting in `theme` in `site.yaml`, checked in `src/look.blood` and applied in `partials/look.html`. A setting changes tokens where it can. Every setting has to keep the limits above.
- **Chosen items** need more than a background color, which forced colors remove.
- **The editor has one filled button in view** where it can: what finishes the work, such as Publish or Create. What is always there, such as New, has an outline.
- **Menus** opened from a button take the focus and give it back when they close. Menus opened by typing leave the focus in the text and say the current choice.
- **Choices that replace someone's work** offer Undo.
- **Messages** say what happened and what to do next, near where it happened ([NN/g](https://www.nngroup.com/articles/error-message-guidelines/)).
- **New CSS features** may improve a page when it still works without them. Check [Baseline](https://webstatus.dev/) first.

## Checks

```sh
node scripts/check-design.mjs path/to/redpen          # every rule above, in headless Chrome
node scripts/check-design.mjs path/to/redpen editor   # only some: site, blog, docs, new, versions, editor, styles
SHOTS=folder node scripts/check-design.mjs path/to/redpen   # also keep the pictures
```

`scripts/check.sh` runs only `styles`, which reads the stylesheets and needs no browser. Look at the pictures too: a page can pass every rule and still look wrong.
