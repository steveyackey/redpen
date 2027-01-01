---
title: "Scheduled posts"
description: "Write a post today and let it go online by itself on the day and at the time you choose, without a server."
order: 11
updated: "2027-01-01"
---

*New in 0.35*

A scheduled post is a draft with a time. From that time on, redpen builds it as a published post. It works for pages and docs too.

Your site is made of plain files, so something has to build it again when the time comes. Set that up once: [on Cloudflare](#let-cloudflare-do-it) or [with GitHub Actions](#let-github-actions-do-it).

## Schedule a post

In [the editor](editor.md), open a draft and choose **Scheduled** under **Status**. Pick the day and time in your own time zone, and put the site online as usual. The list shows what is waiting.

In a file, add `publish_at` to a draft:

```yaml title="content/posts/spring-sale.md"
---
title: "Our spring sale"
draft: true
publish_at: 2027-03-01 09:00 -05:00
---
```

Date, time, and the difference to UTC are all needed. `-05:00` is New York in winter; in summer it is `-04:00`. Without one of the three, the post stays a draft and `redpen check` tells you.

- **Before its time** the post is a draft like any other: in no page, list, feed, sitemap, or search. The published site doesn't tell that it exists.
- **From its time on** it is published, with `publish_at` as its date. The file can stay as it is.
- **To change the time**, change `publish_at`. **To stop it**, remove the line. **To publish at once**, remove `draft: true`.

{{< callout type="warning" title="What can still be seen early" >}}
Pictures and other files in `static/` go online with the next build, not with the post. In a public repository, people can read the post itself.
{{< /callout >}}

A `date` in the future does not hold a post back. Only `publish_at` on a draft does. Times before 2026-12-31, when redpen learned this, do nothing.

## See what is waiting

```sh title="terminal"
redpen list --scheduled
```

`redpen check` also looks ahead. It reports now what would stop the build once the scheduled posts are online, such as two pages at the same address, and warns about links that will lead nowhere. A link from one scheduled post to a later one is not reported, and leads nowhere until then.

## Let Cloudflare do it

Cloudflare builds the site from Git, and a small timer runs beside it. Every five minutes the timer looks at the list of waiting posts. It starts a build only when one is due, so a post is online a few minutes after its time. Both fit in Cloudflare's free plan for most sites, which has [3,000 build minutes a month](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/).

Add three files next to `site.yaml`. If you have a `build.sh` and a `wrangler.jsonc` from [Deploying](deploying.md#cloudflare), these take their place. The first one builds the site, with the redpen version that `site.yaml` names:

```sh title="build.sh"
set -eu
version=$(sed -n "s/^redpen: *[\"']*\([0-9][0-9.]*\).*/\1/p" site.yaml)
curl -fsSL https://github.com/steveyackey/redpen/releases/latest/download/install.sh | REDPEN_VERSION="$version" sh
export PATH="$HOME/.local/bin:$PATH"

# The list for the timer comes first: a post that is due during the build is then never missed.
redpen list --scheduled --json > worker/scheduled.json
redpen check
redpen build
```

`redpen audit` is left out on purpose: a single broken link would keep every scheduled post offline until somebody looks. Run it on your computer before you push.

The second one is the timer:

```js title="worker/timer.js"
import { waiting } from "./scheduled.json";

// Looks every 5 minutes: asks for a build from the time of a post on, and after 20 minutes only once an hour.
export function isDue(posts, now) {
  return posts.some((post) => {
    const minutes = Math.floor((now - Date.parse(post.publish_at)) / 60000);
    return minutes >= 0 && (minutes < 20 || minutes % 60 < 5);
  });
}

export default {
  async scheduled(event, env) {
    if (!isDue(waiting, event.scheduledTime)) return;
    const answer = await fetch(env.DEPLOY_HOOK_URL, { method: "POST" });
    if (!answer.ok) throw new Error(`The deploy hook answered ${answer.status}`);
  },
  // Addresses that no file has: shows the site's 404 page.
  fetch: (request, env) => env.ASSETS.fetch(request),
};
```

The third one tells Cloudflare about both. Change `name`:

```json title="wrangler.jsonc"
{
  "name": "my-site",
  "main": "worker/timer.js",
  "compatibility_date": "2026-12-01",
  "assets": {
    "directory": "./public",
    "binding": "ASSETS",
    "not_found_handling": "404-page"
  },
  "triggers": { "crons": ["*/5 * * * *"] }
}
```

Add `worker/scheduled.json` and `public/` to `.gitignore`, and push. Then, once, in the [Cloudflare dashboard](https://dash.cloudflare.com/):

{{< steps >}}
1. Under **Workers & Pages**, create an application from your repository. Give it the `name` from `wrangler.jsonc`. The build command is `sh build.sh`, the deploy command `npx wrangler deploy`.
2. When the first build is done, open **Settings > Builds > Deploy Hooks** and create a hook for the branch `main`. Copy its address.
3. Under **Settings > Variables and Secrets**, add a secret named `DEPLOY_HOOK_URL` with that address. Whoever has the address can start builds, so don't put it in a file.
4. Under **Settings > Domains & Routes**, add your domain, the one in `base_url`.
{{< /steps >}}

To see it work, schedule a post for half an hour from now and push. Cloudflare needs up to 15 minutes before a new timer runs for the first time. From now on every push puts the site online, and so does the timer.

A site with [hooks](hooks.md) needs `redpen build --hooks` in `build.sh`. A site on Cloudflare Pages needs this new setup, because Pages has no timer.

## Let GitHub Actions do it

This is for sites that live elsewhere, here on GitHub Pages. GitHub looks for due posts every 30 minutes. It starts such jobs late when it is busy and now and then leaves one out, so a post can be an hour or more late.

```yaml title=".github/workflows/site.yml"
name: site

on:
  push:
    branches: [main]
  workflow_dispatch:
  schedule:
    - cron: "7,37 * * * *"

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  look:
    if: github.event_name == 'schedule'
    runs-on: ubuntu-latest
    timeout-minutes: 5
    outputs:
      due: ${{ steps.list.outputs.latest != '' && steps.online.outputs.cache-hit != 'true' }}
    steps:
      - uses: actions/checkout@v7
      - run: |
          version=$(sed -n "s/^redpen: *[\"']*\([0-9][0-9.]*\).*/\1/p" site.yaml)
          curl -fsSL https://github.com/steveyackey/redpen/releases/latest/download/install.sh | REDPEN_VERSION="$version" sh
          echo "$HOME/.local/bin" >> "$GITHUB_PATH"
      - id: list
        run: |
          redpen list --scheduled --json > "$RUNNER_TEMP/scheduled.json"
          latest=$(jq -r '.latest // empty' "$RUNNER_TEMP/scheduled.json")
          echo "latest=$latest" >> "$GITHUB_OUTPUT"
      # A note in the cache says that the site is online with this post.
      - id: online
        if: steps.list.outputs.latest != ''
        uses: actions/cache/restore@v5
        with:
          path: online.txt
          key: online-${{ steps.list.outputs.latest }}
          lookup-only: true

  deploy:
    needs: look
    if: ${{ !cancelled() && (github.event_name != 'schedule' || needs.look.outputs.due == 'true') }}
    runs-on: ubuntu-latest
    concurrency: deploy
    environment: github-pages
    steps:
      - uses: actions/checkout@v7
        with:
          ref: ${{ github.ref_name }}
      - run: |
          version=$(sed -n "s/^redpen: *[\"']*\([0-9][0-9.]*\).*/\1/p" site.yaml)
          curl -fsSL https://github.com/steveyackey/redpen/releases/latest/download/install.sh | REDPEN_VERSION="$version" sh
          echo "$HOME/.local/bin" >> "$GITHUB_PATH"
      # The list comes first: a post that is due during the build is then never missed.
      - id: list
        run: |
          redpen list --scheduled --json > "$RUNNER_TEMP/scheduled.json"
          latest=$(jq -r '.latest // empty' "$RUNNER_TEMP/scheduled.json")
          echo "latest=$latest" >> "$GITHUB_OUTPUT"
      - run: redpen check && redpen build

      # Put public/ online. For another host, replace these two steps.
      - uses: actions/upload-pages-artifact@v5
        with:
          path: public
      - uses: actions/deploy-pages@v5

      - if: steps.list.outputs.latest != ''
        run: echo online > online.txt
      - if: steps.list.outputs.latest != ''
        uses: actions/cache/save@v5
        with:
          path: online.txt
          key: online-${{ steps.list.outputs.latest }}
```

It takes the place of the workflow that puts your site online today, and like `build.sh` above, it uses [the redpen that `site.yaml` names](deploying.md#which-redpen-builds-your-site). In a private repository each look counts as a minute, about 1,440 a month: see [GitHub's prices](https://docs.github.com/en/billing/concepts/product-billing/github-actions). In a public one, GitHub turns the timer off after 60 days without a commit and sends you a mail.

## When something goes wrong

| What happens | What you see |
| --- | --- |
| A look is missed | The next one finds the post |
| The build fails | The site stays as it was. Cloudflare tries again for 20 minutes and then every hour, GitHub every 30 minutes |
| Nothing is set up yet | The post goes online with the next push after its time |
| A scheduled post would break the build | `redpen check` fails when you push it, not when it is due |
