---
title: "Example: docs of an API"
description: "Reference pages that redpen made from an OpenAPI file. Press \"Try it\" on one and send a real request."
section_title: "Live example"
section_order: 4
sidebar_label: "Planets API"
order: 1
search: false
openapi: openapi.yaml
playground: true
---

These pages are what you get from [one OpenAPI file](openapi.yaml) and one Markdown page. The API is real but small: it knows eight planets, and keeps nothing that you send.

1. Open [List planets](/docs/example-api/list-planets/), press **Try it**, then **Send**. Change `kind` or `limit` and send it again.
2. Open [Add a planet](/docs/example-api/add-planet/) and send it without a key. The answer says what is missing. Then type the key `demo`.
3. Ask for a planet that isn't there in [Get a planet](/docs/example-api/get-planet/), such as `pluto`.

To make the same for your API, see [Docs of an API](../guides/api-docs.md).
