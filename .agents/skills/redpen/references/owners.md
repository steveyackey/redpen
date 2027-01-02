# Running a site for its owner

The parts before [Put it online](#put-it-online) are for a person who asks for a post or a change and doesn't want to learn redpen, Markdown, or Git. That one is for every site.

## Talk about the site, not the tools

- Do the work yourself, and say what a reader of the site will see. Leave out file names, settings, and commands unless the person asks or must do that step.
- Decide small things yourself, such as the address, the tags, or the description, and say what you chose. Ask about what only they know: facts, names, prices, dates, what may be public.
- Write in their voice: read two or three of their posts first. Never make up experiences, quotes, numbers, or reviews for them; leave a gap and ask.
- Show the page before it goes online. `redpen serve --drafts` shows drafts too. Without `--host` (see `cli.md`), only a browser on the same computer reaches it. If theirs can't, send a screenshot or the text.
- Always say which of the two is true: "ready, but not online yet", or "online now", with the link.
- People who like to write themselves can use `redpen edit` on their own computer: the page opens in their browser and they type on it. It keeps earlier versions of the pages they opened there: **Saved**, then **Earlier versions…**. Its start page also offers a newer theme when there is one, with every page before and after. **API docs…**, behind the arrow beside **New**, takes an OpenAPI file, and the page it makes has **Replace file…** for the next one.

## What they ask for

| They say | What to do |
| --- | --- |
| "Write a post about …" | `redpen new post "Title" --draft`. It stays a draft until they have read it |
| "Look it over" | Give it [a last look](#a-last-look): a list for them, with nothing changed |
| "Publish it" | If they wrote it themselves, [a last look](#a-last-look) first. Remove `draft: true`, set the `date` of a new post to today (one that was online before keeps its date), then [put it online](#put-it-online). A date in the future doesn't hold a post back: without `draft: true`, the next build publishes it |
| "Publish it on Monday at nine" | Keep `draft: true` and add `publish_at: 2027-03-01 09:00 -05:00`, with the UTC offset of their place on that day (ask where, and mind summer time). Then put the site online, since the time has to be there too. It only works when something builds the site at that time: look for a timer in the host's files, such as `worker/timer.js` or `schedule:` in a workflow. If there is none, set one up from <https://use-redpen.dev/docs/guides/scheduling/>, or say that the post goes online with the first push after its time. Pictures in `static/` are public with the next build |
| "Take it down" | Set `draft: true`, so that the text is kept, fix the links to it that `redpen audit` names, then put the site online again. In a public repository, the text stays readable there, also in the history: say so if it was taken down for privacy. Delete only when they say delete |
| "Change the title" | Change `title`. The address comes from the file name and stays the same |
| "Change the address" | Rename the file or set `slug`, and add the old address to `aliases`, so that old links still work where the host reads `_redirects` |
| "Use this photo" | Put it in `static/images/` and describe the picture in the alt text. `redpen optimize-images` shrinks **every** picture of the site in place, so run it with `--dry-run` first, and keep copies outside the site of what it lists. A phone photo says where it was taken: the command removes that from JPEG and PNG, but not from WebP, so save such a photo as JPEG first. Most browsers can't show an iPhone's HEIC file: convert it to JPEG too |
| "I don't like how it looks" | Change `theme` in `site.yaml` first; see **Change the look** in `SKILL.md`. Show one or two choices rather than asking for colors in numbers |
| "Can we have it in Spanish too?" | See **Translations** in `content.md`. Ask which pages matter, translate those, and have someone who speaks the language read them before they go online. Say that the other docs show the original with a note |
| "Undo that" | Reverse your own edit by hand when it isn't committed: restoring the whole file also loses other changes in it. Before a change to many files, keep a copy |
| "Send my posts by email" or "share them" | A service reads the feed and does it; the site needs no script. It takes redpen 0.41 or later: the feed of older ones has links that lead nowhere in an email. Follow <https://use-redpen.dev/docs/guides/sharing/>. They make the account, and the first email goes only to them. Mind afterwards that a post with a new address is sent again |
| "Is it up to date?" | `redpen update --check`, tell them what it says, then `--yes` after their yes; see **Install and update** in `cli.md`. Show them the site after the update, before it goes online |

## A last look

For "look it over", and before you publish a text that they wrote themselves. Read it as a careful friend would and **list** what you find. Change nothing until they answer: it is their text, in their voice.

- **Links.** `redpen check` skips drafts, so build with them into a temporary folder, `redpen build --drafts -o /tmp/look`, and run `redpen audit -o /tmp/look`: it names links and pictures of the site itself that lead nowhere. It doesn't visit other websites, so open those links too. Name the ones that are gone or show something else. When a website only refuses you, say that you couldn't look.
- **Mistakes.** Typos, missing or doubled words, a name spelled in two ways, numbers or dates that contradict each other, a sentence or a "TODO" left unfinished. Keep opinions about style to yourself unless they ask.
- **Pictures without a description.** Look at the picture and draft one: a sentence that says what it shows and why it is there. A picture that only decorates keeps an empty one.
- **What no command mentions.** A post without a `title` shows its file name. `[[links]]`, `![[pictures]]`, and `%%private notes%%` from Obsidian go online exactly as typed.

Give each finding the words it is about and your suggestion, the most important first, and ask which ones to fix. Then fix those and nothing else. When nothing is wrong, say so in one line and go on.

## Put it online

redpen makes the files; a host shows them to the world. redpen has no command for this last step.

1. **Find out how this site goes online.** Look in the site's `AGENTS.md` or README, then for `.github/workflows/`, `.gitlab-ci.yml`, `netlify.toml`, `build.sh`, or `wrangler.jsonc` (or `.toml`), then at `git remote -v`. If nothing shows it, ask where the site is now.
2. **Check it:** `redpen check`, `redpen build`, `redpen audit --strict`. Fix what they report; don't pass the messages on. None of them notices a wrong `base_url`, such as the `https://example.com` of a new site, so look at it yourself.
3. **Get a yes.** Going online is public. "Publish it" is a yes for that page. If other unpublished changes would go with it, name them first.
4. **Publish** the way the site already does. When a push does it, commit only the files that belong to the change.
   If they write in `redpen edit` themselves, they can do this step there: `redpen edit --allow-publish` asks once in a terminal, and a person has to answer. **Publish** then shows what would go online, commits it, and pushes it. When the editor says that somebody else changed the same text, merge the upstream branch for them and ask which text stays.
5. **Look at the live page**, not only at the result of the upload. If it isn't there, find out why before you say that it is online.

**The first time:**

1. Suggest Cloudflare, or GitHub Pages when the site is on GitHub in a public repository anyway and has no old addresses to redirect. After the setup, every push updates the site. Some steps only the person can do, such as making an account or a token: give them one at a time, and do the rest.
2. On a free GitHub account, GitHub Pages needs a public repository, where anyone can read drafts, removed posts, and original photos. Say so before you make it. If they don't want that, use a private repository and Cloudflare, which needs an account there too.
3. Set `base_url` to the final address, and put `public/` in `.gitignore`.
4. Follow the steps for the host at <https://use-redpen.dev/docs/guides/deploying/>. They need only redpen and Git: one small file for the host and, except on GitHub, a `build.sh` that installs the release `site.yaml` names.
5. Write in the site's `AGENTS.md` how it goes online and at which address, so that nobody has to find out again.
