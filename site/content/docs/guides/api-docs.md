---
title: "Docs of an API"
sidebar_label: "API docs"
description: "Turn an OpenAPI file into reference pages in your docs: one for each endpoint, with examples, search, and the look of your site."
order: 6
updated: "2027-01-01"
---

*New in 0.37*

If your API has an OpenAPI file, redpen makes its reference from it: a start page and a page for each endpoint, inside your docs. They have your menu, your search, and your look, and need no JavaScript. If you like, readers can also [send requests](#let-readers-try-it) from them.

See it live: [the docs of a small API](../example-api/index.md), made from one file, with a real server behind **Try it**.

## Add your API

Put the file anywhere in the folder of your site, and name it:

```sh title="terminal"
redpen new api openapi.yaml
```

This writes one page, `content/docs/api/index.md`. These are the lines that matter, and you can put them into any page of your docs yourself:

```yaml title="content/docs/api/index.md"
---
title: "Planets API"
openapi: "/openapi.yaml"
playground: true
---
```

A name that starts with `/` is looked for from the folder of the site, and any other from the folder of the page. The file can also be outside the site, as in `../../../../server/openapi.json`, so that you don't need a copy of it.

`redpen serve` shows a change to the file at once.

For the functions and types of a library, see [Code docs](code-docs.md).

Or add the file in the [visual editor](#in-the-visual-editor), without writing any of this.

## What readers get

- **A start page** at the address of your page. Your own text comes first, then the servers, how to sign in, and all endpoints. Without a text of your own, it shows the description from the file.
- **A page for each endpoint,** such as `/docs/api/create-planet/`: what it does, its parameters, its body, its answers, and an example request in [seven languages](#languages-of-the-examples).
- **Pages for types** that are too deep to show on the page of an endpoint. The menu lists them when there are 60 or fewer.
- **The file itself** to download, at `/docs/api/openapi.yaml`.

The endpoints are in the menu, grouped by their tags, or by the first part of their path when there are none. They are in the search, the sitemap, and have [Markdown copies](seo-and-agents.md). `llms.txt` names the start page only, whose copy lists every endpoint with its address.

## Languages of the examples

*New in 0.38*

Each endpoint has its example request for curl, JavaScript, Python, Go, Rust, C#, and Blood. They are whole programs or commands, with the values from your file, ready to copy and run.

To show fewer, or another one first, list them in the page that has `openapi`:

```yaml title="content/docs/api/index.md"
---
title: "Planets API"
openapi: "/openapi.yaml"
code_languages: [python, go, curl]
---
```

The names are `curl`, `javascript`, `python`, `go`, `rust`, `csharp`, and `blood`. The first one is open when a page loads, and is the one in the Markdown copy.

When a reader picks another language, the next endpoints open with it too. Their browser remembers it, which needs JavaScript: it works with `playground: true` or with [`page_script: true`](performance.md#the-page-script). Without both, each page opens with the first language.

- **[Translations](translations.md)** of the page have the languages of the original.
- **Code of your own:** an endpoint with `x-codeSamples` in the file shows those, and `code_languages` leaves them alone.
- **Rust** uses the crate `reqwest`, and the first line says how to add it. **Python** uses `requests`. **C#** needs .NET 8 or newer.
- **Blood** uses its packages `http` and `tls`. Their encryption is new and nobody has audited it yet, which is why the example names `tls.Unaudited`.

## The prompt for an agent

*New in 0.39*

The start page and each endpoint have a prompt that readers can copy into an AI agent of theirs, such as Claude Code. It names your OpenAPI file with its full address, the endpoint that the reader looks at, and how to sign in: "the header `X-API-Key: KEY`", for example.

No key is ever in it, not even one that the reader typed into **Try it**. It tells the agent to look for the key in the environment variables or to ask, and to keep it out of code and Git.

If parts of your file are `x-internal`, readers don't get the file. The prompt then sends the agent to the start page, which links to all endpoints.

With `page_script` or `playground`, this is a button that copies. Without them, readers open the prompt and select it, which needs a `base_url` in `site.yaml` for the full addresses; `redpen check` says so when it is missing. Otherwise there is nothing to set up. To word the labels in your own way, change `api_prompt` and `api_copy_prompt` in [`ui`](../reference/template-context.md).

## In the visual editor

In [`redpen edit`](editor.md), choose **API docs…** behind the arrow beside **New**, and pick the file. redpen keeps a copy of it next to the new page, such as `content/docs/api/openapi.yaml`. Everything starts as a draft: publish the page, and its endpoints are online with it.

- **A newer file:** open the page and choose **Replace file…** in the side panel. Before anything changes, you see which endpoints are new, changed, and gone, and which of your pages link to those that are gone. **Undo** brings the old file back.
- **Try it** has a switch there, and each language of the examples a box to tick.
- **Endpoints** are in the page list, below the page, and in its search. One opens as readers see it. Its text comes from the file, so it can't be edited.
- **Moving the page** or its section keeps everything together: the page still finds its file, links to the endpoints follow, and their old addresses lead to the new ones.

When the file is outside the folder of your docs, as in the examples above, the editor shows it but never changes it, because the next one from your code would undo that.

## Let readers try it

With `playground: true`, each endpoint has a **Try it** button. It opens a form with the values of the example, and **Send** shows the real answer. Delete the line, and the button is gone.

- **The request goes straight from the reader's browser to your API.** Nothing is sent before they press Send, and no other server sees the request or the key.
- **The server is a field.** It starts with the first of the `servers` in your file, and readers can type the address of their own, such as `http://localhost:8080`.
- **Keys stay in the browser tab,** for one API and one server, until the tab is closed. Readers can give a token, an API key, or a user name and password. For OAuth, they paste a token. They can also [sign in once](#sign-in-once) for all endpoints.
- **Values:** a list has one value in each line, and a form has one `name=value` in each line. A line that starts with two spaces continues the one before.

### Sign in once

*New in 0.40*

At the top of the start page and of each endpoint is the button **Authorize**. A key that readers enter there is used by the forms of all endpoints, and the button then says that a key is entered. It doesn't check the key: whether it is right, the first answer shows. If the key is for another server than the first, such as a test server, the forms start with that one.

- **Remember on this device** is off at first. With it, the key is still there after the tab is closed. It is then in the browser's storage for your docs (`localStorage`), unencrypted, where anyone who uses that browser and every script on the same domain can read it. Keys of people who share a computer don't belong there.
- **Sign out** removes all keys of this API, for every server, from the tab and from the device. The languages of a site share their keys. Each [older version](versions.md) of the docs has its own.

A key for one server is never sent to another one. The button is there with `playground: true`, when your file has a way to sign in that a browser can send.

### Allow requests from your docs

Browsers let a page read an answer only when the API allows it (CORS). Most APIs need one setting for that, with the address of your docs:

| Your API runs on | Setting |
| --- | --- |
| Express | `app.use(cors({ origin: "https://docs.example.com" }))`, with the package `cors` |
| FastAPI | `app.add_middleware(CORSMiddleware, allow_origins=["https://docs.example.com"], allow_methods=["*"], allow_headers=["*"])` |
| ASP.NET Core | `app.UseCors(p => p.WithOrigins("https://docs.example.com").AllowAnyMethod().AllowAnyHeader())`, after `builder.Services.AddCors()` |

Until then, the form says that no answer came, and why that may be.

### What a browser can't send

- **Cookies, and headers such as `User-Agent` and `Host`:** the form names them, and curl sends them. The same goes for a body with `GET`.
- **Requests to an `http://` address from an `https://` site:** most browsers allow that only for `localhost`, and Safari not even there.
- **Redirects** are not followed, because the key would go to a server that the reader didn't choose.
- **Live streams** show when they have ended.

The form sends the first content type that the page shows. It uses your theme's colors. Without JavaScript, the button isn't there.

## What the file decides

| In the file | On the site |
| --- | --- |
| `operationId` | The address: `createPlanet` becomes `create-planet`. Without one, it is made from the method and the path. Keep it the same, and links to the page keep working |
| `summary` | The title of the page |
| `description` | The text, as Markdown. The first sentences are what search engines show |
| `tags` | The groups in the menu, in the order of the list `tags` at the top of the file |
| `example`, `examples` | The examples. Where there are none, redpen makes one from the types |
| `deprecated: true` | A note on the page |
| `webhooks` | Pages too, marked `HOOK` |
| `x-internal: true` | Nothing: the endpoint, field, parameter, answer, or type is in no page, and neither is what has that type. On a tag, it hides all endpoints with that tag. When only a part of a type is an internal type, as in `allOf`, redpen makes the examples itself, because yours may have its fields. Names of internal fields are left out of all examples. Descriptions and `x-codeSamples` are shown as you wrote them, so read those yourself. The file is not offered for download then, because it still has them |

HTML in descriptions is shown as text, except for simple formatting such as `<b>`, `<code>`, and lists.

To write more about one endpoint, write a page of your own and link to it from the `description`.

## What works, and what doesn't

redpen reads OpenAPI 3.0, 3.1, and 3.2, in YAML or JSON. When the file is missing, has a mistake, or has no endpoints, the build stops before it writes anything and says what to correct, so a mistake never takes your pages offline.

- **Swagger 2.0** has to be converted once: `npx swagger2openapi swagger.json -o openapi.yaml`.
- **Several files** that refer to each other have to become one: `npx @redocly/cli bundle openapi.yaml -o bundled.yaml`. A [hook](hooks.md) can do that before each build, and also run the program that writes the file from your code.
- **Very large types:** a page shows up to 4,000 fields. `redpen check` names an endpoint or type that has more.
- **Paths** start with `/`. The build stops at one that doesn't, because it would run into the address of the server.
- **`callbacks`** are on no page, and `redpen check` says so. As `webhooks`, they get pages.
- **Links in descriptions** that start with `/` lead to your own site. `redpen check` tells you about those that lead nowhere.
- **Old addresses:** the `aliases` of the start page count for its endpoints too. With `aliases: ["/docs/old/"]`, `/docs/old/create-planet/` leads to the page in its new place.
- **Your own page** can't have the address of an endpoint. The build stops and names both.

## Several APIs, versions, and languages

- **Another API** is another page with its own file: run `redpen new api` again.
- **[Versions](versions.md):** `redpen new version` keeps a copy of the file with the old docs, so their endpoints stay as they were.
- **[Languages](translations.md):** translate the start page as any other. It keeps its API without the line `openapi`. The pages of the endpoints are shown in the language of the file, with the note that they are not translated.

## The look

The pages use the colors and fonts of your theme. In a theme of your own, these are the custom properties that the [default styles](theming.md) have, such as `--accent`, `--text`, `--bg`, and `--border`. Always set `--text` and `--bg` together. Where others are missing, the pages use the color of the text. The class names `tabs`, `tab`, and `tab-panel` belong to the examples on these pages, so don't style them for something else. The menu shows the method of an endpoint from `item.method` in `templates/partials/docs-sidebar.html`. If you changed that file before this feature existed, the menu works without the methods, and [`redpen update-theme`](theming.md) shows what is new in it.
