---
title: "Hooks"
description: "Run your own programs before and after a build: Tailwind, pages made from code, diagrams, and PDFs, also while you write."
order: 10
updated: "2027-01-01"
---

*New in 0.19*

A hook is a program that redpen runs for you. Use hooks for a step that redpen has no feature for, such as a stylesheet made by Tailwind, API pages made from source code, or a PDF of a page.

Name them in `site.yaml`, one line each:

```yaml title="site.yaml"
hooks:
  before_build:
    - npx @tailwindcss/cli -i styles/site.css -o static/site.css
  after_build:
    - node scripts/pdf.mjs {output}
```

| Setting | When it runs | What it is for |
| --- | --- | --- |
| `before_build` | Before every build, and in `redpen serve` and `redpen edit` at the start and after each change | Making content, static files, or templates |
| `after_build` | After `redpen build` and `redpen serve -o` | Working with the finished files. `{output}` is the full path of the output folder |

Hooks run in the folder of the site, one after another. Each may take 10 minutes. What they print goes to standard error, so the output of `--json` stays clean.

## The first time, redpen asks

A hook can do anything that you can do on your computer, so redpen asks before it runs one:

```text title="terminal"
This site wants to run:
  npx @tailwindcss/cli -i styles/site.css -o static/site.css
Run these when building? [y/N]
```

A yes is remembered for this folder on this computer, until the commands in `site.yaml` change. It covers the commands, not what is in the scripts they call: when you take in someone else's change to a site, look at its scripts too.

Where nobody can answer, such as in a deploy workflow or with `--json`, pass `--hooks`:

```sh title="terminal"
redpen build --hooks
```

With [redpen's GitHub action](deploying.md#the-github-action), set `hooks: true`.

Without a yes or `--hooks`, `redpen build` stops with exit code `1`, because the site would be incomplete. `redpen serve` and `redpen edit` show the site without the hooks, and say so.

## While you write

In `redpen serve` and `redpen edit`, all `before_build` hooks run again after a change to your content, templates, static files, `site.yaml`, or a file that a command names, such as `styles/site.css` or the one in `--config=tailwind.config.js`.

- The preview never waits for them. Your edit shows at once, and what the hooks made follows when they are done.
- They start when files have not changed for a moment, and never run twice at the same time.
- A program that writes the same content again starts nothing. When files keep changing after five runs in a row, redpen stops, names them, and waits for your next change.
- When a hook fails, the terminal shows why. The site stays as it is, and the next change tries again.
- The [editor](editor.md) says so too. **Show why** opens what the command printed, with **Run again** below it. A page that a hook wrote names the command, because the next run may replace what you change there.
- Files that a command doesn't name are not watched. After a change to a script, or to a stylesheet that another one imports, save any page to start the hooks.
- New commands in `site.yaml` need a new start of redpen, so that it can ask.

A slow hook works too, but its files arrive late. Let its script skip the work when its input is the same.

## Tailwind

{{< steps >}}

1. Install it in the folder of the site: `npm install tailwindcss @tailwindcss/cli`.
2. Say where your classes are, and leave Tailwind's reset out, because redpen's theme has its own:

   ```css title="styles/site.css"
   @import "tailwindcss/theme" layer(theme);
   @import "tailwindcss/utilities" layer(utilities);
   @source "../content";
   @source "../templates";
   ```

3. Add the hook, and load what it makes after the theme:

   ```yaml title="site.yaml"
   hooks:
     before_build:
       - npx @tailwindcss/cli -i styles/site.css -o static/site.css
   theme:
     css: [/site.css]
   ```

{{< /steps >}}

With `redpen serve` running, add a class to a template and save. The new style appears without a reload.

## Pages from code

A `before_build` hook can write Markdown into `content/`. The pages get everything that others have: the menu, search, the sitemap, and a Markdown copy. For the comments in Go, .NET, and TypeScript code, [Code docs](code-docs.md) has everything ready to copy.

```yaml title="site.yaml"
hooks:
  before_build:
    - node scripts/api.mjs
```

```js title="scripts/api.mjs"
import { mkdirSync, writeFileSync } from 'node:fs';

const functions = [{ name: 'open', text: 'Opens a file.' }, { name: 'close', text: 'Closes it.' }];

mkdirSync('content/docs/api', { recursive: true });
for (const { name, text } of functions) {
  writeFileSync(`content/docs/api/${name}.md`, `---\ntitle: "${name}"\ndescription: "${text}"\n---\n\n${text}\n`);
}
```

redpen doesn't delete a page that the script no longer writes. Let the script empty a folder of its own first if pages can go away.

## Interactive components

A hook can also write templates. [Components written in Blood](blood-components.md) and [Blood UI on a page](blood-ui.md) use this for parts that react to the reader, and are experimental.

## Diagrams

Any program that writes an image can make one from text. This one is Graphviz:

```yaml title="site.yaml"
hooks:
  before_build:
    - dot -Tsvg diagrams/flow.dot -o static/flow.svg
```

## A PDF of a page

An `after_build` hook works on the finished site. This one needs `npm install playwright` and `npx playwright install chromium` once:

```yaml title="site.yaml"
hooks:
  after_build:
    - node scripts/pdf.mjs {output}
```

```js title="scripts/pdf.mjs"
import { chromium } from 'playwright';

const out = process.argv[2];
const browser = await chromium.launch();
const page = await browser.newPage();
// Addresses such as /style.css need a site, so answer them from the output folder.
await page.route('http://site/**', (route) => {
  const path = decodeURI(new URL(route.request().url()).pathname);
  return route.fulfill({ path: out + path.replace(/\/$/, '/index.html') });
});
await page.goto('http://site/about/');
await page.pdf({ path: `${out}/about.pdf` });
await browser.close();
```

Files that a hook adds to the output are listed in [the manifest](../reference/outputs.md#redpen-manifestjson-and-pruning), so a later build removes them when the hook no longer makes them. A file that was there before and isn't redpen's stays yours. While a build runs, leave the output folder alone: redpen takes a new file there for one of the hook's. In a site that builds into its own folder, nothing that a hook adds is removed.

With `fingerprint: true` or `page_script: true`, some files have a hash of their content in their name. A hook that changes one after the build makes the build fail, because browsers would keep the old one. Change such files in `before_build`. The [version](performance.md#caching) in other addresses, such as `/style.css?v=726a6ec954`, also comes from the file before `after_build` runs, so it does not follow what such a hook changes.

## How a line is read

- Spaces separate the program and its arguments. Single or double quotes keep words together: `node scripts/api.mjs "My API"`.
- There is no shell, so a line works the same on Windows. An unquoted `|`, `&`, `;`, `<`, `>`, `$`, or backtick is an error. Put such a line in a script, and name that: `sh scripts/api.sh`.
- Write hooks as a list with dashes, as on this page. A line with `: ` in it needs quotes around all of it.
- On Windows, programs such as `npx` are batch files. For these, arguments with `"`, `%`, `&`, `|`, `<`, `>`, `^`, or `!` are refused, because Windows would change them.

## When a hook fails

| What failed | What happens |
| --- | --- |
| A `before_build` hook | The build stops with exit code `1`, and the last output stays as it was |
| An `after_build` hook | The build stops with exit code `1` and says that the output is not ready to publish |
| A hook in `serve` or `edit` | The terminal and the editor say so, the site stays, and the next change tries again |

`redpen check`, `redpen audit`, `redpen inspect`, `redpen update`, and `redpen update-theme` never run hooks. `check` reports a mistake in the settings.
