---
title: "Translate your site"
sidebar_label: "Translations"
description: "Put a site online in several languages, one page at a time, with a language menu and search in each language."
order: 6
updated: "2026-12-31"
---

*New in 0.24*

A redpen site can be in several languages. The main one keeps its addresses, and each other one has its own part of the site, such as `/de/` for German. You can translate one page today and the next one in a month: readers always get a whole site.

## Start a language

```sh title="terminal"
redpen new translation de
```

This puts the language into `site.yaml`, after the main one:

```yaml title="site.yaml"
languages: [en, de]
```

It also makes `content/translations/de/site.yaml` with the texts of your site: its title and description, the menu, and the footer. Translate them there. Every other setting stays in the `site.yaml` at the top and holds for all languages.

## Translate a page

```sh title="terminal"
redpen new translation de docs/install
```

This copies the page to the same place below `content/translations/de/`. The copy is a draft, so nobody sees it yet. Translate its title, description, and text, then remove `draft: true`. The [visual editor](editor.md#translations) does the same with a click, and shows the original beside the page.

The copy has no `order` and no `section_order`: a translation stands where its original does.

| Original | German |
| --- | --- |
| `content/docs/install.md` | `content/translations/de/docs/install.md` |
| `content/posts/hello.md` | `content/translations/de/posts/hello.md` |
| `content/pages/about.md` | `content/translations/de/pages/about.md` |
| `content/docs-versions/1.0/install.md` | `content/translations/de/docs-versions/1.0/install.md` |

The file name is what connects the two, so keep it. For an address in the other language, set `slug: installation` in the translation. Links in the text can stay as they are: each one leads to the German page if there is one, and to the original if not.

## What readers get

- **A menu in the top bar** with every language. It opens the same page in the other language, or the home page there if it isn't translated.
- **All of the docs.** A docs page that is not translated shows the original, with a note that says so. Posts and other pages are in a language only when they are translated.
- **One language at a time:** the menus, "Previous" and "Next", search, tags, and the feed.
- **The words around your text**, such as "Search" or "On this page", in their language, with dates as people write them there. Arabic, Hebrew, and other languages that are read from right to left turn the page around.
- **Search engines** learn which pages are translations of each other. A page that shows the original names it as such and is not in the sitemap.

No JavaScript is needed for any of it.

## Keep up with changes

`redpen check` lists, for each language, the docs that are not translated, drafts of translations, translations whose original has changed since, translations whose original is gone, and words that redpen has none for in that language. None of these stops a build.

It knows that an original has changed from `translation_of` in the translation, which `redpen new translation` writes. When you have brought a translation up to date, copy the new value from the message into it, or choose **Up to date** in the [visual editor](editor.md#translations). redpen never changes a translation by itself.

## The words of redpen

redpen has its own words in Arabic, Chinese (simplified), Dutch, English, French, German, Hebrew, Italian, Japanese, Korean, Polish, Portuguese, Russian, Spanish, and Turkish. To change one, or to add another language, write them under `ui`. A word that is missing is the one of the main language.

```yaml title="content/translations/sv/site.yaml"
title: Min sida
ui:
  search: Sök
  on_this_page: På den här sidan
```

The [list of words](../reference/template-context.md#words) is in the reference. `ui` in the `site.yaml` at the top changes the words of the main language.

A language that redpen has no name for needs one: `languages: [en, {code: tlh, name: tlhIngan Hol}]`.

A site in one language that is not English gets the words with a list of one: `languages: [de]`. If the site has `language` too, it must be the same.

## With versions of the docs

[Versions](versions.md) and translations work together. The language menu stays in the version that you read, and the version menu stays in the language. `redpen new version` also keeps the translations of the old version.

## Remove a language

Take it out of `languages` and delete its folder. Without the rest of the setting and `content/translations/`, the site is what it was before.

## With templates of your own

`redpen update` brings the language menu, the words, and the layout from right to left to sites that use the default theme. If you changed the header, run `redpen update` first, then add this line where the menu should be:

```html title="templates/partials/header.html"
{% if languages %}{% include "partials/language-menu.html" %}{% endif %}
```

`redpen check` tells you when your templates have no way to the other languages. The values behind it are in the [template context reference](../reference/template-context.md#languages).
