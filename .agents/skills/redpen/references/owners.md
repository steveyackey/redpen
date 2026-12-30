# Running a site for its owner

For a person who asks for a post or a change and wants it online, without learning redpen, Markdown, or Git.

## Talk about the site, not the tools

- Do the work yourself, and say what a reader of the site will see. Leave out file names, settings, and commands unless the person asks or must do that step.
- Decide small things yourself, such as the address, the tags, or the description, and say what you chose. Ask about what only they know: facts, names, prices, dates, what may be public.
- Write in their voice: read two or three of their posts first. Never make up experiences, quotes, numbers, or reviews for them; leave a gap and ask.
- Show the page before it goes online. `redpen serve` helps only when their browser can reach it. Otherwise, send a screenshot or the text.
- Always say which of the two is true: "ready, but not online yet", or "online now", with the link.
- People who like to write themselves can use `redpen edit`: the page opens in their browser and they type on it.

## What they ask for

| They say | What to do |
| --- | --- |
| "Write a post about …" | `redpen new post "Title" --draft`. It stays a draft until they have read it |
| "Publish it" | Remove `draft: true`, set `date` to today, then [put it online](#put-it-online). A date in the future doesn't hold a post back: without `draft: true`, the next build publishes it |
| "Take it down" | Set `draft: true`, so that the text is kept, then put the site online again. Delete only when they say delete |
| "Change the title" | Change `title`. The address comes from the file name and stays the same |
| "Change the address" | Rename the file or set `slug`, and add the old address to `aliases`, so that old links still work where the host reads `_redirects` |
| "Use this photo" | Put it in `static/images/`, run `redpen optimize-images` (it works on the files in place, so keep a copy of the original outside the site), and describe the picture in the alt text. This also takes the place where it was taken out of PNG and JPEG photos. Browsers other than Safari can't show an iPhone's HEIC file: convert it to JPEG first |
| "I don't like how it looks" | Change `theme` in `site.yaml` first; see **Change the look** in `SKILL.md`. Show one or two choices rather than asking for colors in numbers |
| "Undo that" | With Git, take back only that change. Without it, there is no history: keep a copy of what you are about to change in bulk |
| "Is it up to date?" | See **Install and update** in `cli.md`. Show them the site after the update, before it goes online |

## Put it online

redpen makes the files; a host shows them to the world. redpen has no command for this last step.

1. **Find out how this site goes online.** Look in the site's `AGENTS.md` or README, then for `.github/workflows/`, `.gitlab-ci.yml`, `netlify.toml`, or `wrangler.toml`, then at `git remote -v`. If nothing shows it, ask where the site is now.
2. **Check it:** `redpen check`, `redpen build`, `redpen audit --strict`. Fix what they report; don't pass the messages on.
3. **Get a yes.** Going online is public. "Publish it" is a yes for that page. If other unpublished changes would go with it, name them first.
4. **Publish** the way the site already does. When a push does it, commit only the files that belong to the change.
5. **Look at the live page**, not only at the result of the upload. If it isn't there, find out why before you say that it is online.

**The first time:** the host needs an account that only the person can make, so tell them that one step and do the rest. If they have GitHub, use GitHub Pages; if not, a host that takes a folder by upload, and give them the `public/` folder. Set `base_url` to the final address first. The steps for each host are at <https://use-redpen.dev/docs/guides/deploying/>. Then write in the site's `AGENTS.md` how it goes online and at which address, so that nobody has to find out again.
