---
title: "Visual editor"
description: "Write posts, pages, and docs on the real page with redpen edit: blocks, images, components, tags, categories, and drafts, saved as plain Markdown."
order: 2
updated: "2027-01-01"
---

`redpen edit` opens your site in the browser and lets you write on the page itself, in your own theme. It saves ordinary Markdown files, so you can switch between the editor, a text editor, and an agent whenever you like.

```sh
redpen edit
redpen edit my-site -p 9000 --no-open
```

## Start a page

*New in 0.41*

**New** opens an empty draft at once, with the cursor in its title. Write the title, press {{< kbd >}}Enter{{< /kbd >}}, and go on with the text. You can type right after the click.

- It starts a post, or a doc next to the one that is open. The arrow beside **New** has the rest: a page, a section of the docs, or the [docs of an API](#docs-of-an-api).
- The file gets its name from the title. Until you publish the page or close the editor, it follows when you change the title. A name that is taken gets a number, such as `quick-idea-2.md`.
- For an idea that is only a few words, the title is enough. It waits under **Drafts** on the start page, which opens with the name of the site at the top left and has **View the site** too. The draft that you wrote in last comes first, with its description, or else the beginning of its text, below the title.
- When you leave a page without writing anything, its file goes away again.

## Write

- Click any text and type. Markdown shortcuts work: `#` for a heading, `-` for a list, `>` for a quote.
- Press {{< kbd >}}/{{< /kbd >}} to insert a heading, list, table, code block, image, callout, or one of [your own components](components.md).
- Click into a code block to choose its language and title in the side panel. The list has every language that redpen [colors](writing.md), those of this page first. For a misspelled name, redpen offers the one you probably meant. There is no title field where the site shows no titles: in quotes, and in lists inside lists. When a list also has code that is only indented, use **Markdown** for both.
- Type the title of a card, callout, or other component right where you see it. The side panel has the rest of its settings.
- Paste from another page, a website, Google Docs, or Word: headings, lists, tables, links, bold, and italic come along, while colors and fonts stay behind. Code from VS Code or a web page becomes a code block, and cells from Google Sheets become a table. Links and images in what you copy still lead to the same place on a page in another folder. When you replace all the words of a link with plain text, it stays a link, and the same goes for bold and code. In the title, what you paste becomes a single line of plain text. To leave all formatting behind, paste with {{< kbd >}}Ctrl+Shift+V{{< /kbd >}} ({{< kbd >}}Cmd+Shift+V{{< /kbd >}} on a Mac). Words that you copy from a single line arrive in other programs as plain words, so a command in inline code works in a terminal; several blocks arrive as Markdown.
- Paste a note from Obsidian. `[[Page]]` becomes a link to the page with that title or file name, and `![[picture.png]]` the picture of that name. Private comments between `%%` are left out, and the editor tells you how many. Pictures that this site doesn't have yet keep their place: choose **Add the pictures** and pick them from your notes. What can't be done stays as you typed it, and the editor says so: a name that no page or more than one page has, or `%%` where it isn't clear what is private. Code never changes. {{< kbd >}}Ctrl+Shift+V{{< /kbd >}} pastes all of it as typed, comments too. *New in 0.41*
- Rename a heading and the links to it follow, on every page. **Undo** puts back both the heading and the links. When you rewrite a heading and the text below it in one go, in **Markdown** or without saving as you type, redpen can't tell which heading a link meant, so the links stay as they are and show up under [Broken links](#broken-links).
- For a [footnote](writing.md#footnotes), type `/footnote` right after a word, write the note in the box that opens, and press {{< kbd >}}Enter{{< /kbd >}} to go on with your sentence. Numbers take care of themselves when you add, move, or delete one. Click a number to change its note; **Remove** takes out both. Copied text brings its footnotes along, also to another page. What misses its number or its note is underlined.
- On a site with [formulas](writing.md#formulas), type `/formula`, or write one between dollar signs. A box shows the TeX while the page shows how it looks, and a mistake is explained under it. Click a formula to change it. Empty the box to remove it. *New in 0.40*
- On a site with [diagrams](writing.md#diagrams), type `/diagram`. The page shows the drawing; click it to write its Mermaid, and the drawing follows. What is wrong with it is explained under it. *New in 0.40*
- Drag a block by its handle to move it, or drag selected text to another place.
- Use **Markdown** in the top bar to edit the source, and **Visual** to come back.
- A draft shows **Publish** in the top bar, which removes the draft mark. The page goes online the next time you build and deploy the site, or right away if you let the editor [put the site online](#put-the-site-online).
- To publish later, choose **Scheduled** under **Status** and pick the day and time in your time zone. The page list shows what waits. Something has to build the site at that time: see [Scheduled posts](scheduling.md).
- Changes save as you type. If a published page has `updated:`, changing its text, title, or description sets that date to today.

## Add images

Drop, paste, or choose a file. Images are saved in `static/images/`. A screenshot or a pasted picture without a name of its own is called after the page, such as `install.webp`. Large photos are turned upright and scaled to 1600 pixels, and the location and camera details are removed from every PNG, JPEG, WebP, GIF, and AVIF; the editor tells you how much smaller the file became.

Select an image to change it:

- Describe it for people who cannot see it, or mark it as only decoration.
- Choose **Small**, **Medium**, or **Full** for its size on the page. The file stays as it is, so a small picture can be made large again at any time. A picture that is not wide enough for a larger size has no such choice.
- Add a caption.
- Under **File**, pick another image that the site already has.

To put an image from the site on a page, type `/` and a part of its file name. No second copy is made.

**Optimize** shrinks an image that was already in the site and keeps the original in `.redpen-trash/`.

## Find a page

Type in **Find a page**, or press {{< kbd >}}Ctrl+P{{< /kbd >}}. Give the words in any order and leave out accents if you like: `brulee creme` finds “Crème brûlée”. Tags, categories, authors, section names, a year or month, and `draft` work as well. The link picker searches the same way. Below the titles, **In the text** lists pages that have your words in their text. When no title matches, pages with a similar title are offered.

The list always shows the page that is open. Once there are more than 60 docs, it keeps their sections closed until you open them or a page in them.

With 30 pages or more, the left side stays short. **Posts**, **Pages**, **Docs**, **Drafts**, and **Scheduled** each open a list in the middle, and **Recent** has the posts and pages that you opened or changed last. New in 0.36.

- Narrow a list down by tag, author, or year, or search in it. Click **Title** or **Date** to sort.
- The Back button of the browser brings you from a page to the same place in the list. The address keeps the filters, so you can bookmark a list.
- If the text of a page can't be searched, the list says so and names the page.
- After a search on the left, **Open as a list** shows everything it found in the middle, with the same filters.

## Replace words in all pages

*New in 0.35*

Search for the words in **Find a page**, choose **Replace…** (on a large site, **Open as a list** first), and write the new ones. The window shows every place with the old and the new words, and you can leave places out. Nothing changes before you confirm, and **Undo** brings everything back.

- It finds exactly what you typed, also inside longer words. Upper and lower case count.
- Titles, descriptions, excerpts, and the text of pages change. Code, addresses, image descriptions, and settings don't, and new words never turn into formatting. Words of which only a part is bold or a link are not found.
- When a heading changes, the links to it follow. A published page with `updated:` gets today's date there.
- Pages in HTML are not in the list, so they stay as they are.
- It changes the pages in the list: those of the language and the version of the docs that you have open. Translations of a changed page show as outdated.

## Keyboard shortcuts

On a Mac, press {{< kbd >}}⌘{{< /kbd >}} instead of {{< kbd >}}Ctrl{{< /kbd >}}.

| Keys | What they do |
| --- | --- |
| {{< kbd >}}/{{< /kbd >}} | Insert a block or component |
| {{< kbd >}}Ctrl+B{{< /kbd >}}, {{< kbd >}}Ctrl+I{{< /kbd >}}, {{< kbd >}}Ctrl+E{{< /kbd >}} | Bold, italic, and code |
| {{< kbd >}}Ctrl+K{{< /kbd >}} | Add or change a link; type to find a page of your site |
| {{< kbd >}}Ctrl+Z{{< /kbd >}}, {{< kbd >}}Ctrl+Shift+Z{{< /kbd >}} | Undo and redo, starting with the latest change. That is text in the open page, or a change to other pages, such as a move. The last 20 of those are kept until you close the editor |
| {{< kbd >}}Escape{{< /kbd >}}, then {{< kbd >}}Tab{{< /kbd >}} or {{< kbd >}}Shift+Tab{{< /kbd >}} | Leave the text for the side panel or the page list. In the text, {{< kbd >}}Tab{{< /kbd >}} alone indents list items and goes through the cells of a table |
| {{< kbd >}}Alt+Shift+↑{{< /kbd >}}, {{< kbd >}}Alt+Shift+↓{{< /kbd >}} | Move the block up or down; in the page list, the page or section |
| {{< kbd >}}↑{{< /kbd >}}, {{< kbd >}}↓{{< /kbd >}}, {{< kbd >}}→{{< /kbd >}}, {{< kbd >}}←{{< /kbd >}} | In the page list: go through it, open a section or its menu, and close the section. In a list in the middle, {{< kbd >}}↑{{< /kbd >}} and {{< kbd >}}↓{{< /kbd >}} go through the pages |
| {{< kbd >}}Ctrl+D{{< /kbd >}} | Duplicate the block |
| {{< kbd >}}Ctrl+P{{< /kbd >}} | Find a page to open |
| {{< kbd >}}Ctrl+S{{< /kbd >}} | Save now |

## Organize

The side panel holds the title, description, date, status, tags, and address. Docs also have a section and an order.

While the description is empty, the sentence that search results show in its place is below it: how the page begins, or what the site says about itself. If it tells what the page is about, you need no description. *New in 0.41*

Categories and series appear once your site uses them. Until then, find them under **Add a field**.

**Tags and categories** at the bottom left lists every label with its pages. Renaming, merging, or removing one updates all of them.

### Fields that every post has

*New in 0.31*

With [`post_fields`](../reference/site-config.md#fields-of-your-posts) in `site.yaml`, the side panel shows those fields on every post. It suggests the values that you allow, and says below a field when it is missing or has another value. You can still save and publish: the message after **Publish** names what is missing, and `redpen check` fails until it is there.

**Author** suggests the names in [`authors`](../reference/site-config.md#authors) and takes several.

## Change several pages

In a [list of pages](#find-a-page), check the boxes of the pages you want. The box at the top takes every page that the filters leave, and says how many. On the left, hold {{< kbd >}}Shift{{< /kbd >}} and click a page to select it, then select more. In both, {{< kbd >}}Shift{{< /kbd >}} also selects everything between two pages.

You can add tags, remove tags, publish, unpublish, and move the pages to the trash. **Undo** puts all of them back.

- Selected pages stay selected when you filter or search. The editor says how many of them the list does not show, also in a closed group, and names them before it changes them.
- With more than five pages, the editor asks before it publishes, unpublishes, or moves them to the trash.
- The selection ends with each change.
- Publishing gives a post without a date today's date.
- If one of the pages cannot be changed safely, none of them is.

## Arrange docs

Drag a page or a section in the page list to its new place, or select it with the keyboard and press {{< kbd >}}Alt+Shift+↑{{< /kbd >}} or {{< kbd >}}Alt+Shift+↓{{< /kbd >}}. Drop a page in another section to move it there. On a touch screen, use **Section**, **Move up**, and **Move down** in the side panel.

The **⋯** button next to a section's name has the rest: a new page in it, another name, another address, merging it into another section, and deleting it. When you delete a section, its pages move to a section of your choice, unless you choose the trash. Sections inside it stay.

- The order is saved as `order` in the pages and `section_order` in the section's `index.md`. redpen changes as few files as it can. A section without an `index.md` gets a [hidden one](docs-sites.md#sections-ordering-and-labels) for its name or its order.
- A new section starts as a draft with a first page. Until you publish that page, the published site uses the folder's name for the section and puts it last.
- If a page has the same address as one in its new section, it gets a number: `setup-2`. When you move the page back, it has its old address again.

When you move a page to another section or change its address, redpen updates the links in it and the links to it from your other pages. A published page also gets a redirect from its old address. **Undo** puts every file back. If one of the files changes on disk in the meantime, nothing is written.

A new page starts in the section of the page that is open.

## Docs of an API

*New in 0.37*

**API docs…**, behind the arrow beside **New**, makes pages for every endpoint in an OpenAPI file. The side panel of their first page replaces the file with a newer one, after it showed you what changes. [Docs of an API](api-docs.md#in-the-visual-editor) says more.

## Older versions of the docs

*New in 0.35*

On a site with [versions of its docs](versions.md), a menu above the page list says which one is listed. Choose another there, and the same page opens in it. A page of an older version has a colored line above it that says so, with a button back to the current docs.

Everything works as in the current docs, and stays in the version that you see: new pages go into it, links are updated in it and in your posts and pages, and no file of another version changes. A correction that holds for several versions has to be made in each. The same is true for a link that leads from one version to a heading in another: when you rename that heading, find the link under **Broken links**.

To start a new version, use [`redpen new version`](versions.md#start-a-new-version).

## Translations

*New in 0.35*

On a site in [several languages](translations.md), a menu above the page list has all of them. Choose one, and the list shows its pages. Docs that it lacks are there too, as **Not translated**. Click one to start its translation: a draft with the text of the original, for you to write over.

While you translate, the original is beside the page. Close it there, and bring it back under **Languages** in the side panel, which also leads to the same page in every other language.

When someone changes the original later, the translation is marked **Outdated**. A line above the page says so, and the original beside it shows what changed. Bring your text up to date, then choose **Up to date**.

The original decides about the file name, the section, and the order. Change them there, and all translations follow. When an original goes to the trash, its translations go along, and the editor names them before. The address, tags, and all other details belong to each language. When you move a page or change its address, it can't take one that leads to another page in one of the languages.

To add a language to the site, use [`redpen new translation`](translations.md#start-a-language).

## Broken links

A link that leads to no page or heading has a wavy underline. Put the cursor in it to see what is wrong and to edit it. **Broken links** at the bottom left lists all of them in the site, and is there only when there are some. Before a page goes to the trash, the editor names the pages that link to it.

## See what changed

*New in 0.25*

When someone else changed the open page, a message offers **Show changes**.

The changes are on the page itself: old words are crossed out, and new ones are marked. A change stays unless you choose **Put back** below it.

## Go back to an earlier version

*New in 0.28*

While you edit, redpen keeps earlier versions of each page: one for each stretch of writing, one before much of the text goes, and one for each change that someone else made. Changes within 10 seconds count as one. Choose **Saved** in the top bar, then **Earlier versions…**, and pick a time. The page shows what changed since then. Put back single changes, or choose **Put the whole page back**. **Undo** takes that back too. In Markdown, picking a time puts the whole page back at once.

The versions are in your own folder on this computer (`~/.local/state/redpen`, or `%LOCALAPPDATA%\redpen` on Windows), and not in the site. A version goes 30 days after a newer one replaced it, or sooner when the versions of a site take more than 50 MB. They are no backup: only pages that you opened in the editor have some.

## Get a newer theme

*New in 0.29*

When your site would look different with the theme of your redpen, the start page of the editor says so. **See what changes** opens your own pages, with a switch between **Now** and **After**, and **What is new** says it in words. **Update site** writes it, and **Undo the update** on the start page puts every file back until you close the editor. After that, `redpen update --undo` does.

If something else builds your site too, such as a deploy workflow, update redpen there as well: an older one [may refuse the site](updating.md#the-version-in-siteyaml) after this. Theme files that you edited stay as they are, and so does everything you wrote. When the newer theme would break something, the editor says what and changes nothing. redpen itself is updated in the terminal, with [`redpen update`](updating.md).

## Choose the colors of the editor

*New in 0.30*

**Editor colors…**, on the start page and in the **Saved** menu, changes the look of the editor. Each theme has a light and a dark version. **Automatic** follows your computer or phone, and **Light** and **Dark** stay as they are.

The themes, apart from redpen's own, are ones that many people know from other programs: [Flexoki](https://stephango.com/flexoki), [Everforest](https://github.com/sainnhe/everforest), [Nord](https://www.nordtheme.com), [Tokyo Night](https://github.com/tokyo-night/tokyo-night-vscode-theme), [Catppuccin](https://catppuccin.com), and [Rosé Pine](https://rosepinetheme.com). Some of their colors are a little stronger here, so that everything is easy to read. *New in 0.41*

With **Your own** you pick two colors, the background and the buttons, and the editor works out the others. Text stays easy to read with any two colors, so a button can come out a little lighter or darker than the color you picked.

If you chose Paper, Sage, Midnight, Forest, or Plum in an earlier version, you now get the theme that comes nearest to it.

The choice is kept in this browser. It changes only the editor: the page that you write on looks as your readers see it.

## Commands of the site

*New in 0.23*

When a site has [hooks](hooks.md) and one fails, a line above the page says so. **Show why** opens what it printed, with **Run again** below it. The editor can't add, change, or allow a hook.

## What happens to your files

- Only the blocks you change are rewritten. Everything else in the file stays exactly as it was, including frontmatter fields redpen does not know.
- When someone else changes the page that you have open, such as an AI agent or a text editor, both changes stay, and your cursor stays where it is. Only when you both changed the same block, such as a paragraph, does the editor ask whose text to keep there. **Undo** brings back the other one.
- Deleted pages move to `.redpen-trash/` in the site directory. **Trash** at the bottom left lists them and puts them back. The editor never empties it; delete the folder yourself when you no longer need it. Git leaves the folder out, because of a `.gitignore` that redpen writes in it.
- The editor does not follow symbolic links inside the content directories.

## Forward a port from another machine

redpen often runs in a sandbox, a container, or a development machine in the cloud. With port forwarding, you still write in the browser on your own computer.

**Forwarded to localhost** (`ssh -L`, VS Code, `docker -p`): nothing to set up, also with another local port.

```sh title="on your computer"
ssh -L 3000:127.0.0.1:8080 my-server     # then open http://127.0.0.1:3000/_redpen/edit
```

**Forwarded to a web address:** tell redpen the name, then open the sign-in link it prints on that address. A leading dot covers every name below it.

```sh title="in the sandbox"
redpen edit --allowed-hosts my-sandbox.example.com
redpen edit --allowed-hosts .preview.example.com
```

In GitHub Codespaces redpen knows its public name and prints the whole link. If you open an address redpen does not know, the page shows the command that allows it. Open the editor in its own browser tab: a preview pane inside another website may block the sign-in cookie.

`redpen serve` takes the same options and has no sign-in, because it cannot change anything.

## See the Git branch

*New in 0.38*

For a site in a Git repository, the branch stands under the name of the site. When it changes, for example because an agent switched branches, the editor tells you, since you then write in the files of the other branch. The editor only shows the branch. To change it, use `git switch`.

## Put the site online

*New in 0.34*

If your site is in Git and is published whenever something is pushed, as with [Cloudflare or GitHub Pages](deploying.md), **Publish** in the editor can do the whole way. Allow it once, in a terminal:

```sh
redpen edit --allow-publish
```

redpen shows the folder, the branch, and the address it would push to, and asks. A yes counts for this site, on this computer, until one of the three changes. To take it back, run the command again and answer no.

From then on **Publish** is always in the top bar:

1. It shows every file that would go online. If the page that is open is a draft, that page is published too. Other drafts stay off the site, but their text goes into Git. A scheduled page keeps its time.
2. **Put online** builds the site as a test, commits those files, and pushes them. You can go on writing meanwhile.

- **Nothing goes online that the list did not show.** If a text changes after you saw the list, or a Git hook changes one, you get a new list.
- **Nothing is left out in silence.** Pages that `.gitignore` names stay on your computer, and the window names them.
- **Files outside the site are left alone.** Commits that somebody made by hand and did not push yet go along, and the list names every file in them.
- **Someone else was faster:** the editor brings their changes in, tells you which pages they are about, and lets you look before you publish again. If you both changed the same text, nothing goes online and your files stay as they were. Ask Claude to bring the changes together, or run `git pull`.
- **No connection, or no permission:** your changes are committed, and the editor shows what Git said. **Try again** pushes them later.
- **You can close the editor meanwhile.** Publishing goes on by itself.
- **The editor tells you when the page is live.** *New in 0.41.* After **Put online** it looks at your site until the new text is there, and then gives you the link. After 15 minutes without it, it says so, and your host's last build tells why. This needs the real address of the site in `base_url`, and works with GitHub Pages, Cloudflare, and Netlify. A change that is not in the text, such as a new tag, is not watched.

The editor never forces a push, changes earlier commits, or touches Git's settings. Git signs in the way it does in your terminal, but can't ask for a password, so `git push` has to work there without one. Git hooks of the repository run as usual, except for the commit that brings in the changes of others.

{{< callout type="warning" title="Others who use your editor" >}}
Everyone who [signs in to the editor](#sign-in) can put the site online once you allowed it.
{{< /callout >}}

## Write from your phone

```sh
redpen edit --host
```

This listens on all network addresses and prints a link for each. To sign in, open one on a device in the same network. The editor fits a phone screen.

While you write, a row of tools stands above the keyboard: add a block, bold, italic, link, heading, list, and picture. The button at its end moves, copies, deletes, or changes the block that you are in. **Markdown** is behind the three dots in the top bar. *New in 0.41*

Traffic is not encrypted, so do this only on a network you trust. Over the internet, use `ssh -L` as above. A private network such as Tailscale works too, and so does a proxy that adds HTTPS, with `--allowed-hosts`.

## Who can use the editor

The editor asks people to sign in whenever others could reach it.

### Sign in

- On your computer only, there is no sign-in. redpen listens on `127.0.0.1` and refuses requests from other websites.
- In every other case each request needs a session, for the site and its files as well as for the editor. There is no option to turn that off.
- The link holds a new random token each time redpen starts. To choose your own, set `REDPEN_TOKEN`, or `REDPEN_TOKEN_FILE` with the path of a file. It needs at least 16 characters, and redpen does not print it.
- With your own token, ten wrong tries pause signing in for a minute.
- **Everyone who signs in has full access.** They can change, add, and remove pages, add HTML where your site allows it, and [put the site online](#put-the-site-online) if you allowed that. There are no separate accounts.

{{< callout type="warning" title="Forwarders that hide themselves" >}}
A forwarder that calls redpen as `localhost` and leaves no other trace looks like your own browser. If yours publishes a web address, always pass `--allowed-hosts`: signing in is then required for everyone.
{{< /callout >}}
