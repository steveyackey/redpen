---
title: "Email and social media"
description: "Send new posts by email and share them on social media, from the feed that redpen already makes: which services do it, a sign-up form, and what to look out for."
order: 8
updated: "2027-01-02"
---

Your blog has a feed at `/feed.xml`. Other services read it, so a new post can reach people by email, Mastodon, Bluesky, or LinkedIn without any work from you. Nothing has to be installed, and your pages stay free of scripts.

Prices and limits below are from January 2027. Look them up before you choose.

## Before you start

- [Update](updating.md) to redpen 0.41 or later. Before that, links and pictures in the feed had short addresses such as `/about/`, which lead nowhere in an email.
- Set `base_url` in `site.yaml` to the real address of your site. Every link in the feed starts with it, and `redpen check` warns when it is not a full address.
- Open `https://your-site/feed.xml` and look for your newest post. When `feed_path` is `""` in `site.yaml`, the site has no feed.
- Give each post a `date`. Services use it to tell new posts from old ones.

## By email

| Service | How often | Good to know |
| --- | --- | --- |
| [Buttondown](https://docs.buttondown.com/rss-to-email) | Each post, or once a day, week, or month | Looks at the feed about every hour. Sends by itself, or makes a draft for you to read first. Needs a paid plan |
| [Mailchimp](https://mailchimp.com/help/share-your-blog-posts-with-mailchimp/) | Once a day, week, or month | Publish at least three hours before the time it sends |

Start with drafts where the service has them, and send the first one only to yourself. Then you see how your posts look in an email before your readers do. Components that only work on a page, such as tabs, are plain text there.

The feed has the whole post and its excerpt. In a template of the service, choose one of them: the whole post for people who read in their inbox, or the excerpt with a link for people who come to your site.

### A sign-up form

An ordinary HTML form is enough. This one is for Buttondown and shows below each post. Put it in `templates/partials/custom-bottom.html`, a file that redpen's updates leave alone, and write your Buttondown name in place of `YOUR-NAME`:

```html
{% if page.kind == "post" %}
<form class="container" action="https://buttondown.com/api/emails/embed-subscribe/YOUR-NAME" method="post" style="margin-bottom: 2rem">
  <label for="subscribe-email">Get new posts by email</label>
  <input id="subscribe-email" type="email" name="email" autocomplete="email" required>
  <input type="hidden" name="embed" value="1">
  <button type="submit">Subscribe</button>
</form>
{% endif %}
```

Other services give you a form to copy. Take only its `<form>`. When it also brings a `<script>`, leave that out: most forms work without it, and `redpen audit` refuses scripts that [`allowed_scripts`](../reference/site-config.md) doesn't name.

## On social media

| Service | Where it posts |
| --- | --- |
| [Micro.blog](https://help.micro.blog/t/pricing/19) | Mastodon, Bluesky, Threads, LinkedIn, Tumblr, and others. Your blog stays where it is: add its feed under **Sources**. Needs the plan for $5 a month, not the smaller one |
| [Buttondown](https://docs.buttondown.com/crossposting) | Mastodon, Bluesky, LinkedIn, and X, for each email it sends. Needs a higher plan than the emails alone |

Both post the title with a link. Under the link, most networks show the title, the description, and the picture of your page: [share images](seo-and-agents.md#share-image) says how to set them.

A post in your own words usually starts a better conversation than a title does. Many bloggers let a service announce each post, and write about the important ones themselves.

## What to look out for

- **Don't change the address of a post that was sent.** Services know a post by its address, so the same text at a new address is a new post to them, and may go out again. When you have to change it, set the service to make drafts first.
- **A date without a time is midnight in UTC.** That is the evening before in America. Buttondown can skip posts that are more than a day old when it finds them, so a post from late in the evening may be left out. With a time it isn't: `date: "2027-03-01T21:00:00-05:00"`.
- **What was sent can't be taken back.** Changes after that reach your site and the feed, not the email. Read the post on your site first, and use `draft: true` until it is ready.

## Next

- [Scheduled posts](scheduling.md)
- [RSS feed](seo-and-agents.md#rss-feed)
- [Blogs](blogs.md)
