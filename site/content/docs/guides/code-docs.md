---
title: "Docs of your code"
sidebar_label: "Code docs"
description: "Turn the comments in your Go, .NET, or TypeScript code into pages of your docs, made new with every build."
order: 6
updated: "2027-01-01"
---

Most languages have a tool that reads the comments in your code and writes Markdown. A [hook](hooks.md) runs it before each build, and a small script makes pages from what it writes. They get your menu, your search, and your look.

| Language | Tool | Pages |
| --- | --- | --- |
| [Go](#go) | [gomarkdoc](https://github.com/princjef/gomarkdoc) | One for each package |
| [.NET](#net) | [DefaultDocumentation](https://github.com/Doraku/DefaultDocumentation) | One for each namespace and type |
| [TypeScript](#typescript) | [TypeDoc](https://typedoc.org) with [typedoc-plugin-markdown](https://typedoc-plugin-markdown.org) | One for each class, function, and type |

For the endpoints of a web API, use its OpenAPI file instead: see [API docs](api-docs.md).

The examples are for a site in the folder `docs/` of your code's repository. Commands in `site.yaml` run in the folder of the site, so `..` is your code.

## Add the script

Save [this script](#the-script) as `scripts/code-docs.mjs` in your site. It is the same for every language and needs [Node.js](https://nodejs.org) 20 or later. Then set up your language below, and run `redpen serve`. It shows the commands and asks before it runs them.

The tools write to `.code-docs/`, and the script makes the pages in `content/docs/code/`. Both are made new each time, so keep them out of Git:

```text title=".gitignore"
.code-docs/
content/docs/code/
```

## Go

Install gomarkdoc:

```sh title="terminal"
go install github.com/princjef/gomarkdoc/cmd/gomarkdoc@v1.1.0
```

```yaml title="site.yaml"
hooks:
  before_build:
    - gomarkdoc ../... -o .code-docs/go/{{.Dir}}/index.md
    - node scripts/code-docs.mjs .code-docs content/docs/code
```

The package in `../store` gets the address `/docs/code/store/`. `{{.Dir}}` is the path to a package and starts with `..`, which takes the `go/` before it away again. When your code is two folders up, write `../../...` and two folders: `.code-docs/go/go/{{.Dir}}/index.md`.

- **Leave packages out** with `--exclude-dirs ../internal/...` at the end of the first line. Without it, packages in `internal/` get pages too.
- **Examples** from your `_test.go` files are on the page of their package.
- The last release of gomarkdoc is from 2023. It works with Go 1.27, type parameters included.

## .NET

Install DefaultDocumentation, and let your project write its comments to a file:

```sh title="terminal"
dotnet tool install --global DefaultDocumentation.Console
```

```xml title="Planets.csproj"
<PropertyGroup>
  <GenerateDocumentationFile>true</GenerateDocumentationFile>
</PropertyGroup>
```

Put the name of your project and your version of .NET into the second line:

```yaml title="site.yaml"
hooks:
  before_build:
    - dotnet build .. -c Release
    - defaultdocumentation -a ../bin/Release/net10.0/Planets.dll -o .code-docs -n index -g Assembly,Namespaces,Types -s Api --Sections Default
    - node scripts/code-docs.mjs .code-docs content/docs/code
```

- **What is shown:** what has a comment and is `public` or `protected`. `-s Api` leaves the rest out.
- **Types from other packages** link to Microsoft's site, also when it has no page for them.

## TypeScript

Install TypeDoc beside your code, in the folder of its `package.json`:

```sh title="terminal"
npm install --save-dev typedoc typedoc-plugin-markdown
```

```json title="typedoc.json"
{
  "plugin": ["typedoc-plugin-markdown"],
  "entryPoints": ["src/index.ts"],
  "out": "docs/.code-docs",
  "readme": "none",
  "disableSources": true,
  "entryFileName": "index",
  "hidePageHeader": true,
  "hideBreadcrumbs": true,
  "pageTitleTemplates": { "index": "API", "module": "{name}", "member": "{name}" }
}
```

```yaml title="site.yaml"
hooks:
  before_build:
    - npx typedoc --options ../typedoc.json
    - node scripts/code-docs.mjs .code-docs content/docs/code
```

What `src/index.ts` exports gets a page. The menu groups the pages as classes, functions, interfaces, and so on.

## Good to know

- **While you write:** redpen doesn't watch your code. After a change there, save any page of the site, and the pages follow in a few seconds.
- **A mistake in your code** that stops the tool stops `redpen build` too, and your last output stays as it was. In the preview, the old pages stay. gomarkdoc stops only at some mistakes, and can leave out a package it can't read, so run `go vet ./...` first if nothing else checks the code.
- **When you deploy,** the language and its tool have to be installed there as well, before `redpen build --hooks`.
- **Pages of your own** can be in `content/docs/code/` too. The script replaces and deletes only pages with `made_from_code: true` at their top, and stops when one of yours has the name of a page from the code. Take the folder out of `.gitignore` then, and name only what the tool makes.
- **Several libraries:** give each one its own lines and its own folder, such as `content/docs/client/`.
- **[Versions](versions.md):** `redpen new version` keeps a copy of the pages with the old docs. Build once before you run it.
- **Warnings from `redpen audit`** can come from your comments, such as the same first sentence on two pages, or a bare web address as a link. To correct them, change the comment.
- **Another language** works the same way when its tool writes Markdown files that start with a heading. Put its command in place of the first line and let it write to `.code-docs/`, which the script deletes each time. Look at the pages it makes, because each tool has habits of its own.

## The script

It gives each page a title and a description, turns the bits of HTML that the tools write into Markdown, and removes the pages of code that is gone.

```js title="scripts/code-docs.mjs"
// Makes pages from the Markdown of a docs tool: node scripts/code-docs.mjs FROM TO
// It deletes the folder FROM when it has read it.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const [from, to] = process.argv.slice(2);
const markdown = (dir) => readdirSync(dir, { recursive: true }).filter((file) => file.endsWith('.md'));
const read = (...path) => readFileSync(join(...path), 'utf8').replaceAll('\r\n', '\n');
const plain = (text) => text.replace(/\[((?:\\.|[^\]\\])*)\]\((?:<.*?>|\S*? (?:'.*?'|".*?")|(?:[^\s()]|\([^\s()]*\))*)\)/g, '$1')
  .replace(/\\(.)/g, '$1').replace(/[*`]/g, '').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replace(/\s+/g, ' ').trim();

// Blocks of code wait here, so that nothing below changes them.
const code = [];
const files = markdown(from).map((file) => ({
  file,
  source: read(from, file).replace(/^(`{3,}|~{3,}).*\n[^]*?^\1[`~]* *$/gm, (block) => `\0${code.push(block) - 1}\0`),
}));
if (files.length === 0) throw new Error(`${from} has no Markdown files`);
rmSync(from, { recursive: true }); // the next run must not find what is gone by then

// Only headings can have an id on a page, so links to other places lead to the page itself.
const noHeading = /^<a name=["'](.*?)["']><\/a>(?!\n+#+ )/gm;
const places = new Set(files.flatMap(({ file, source }) =>
  [...source.matchAll(noHeading)].map((match) => `${file}#${match[1]}`)));

// Turns the HTML of the tools into Markdown.
function tidy(text, file) {
  return text
    .replace(/^<!--.*-->$/gm, '')
    .replace(/^<details><summary>(.*)<\/summary>\n<p>$/gm, '**$1**')
    .replace(/^<\/p>\n<\/details>$/gm, '')
    .replace(noHeading, '')
    .replace(/^<a name=["'](.*)["']><\/a>\n+(#+ .*)$/gm, '$2 {#$1}')
    .replace(/\[((?:\\.|[^\]\\])*)\]\((?:<#(.*?)>|(\S*?)#(\S*) '.*?')\)/g, (link, label, here, page, there) => {
      const target = page ? join(dirname(file), page) : file;
      if (!places.has(`${target}#${here ?? there}`)) return link;
      return target === file ? label : `[${label}](${page})`;
    })
    .replace(/^(#+) .*\n+(?!\1)(?=#+ )/gm, ''); // a heading with nothing below it
}

// Headings start at ## and skip no level.
function level(text) {
  const levels = [];
  return text.replace(/^#+(?= )/gm, ({ length }) => {
    while (levels.at(-1) >= length) levels.pop();
    return `#${'#'.repeat(levels.push(length))}`;
  });
}

// The first paragraph that the tool didn't write itself.
const summary = (text) => text.split(/^#+ /m)[0].replace(/\0\d+\0/g, '\n\n').split(/\n{2,}/).map((part) => part.trim())
  .find((part) => part && !/^([>|]|\*\*|- |(Inheritance|Implements|Generated by) \[|Derived\s*(\n|$))/.test(part));

const pages = files.map(({ file, source }) => {
  const text = tidy(source, file);
  const heading = text.match(/^#+ (.*)$/m);
  if (!heading) throw new Error(`${file} has no title`);
  const title = plain(heading[1]);
  const body = level(text.replace(heading[0], ''));
  const front = `title: ${JSON.stringify(title)}\ndescription: ${JSON.stringify(plain(summary(body) ?? title))}`;
  return { file, page: `---\n${front}\nmade_from_code: true\n---\n${body.replace(/\0(\d+)\0/g, (_, i) => code[i])}` };
});

// Pages of an earlier run go away with their code. Pages that you wrote stay.
const made = (path) => /^---\n(?:(?!---\n).*\n)*?made_from_code: true\n/.test(read(path));
for (const { file } of pages) {
  const path = join(to, file);
  if (existsSync(path) && !made(path)) throw new Error(`${path} is a page of your own, and the code has one with the same name`);
}
mkdirSync(to, { recursive: true });
for (const file of markdown(to)) if (made(join(to, file))) rmSync(join(to, file));
for (const { file, page } of pages) {
  mkdirSync(dirname(join(to, file)), { recursive: true });
  writeFileSync(join(to, file), page);
}
```
