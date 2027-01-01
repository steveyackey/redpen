// The API that check-playground.mjs and check-examples.mjs try, and what counts as the same request.

// ---- The API ---------------------------------------------------------------
/** An OpenAPI file with everything that a request can have, for two servers on this computer. */
export function trickySpec(own, other) {
  const json = (schema, example) => ({ content: { "application/json": { schema, ...(example && { example }) } } });
  const text = { type: "string" };
  const param = (name, place, schema, more = {}) => ({ name, in: place, required: true, schema, ...more });
  const op = (id, more = {}) => ({ operationId: id, summary: id, responses: { 200: { description: "Fine", ...json({ type: "object" }) } }, ...more });
  const spec = {
    openapi: "3.1.0",
    info: { title: "Test", version: "1" },
    servers: [{ url: `http://127.0.0.1:${own}/v1/` }, { url: `http://127.0.0.1:${other}` }],
    security: [{ token: [] }],
    components: {
      securitySchemes: {
        constructor: { type: "apiKey", in: "header", name: "X-Built" },
        token: { type: "http", scheme: "bearer" }, login: { type: "http", scheme: "basic" }, key: { type: "apiKey", in: "header", name: "X-Key" },
        inQuery: { type: "apiKey", in: "query", name: "api key" }, session: { type: "apiKey", in: "cookie", name: "sid" },
      },
    },
    paths: {
      "/plain/{id}": { get: op("plain", { parameters: [param("id", "path", text, { example: "a/b c?d" }), param("page", "query", { type: "integer", minimum: 3 }), param("X-Trace", "header", text, { example: "it's" }), { name: "more", in: "query", schema: text }] }) },
      "/lists/{ids}": {
        get: op("lists", {
          parameters: [
            param("ids", "path", { type: "array", items: text }, { example: ["a", "b"] }), param("tags", "query", { type: "array", items: text }, { example: ["x y", "a,b", "c=d"] }),
            param("one", "query", { type: "array", items: text }, { example: ["1", "2"], explode: false }), param("bars", "query", { type: "array", items: text }, { example: ["1", "2"], style: "pipeDelimited", explode: false }),
            param("filter", "query", { type: "object" }, { example: { from: "1", "to b": "2&3" }, style: "deepObject", explode: true }), param("open", "query", { type: "object" }, { example: { r: "1", g: "2" } }),
            param("shut", "query", { type: "object" }, { example: { r: "1", g: "2" }, explode: false }), param("X-List", "header", { type: "array", items: text }, { example: ["1", "2"] }),
          ],
        }),
      },
      "/json": { put: op("sendJson", { requestBody: json({ type: "object" }, { name: "Ünï \"q\" </textarea><b>", n: 1.5, list: [1, null] }) }) },
      "/text": { post: op("sendText", { requestBody: { content: { "text/plain": { schema: text, example: "two\nlines" } } } }) },
      "/form": { post: op("sendForm", { requestBody: { content: { "application/x-www-form-urlencoded": { schema: { type: "object" }, example: { a: "1 2", b: { c: "x=y&z" }, d: ["p", "q"] } } } } }) },
      "/odd-form": { post: op("oddForm", { requestBody: { content: { "application/x-www-form-urlencoded": { schema: { type: "object" }, example: { "a=b": "c=d", "e&f": "1\n2\n\n  3", g: "@home" } } } } }) },
      "/odd-list": { get: op("oddList", { parameters: [param("l", "query", { type: "array", items: text }, { example: ["", "a", "", "b\nc"] }), param("t", "query", text, { example: "x\ny" }), param("e", "query", { ...text, enum: ["a  b", "c"] })] }) },
      "/at": { post: op("atText", { requestBody: { content: { "text/plain": { schema: text, example: "@/etc/hostname" } } } }) },
      "/parts": { post: op("onlyParts", { requestBody: { content: { "multipart/form-data": { schema: { type: "object" }, example: { title: "hello", n: 1, at: "@home", semi: "a;type=b", quoted: "\"a\" b", lead: " a", paren: "(a" } } } } }) },
      "/null": { post: op("sendNull", { requestBody: json({}, null) }) },
      "/get-body": { get: op("getBody", { requestBody: json({ type: "object" }, { a: 1 }) }) },
      "/built-in": { get: op("builtIn", { security: [{ constructor: [] }] }) },
      "/login": { get: op("withLogin", { security: [{ login: [] }] }) },
      "/two": { get: op("twoWays", { security: [{ token: [] }, { key: [], inQuery: [] }, { session: [] }] }) },
      "/evil": { get: op("evil") }, "/picture": { get: op("picture") }, "/long": { get: op("long") }, "/missing": { get: op("missing") }, "/slow": { get: op("slow") },
      "/moved": { get: op("moved") },
      "/files": { post: op("upload", { requestBody: { content: { "multipart/form-data": { schema: { type: "object", required: ["photo", "title"], properties: { title: text, photo: { type: "string", format: "binary" } } } } } } }) },
      "/blob": { post: op("putBlob", { requestBody: { content: { "image/png": {} } } }) },
    },
  };
  // Values made of what addresses, shells, and headers treat in a way of their own, the same in every run.
  const PIECES = ["a", "&", "=", "+", "%", "%41", "#", "?", "/", ",", ";", "'", '"', "\\", "$HOME", "`", "{id}", "<b>", "é", "日", "😀", " x", "|", "[0]", "!", "*", "(", ")", "~", "@", ":"];
  let seed = 7;
  const odd = (plain = false) => {
    let out = "v";
    for (let i = 0; i < 6; i += 1) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      out += PIECES.filter((it) => !plain || /^[ -~]+$/.test(it))[seed % (plain ? PIECES.length - 3 : PIECES.length)];
    }
    return `${out}v`;
  };
  for (const name of ODD) {
    const form = { content: { "application/x-www-form-urlencoded": { schema: { type: "object" }, example: { a: odd(), b: { c: odd() }, d: [odd(), odd()] } } } };
    spec.paths[`/${name}/{id}`] = {
      post: op(name, {
        parameters: [
          param("id", "path", text, { example: odd() }), param("q &=", "query", text, { example: odd() }), param("X-Trace", "header", text, { example: odd(true) }),
          param("many", "query", { type: "array", items: text }, { example: [odd(), odd()] }), param("deep", "query", { type: "object" }, { example: { from: odd() }, style: "deepObject" }),
        ],
        requestBody: seed % 2 ? form : json({ type: "object" }, { [odd()]: odd(), list: [odd()] }),
      }),
    };
  }
  return spec;
}

export const ODD = [1, 2, 3, 4, 5, 6].map((n) => `odd-${n}`);
/** The endpoints whose examples all send what "Try it" sends. */
export const SAME = ["plain", "lists", "send-json", "send-text", "send-form", "odd-form", "odd-list", "at-text", "only-parts", "send-null", "with-login", ...ODD];

const partsOf = (text, type) => text.split(`--${/boundary="?([^";]+)/.exec(type)[1]}`).slice(1, -1).map((part) => {
  const [head, ...rest] = part.split("\r\n\r\n");
  const given = (name) => new RegExp(`[; ]${name}=(?:"((?:[^"\\\\]|\\\\.)*)"|([^;\\r]*))`, "i").exec(head)?.slice(1).find((it) => it !== undefined)?.replaceAll('\\"', "%22");
  return [given("name"), given("filename"), rest.join("\r\n\r\n").slice(0, -2)];
});

/** What a server got, without what may differ between programs. */
export const shape = ({ method, url, headers, body }) => {
  const at = new URL(url, "http://x");
  const type = headers["content-type"] ?? "";
  const form = type.startsWith("application/x-www-form-urlencoded");
  return {
    method, path: decodeURIComponent(at.pathname), query: [...at.searchParams], key: headers["x-key"], trace: headers["x-trace"], list: headers["x-list"]?.replaceAll(", ", ","), auth: headers.authorization,
    type: type.split(";")[0], cookie: headers.cookie, sized: !headers["transfer-encoding"], body: type.startsWith("multipart") ? partsOf(body.toString("latin1"), type) : form ? [...new URLSearchParams(body.toString())] : type.includes("json") ? JSON.parse(body) : body.toString(),
  };
};
