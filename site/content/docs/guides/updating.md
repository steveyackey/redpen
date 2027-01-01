---
title: "Updating"
description: "Bring redpen and your site up to date with one command that shows what changes, asks first, and can be undone."
order: 11
updated: "2026-12-30"
---

*New in 0.20: `redpen update` also updates your site*

Run this in the folder of your site:

```sh title="terminal"
redpen update
```

It shows what is new for redpen and for this site, and asks before it changes anything:

```text title="terminal"
redpen 0.20.0 -> 0.21.0
This site:
  6 theme files that you have not edited get their new version
  These stay as they are, and have a newer version:
    templates/partials/header.html, because you edited it
    `redpen update-theme --diff` shows what is new in them
  site.yaml says redpen: 0.21.0 instead of 0.20.0
  An older redpen may not build this site then. Update the one in your deploy workflow or on other computers too.
Pages: 209 the same, 3 with the same text and a new look, no address lost
Update redpen and this site? [y/N]
```

To put the files of the site back as they were:

```sh title="terminal"
redpen update --undo
```

redpen itself stays at the new version, which builds the site as it is now.

The [visual editor](editor.md#get-a-newer-theme) shows your own pages before and after a newer theme, and can write it and take it back too.

## What is safe

- **Your work stays.** An update changes only theme files that you have not edited, and the line `redpen:` in `site.yaml`. It never touches your content, other settings, images, or a template that you changed. [What to do with files that you edited](theming.md#files-that-you-edited) is in the theming guide.
- **It tries first.** redpen builds your site twice in a temporary folder, as it is and as it would be, and compares every page. If the new one does not build, or its [audit](../reference/audit.md) finds a new problem, nothing is changed. Only links to a place inside an HTML file of your own in `static/` are not looked at.
- **No address disappears without a word.** Pages, files, and redirects that would be gone are listed before the question.
- **All or nothing.** When a file can't be written, all the others are put back, and so is redpen.
- **Hooks do not run.** The programs in [`hooks`](hooks.md) are left out of the comparison, and redpen says so.
- **Nothing updates by itself.** `redpen build` never looks for a new version.

`--undo` takes back the last update. It stops when you have changed one of the theme files since, and names the file. The other settings in `site.yaml` stay as you changed them. What it needs is in `.redpen-trash/` in your site, so it works on the computer that made the update, until you delete that folder.

## The version in `site.yaml`

```yaml title="site.yaml"
redpen: 0.21.0
```

This is the release that the site was last updated to. `redpen new` writes it, and `redpen update` keeps it current. It stops an older redpen, such as the one on another computer or in a deploy workflow, from building a site that it may not understand:

| Your redpen is | The site |
| --- | --- |
| The same version, or a newer one before 1.0 | Builds |
| Older only in the last number, as 0.21.0 for a site at 0.21.3 | Builds |
| Older than that | Does not build, and redpen asks you to update it |
| A new major version, as 1.0 for a site at 0.21 | Does not build until you run `redpen update` in it |

A site without the line works with every version before 1.0. The `build.sh` in [Deploying](deploying.md#get-the-site-ready) and [the GitHub action](deploying.md#the-github-action) install the version from this line. In a workflow of your own, use the same one.

## The promise

**A site that works with one release works with every later one until the next major version**, and all of 0.x counts as one major version. That covers the settings in `site.yaml`, frontmatter, commands and their options, the values that templates get, and the addresses of your pages. You can install a new redpen without changing your site.

There are two exceptions, both for things that redpen passed over before:

- **A setting of your own that has the name of a new one.** `redpen` is such a name: if your site used `redpen:` for something else, give it another name.
- **An old `.html` file in `content/pages/` that starts with frontmatter**, such as one left over from Jekyll. Releases up to 0.31 ignored it. Newer ones publish it as a [page in HTML](writing.md#pages-in-html), and stop if its frontmatter has a mistake or its address is taken. If you don't want the page, move the file out of `content/pages/`, or add `draft: true`.

Every change to redpen is tested against this: its own docs and examples, as they were in each release so far, have to build, pass the audit, and keep their addresses, before and after `redpen update`.

## Without questions

For scripts, and for an assistant that works for you:

| Command | What it does |
| --- | --- |
| `redpen update --check` | Shows the same, and changes nothing |
| `redpen update --yes` | Updates redpen and the site without a question |
| `redpen update --check --json` | The same as data, with every page and file |

Where nobody can answer and there is no `--yes`, `redpen update` updates only redpen, and leaves the site as it is.

With Nix, update redpen with `nix profile upgrade redpen` or `nix flake update`, and with Docker, get the new image. Then run `redpen update` in the site for the rest.

## Next

- [Every option and the JSON result](../reference/cli.md#update)
- [Updating the theme of a site](theming.md#updating-the-theme-of-a-site)
- [Changelog](../reference/changelog.md): what each release brings
- [Releases](../reference/releases.md)
