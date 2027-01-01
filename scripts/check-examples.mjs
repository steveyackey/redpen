#!/usr/bin/env node
// Compiles and runs the Go, Rust, C#, and Blood examples on the pages of an API against a server on this
// computer, and checks that each sends what the curl example sends. check-playground.mjs does the same for
// curl, JavaScript, Python, and "Try it". The first run downloads packages.
//
// Usage: node scripts/check-examples.mjs path/to/redpen [go rust csharp blood]
// Needs go, cargo, dotnet (10 or newer), and blood, for the languages that are named, or all four.
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { freePort, workspace } from "./browser.mjs";
import { SAME, shape, trickySpec } from "./tricky-api.mjs";

const redpen = path.resolve(process.argv[2] ?? "redpen");
const wanted = process.argv.length > 3 ? process.argv.slice(3) : ["go", "rust", "csharp", "blood"];
const { work, finish } = workspace("examples", 15);
let failed = 0;
const check = (name, ok, more = "") => {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${typeof more === "string" ? more : JSON.stringify(more)}`}`);
};

// ---- A site, and the code on its pages --------------------------------------
const port = await freePort();
const seen = [];
const server = http.createServer((request, response) => {
  const chunks = [];
  request.on("data", (chunk) => chunks.push(chunk)).on("end", () => {
    seen.push({ method: request.method, url: request.url, headers: request.headers, body: Buffer.concat(chunks) });
    response.writeHead(200, { "Content-Type": "application/json" }).end('{"fine":true}');
  });
}).listen(port, "127.0.0.1");
const spec = trickySpec(port, port);
// A method that only newer files can have, and answers without a body.
spec.openapi = "3.2.0";
spec.paths["/search"] = { query: { operationId: "search", summary: "search", requestBody: { content: { "application/json": { schema: { type: "object" }, example: { q: "a" } } } }, responses: { 204: { description: "Fine" } } } };
// What a browser can't send, and values that only some languages have trouble with.
const text = { type: "string" };
const answer = { 200: { description: "Fine", content: { "application/json": { schema: { type: "object" } } } } };
spec.components.securitySchemes.seat = { type: "apiKey", in: "cookie", name: "seat" };
const header = (name, example) => ({ name, in: "header", required: true, schema: text, ...(example && { example }) });
const HEADERS = ["If-Match", "If-None-Match", "If-Modified-Since", "Range", "Date", "Via", "User-Agent", "Expires", "Last-Modified", "Allow", "Content-Language"];
spec.paths["/cookies"] = { get: { operationId: "cookies", security: [{ seat: [] }], parameters: ["a", "b"].map((name) => ({ name, in: "cookie", required: true, schema: text, example: name })), responses: answer } };
spec.paths["/headers"] = { get: { operationId: "headers", security: [{ key: [] }], parameters: [...HEADERS.map((name) => header(name, name === "User-Agent" ? "me (" : "")), header("x-key", "mine"), header("X-Trace", "é")], responses: answer } };
spec.paths["/hidden"] = { post: { operationId: "hidden", requestBody: { content: { weird: { schema: text, example: "a\u2028b\u2029c\u0085d\ufeffe\u202ef\u2066\"g\"\nh" } } }, responses: answer } };
spec.paths["/quoted"] = { post: { operationId: "quoted", requestBody: { content: { "multipart/form-data": { schema: { type: "object" }, example: { 'a"b': "c\u202ed", "tags[]": "e", "a b": "f" } } } }, responses: answer } };
spec.paths["/odd"] = { post: { operationId: "odd", security: [], parameters: [header("Authorization", "ApiKey a b, c")], requestBody: { content: { "text/plain; a=b c": { schema: text, example: "x" } } }, responses: answer } };
const site = path.join(work, "site");
execFileSync(redpen, ["new", site], { stdio: "ignore" });
fs.writeFileSync(path.join(site, "openapi.json"), JSON.stringify(spec));
execFileSync(redpen, ["new", "api", "openapi.json"], { cwd: site, stdio: "ignore" });
execFileSync(redpen, ["build"], { cwd: site, stdio: "ignore" });

const plain = (html) => html.replace(/<[^>]*>/g, "").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&amp;", "&");
const codesOf = (name) => {
  const html = fs.readFileSync(path.join(site, "public/docs/api", name, "index.html"), "utf8");
  const group = html.slice(html.indexOf('<div class="tabs api-code"'), html.indexOf("</div></div></div>", html.indexOf('<div class="tabs api-code"')));
  return new Map([...group.matchAll(/<label[^>]*>([^<]*)<\/label><div class="tab-panel">[^]*?<code[^>]*>([^]*?)<\/code>/g)].map(([, title, code]) => [title, plain(code)]));
};
const names = [...SAME, "upload", "put-blob", "get-body", "two-ways", "search", "cookies", "headers", "hidden", "quoted", "odd"];
const codes = new Map(names.map((name) => [name, codesOf(name)]));
fs.writeFileSync(path.join(work, "file.bin"), "bytes\0\r\n");

const run = (program, args, cwd = work) => new Promise((done) => {
  let said = "";
  const child = spawn(program, args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
  for (const from of [child.stdout, child.stderr]) from.on("data", (data) => { said += data; });
  child.on("exit", (code) => done({ code, said })).on("error", (error) => done({ code: -1, said: error.message }));
});
const inParallel = async (items, work) => {
  const left = [...items];
  await Promise.all(Array.from({ length: Math.max(2, os.availableParallelism() / 2) }, async () => { while (left.length) await work(left.shift()); }));
};
const write = (file, text) => {
  fs.mkdirSync(path.dirname(path.join(work, file)), { recursive: true });
  fs.writeFileSync(path.join(work, file), text);
};

// ---- How each language is built ---------------------------------------------
// Each gives a program to run for a page, or says why there is none.
const LANGUAGES = {
  go: ["Go", async () => {
    write("go/go.mod", "module app\n\ngo 1.21\n");
    for (const name of names) write(`go/${name}/main.go`, codes.get(name).get("Go"));
    const vet = await run("go", ["vet", "./..."], path.join(work, "go"));
    check("Go: nothing for `go vet` to say", vet.code === 0, vet.said);
    const format = await run("gofmt", ["-l", "."], path.join(work, "go"));
    check("Go: formatted as `gofmt` does", format.code === 0 && !format.said, format.said);
    const built = await run("go", ["build", "-o", "bin/", "./..."], path.join(work, "go"));
    return (name) => [path.join(work, "go/bin", name), [], built.said];
  }],
  rust: ["Rust", async () => {
    write("rust/Cargo.toml", '[package]\nname = "app"\nversion = "0.1.0"\nedition = "2024"\n');
    const features = new Set();
    for (const name of names) {
      const code = codes.get(name).get("Rust");
      write(`rust/src/bin/${name}.rs`, code);
      for (const one of /^\/\/ cargo add reqwest --features (\S+)$/m.exec(code)?.[1].split(",") ?? []) features.add(one);
    }
    const added = await run("cargo", ["add", "reqwest", "--features", [...features].join(",")], path.join(work, "rust"));
    const built = await run("cargo", ["build", "--keep-going"], path.join(work, "rust"));
    check("Rust: no warnings", !/^(warning|error)/m.test(built.said), built.said);
    return (name) => [path.join(work, "rust/target/debug", name), [], added.said + built.said];
  }],
  csharp: ["C#", async () => {
    // One build for all: each example is the body of a method of its own.
    write("csharp/app.csproj", '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><ImplicitUsings>enable</ImplicitUsings><Nullable>enable</Nullable></PropertyGroup></Project>\n');
    names.forEach((name, i) => {
      const lines = codes.get(name).get("C#").split("\n");
      const body = lines.findIndex((line) => line && !/^using [\w.]+;$/.test(line));
      write(`csharp/Run${i}.cs`, `${lines.slice(0, body).join("\n")}\nstatic class Run${i} { public static async Task Example() {\n${lines.slice(body).join("\n")}\n} }\n`);
    });
    write("csharp/Program.cs", `switch (args[0]) {\n${names.map((name, i) => `case "${name}": await Run${i}.Example(); break;`).join("\n")}\n}\n`);
    const built = await run("dotnet", ["build", "-v", "q", "-o", "out"], path.join(work, "csharp"));
    check("C#: no warnings", built.code === 0 && !/warning/.test(built.said), built.said);
    return (name) => ["dotnet", [path.join(work, "csharp/out/app.dll"), name], built.said];
  }],
  blood: ["Blood", async () => {
    // The package needs rights that its author has to grant: `blood pkg add http` prints these lines.
    const caps = "[.Clock, .Fs, .Net, .Process, .Random, .Scheduler]";
    const grants = [["schedule", "[.Clock]"], ["tls.io", "[.Fs, .Net]"]].map(([name, rights]) => `Grant { via: ["http", "${name}"], source: .Blood, caps: ${rights} }`);
    const module = (name) => `example_${name.replaceAll("-", "_")}`;
    write("blood/package.blood", `Package {\n    name: "app"\n    entry: "app.main"\n    deps: [Dep { name: "http", source: .Blood, caps: ${caps} }, Dep { name: "tls", source: .Blood, caps: [.Fs] }]\n    grants: [${grants.join(", ")}]\n}\n`);
    for (const name of names) write(`blood/src/${module(name)}.blood`, codes.get(name).get("Blood").replace("namespace app\n", `namespace app.${module(name)}\n`));
    write("blood/src/app.blood", `namespace app\n\npub fn main() {}\n`);
    const cwd = path.join(work, "blood");
    const locked = await run("blood", ["pkg", "lock"], cwd);
    const checked = await run("blood", ["check"], cwd);
    check("Blood: nothing for `blood check` to say", checked.code === 0, locked.said + checked.said);
    const said = new Map();
    for (const name of names) said.set(name, (await run("blood", ["build", `app.${module(name)}.main`, "--dev", "-o", path.join(work, "blood", name)], cwd)).said);
    return (name) => [path.join(work, "blood", name), [], said.get(name)];
  }],
};

// ---- What they send ---------------------------------------------------------
const ask = async (program, args) => {
  seen.length = 0;
  const { said } = await run(program, args);
  return { count: seen.length, got: seen[0] && { ...shape(seen[0]), more: seen[0].url.endsWith("/headers") && HEADERS.map((name) => seen[0].headers[name.toLowerCase()]) }, said };
};
const truth = new Map();
for (const name of names) {
  const { count, got, said } = await ask("sh", ["-c", codes.get(name).get("curl")]);
  check(`${name}: curl sends one request`, count === 1, said);
  truth.set(name, JSON.stringify(got));
}
const builders = new Map();
await inParallel(wanted, async (language) => {
  const [title, build] = LANGUAGES[language] ?? [];
  if (!build) check(`${language} is a language that this knows`, false);
  else builders.set(title, await build());
});
for (const [title, program] of builders) {
  for (const name of names) {
    const [file, args, built] = program(name);
    const { count, got, said } = await ask(file, args);
    check(`${name}: ${title} sends the same`, count === 1 && JSON.stringify(got) === truth.get(name), `\n${codes.get(name).get(title)}\n${JSON.stringify(got)}\n${truth.get(name)}\n${said}\n${count ? "" : built}`);
  }
}

server.closeAllConnections();
server.close();
console.log(failed ? `${failed} failed` : "examples ok");
await finish(failed ? 1 : 0);
