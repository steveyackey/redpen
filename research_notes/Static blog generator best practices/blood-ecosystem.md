# Blood ecosystem feasibility for a fast static blog generator

## What Blood packages and APIs already cover static-site building blocks?

### Takeaway
Blood 0.0.25 already ships strong first-party building blocks for a fast SSG: `pkg/md` is a pure-Blood CommonMark 0.31.2/GFM renderer with HTML and capture/reuse streaming APIs; `pkg/html` provides safe escaping, `Buffer`, typed URLs and CSS helpers; `pkg/yaml` is a pure YAML 1.2.2 parser/emitter; `pkg/toml` and `pkg/config` cover TOML and layered `.env`/TOML config; `pkg/syntax` is a zero-allocation lexer for 13 languages; `pkg/walk` is a gitignore-aware directory walker; `std.time`, `std.hash`, `std.compress.gzip/zstd`, `std.json`, `std.url`, `std.path` cover the rest. What is **not** built in: frontmatter extraction, Markdown-driven templates/layouts/partials, syntax-highlight HTML glue, TOC/slug helpers, RSS/Atom/sitemap generation, HTML/CSS/JS minification, Brotli compression, and any opinionated SSG build pipeline/cache.

### Cited Findings

**Verification legend used below:** “VERIFIED” means compiled and/or executed in a scratch Blood 0.0.25 package (`/private/var/folders/kx/mc82cbps4cj18f9xtdg4scc00000gn/T/opencode/blood-ssg-research/scratch`) with `blood check`, `blood test`, `blood run`, or `blood bench`. “DOCS/SOURCE” means read from the fetched package source/README under `~/.cache/blood/v1/pkgs/<hash>/` or `blood guide`/`blood show` but not executed.

#### Markdown — `pkg/md` (VERIFIED for rendering/options/frontmatter behavior)

Source: `~/.cache/blood/v1/pkgs/658604ab074e8631cd06d278c3351673c0e7c4b86c58a11131d5d508eff5985a/README.md`, `md.blood`, `stream.blood`, `scan.blood`; lock entry `md 0.1.0`, path `pkg/md`, commit `427981f4d5a53da52eaa1f70b75170bd23c2de46` (tag `v0.0.25`), `caps: []`, deps `ansi`, `html`.

- Public entry points (exact signatures):
  - `pub fn md.to_html(src: str) -> str` — default `Options.plain()`.
  - `pub fn md.to_html_with(src: str, opts: md.Options) -> str`.
  - `pub fn md.to_ansi(src: str, width: u64) -> str`.
  - `pub struct md.Options { pub flavor: Flavor = .Document; pub unsafe_html: bool = false; pub heading_ids: bool = true }`.
  - `md.Options.plain() -> Options`; `md.Options.commonmark() -> Options` (`.CommonMark`, `heading_ids: false`); `md.Options.gfm() -> Options` (`.Gfm`, `heading_ids: false`).
  - `pub enum md.Flavor { Document, CommonMark, Gfm }`.
  - `md.Renderer.html(opts: Options) -> Renderer`; `md.Renderer.feed(mut r: Renderer, chunk: [u8], mut out: md.Out)`; `md.Renderer.finish_into(mut r: Renderer, mut out: md.Out)`; `md.Renderer.reset`; `md.Out.new(cap: u64)`, `md.Out.view_of() -> [u8]`, `md.Out.clear()`, `md.Out.finish() -> str`.
  - `md.HtmlStream.new(opts)`, `HtmlStream.render(src) -> str`, `HtmlStream.finish() -> str`.
  - `md.EventStream.new(flavor)`, `feed(chunk, on_batch: (Batch, mut Inlines) -> ())`, `finish`, `md.parse_events(src, flavor, on_batch)`; `Batch { events: [Block], text: [u8], columns: [TableColumn], sources: [Span] }`; `Block` variants include `Heading { level, text }`, `Para { text, parent }`, `Code { info, text }`, `Raw { text }`, `Table { text, layout }`, `Quote`, `EndQuote`, `Item`, `EndItem`, `EndList`, `Rule`. `Inlines.parse(text, emit: Inline -> ())` / `parse_cell`.
- Feature claims from `README.md`:
  - `Options.plain()` (default): HTML5 fragment with unique heading IDs, compact void tags, tables, tasks, double-tilde strike.
  - `Options.commonmark()`: CommonMark 0.31.2 including reference links, indented code, raw HTML syntax, canonical HTML serialization.
  - `Options.gfm()`: pipe tables with alignment, task lists, one- or two-tilde strike, extended autolinks, tag filtering.
  - All HTML modes escape raw HTML by default; `unsafe_html = true` trusts raw HTML/URL schemes. Default URL policy allows relative, fragment, `http:`, `https:`, `mailto:` only; refused targets fall back to label text.
  - Footnotes are explicitly outside supported GFM extensions. No frontmatter support is mentioned or implemented.
- VERIFIED rendering behavior:
  - `md.to_html("# Hello, World")` → `"<h1 id=\"hello-world\">Hello, World</h1>\n"`.
  - `md.to_html_with(gfm_src, md.Options.gfm())` produced `<table>`, task checkbox `<input type="checkbox"...>`, and `<del>old</del>` for `~~old~~`.
  - `md.to_html("<b>x</b>")` escaped to `<p>&lt;b&gt;x&lt;/b&gt;</p>\n`; with `Options { unsafe_html: true }` passed raw `<b>x</b>`.
  - **Frontmatter leak bug/gap verified:** rendering a document beginning:
    ```markdown
    ---
    title: Hello & World
    date: 2026-01-02
    tags: [blood, ssg]
    draft: false
    ---

    # Hello & World
    ```
    with `md.to_html_with(..., md.Options.gfm())` produced `<hr />` followed by `<h2>title: Hello &amp; World\ndate: ...\ndraft: false</h2>` and then `<h1>Hello &amp; World</h1>`. The closing `---` made the frontmatter block a setext heading. `md` must never see frontmatter; split it first.
- Performance (VERIFIED, `blood bench --samples 5`, `-O3`, Apple Silicon host, single-threaded):
  - `bench_md_body` (small ~170-byte GFM doc, tables/tasks/strike): median **641.5 ns/iter**.
  - `bench_md_large` (12,2xx-byte repeated GFM doc with 120 paragraphs + tables): median **31,740 ns/iter**, **385.8 MB/s**; peak RSS ~2.2 MiB.
  - `md` source uses SIMD byte scanning (`std.simd.u8x32` nibble tables), explicit stack parser, reusable `Out`/`Renderer` scratch; README states no parser depth cutoff for brackets/emphasis/quotes/lists, longest block still needs proportional memory.

#### HTML — `pkg/html` (VERIFIED for `Buffer`, escaping, `Url`; DOCS for strict interpolators/CSS)

Source: `~/.cache/blood/v1/pkgs/e81883eccacc6e33d32738ae484c0ca77c5849687976d7fe8bc678f8ce5fa0f7/README.md`, `buffer.blood`, `escape.blood`, `url.blood`; `caps: []`, pure Blood.

- Escaping: `html.escape_text(s: str) -> str` (escapes `& < > " '` as `&amp; &lt; &gt; &quot; &#39;`), `html.escape_attr(s: str) -> str`, plus `_into(s, mut std.bytes.Bytes)` variants. VERIFIED exact output: `html.escape_text("a < b & \"c\" 'd'") == "a &lt; b &amp; &quot;c&quot; &#39;d&#39;"`; `html.escape_attr("x\"y") == "x&quot;y"`.
- `html.Buffer`: `Buffer.new()`, `Buffer.with_capacity(cap)`, `doctype()`, `open(tag, attrs: [(str,str)])`, `close(tag)`, `void_element(tag, attrs)`, `element(tag, attrs, text)`, `text(s)` (escaped), `raw_trusted(s)` (unescaped markup), `html(Html)`, `render<T: Render>`, `u64/i64/f64`, `finish() -> Html`, `finish_strict() -> Html fails { html.Error }`, `to_str()`, `error() -> Option<Error>`. VERIFIED compiling/rendering a full HTML document with `doctype`, `open/close`, `void_element`, `element`, `raw_trusted`, `finish_strict`.
- Types: `html.Html`/`Css`/`Js`/`Url` sealed with `raw_trusted(move s)`, `as_str()`, `into_str()`, `is_empty()`; `html.Url.parse(s) fails { html.Error }` allows relative + `http/https/mailto/tel`; `parse_local` allows same-origin `/...`; `Url.with_query(base, [(str,str)])`. VERIFIED `html.Url.parse("/posts/hello?q=1").as_str() == "/posts/hello?q=1"`.
- Attribute helpers `html.attr`, `attr_strict`, `Attrs` (`class`, `style`, `url`, `data`, `aria`, `srcset`, `json`), CSS `html.Style`, `html.Css`, `html.Css.Value`. DOCS/SOURCE only.
- README documents `html"..."` and `html.strict"..."` compile-checked interpolators and `Interpolator`; not runtime-tested here.

#### YAML — `pkg/yaml` (VERIFIED parse/get/emit; DOCS for limits/view API)

Source: `~/.cache/blood/v1/pkgs/bf2e365b7014d1bb30ebf3a728afa3737206ed4d2d28fd77a3675099433cc750/README.md`, `doc.blood`, `emit.blood`, `yaml_tests.blood`; `caps: []`, pure Blood, no FFI.

- Parse: `yaml.parse(input: str) -> Doc fails { yaml.Error }`, `parse_bytes(input: [u8])`, `parse_with(input, Options)`, `parse_all(input)` (multi-doc), `parse_bytes_with`, `Doc.parse*`; zero-copy `Doc.parse_view_into(src, mut scratch: ParseScratch, mut doc: Doc)` / `*_with`.
- Types: `yaml.Doc`, `ParseScratch.new()`, `NodeId { idx: u32 }`, `NodeKind { Doc, Map, Seq, Scalar, Alias }`, `ScalarStyle { Plain, Single, Double, Literal, Folded }`, `Error { kind, line, col, offset, msg }`, `ErrorKind` includes `Syntax`, `InvalidIndent`, `DuplicateKey`, `DepthLimit`, `NodeLimit`, `AliasLimit`, `DecodedLimit`, `InputTooLarge`.
- Read API: `Doc.root_id() -> Option<NodeId>`, `Doc.get(doc, id, key: str) -> Option<NodeId>`, `get_with`, `kind`, `child_count`, `pair_count`, `first_child`, `next_sibling`, `next_child`, `at(doc, id, i) -> Option<NodeId>`, `as_str(doc, id) -> Option<str>`, `as_str_with`, `as_bytes`, `as_bool/as_i64/as_u64/as_f64(doc, id) -> Option<T>`, `resolve`, `anchor`, `tag`.
- Emit: `yaml.emit(doc) -> str`, `yaml.emit_with(doc, EmitOptions)`, `yaml.emit_with_src(doc, src, options)`; `EmitOptions { indent: u8 = 2, explicit_start: bool = false, canonical: bool = false }`.
- Default `Options`: `max_depth: 128`, `max_nodes: 1_000_000`, `max_alias_expansions: 10_000`, `max_decoded_bytes: 67_108_864`, `max_input_bytes: 268_435_456`, `allow_duplicate_keys: true`, `validate_aliases: false`, `hash_seed: 0`.
- VERIFIED: parsing `title: Hello & World\ndate: 2026-01-02\ntags: [blood, ssg]\ndraft: false\n` returned `title` as `"Hello & World"`, `draft` as `false`, `tags` as `NodeKind.Seq` with `child_count == 2`, first tag `"blood"`; `yaml.emit(doc)` contained `title: Hello & World`. Bench `bench_yaml` on six-field frontmatter: **211.3 ns/iter**.
- README explicitly says the full official `yaml-test-suite` runner/results are not checked in, so no conformance pass count is claimed; `yaml_tests.blood` covers events and error cases. It targets YAML 1.2.2; `Doc.get` matches raw key text and follows alias keys.

#### TOML — `pkg/toml` (VERIFIED parse/get_str; DOCS for query/edit/format)

Source: `~/.cache/blood/v1/pkgs/8544f6e7adf1b4ea304352f605ac062907ce7dd3cbe77fc09ad2acaf732c179c/README.md`, `value.blood`; `caps: []`, no FFI.

- `toml.parse(text: str) -> Value fails { Error }`, `toml.parse_bytes(bytes)`, `toml.check(text)`; default spec TOML 1.1 (`toml.Spec.V1_1`) with `V1_0` available.
- `Value` variants: `.Str`, `.Int`, `.Float`, `.Bool`, `.DateTime { raw, kind }`, `.Array { items }`, `.Table { entries }`; accessors `Value.get`, `get_str`, `get_int`, `get_bool`, `get_float`, `get_table`, `get_array`, `get_datetime`.
- `Value.query(move v, path)` supports `server.host`, `arr[0].name`, `items[-1]`; `toml.select_bytes(bytes, parts)`; `toml.encode_json(v, tagged)`; `toml.encode_json_into`; `toml.format(text)`; comment-preserving `toml.set_value`, `set_string_with`, `delete_path`, `edit` (re-validates spec).
- VERIFIED: `toml.parse("title = 'build'\n[site]\nlang = \"en\"\n")`, `get_str("title") == "build"`, `get_table("site").get_str("lang") == "en"`.

#### Layered config — `pkg/config` (VERIFIED)

Source: `~/.cache/blood/v1/pkgs/50936116e42d45d5574bcc19bf4ed9d26ec3273ba18f9bfde83d785c9c6770a4/README.md`, `loader.blood`, `snapshot.blood`, `derive_config.blood`; `caps: [.Env, .Fs]`, deps `toml`.

- `config.Loader.new()`, `.with_defaults(move pairs: Vec<(str,str)>)`, `.with_dotenv_str(text, label)`, `.with_dotenv_file(path, optional: bool = false)`, `.with_toml_str(text, source_name)`, `.with_toml_file(path, optional: bool = false)`, `.with_env_keys(keys)`, `.with_env_prefixed(prefix, keys)`, `.with_override_pairs(move pairs)`, `.finish() -> Snapshot fails { config.Error }`, `.decode<C: Config>() -> C fails { config.Error }`.
- `Snapshot.get_str(s, key) -> Option<view str>`, `Snapshot.get<T: Value>(s, key) -> Option<T>`, `Snapshot.require<T>(s, key) -> T`, `Snapshot.decode<C: Config>(s) -> C`.
- `@derive(config.Config)` struct fields support `@config.Config(key: "...", env: "...")`, default field values, and `Option<T>`. Built-in `Value` decoders: `str`, `bool`, `u16`, `u64`, `i64`, `std.Redacted<str>` (and `Option<T>`). No nested struct/array decoder built in.
- TOML tables flatten into dotted keys; arrays replace by indexed keys (`<key>.<index>`).
- VERIFIED: `Loader.new().with_defaults([("site.title","Default"),("site.lang","en")]).with_toml_str("[site]\ntitle = 'From TOML'\n","site.toml").with_override_pairs([("site.lang","fr")]).finish()` produced `site.title == "From TOML"`, `site.lang == "fr"`; `Snapshot.decode<SiteCfg>()` produced the struct; test used `provide { std.sys.Host }` because config file/env loaders need `Fs`/`Env`.

#### Syntax highlighting — `pkg/syntax` (VERIFIED)

Source: `~/.cache/blood/v1/pkgs/b8f85e4544f4b304bc8fab6beccd092848f4e9cd56fe74cb781a3cee96252550/README.md`, `syntax.blood`; `caps: []`, zero C, line-oriented.

- `syntax.start(language: str) -> Lexer`; `syntax.lex_line(mut lexer: Lexer, line: str, mut out: Vec<syntax.Span>)` (clears `out` then emits contiguous spans; zero scanner heap allocations); `syntax.lang_from_name(name: str) -> Lang`; `Lexer.reset(mut)`; `Lexer.state(lexer) -> State`; `syntax.next(mut lexer, line, start_at) -> Run`.
- `Span { start: u64, end: u64, tone: Tone }`; `Tone` = `Plain, Space, Keyword, StringLit, Comment, Number, Type, Function, Property, Parameter, Variable, Constant, Operator, Punctuation, Addition, Deletion, Info`; `Lang` = `Plain, Generic, Blood, Rust, Swift, Kotlin, WebScript, Python, Shell, Json, C, Sql, Config, Diff`.
- Aliases verified: `lang_from_name("ts")` → `.WebScript`; `start("not-a-language")` → state `.Normal` (unknown maps to `.Plain` per README). `start("generic")` is opt-in common keywords/quotes/numbers/`//`+`#` comments.
- No HTML renderer and no language-to-CSS theme; caller maps `Tone` to class names/markup. VERIFIED custom `highlight_line`/`highlight_code` compiled and produced `<span class="t-kw">...`, `<span class="t-num">...`, `<span class="t-com">...`, escaped `&quot;hi&quot;` using `std.bytes.next_line` + `syntax.lex_line` + `html.escape_text`.
- Coverage gap: 13 languages listed above; no Go, Java, C#, Ruby, PHP, Lua, HTML, CSS, Markdown, XML, GraphQL.

#### Directory walking — `pkg/walk` (VERIFIED serial `Walk`; DOCS parallel `par_walk`)

Source: `~/.cache/blood/v1/pkgs/e1e070411ac897501c68b054850c97eda1167027e3fb2fba919b4470a6bc9e82/README.md`, `walk.blood`; `caps: [.Env, .Fs]`, `allow_ffi: true` (one macOS `getattrlistbulk` symbol via `DarwinBulkSys`, pure Blood otherwise).

- `walk.Options.new(roots: Vec<str>) -> Options`; fields: `roots`, `hidden: bool = false`, `no_ignore: bool = false`, `gitignore: GitIgnorePolicy = .RepoOnly`, `max_depth: u64 = 0` (0 = all levels up to `MAX_DEPTH = 4096`), `excludes: Vec<Glob>`, `enter_git: bool = false`, `sorted: bool = true`, `global_ignore: Option<str>`, `ignore: IgnoreOptions`.
- `walk.Walk.new(opts: Options) -> Walk`; `Walk.next(mut w) -> Option<Entry> needs { std.sys.Fs }`; `Walk.all_errors(w) -> [str]`; `Entry { path: str, rel: str, name: str, kind: std.sys.FileKind, depth: u64 }`. `std.sys.FileKind` = `.File`, `.Dir`, `.Symlink`, `.Other`. No mtime/size in `Entry`.
- Supports `.gitignore`, `.ignore`, `.rgignore`, opt-in `.fdignore`, hidden filtering, glob includes/excludes via `walk.Glob.parse`, `Glob.matches(rel, kind)`, and work-stealing `par_walk.blood` (`MAX_WORKERS = 32`, `StealConfig`, etc., driven by `std.tasks.run_workers`; not runtime-tested).
- VERIFIED: with `Options.new([root])`, `opts.hidden = true`, `opts.no_ignore = true`, walking a `TempDir` with `content/posts/a.md`, `b.md`, `note.txt` yielded files sorted `content/posts/a.md`, then `content/posts/b.md`; `std.sys.Fs.list` on the dir returned 3 entries. `std.sys.Fs.list` on `SystemFs` sorts by name and includes `kind` from `d_type`.

#### Time, hashing, compression, JSON, URLs, XML/images (VERIFIED where noted)

- `std.time` (VERIFIED): `parse_rfc3339(s) -> Timestamp fails Malformed`, `format_rfc3339(Timestamp) -> str`, `parse_date(s) -> Date`, `format_date(Date) -> str`, `u64`/`i64`-free civil date APIs `date`, `utc`, `local(Timestamp) needs { std.sys.Clock }`, `format_civil(dt, fmt)`, `add_days`, `add_months`, `weekday`. Round-trip `parse_rfc3339("2026-01-02T03:04:05Z")` → `format_rfc3339` returned the original string.
- `pkg/time` (DOCS/SOURCE): RFC 8536/9636 TZif reader; `TimeZone.utc()`, `TimeZone.fixed(offset_secs, abbrev)`, `TimeZone.parse(bytes) -> TimeZone fails TzError`, `TimeZone.offset_at_timestamp`, `TimeZone.date_time_at`, `TimeZone.resolve_civil`, `load_system(name) -> TimeZone needs { std.sys.Fs }`; `caps: [.Fs]`.
- `std.hash` (VERIFIED BLAKE3; DOCS signatures): `std.hash.blake3(bytes: [u8]) -> [u8; 32]`; streaming `std.hash.Blake3.new()`, `.update(bytes)`, `.finish() -> [u8; 32]`; `blake3_derive_key`, `blake3_keyed`; also `std.hash.xxh64(data, seed) -> u64`, `wyhash`, `fnv1a`, `fnv1a32`, `crc32`, `crc32c`, `Xxh64`, `WyHash`, `Fnv64`; hex via `std.enc.hex_str(bytes) -> str`, `hex_32([u8;32]) -> str`. Bench `bench_blake3` on 64 KiB: median **18,705 ns/iter** (~3.5 GB/s). `blood guide packages` warns BLAKE3 in `std.hash` is crypto marked early pre-alpha/unaudited “don’t use in production”; for non-security cache busting `xxh64`/`wyhash` are alternatives.
- `std.compress` (VERIFIED gzip + zstd round-trip): `std.compress.gzip.compress(b) -> Vec<u8>`, `compress_level(b, level)`, `compress_into`, `decompress(b, max_out) -> Vec<u8> fails { Error }`, `decompress_into`, streaming `Decoder`/`Reader`; `std.compress.zstd.compress(b) -> Vec<u8>`, `decompress(b, max_out) -> Vec<u8> fails Error`, `Encoder`/`Decoder` streaming with `EncodeOptions`/`DecodeOptions`/`Dict`. `std.compress.deflate` also present.
- `pkg/brotli` (DOCS/SOURCE; `caps: []`): decode only — `brotli.decompress(input: [u8], max_out: u64) -> Vec<u8> fails Error`, `decompress_into`; `DEFAULT_MAX_OUT = 67_108_864`. **No Brotli encoder.**
- `std.json` (VERIFIED simple derive): `std.json.encode<T: std.Json>(T) -> str`, `std.json.decode<T: std.Json>(str) -> T fails { std.json.Bad }`; `@derive(std.Json)`; `std.json.format_pretty`, `format_pretty_with`; dynamic DOM `std.json.Value.parse(text) -> Value fails { Bad }`, `Value.get_view`, `Value.at_view`, `Value.as_str`, `Value.encode() -> str`, `Cursor.new([u8])` for streaming reads. VERIFIED `@derive(std.Json)` struct round-trip with escaped quote.
- `std.url` (DOCS/SOURCE): `std.url.parse`, `parse_view`, `resolve`, `encode_component`, `encode_form`, `query_param`, `push_query`, `Url.href`; percent helpers in `std.enc`.
- `std.path` (DOCS/SOURCE): `std.path.join(base, child) -> str`, `parent(p) fails NotFound`, `normalize`, `relative(base, p)`, `extension(p) fails NotFound`, `with_extension`, `is_abs`, `split_paths`; `OsPath` for lossless paths. `std.path.join`/`relative` used/compiled in scratch.
- `pkg/xml` (`caps: []`, DOCS/SOURCE): XML 1.0 chunk scanner (`Scanner.new/push/next`), `Token`, attributes; `xml.entities.escape_text`/`escape_attr` — **no XML DOM or writer**.
- Optional adjacent packages from `blood guide packages`: `pkg/image` (pure Blood decode/resize/encode PNG/JPEG/WebP/GIF/BMP/QOI, `caps: []`, has `decode`, `decode_jpeg`, `png_encode`, `jpeg_encode`, `GifReader`, resize/normalize; not compiled here), `pkg/mermaid` (diagram to SVG), `pkg/math.tex`, `pkg/svg`, `pkg/regex` (`caps: []`, added/compiled?), `pkg/log` (sinks; caps `[.Clock,.Env,.Fs,.Stdio]`), `pkg/ansi` (`caps: []`), `pkg/semver`, `pkg/cache`, `pkg/git` (early), `pkg/watch` (see below).
- Preview/dev-server packages (DOCS only; not compiled in scratch): `pkg/http` provides HTTP/1.1+HTTP/2 client/server, routing, forms, cookies, SSE, WebSockets; `http.serve(port)` listens on `127.0.0.1`, `http.serve_with(port, ServeOptions{addr: ANY_ADDR}, callback)`, `http.listen_on`, `http.serve_on_signals`; `@derive(http.Api)` services; `http.Client` with `execute`, `execute_all`, redirects/retries, `http.HttpStream`. Package `caps: [.Clock, .Fs, .Net, .Process, .Random, .Scheduler]`, deps `html`, `schedule` (caps Clock), `tls` (caps Fs), `tls.io` (caps Fs, Net); README warns TLS/crypto are **early pre-alpha and unaudited, don’t use in production**; WebSocket handshake uses `std.crypto` even without TLS. `pkg/watch` (`caps: [.Clock,.Env,.Fs]`, FFI symbols, deps `walk` with caps/allow_ffi) provides pure-Blood inotify/FSEvents/ReadDirectoryChanges watcher: `watch.Config.opencode()`, `watch.Watch.open(cfg)` linear, `w.attach(root) -> Option<u32>`, `w.next_batch(mut batch, wait_ms)`, `w.take_overflow`, `watch.Watch.close(move w)`.

### Inferences
- `pkg/md` is production-grade enough for the Markdown core, and `pkg/html` + `pkg/yaml` + `pkg/syntax` + `pkg/walk` cover the rest of a classic file-based SSG with a small amount of glue code. The absence of frontmatter and template engines is normal SSG glue, not a blocker.
- Use `md` with a frontmatter splitter before rendering; never hand raw frontmatter to `md`. For GFM sites, either set `Options { flavor: .Gfm, heading_ids: true }` (field exists; not runtime-tested with Gfm) or generate your own slugs/TOC.
- For syntax highlighting, the cleanest integration is a custom renderer over `md.EventStream` handling `Block.Code { info, text }` and reusing `syntax.start`/`syntax.lex_line`; a quick alternative is post-processing `md.to_html_with` output for `<pre><code class="language-X">`, but that requires unescaping/re-escaping code content and is easier to get wrong.
- Treat `pkg/yaml` as the frontmatter parser for YAML-fronted blogs; use `pkg/toml` directly for rich nested site data and `pkg/config` only for flat scalar settings/env overrides.

### Gaps
- No frontmatter parsing/splitting anywhere; verified md renders it wrongly (as `<hr>` + setext `<h2>`).
- No public slug/TOC helper; `md`'s `slug` is private and heading IDs are unique only in Document mode (heading_ids defaults false for CommonMark/GFM).
- No Markdown syntax-highlight integration or CSS theme; caller writes `Tone -> class` mapping and HTML spans.
- `pkg/yaml` has no struct/schema derive and no checked-in official YAML test-suite pass count; `pkg/toml`/`pkg/config` have no nested struct/array config decoder.
- No XML writer/DOM, RSS/Atom/sitemap generators, HTML/CSS/JS minifier, or asset pipeline/bundler.
- No Brotli encoder (decoder only); no Brotli `.br` asset generation without FFI/external tooling.
- `pkg/http`/`pkg/watch` are usable for a dev server/live reload but add heavy deps, caps/grants, FFI symbols, and an explicit early pre-alpha TLS/crypto warning.
- `walk.Entry` has no size/mtime; incremental builds need `Fs.stat` per file or `RawWalk` metadata (`DarwinBulkArr` on macOS) — not benchmarked.

## How are dependencies added, locked, and built with Nix (offline/network constraints)?

### Takeaway
`blood pkg add <name>` edits `package.blood`, resolves the package at the compiler’s `v0.0.25` tag from `https://github.com/anomalyco/blood.git` (commit `427981f4d5a53da52eaa1f70b75170bd23c2de46`), writes `package.lock`, and populates `~/.cache/blood/v1/pkgs/<blake3>`. Packages with declared capabilities require matching `--caps` (and `allow_ffi` where needed); transitive capability/FFI needs require `Grant` entries in `package.blood`. For Nix builds with deps, `flake.nix` must set `pkgCacheHash`; without it, offline `blood check` cannot find packages. Builds are hermetic (`BLOOD_OFFLINE=1`, package cache copied from a fixed-output derivation).

### Cited Findings

- `package.blood` format (from `blood guide packages` and verified in scratch): top-level `Package { name, version, entry, deps, test_deps, grants, caps, ... }`.
  - Example after adding SSG deps in scratch:
    ```blood
    Package {
        name: "scratch"
        version: "0.1.0"
        entry: "scratch.main"
        deps: [
            Dep { name: "syntax", source: .Blood }
            Dep { name: "brotli", source: .Blood }
            Dep { name: "md", source: .Blood }
            Dep { name: "yaml", source: .Blood }
            Dep { name: "config", source: .Blood, caps: [.Env, .Fs] }
            Dep { name: "walk", source: .Blood, caps: [.Env, .Fs], allow_ffi: true }
            Dep { name: "time", source: .Blood, caps: [.Fs] }
            Dep { name: "toml", source: .Blood }
            ...
        ]
        test_deps: [Dep { name: "verify", source: .Blood }]
    }
    ```
  - Source forms: `.Blood` (compiler release tag), `.Git { url, tag|branch|rev, path? }`, `.Path { path }`; `package.lock` pins commit/path/hash/deps/caps. Example lock entry: `LockedDep { name: "md", url: "https://github.com/anomalyco/blood.git", version: "0.1.0", ref: "refs/tags/v0.0.25", commit: "427981f4d5a53da52eaa1f70b75170bd23c2de46", hash: "blake3:658604ab074e8631cd06d278c3351673c0e7c4b86c58a11131d5d508eff5985a", path: "pkg/md", deps: ["ansi","html"] }`.
  - `caps` values: `.Fs .Net .Process .Env .Stdio .Tty .Clock .Random .Db .Scheduler`. `caps: []` = none; omitted = all. Tests use `test_caps`; grants live in `package.blood`/`workspace.blood`.
- Exact `blood pkg` commands (`blood pkg --help`, `blood guide packages`):
  - `blood pkg add NAME [--name --test --path --tag --branch --rev --hash --caps --allow-ffi --allow-callback --dry-run --offline]`
  - `blood pkg remove NAME [--test] [--dry-run]`
  - `blood pkg update [NAME] [--dry-run] [--offline]`; `blood pkg lock [--offline]`; `blood pkg fetch [--offline]`; `blood pkg why NAME`; `blood pkg info NAME`.
- VERIFIED package behavior:
  - On a fresh `blood new` project (`fresh1`, no deps), `blood pkg add md` printed `pkg: added md`, wrote `deps: [Dep { name: "md", source: .Blood }]`, and created `package.lock` containing `ansi`, `html`, `md` (transitive resolved automatically). Adding `md` did **not** list `ansi`/`html` in `package.blood`.
  - In scratch, code called `html.Buffer`, `html.escape_text`, `html.Url` while `package.blood` listed only `md` (not `html`); `blood check`/`blood test` accepted it. `html`/`ansi` are accessible transitively, though adding `html` as a direct dep is clearer (current ssg does).
  - Capability refusal (exact output): `blood pkg add config` refused with `pkg: authority approval required (no files modified)` and printed:
    ```
    direct dependency 'config' requires caps: [.Env, .Fs]
      manifest: Dep { name: "config", source: .Blood, caps: [.Env, .Fs] }
      flags:    --caps Env,Fs
    ```
    Re-running `blood pkg add config --caps Env,Fs` succeeded and added `config` + transitive `toml`.
  - `blood pkg add walk` refused with `caps: [.Env, .Fs], allow_ffi: true (ffi (0 c_sources, 0 libs))`; `blood pkg add walk --caps Env,Fs --allow-ffi` succeeded.
  - `blood pkg add time` requires `--caps Fs`; `blood pkg add log` requires `--caps Clock,Env,Fs,Stdio`.
  - `blood pkg add http --caps Clock,Fs,Net,Process,Random,Scheduler --dry-run` still refused pending grants; exact grants printed:
    ```blood
    grants: [
        Grant { via: ["http", "schedule"], caps: [.Clock] }
        Grant { via: ["http", "tls"], caps: [.Fs] }
        Grant { via: ["http", "tls.io"], caps: [.Fs, .Net] }
    ]
    ```
    Similarly `watch --caps Clock,Env,Fs --allow-ffi` needs `Grant { via: ["watch", "walk"], caps: [.Env, .Fs], allow_ffi: true }`. These lines go in `package.blood` (standalone) or `workspace.blood`.
  - Offline lock verification: after `rm package.lock`, `blood pkg lock --offline` in scratch printed `pkg: 14 verified dependencies` / `walk: ffi (0 c_sources, 0 libs)` and recreated `package.lock`, using cache only.
  - `blood pkg info md` in ssg showed cached path `~/.cache/blood/v1/pkgs/658604...`; env vars: `BLOOD_PKG_CACHE` default `~/.cache/blood/v1/pkgs`; `BLOOD_OFFLINE=1`; `BLOOD_PKG_ALLOW_LOCAL=1`; `BLOOD_TOOLCHAIN=local` is set by `nix develop` in this repo.
- Nix integration (source `/Users/steveyackey/code/blood-nix/nix/lib.nix`, verified by temp build):
  - `mkBloodPackage` builds `pkgCache` via `mkPkgCache` when `pkgCacheHash` is non-null: fixed-output derivation over only `package.blood` + `package.lock`, running `blood pkg fetch` with `BLOOD_PKG_CACHE=$out/cache`, then deleting `$out/cache/git` and `$out/cache/ffi-symbols`; `outputHashMode = "recursive"`.
  - Build/check phases set `HOME=$TMPDIR`, `BLOOD_CACHE_DIR=$TMPDIR/blood-cache`, copy `pkgCache` to `$TMPDIR/blood-pkgs`, set `BLOOD_OFFLINE=1`; `buildPhase` runs `blood check`, `blood lint`, `blood build <entry> --release -o <name>`; `checkPhase` runs `blood test`; `mkBloodTest` runs `blood test` only.
  - Temp project `nixproj` with `package.blood` deps `md` (lock: ansi/html/md) and `pkgCacheHash = pkgs.lib.fakeHash;`: `nix build .#default --no-link` failed with exact hash:
    ```
    specified: sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=
    got:       sha256-UISdoaBpSd+LXyYD5uJYC7slTH/eFeWFXMwRSyofLRY=
    ```
    Replacing with that hash let the build phase succeed (`built ssg 115.9 KiB aarch64-apple-darwin release`), but `checkPhase` failed because `nixproj` had no tests: `0 passed 1 refused: no matching tests` (`blood test` exits 2 when no tests match). Adding one `test "ok"` made `nix build` succeed. **So any Blood project with `mkBloodPackage` must contain at least one matching test or Nix build fails.**
  - Current `/Users/steveyackey/code/ssg/flake.nix` at research time still has `# pkgCacheHash = "sha256-…";` commented out; if `package.blood` has deps (it was concurrently changed to md/html/yaml; see caveat below), `nix build` needs a real `pkgCacheHash` computed via fakeHash (hash depends on the exact package set/lock; regenerate for ssg).
  - Network: `blood pkg add`/first `pkg fetch` fetches GitHub (git URL) and compiler release tags; after cache is warm, `--offline` works. Nix fixed-output fetch needs network once to populate the cache derivation; subsequent builds are offline from the Nix store.

### Inferences
- Recommended dependency commands for the SSG (run inside `nix develop` from project root; one package per invocation as tested):
  ```sh
  blood pkg add md
  blood pkg add html       # direct if using html.Buffer/escape/Url (transitive works but explicit is clear)
  blood pkg add yaml       # YAML frontmatter/site data
  blood pkg add syntax     # code highlighting spans
  blood pkg add walk --caps Env,Fs --allow-ffi
  blood pkg add config --caps Env,Fs   # brings toml; or `blood pkg add toml` for direct dynamic TOML
  blood pkg add time --caps Fs         # only if zoneinfo/local timezone support needed
  blood pkg add --test verify          # property/model tests
  # optional:
  blood pkg add brotli                 # decode only
  blood pkg add image                  # responsive image resizing/encoding
  blood pkg add regex                  # if URL/pattern matching needed
  blood pkg lock
  ```
  Avoid `http`/`watch` unless a preview server/live reload is required; if added, manually insert the three `http` grants (or the `watch -> walk` grant) into `package.blood` and re-run `blood pkg lock`.
- Nix workflow after dependency changes: commit `package.blood`/`package.lock`; set `pkgCacheHash = pkgs.lib.fakeHash;` in flake.nix; run `nix build .#default` once to read `got: sha256-…`; paste it into flake.nix; rebuild. `nix flake check`/`checks.default` needs tests because `blood test` exits 2 with none.

### Gaps
- Package cache hash is global to `package.blood`+`package.lock`, not per-package; any lock change requires recomputing it.
- `blood pkg add` refuses transitive caps unless `Grant` lines are pre-added by hand; no single command writes both manifest and grants for `http`.
- `blood pkg` has no central registry; package discovery is via the Blood repo’s `pkg/` tree and Git tags; local packages need `.Path`/workspace or git URLs.
- **Concurrent-work caveat:** during this research another process modified `/Users/steveyackey/code/ssg` (package.blood gained md/html/yaml deps + package.lock at 12:10–12:13, `flake.nix` pname changed to ssg, `src/` created). I did not edit any ssg manifest/source/config files (only wrote this research note); all experiments were in the scratch/temp directories above. Re-read ssg before applying commands/hashes.

## What language/std constraints and performance features matter for a fast static blog generator?

### Takeaway
Blood compiles native release binaries, has a real work-stealing `PoolTasks` with `std.tasks.par_map`/`par_map_dynamic`, reusable `Bytes`/`md.Out`/`html.Buffer` scratch buffers, `std.sys.Fs.write_atomic`, JSON derive, and strong test/bench/fuzz tooling (`blood test --release`, seeded/tape `--fuzz`, `blood bench`). Constraints are mostly ergonomic/explicit: no imports (full paths), explicit `needs`/`fails`, ownership/clone-aware APIs, closures cannot capture stored state, and several std APIs clone by default (`Vec.get`, `Map.get`). There is no built-in template engine, build cache, or HTML minifier.

### Cited Findings

- Filesystem API (`blood guide std`, `blood show --docs std.sys.Fs`, verified):
  - `std.sys.Fs` is a `shareable service` (`default std.sys.SystemFs`); in `main`/tests provide `{ std.sys.Host }` or `{ std.sys.Fs }`; functions declare `needs { std.sys.Fs }` and fail `{ std.sys.IoError }` (unless noted).
  - `read_text(path: str) -> str fails { IoError, Malformed }`; `read(path) -> Vec<u8>`; `read_into(path, mut Bytes)`; `read_regular_bounded(path, max_bytes) -> Bytes`; `write(path, Vec<u8>)` (atomic via sibling temp + rename + fsync; **mode 0600 masked by umask for new files**, preserves existing `0777` bits); `write_atomic(path, [u8])` (atomic temp+rename, **no fsync**, mode 0644, faster for generated output); `write_text(path: str, text: str)` (free function `std.sys.write_text(path, str)`, convenience); `write_all(fd, bytes)`; `make_dir_all(path)`, `create_dir(path)`, `create_dir_mode(path, mode)`, `remove_tree(path)`, `list(path) -> Vec<std.sys.DirEntry>` (`DirEntry { name, kind: FileKind, hidden: bool }`; SystemFs sorted by name), `exists(path) -> bool`, `stat(path)/lstat(path) -> Stat`, `size(fd)`, `copy_file(from, to) -> u64`, `open(path, OpenHow)`, `close(fd)`, `mmap_ro_os`/`mmap_ro_fd`, `set_times*`, `resolve(path)`; `close_quiet(fd)`.
  - VERIFIED in test with `provide { std.sys.Host }`: `TempDir.with_prefix("ssg-walk")?`, `Fs.make_dir_all`, `std.sys.write_text`, `Fs.write_atomic`, `Fs.read`, `Fs.write`, `Fs.read_text`, `Fs.exists`, `Fs.list`, `TempDir.close_quiet(move td)`; all compiled and passed. (`TempDir` handle is linear; register `defer` or call `close_quiet`.)
  - For tests, `std.r#test.TempDir` (linear; `with_prefix`, `new_in`, `path()`, `join(rel) -> str fails IoError`, `close`, `close_quiet`, `keep`); `provide { std.sys.MemFs }` gives in-memory Fs for pure tests.
  - Paths: `std.path.join`, `normalize`, `relative`, `parent` (`fails NotFound`), `extension`, `with_extension`, `is_abs`; `OsPath.from_str` for non-UTF8/lossless paths. Verified join/relative patterns in walk/config tests.
- Strings/bytes/collections (exact signatures from `blood guide std`/`blood map --sig`):
  - `str` is UTF-8; `s.len()->u64`, `s.byte(i)->u8`, `.starts_with`, `.ends_with`, `.contains`, `.find(str)->u64 fails NotFound`, `.find_from`, `.split(str)->Vec<str>`, `.lines()->Vec<str>`, `.replace(str,str)->str`, `.trim()`, `.chars()`, `s[a..b]->view str` traps `utf8_boundary`; `std.text.join(Vec<str>, sep)->str`, `std.text.push_u64/i64`.
  - `std.bytes.Bytes`: `new/with_capacity/len/is_empty/view_of`, `push_byte/push_str/push_bytes/push_u64`, `push_u16/32/64_le/be`, `clear`, `slice_mut`, `to_str() fails Malformed`, `into_vec()`, `into_str_lossy`; `std.bytes.next_line(src: [u8], mut at: u64) -> u64 requires at < src.len`; `find_byte`, `find`, `cmp`, `common_prefix_len`. Prefer `Bytes.with_capacity`/`push_str`/`push_bytes` over string concatenation.
  - `Vec<T>`: `Vec.new`, `Vec.with_capacity`, `Vec.filled`, `len`, `push`, `pop`, `clear`, `sort<T: Ord>`, `sort_by`, `sort_by_key`, `sort_unstable`, `get(i)->T fails NotFound` (clones!), `get_view(i)->Option<view T>`, `get_cloned`, `slice`, `view_of`, `items.slice_mut`; `v[i]` traps on OOB but borrows; `for x in vec` borrows, `for x in move vec` consumes.
  - `Map<K,V>` / `Set<T>` (prelude; K/Eq+Hash): `Map.new`, `insert`, `remove`, `shift_remove` (preserves insertion order; plain `remove` may reorder), `get` (clones), `lookup`, `get_view`, `keys_view`, `for_each`, `entries` (clones), `into_entries`, `update_or_insert`, `with_capacity`; `std.OrderedMap` keeps order on `remove`; `Map` has no `.iter()`, use `for_each`/views; hostile keys use `std.SecureMap`.
  - `str` interpolation `"$x"`/`"${expr}"` requires `Show`; `std.text.Builder` (`new`, `push_str`, `push_u64`, `push_hex`, `push_show`, `finish`) and `std.bytes.Bytes` are the builder options; `str` has `push` (mut), `std.text.reserve`.
- JSON (`blood show`/`map` + verified): `std.json.encode<T: std.Json>(x) -> str`, `std.json.decode<T: std.Json>(text) -> T fails { std.json.Bad }`, `decode_bytes`; `@derive(std.Json)` with field attribute `@std.Json(omit_empty)`; `std.json.format_pretty(str)`, `format_pretty_with(str, PrettyOptions{indent=2,max_output=0})`; `std.json.Value.parse/parse_bytes`, `Value.get_view/at_view/encode`, `Cursor` streaming (`field`, `as_u64`, `opt_str`, `next_field`, `next_elem`). Verified `@derive(std.Json)` encode/decode round-trip.
- Concurrency (`blood guide concurrency` + verified):
  - `std.tasks.par_map<T: ?Discard, U>(items: [T], f: |T| -> U from {}) -> Vec<U>` preserves order; `par_map_dynamic<T: Shareable, U: Portable>(items: [T], chunk_len: u64, f: |T| -> U) -> Vec<U>` work-steals; `par_for`, `par_for_chunks_mut<T: Portable>(mut items: [T], chunk_len, f: |u64, mut [T]|)`, `for_n_bounded`, `run_workers`; `scope { fork ... }`, `all`, `race`, `with_timeout`; `Task` linear `join/join_ok/cancel`; `std.sync.Atomic/Mutex/Shared/Channel`, `CachePadded`.
  - Provide `std.tasks.PoolTasks` in `main` or test: `provide { std.tasks.PoolTasks } { ... }`; functions that call task primitives declare `needs { std.tasks.Tasks }` (`main` omits `Tasks` from its own `needs` when it provides it). `Tasks.width()` returns runnable parallelism; `BLOOD_THREADS=1..=4096` overrides; default CPU count; `PoolTasks` is gated by `.Scheduler` on external deps/explicit caps; work-stealing pool with up to ~4096 slots, blocked ops lend tokens. Workers reach only `shareable` services/state; `std.sys.Fs` is `shareable`; channels/Mutex/Atomics are shareable; most `std.os`/C calls keep a worker slot.
  - VERIFIED: test `provide { std.tasks.PoolTasks } { assert std.tasks.Tasks.width() >= 1; let out = std.tasks.par_map(docs.view_of(), { s => md.to_html(s) }); ... }` passed (4 docs, order preserved); `main` with `provide { std.tasks.PoolTasks } { render_all(...) }` compiled and ran.
- Language constraints relevant to SSG code (`blood guide language`, `traps`):
  - No imports/use: write `md.to_html`, `html.Buffer`, `std.sys.Fs`; only `@prelude` items bare (`Vec`, `Option`, `Result`, `Map`, `Set`, `Eq`, `Hash`). No `dyn`, associated types, generic trait methods; use enums/`<T: Trait>`/services. No `as`; use `.to_u64()`, `.to_u8()`; no arithmetic operator overloads; no guaranteed tail calls (`loop` + `continue`). Closures passed inline can capture; stored closures (`fn(T)->R`) cannot capture; second-class closures cannot name failures. `let` bindings are mutable; params borrow unless `mut`/`move`; struct fields can default, `Row { n: 6, ..old }`.
  - `main` signature may return `()` or `u8`, declare `needs`/`fails`; examples: `pub fn main() -> u8`, `pub fn main() needs { std.sys.Stdio } fails { std.sys.IoError }`.
  - CLI args: `std.os.args() -> Vec<str> needs { std.sys.Env }` or `std.os.args_bytes() -> Vec<std.bytes.Bytes>`; `std.sys.Stdio.write_out([u8])`, `eprintln(str)`; env `std.sys.Env.var(str) -> Option<str>`; process `std.sys.Process.run(command(str)) -> Output`.
  - Traps vs errors: arithmetic overflow/bounds/UTF-8 boundary trap (`integer_overflow`, `bounds_check`, `utf8_boundary`); use `v.get(i)?`, `Option`, `Result`, `fails` for recoverable data errors. `@overflow(wrap)` for wrapped arithmetic; `@budget(max_steps/max_heap_allocs/max_buffer_copies)` for hot-path regression tests.
- Testing/bench/fuzz (VERIFIED commands and flags):
  - `test "name" { ... }`; inline tests in sources or `*_tests.blood`; `assert`, `dbg`, `test "name" (seed: u64)` runs seeds `0..7` by default (`--seeds START:COUNT` verified `--seeds 0:4` → `pass cases=4`; `--seed S`); `test "name" (seed: u64, mut t: std.Tape)` draws from tape (`t.pick(100)`, `t.draw<u64>()`, `t.bytes(max)`, `t.vec`) and runs in VM with shrinking/replay tokens. Verified `blood test -k "tape draw" --fuzz 50` → `pass cases=50 corpus=1 edges=2`; without `--fuzz`, seeded/tape test ran `pass cases=8`.
  - `pkg/verify` (`test_deps`): `verify.property(seed:, trials:) { mut t => ... }`, `verify.check`, `verify.compare` shrinking/differential, `verify.Model`/`spec`/linearizability; normal `blood test` ran `verify.property` (fixed seed/trials) as a regular test; `--fuzz` skipped it because it is “not a seeded test” — fuzz applies to tests with `(seed)`/tape parameters. Attribute flags: `@tag`, `@skip`, `@timeout(ms)`, `@target(os)`. `blood test --release`, `--guard`, `--asan/--tsan/--ubsan`, `--engine vm|native`, `--show-output`, `--slowest N`, `--replay TOKEN`. **No matching tests exits 2** (verified via nix checkPhase failure).
  - `blood bench --samples N` discovers public `bench_*` functions with signature `pub fn bench_x(mut b: std.perf.Bencher) -> u64` (no `needs`/`fails`/type params) and calls `while b.step() { ... }`; `b.set_bytes_per_iter(n)` adds MB/s; output `median ns/iter`, `p95 ns/iter`, MB/s, peak RSS; `blood bench --save TAG` / `--compare TAG` regression gate; `blood profile ENTRY --lines/--callers/--alloc/--heap-live/--static`, `--against CMD`. Bench results cited above: md body 641.5 ns, md 12KB 31.7 µs / 385.8 MB/s, yaml 211.3 ns, blake3 64KB 18.7 µs.
  - `blood check`, `blood test`, `blood build`, `blood run`, `blood lint`, `blood map --sig`, `blood show --docs` all worked; `nix develop -c blood ...` is required in this repo.

### Inferences
- A fast SSG architecture in Blood should separate phases:
  1. **Discover/read** sequentially (or use `walk`/`std.sys.Fs.list`) into owned `Vec<SourceDoc>`; read bytes once with `Fs.read_text` (or bounded `read_regular_bounded`); skip drafts early.
  2. **Pure parse/render in parallel** with `provide { std.tasks.PoolTasks }` + `std.tasks.par_map_dynamic`/`par_map` over documents using `md`, `yaml`, `syntax`, `html` (all `caps: []`, pure, no services → safe inside worker closures). Each worker owns its scratch buffers; optionally partition into chunks and reuse `md.Renderer.reset()`/`md.Out` per worker to cut allocations.
  3. **Write** outputs with `Fs.write_atomic` (no fsync) after rendering; parallel file writes are possible because `std.sys.Fs` is shareable, but main-thread writes simplify error handling; use `make_dir_all` once per output dir and `write_atomic` per file. `Fs.write` is durable/fsync and creates new files mode 0600, so prefer `write_atomic` for generated HTML/assets unless durability is required.
  4. Use `Bytes.with_capacity`/`html.Buffer.with_capacity` sized from content length, `str` interpolation, `Vec.sort_by_key`/`sort_by`, `Map<str, Vec<idx>>` for tag indexes, `std.json.Value`/portfolio config, `std.hash.blake3`/`xxh64` + `std.enc.hex_str` for cache-busted asset names, `gzip`/`zstd` encoders for `.gz`/`.zst`.
- Run everything in release: `blood test --release` and `blood bench --samples 5`; default `blood test` is `-O0` (`--dev`) while bench uses `-O3`.
- Incremental rebuilds are not provided: implement an output manifest keyed by source path + mtime/size or BLAKE3 hash (JSON via `std.json`), skip unchanged posts, and watch files with `pkg/watch` only for `serve`.

### Gaps
- No parallel source read/walk helper in std (walk is serial; `par_walk` exists in pkg/walk but not tested); no direct content-hash/mtime fields in `walk.Entry` (need `Fs.stat` per file or `RawWalk`).
- No incremental build/cache framework, no asset content-hashing/templating helpers, no HTML/CSS minifier.
- `validate`/`edit`/`format` support exists in TOML only; YAML emitter does not promise comment/style preservation (not tested).
- `std.sys.Fs.write_atomic` opens temp files mode 0644 (umask applies) and skips fsync; if deploying straight from output dir, check umask/permissions.
- `std.hash.blake3` is under the early/pre-alpha crypto warning; prefer `xxh64`/`wyhash` for non-security asset hashes if policy treats the warning as blocking.
- No `Map`/`Set` iteration trait; use `for_each` or `keys_view`/`values_view`/`into_entries`, and remember `.get`/`.get_str` clone while `get_view`/`lookup` borrow.
- `Tape`/fuzz runs only for `(seed)`/tape tests; `verify.property` fixed trials run in normal tests; no arbitrary property fuzzing via `--fuzz` flag unless wrapped in a seeded/tape test.

## What gaps require in-house work, and what architecture/package choices are recommended?

### Takeaway
Blood has enough first-party code to build a fast SSG without any C/FFI except `pkg/walk`’s single macOS `getattrlistbulk` symbol. We would implement a thin pipeline ourselves: frontmatter split/parse, content model + collections/taxonomies/pagination, slug/TOC, layout/template functions over `html.Buffer`/`str`, Markdown code-block highlighting glue, RSS/Atom/sitemap, asset hashing/compression/copying, and optional preview server/watch. Avoid `http`/`watch` as core deps; avoid Brotli compression assets (decoder only); treat YAML/TOML parsers’ unsupported schema derives accordingly.

### Cited Findings

- Missing pieces confirmed by source/README search (`blood guide packages`, package READMEs, scratch tests):
  - **Frontmatter**: not in `pkg/md`; confirmed raw frontmatter renders as `<hr>` + setext `<h2>`. Need own splitter (BOM, LF/CRLF, opening `---`, closing `---` or `...`, preserve body offsets for line numbers/links, reject missing close, handle `---` inside code fences only after split).
  - **Templates/layouts/partials**: no package; only `pkg/html` `Buffer`/`Interpolator`/`html.strict"..."` and Blood string interpolation/functions. Build a `layout(title, content, site, page) -> str` using `html.Buffer` and `html.escape_text`.
  - **Taxonomies/feeds/sitemap**: no RSS/Atom/sitemap/robots package; `pkg/xml` is scanner-only (has `escape_text`/`escape_attr`, no writer); generate XML via `std.bytes.Bytes` + `html.escape_text`/`xml.escape_text` + `std.time.format_rfc3339`.
  - **Highlighting**: `md` only emits `<pre><code class="language-X">`; `syntax` only emits `Span`/`Tone`; glue required. Use `md.EventStream` + custom block renderer for best correctness, or post-process `md.to_html_with` output.
  - **Slugs/TOC**: `md`’s `slug`/`write_slug_attr` are private; default HTML mode adds unique heading IDs, CommonMark/GFM options default `heading_ids: false`; no TOC event/helper. Implement slugify (current ssg has `src/slug.blood`) or parse headings via `md.EventStream`.
  - **Markdown extensions**: footnotes explicitly unsupported; no math/Mermaid in md (separate `pkg/math.tex`, `pkg/mermaid` exist); no HTML sanitization beyond built-in escaping/URL allowlist; no Markdown AST-to-data API (only event stream).
  - **Config**: `pkg/config` typed decoder is scalar-only (`str`, `bool`, `u16`, `u64`, `i64`, `Redacted<str>`, `Option<T>`) and `.env`/TOML; nested nav/menus/authors/collections need `yaml.Doc` traversal or `toml.Value` + own conversion to `Value` (current ssg `src/value.blood` already models a dynamic `Value` over YAML).
  - **Compression/assets**: gzip and zstd have encoders + decoders; Brotli decoder only; no image optimizer CLI (library `pkg/image` does decode/resize/encode); no CSS/JS minifier or bundler.
  - **Dev server/watch**: `pkg/http` exists but brings `html`/`schedule`/`tls`/`tls.io`, requires caps + 3 grants, warns TLS/crypto early pre-alpha; `pkg/watch` brings FFI symbols + walk grant; no built-in static file server/live-reload in SSG. For minimal preview, implement small plaintext HTTP server with `std.sys.Net`/`std.os` or use `pkg/http` only in a dev-only path/workspace member, and poll mtimes or use `pkg/watch`.
  - **Persistence/cache**: no incremental build cache; use `std.json` manifest + `std.hash` + `Fs.stat` to skip unchanged posts; content-hash assets for immutable caching.
  - **YAML conformance**: official test-suite runner not checked in (no pass count claim); `pkg/toml` TOML 1.1 default; `pkg/config` error redaction/no raw echo.
- Recommended primary deps: `md`, `html`, `yaml`, `syntax`, `walk` (caps Env,Fs allow_ffi), `toml` or `config` (caps Env,Fs), optional `time` (caps Fs); `verify` as `test_deps`; optional `image`, `brotli` (decode only), `regex`, `log`.
- Recommended architecture (inferred):
  - CLI: `std.os.args()` → subcommands `build`, `serve`, `clean`, `new`; `--release` native binary; `main` uses `provide { std.sys.Host, std.tasks.PoolTasks }` (PoolTasks only when rendering).
  - Data model: `struct Page/Source { path, rel, slug, title, date: std.time.Timestamp or Date, tags: Vec<str>, draft: bool, body: str, html: str, excerpt, ... }`; `enum Value` for frontmatter/config dynamic data; `Vec<Page>` sorted by date/slug; `Map<str, Vec<u64>>` indexes for tags/taxonomies; `Vec<PageMeta>` for pagination.
  - Pipeline: walk `content/` (ignore drafts/underscore dirs via options/excludes) → read → split frontmatter + `yaml.parse` → collect metadata/sort → parallel render body (`md.to_html_with(body, md.Options { flavor: .Gfm, heading_ids: true })` or `.gfm()` + own slug) and page HTML (template functions) using `par_map_dynamic` pure closures → write via `make_dir_all` + `write_atomic`; copy static assets, hash with `std.hash.blake3`/`xxh64` + `std.enc.hex_str`, optionally gzip/zstd encode with `compress_level` and write `.gz`/`.zst`.
  - Highlight: either custom `md.EventStream` renderer with `syntax.start(lang)` per code block, or post-process code blocks; map `Tone` → CSS classes (17 tones) and ship CSS; cache/reuse `syntax.Lexer` per language/block.
  - Testing: golden Markdown/HTML tests in `*_tests.blood`; YAML/TOML/config tests with `std.r#test.TempDir`; property tests with `verify.property` for slug/URL/escaping invariants; seeded tape tests with `--fuzz`; benchmarks `pub fn bench_*` for md, YAML, full page render, asset hashing; `blood test --release`, `blood bench --compare`.
  - Incremental cache (optional): JSON manifest `{version, inputs: [{path, mtime_ns, size, hash}], outputs: [path]}` via `std.json`; on rebuild skip if mtime/size/hash unchanged; clean orphan outputs; don't rely on FS mtime semantics across machines.
  - Nix: add deps, run `blood pkg lock`, set `pkgCacheHash` via fakeHash (see section 2), keep a test so `mkBloodPackage` checkPhase passes; optionally split dev server into a separate workspace member so core lib has fewer caps/deps.

### Inferences
- The highest-leverage custom code is frontmatter + rendering glue + templating; estimate modest (a few Blood files, hundreds of lines each) because Markdown, YAML, TOML, syntax lexing, walk, hashing, compression, JSON, and concurrency are already provided.
- Performance target: md ~386 MB/s single-threaded (12KB pages) plus parallel `par_map_dynamic` across CPUs (width = CPU count, `BLOOD_THREADS` tunable); file I/O and template string building may dominate smaller sites; reuse buffers and avoid clone-heavy `.get`/`.get_str`/`.clone()` in hot paths; use `blood profile --alloc`/`--lines` and `blood bench --compare` to validate.
- Safer to treat `pkg/http` preview server as optional dev tooling because of its early TLS/crypto warning and caps/grants overhead; for production static hosting no server code is needed at all.

### Gaps
- No turnkey SSG package or reference SSG in the repo/local projects (searched `/Users/steveyackey/code` for `md.to_html`; at research time only current ssg `src/value.blood` used `yaml.parse`, no existing Blood SSG template).
- No frontmatter schema/hot-reload/template inheritance; no link checker, image dimension extraction from Markdown, footnotes, or math rendering in md.
- No official YAML conformance pass count; no TOML→struct derive (manual traversal/`toml.Value`).
- No benchmarked parallel walk or full-site benchmark yet; `pkg/watch` and `pkg/http` were not compiled/tested in scratch (only dry-run/source-read), so integration effort is an estimate.

## Verified compiling snippets (Blood 0.0.25)

### Takeaway
The following snippets were compiled and tested in the scratch package (`blood check` → `ok: check`; `blood test` → `picked=11 passed=11 failed=0`; bench ran 4 benchmarks). They are the exact tested building blocks for frontmatter, Markdown, HTML pages, highlighting, config, filesystem/walk, parallel rendering, and benchmarks.

### Cited Findings

Frontmatter split + page + highlight helpers (from `scratch/main_tests.blood`):

```blood
namespace scratch

pub fn split_frontmatter(src: str) -> Option<(str, str)> {
    if !src.starts_with("---\n") { return .None }
    let rest: view str = src[4u64..src.len]
    let at: u64 = try { rest.find("\n---\n")? } catch { std.NotFound { .. } => return .None }
    .Some((rest[0u64..at].clone(), rest[at + 5u64..rest.len].clone()))
}

pub fn render_page(title: str, body_html: str) -> str fails { html.Error } {
    let page = html.Buffer.with_capacity(4096u64)
    page.doctype()
    page.open("html", [])
    page.open("head", [])
    page.void_element("meta", [("charset", "utf-8")])
    page.element("title", [], title)
    page.close("head")
    page.open("body", [])
    page.raw_trusted(body_html)
    page.close("body")
    page.close("html")
    let doc: html.Html = page.finish_strict()?
    doc.into_str()
}

pub fn tone_class(t: syntax.Tone) -> str {
    match t {
        .Plain => "t-plain", .Space => "t-space", .Keyword => "t-kw",
        .StringLit => "t-str", .Comment => "t-com", .Number => "t-num",
        .Type => "t-type", .Function => "t-fn", .Property => "t-prop",
        .Parameter => "t-param", .Variable => "t-var", .Constant => "t-const",
        .Operator => "t-op", .Punctuation => "t-punc", .Addition => "t-add",
        .Deletion => "t-del", .Info => "t-info",
    }
}

pub fn highlight_code(lang: str, code: str) -> str {
    let lexer: syntax.Lexer = syntax.start(lang)
    let spans: Vec<syntax.Span> = Vec.with_capacity(64u64)
    let out: std.bytes.Bytes = std.bytes.Bytes.with_capacity(code.len + 512u64)
    let at: u64 = 0u64
    while at < code.len {
        let start = at
        let end = std.bytes.next_line(code, mut at)
        let line: str = code[start..end]
        syntax.lex_line(mut lexer, line, mut spans)
        for sp in spans {
            out.push_str("<span class=\"")
            out.push_str(tone_class(sp.tone))
            out.push_str("\">")
            let piece: str = line[sp.start..sp.end].clone()
            out.push_str(html.escape_text(piece))
            out.push_str("</span>")
        }
        out.push_byte('\n')
    }
    out.into_str_lossy()
}
```

Frontmatter + YAML + Markdown usage (tested):

```blood
test "md gfm and frontmatter" {
    let body = match split_frontmatter(POST_SRC) { .Some(p) => p.1, .None => "" }
    let html_out = md.to_html_with(body, md.Options.gfm())
    assert html_out.contains("<h1>Hello &amp; World</h1>")
    assert html_out.contains("<table>")
    assert md.to_html("# Hello, World") == "<h1 id=\"hello-world\">Hello, World</h1>\n"
}

test "yaml frontmatter" {
    let (front, _body) = split_frontmatter(POST_SRC) ?? ("", "")
    let d: yaml.Doc = yaml.parse(front)?
    let .Some(root) = d.root_id() else { assert false; return }
    let title_id = d.get(root, "title") ?? { assert false; return }
    assert (d.as_str(title_id) ?? "") == "Hello & World"
    let draft_id = d.get(root, "draft") ?? { assert false; return }
    assert (d.as_bool(draft_id) ?? true) == false
    let tags_id = d.get(root, "tags") ?? { assert false; return }
    assert d.kind(tags_id) is yaml.NodeKind.Seq
    assert d.child_count(tags_id) == 2u64
    let first_tag = d.at(tags_id, 0u64) ?? { assert false; return }
    assert (d.as_str(first_tag) ?? "") == "blood"
}
```

Config (tested with `provide { std.sys.Host }`):

```blood
@derive(config.Config)
struct SiteCfg {
    @config.Config(key: "site.title")
    title: str
    @config.Config(key: "site.lang")
    lang: str = "en"
}

let snap: config.Snapshot = config.Loader.new()
    .with_defaults([("site.title", "Default"), ("site.lang", "en")])
    .with_toml_str("[site]\ntitle = 'From TOML'\n", "site.toml")
    .with_override_pairs([("site.lang", "fr")])
    .finish()?
assert (snap.get_str("site.title") ?? "") == "From TOML"
let cfg: SiteCfg = snap.decode<SiteCfg>()?
```

Filesystem + walk (tested with `provide { std.sys.Host }`):

```blood
let td: std.r#test.TempDir = std.r#test.TempDir.with_prefix("ssg-walk")?
defer std.r#test.TempDir.close_quiet(move td)
let root: str = td.path()
std.sys.Fs.make_dir_all(td.join("content/posts"))?
std.sys.write_text(td.join("content/posts/a.md"), "# A\n")?
let opts: walk.Options = walk.Options.new([root.clone()])
opts.hidden = true
opts.no_ignore = true
let w: walk.Walk = walk.Walk.new(opts)
loop {
    match w.next() {
        .Some(e) => if e.kind is std.sys.FileKind.File && e.rel.ends_with(".md") {
            // e.rel is relative to root, in sorted order
        },
        .None => break,
    }
}
std.sys.Fs.write_atomic(td.join("public/raw.txt")?, b"raw bytes")?
std.sys.Fs.write(td.join("public/durable.txt")?, std.bytes.of_str("durable"))?
```

Parallel render in main (tested via `blood run`):

```blood
fn render_all(docs: [str]) -> Vec<str> needs { std.tasks.Tasks } {
    std.tasks.par_map(docs, { s => md.to_html(s) })
}

pub fn main() needs { std.sys.Stdio } fails { std.sys.IoError } {
    provide { std.tasks.PoolTasks } {
        let out = render_all(["# A", "# B"])
        std.sys.Stdio.write_out("$out")?
    }
}
```

Benchmark functions (tested with `blood bench --samples 5`):

```blood
pub fn bench_md_body(mut b: std.perf.Bencher) -> u64 {
    let src = "# Hello & World\n\nA paragraph with *emphasis* and `code`.\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n- [x] done\n\n~~old~~\n"
    let acc: u64 = 0u64
    while b.step() {
        let out = md.to_html_with(src, md.Options.gfm())
        acc = acc.wrapping_add(out.len)
    }
    acc
}

pub fn bench_blake3(mut b: std.perf.Bencher) -> u64 {
    let data: Vec<u8> = Vec.filled(65536u64, 65u8)
    let acc: u64 = 0u64
    while b.step() {
        let h: [u8; 32] = std.hash.blake3(data.view_of())
        acc = acc.wrapping_add(h[0].to_u64())
    }
    acc
}
```

Testing commands verified in scratch:
- `blood check` → `ok: check`.
- `blood test` → 11 tests passed (`picked=11 passed=11 failed=0`, including 8 seed cases for seeded test, tape test, verify.property, fs/walk, config, sync, etc.).
- `blood test --release` → passed (all 10 at that time); `blood test -k "tape draw" --seeds 0:4` → 4 cases; `blood test -k "tape draw" --fuzz 50` → 50 cases; `blood test --engine vm -k "md gfm"` passed.
- `blood run` with `PoolTasks` printed rendered HTML.
- `blood bench --samples 5` → `bench_md_body 641.5 ns`, `bench_md_large 31,740 ns / 385.8 MB/s`, `bench_yaml 211.3 ns`, `bench_blake3 18,705 ns`.

### Inferences
- These snippets compile cleanly under `blood check`; in real SSG code, wrap `Fs` calls inside `provide { std.sys.Host }` or declare `needs { std.sys.Fs }` in helper functions; tests can use `provide` and `?` without `fails` signatures.
- Use `std.bytes.of_str("...")` when passing a string to `Fs.write`, which expects `Vec<u8>`.

### Gaps
- The snippets above were tested individually in one scratch package; full-site pipeline (site config + collections + templates + feeds + incremental cache) was not implemented in this research. `pkg/http`, `pkg/watch`, `pkg/image`, `pkg/xml`, `pkg/regex`, `pkg/time` were inspected from source/README/dry-run but not compiled/executed, except `pkg/regex` was added to scratch (compiled as a dep, no API calls tested).
