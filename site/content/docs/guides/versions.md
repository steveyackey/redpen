---
title: "Versions of your docs"
sidebar_label: "Docs versions"
description: "Keep the docs of older releases online beside the current ones, with one command and a menu to switch."
order: 5
updated: "2026-12-31"
---

*New in 0.22*

Most docs need one version. If all your readers use the newest release, or a release changes little, write "New in 2.1" where it matters and stop here. Keep versions when people stay on an older release for months and its docs would mislead them otherwise.

## Start a new version

Say you are about to release 2.0, and the docs you have now are for 1.0:

```sh title="terminal"
redpen new version 2.0 --from 1.0
```

- The docs stay where they are, in `content/docs/`, at the addresses they have. From now on, they are for 2.0.
- A copy of them, as they were, is in `content/docs-versions/1.0/`. Its pages are at `/docs/1.0/`.
- `site.yaml` lists both, the current one first:

```yaml title="site.yaml"
docs_versions: ["2.0", "1.0"]
```

Next time, redpen knows the name of the present docs: `redpen new version 3.0` is enough.

When the command can't finish, it says why and leaves the site as it was.

## What readers get

- **A menu** above each docs page, with every version. It opens the same page in the other version, or the first page if that version doesn't have it.
- **A note on old pages** that says which version they are about and links to the current page.
- **One version at a time:** the page list, "Previous" and "Next", links, and search stay in the version that they read.
- **Search engines find the current docs.** Old pages name the current page as the original, and are not in the sitemap, `llms.txt`, or the search of the site. An old page that the current docs no longer have stays its own original.

No JavaScript is needed for any of it.

## Correct an old version

Old pages are Markdown files like all others. Edit them in `content/docs-versions/1.0/`, or choose the version above the page list of [`redpen edit`](editor.md#older-versions-of-the-docs). Nothing you do there changes another version, and nothing you change in `content/docs/` changes an old one.

- Links between files, such as `[Install](../start/install.md)`, lead to the page of the same version. So do links in the copy that were written as addresses, because `redpen new version` rewrites them. `redpen check` names links in old pages that still lead to the current docs.
- To lead to another version on purpose, write its address: `[In 2.0](/docs/start/install/)`.
- Pictures in `static/` are shared by all versions. When a picture changes for the new version, give it a new name.
- `url`, `slug`, and `aliases` in an old page count from its version: `aliases: [/docs/setup/]` in 1.0 is `/docs/1.0/setup/`. An address outside the docs, such as `/install/`, stays with the current page, and the old page has the address of its file.

## Remove an old version

Delete its folder and take its name out of `docs_versions`. If other sites link to it, add a rule for your host in `static/_redirects`:

```text title="static/_redirects"
/docs/1.0/* /docs/:splat 301
```

To go back to docs without versions, remove `docs_versions`. redpen then ignores `content/docs-versions/`.

## Names

A name is part of an address and of a path, so it has letters, digits, dots, dashes, and underscores: `2.0`, `v2`, or `2026-spring`. It is read as you write it, so `1.10` is not 1.1, with or without quotes.

A folder that isn't in the list, a name in the list without a folder, or a page or alias of the current site at an address such as `/docs/1.0/…` stops the build, and the message says what to do.

## With templates of your own

`redpen update` brings the menu to sites that use the default theme's `doc.html`. In a `doc.html` that you changed, run `redpen update` first, then add this line where the menu should be:

```html title="templates/doc.html"
{% if page.docs_versions %}{% include "partials/version-menu.html" %}{% endif %}
```

The values behind it are in the [template context reference](../reference/template-context.md#versions-of-the-docs). `redpen check` tells you when your templates don't show the versions.
