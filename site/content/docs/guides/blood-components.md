---
title: "Components written in Blood"
sidebar_label: "Blood components"
description: "Put small interactive parts, such as a calculator, on a page with blood-web: drawn into the HTML, then live in the browser."
order: 10
updated: "2027-01-01"
---

{{< callout type="warning" title="Experimental" >}}
[blood-web](https://github.com/anomalyco/blood-web) says about itself: "This is experimental and very early — do not rely on it. It may change entirely or be removed without notice." The files below name one version of it, which stays the same until you change it. redpen's promise that [sites keep working](updating.md) covers redpen, not blood-web.
{{< /callout >}}

A page that needs a calculator or a quiz needs a program in the browser. blood-web lets you write one in [Blood](https://blood-lang.org). A [hook](hooks.md) turns it into an ordinary [component](components.md) before each build, so you use it like any other:

```markdown title="content/posts/pricing.md"
{{< estimate people="12" price="8" >}}
```

- **The page has its HTML from the start.** Readers without JavaScript, search engines, and the Markdown copy get the numbers for 12 people.
- **The browser loads about 60 KB,** compressed, on pages that use a component. Other pages stay as they are.
- **In [`redpen edit`](editor.md)** the component is in the {{< kbd >}}/{{< /kbd >}} menu and has a form for its fields.

Use it for a few small parts that need to react. For a part that only shows something, an [HTML component](components.md) is simpler. For animations, and for parts from a component library such as SerumUI, there is [Blood UI](blood-ui.md).

## What you need

- Blood 0.0.30 or later, where you write and where you deploy
- `wasm-ld` from [LLVM](https://llvm.org) 21 or later. On Debian and Ubuntu it is in the package `lld-21`, and an older one stops with "Unknown attribute kind". When it is not on your `PATH`, or has another name such as `wasm-ld-21`, put its full path into the variable `BLOOD_WASM_LD`
- The usual folders: `static_dir: static`, `templates_dir: templates`, and your pages in `content/`

This was tried on Linux in Chromium. It was not tried on a Mac, on Windows, or in Firefox and Safari.

## Set it up

{{< steps >}}

1. Save these files in your site. The last one is long, and the same for every site: [the kit](#the-kit).

   | File | What it is |
   | --- | --- |
   | `workspace.blood` | Tells Blood where the program is |
   | `templates/islands/package.blood` | The version of blood-web |
   | `templates/islands/main.blood` | The list of your components |
   | `templates/islands/estimate.blood` | A component |
   | `templates/islands/kit.blood` | Turns them into components of redpen |

2. Write down the exact versions, once and after each change to `package.blood`:

   ```sh title="terminal"
   blood pkg lock
   ```

3. Add the hook, and allow the one script that starts the components:

   ```yaml title="site.yaml"
   hooks:
     before_build:
       - blood run islands.main
   allowed_scripts: [/islands/blood-boot-prod.min.js]
   ```

4. Add the [styles](#styles), put the tag from above on a page, and run `redpen serve`. The first run takes 10 to 20 seconds. After that, only a change to the Blood files takes more than a moment.

{{< /steps >}}

The hook makes `static/islands/` and a file in `templates/components/` for each component. Keep them out of Git:

```text title=".gitignore"
static/islands/
templates/components/estimate.html
```

`redpen check` doesn't run hooks, so in a fresh copy of the site run `redpen build --hooks` before it.

## The files

```blood title="workspace.blood"
Workspace {
    members: ["templates/islands"]
}
```

```blood title="templates/islands/package.blood"
Package {
    name: "islands"
    src: "."
    entry: "islands.main"
    caps: [.Env, .Fs, .Process, .Stdio]
    ffi: Ffi { symbols: ["bw_call"] }
    deps: [
        Dep { name: "web", source: .Git { url: "https://github.com/anomalyco/blood-web.git", rev: "8c85c3e72a82c64792a0ede1a312526b9948f596", path: "pkg/web" } }
        Dep { name: "web.runtime", source: .Git { url: "https://github.com/anomalyco/blood-web.git", rev: "8c85c3e72a82c64792a0ede1a312526b9948f596", path: "pkg/web/runtime" } }
    ]
}
```

```blood title="templates/islands/main.blood"
/// The components of this site that are written in Blood. A new one needs a line in each list.
namespace islands

priv fn in_browser(mut m: web.Mounts) {
    m.mount(estimate())
}

priv fn in_pages(mut kit: Kit) {
    kit.add(estimate, "A price that readers work out for their own team.")
}

@export("bw_call")
pub fn bw_call(op: u32, h: u64, arg: u32, input: [u8], mut out: [u8]) -> u64 { web.host.dispatch_all_prod(in_browser, op, h, arg, input, mut out) }

pub fn main() -> u8 {
    provide { std.sys.Host } { run_kit(in_pages) }
}
```

## A component

`Props` are its fields, with their defaults. `State` is what it remembers while someone uses it, `Msg` is what can happen, and `draw` makes the HTML from the state.

```blood title="templates/islands/estimate.blood"
namespace islands

@derive(Eq, Show, Default, web.Wire, std.Json)
pub struct Props {
    pub people: i64 = 10i64
    pub price: i64 = 8i64
    pub yearly: bool = false
}

@derive(Eq, Show, Default, web.Wire)
pub struct State {
    pub people: i64 = 1i64
    pub price: i64 = 0i64
    pub yearly: bool = false
}

@derive(Eq, Show)
pub enum Msg {
    Fewer
    More
    Yearly(bool)
}

pub fn init(move p: Props) -> State { State { people: p.people, price: p.price, yearly: p.yearly } }

pub fn on(mut s: State, move msg: Msg, mut _c: web.Cmds<Msg>) {
    match msg {
        .Fewer => { if s.people > 1i64 { s.people -= 1i64 } },
        .More => { s.people += 1i64 },
        .Yearly(on) => { s.yearly = on },
    }
}

pub fn draw(s: State, mut v: web.View<Msg>) {
    let month = s.people * s.price
    v.cls("div", "estimate") { v =>
        v.cls("div", "estimate-people") { v =>
            v.button("fewer", "−", .Fewer, label: "One person fewer")
            v.cls_text("output", "estimate-count", if s.people == 1i64 { "1 person" } else { "${s.people} people" })
            v.button("more", "+", .More, label: "One person more")
        }
        v.label { v =>
            v.checkbox("yearly", "Pay yearly, two months free", s.yearly) { on => .Yearly(on) }
            v.text(" Pay yearly, two months free")
        }
        v.cls_text("strong", "estimate-total", if s.yearly { "$$${month * 10i64} a year" } else { "$$${month} a month" })
    }
}

pub fn estimate() -> web.App<State, Msg, Props> { web.App.from("estimate", init, draw, on) }
```

Fields can be text (`str`), whole numbers (`i64`), and on or off (`bool`). The name in `web.App.from` is the name of the tag. For a second component, write a file like this one with other names for its types and functions, and add it to both lists in `main.blood`.

### Styles

```css title="static/style.css"
[data-bw-island]:not([data-bw-hydrated]) { pointer-events: none; }
.estimate { display: grid; gap: .75rem; justify-items: start; padding: 1.25rem; margin-block: 1.5rem; border: 1px solid var(--border); border-radius: var(--radius); }
.estimate-people { display: flex; align-items: center; gap: .75rem; }
.estimate button { inline-size: 2.5rem; block-size: 2.5rem; font: inherit; font-size: 1.25rem; border: 1px solid var(--border); border-radius: var(--radius-s); background: transparent; color: inherit; cursor: pointer; }
.estimate-count { min-inline-size: 7rem; text-align: center; font-variant-numeric: tabular-nums; }
.estimate-total { font-size: 1.75rem; font-variant-numeric: tabular-nums; }
```

## When something is wrong

The build stops, and says what to correct:

| What | What it says |
| --- | --- |
| A field that the component doesn't have | The page, and the fields that there are |
| A value that doesn't fit, such as `people="many"` | The page and the values |
| A tag that redpen can't read and would show as text, such as `yearly` instead of `yearly="true"` | The file, and the place in the tag |
| A mistake in the Blood code | The place in the code |
| A tag that the kit did not find | `estimate with these fields, which templates/islands has not drawn` |

The kit looks for tags in the Markdown files in `content/`. It misses a tag in a template or in an HTML page, and one with an unusual entity such as `&nbsp;` in a field. `&amp;lt;` shows as `<` in a component written in Blood. In the editor, the last message shows for about a second after you change a field, until the hook has drawn the new values.

Examples in code are fine, except for a tag that redpen can't read, such as one with a field without a value or a quote that doesn't close. That stops the build there too.

- **Clicks before the code is there** do nothing. On a slow connection that can take a few seconds. The first line of the styles keeps the mouse off a component meanwhile, links in it included. With the keyboard, a box can still be ticked too early, and then doesn't match the price until the page is loaded again.
- **Text around a component** can't go into it: there is no closing tag.
- **Translations** were not tried.

## Another version of blood-web

Change `rev` in both lines of `package.blood` to another commit, run `blood pkg lock`, and build. Look at your pages before you publish, because blood-web promises nothing about what stays the same.

To stop using it, take the hook and `allowed_scripts` out of `site.yaml` and the lines above out of `.gitignore`. Delete `templates/islands/`, `static/islands/`, `workspace.blood`, `package.lock`, and what the hook made in `templates/components/`. Then remove the tags from your pages, or write an HTML component with the same name for them.

## The kit

```blood title="templates/islands/kit.blood"
/// Turns components written with blood-web into ordinary redpen components. redpen runs this as a
/// `before_build` hook and knows nothing of Blood: it finds `templates/components/NAME.html`, as if
/// someone had written it by hand, with the HTML for each way the component is used in `content/`.
/// A use that is not drawn stops the build.
namespace islands

/// Inside the static folder.
priv const FILES: str = "islands"

/// The first line of a template tells whose it is.
priv fn made_here(name: str) -> str { "{# Made by templates/islands for the component $name. Changes here are lost. #}" }

pub struct Problem { pub message: str }

priv struct Tag {
    name: str
    attrs: Vec<(str, str)>
    /// What is not a field with a value.
    rest: str
    file: str
}

pub struct Kit {
    priv tags: Vec<Tag>
    /// Address of the compiled file.
    priv wasm: str
    /// Name and template of each component.
    priv made: Vec<(str, str)>
    priv problems: Vec<str>
}

/// Add a component, called what its `web.App` is called. `about` is for the editor.
pub fn Kit.add<S, M, P: web.Wire + Default + std.Storable + std.Json>(mut kit: Kit, make: fn() -> web.App<S, M, P>, about: str) {
    let name = make().name.clone()
    try { kit.made.push((name, template_of(kit, make, about)?)) } catch { Problem { message } => { kit.problems.push(message.clone()) } }
}

priv fn template_of<S, M, P: web.Wire + Default + std.Storable + std.Json>(kit: Kit, make: fn() -> web.App<S, M, P>, about: str) -> str fails { Problem } {
    let name = make().name.clone()
    let keys: Vec<str> = []
    let usual: Vec<std.json.Value> = []
    let start = std.json.Value.parse(std.json.encode(Default.default<P>())) ?? std.json.Value.Null
    if start is .Object { keys: k, values: v } {
        for i in 0..k.len() {
            keys.push(k[i].clone())
            usual.push(v[i].clone())
        }
    }
    // The form in redpen's editor comes from the fields and their defaults.
    let html = "{#\ndescription: ${std.json.encode(about)}\nfields:\n"
    for i in 0..keys.len() {
        let kind = match usual[i] {
            .Bool { .. } => "toggle",
            .Number { .. } => "number",
            _ => "text",
        }
        html.push("  ${keys[i]}: {type: $kind, default: ${usual[i].encode()}}\n")
    }
    html.push("#}\n${made_here(name)}\n{% for key, value in attrs %}{% if key != \"\"")
    for key in keys { html.push(" and key != \"$key\"") }
    html.push(" %}${stop("$name has no such field. It has: ${std.text.join(keys, ", ")}")}{% endif %}{% endfor %}\n")
    let seen: Vec<str> = []
    for tag in kit.tags {
        if tag.name != name { continue }
        if !tag.rest.is_empty() { fail Problem { message: "${tag.file}: redpen can't read a tag of `$name`, and would show it as text. Fields look like people=\"12\". It goes wrong here: ${tag.rest}" } }
        let (asked, drawn) = draw_tag(tag, keys, usual, kit.wasm, make)
        if seen.contains(asked) { continue }
        html.push("{% ${if seen.is_empty() { "if" } else { "elif" }} $asked %}$drawn\n")
        seen.push(asked)
    }
    let missing = stop("$name with these fields, which templates/islands has not drawn")
    html.push(if seen.is_empty() { missing } else { "{% else %}$missing{% endif %}" })
    html.push("\n<script type=\"module\" src=\"/$FILES/${web.runtime.BOOT_PROD_NAME}\"></script>\n")
    html
}

/// No template has such a name, so redpen stops where it comes to this, and shows it with the page.
priv fn stop(message: str) -> str { "{% include ${quoted(message)} %}" }

/// A text inside a tag of a template.
priv fn quoted(text: str) -> str { "\"${text.replace("\\", "\\\\").replace("\"", "\\\"").replace("%}", "%\\}")}\"" }

/// The condition in the template for this tag, and what stands there then. redpen comes to it only on a page, not in
/// an example in a block of code.
priv fn draw_tag<S, M, P: web.Wire + Default + std.Storable + std.Json>(tag: Tag, keys: Vec<str>, usual: Vec<std.json.Value>, src: str, make: fn() -> web.App<S, M, P>) -> (str, str) {
    let json = ""
    let asked = "true"
    let given: Vec<str> = []
    for i in 0..keys.len() {
        let text = usual[i].as_str() ?? usual[i].encode()
        for (key, value) in tag.attrs { if key == keys[i] { text = value.clone() } }
        asked.push(" and (${keys[i]} ~ \"\") == ${quoted(text)}")
        given.push("${keys[i]}=$text")
        let value = if usual[i] is .Str { .. } { std.json.encode(text.replace("&lt;", "<")) } else { text.clone() }
        json.push("${if i == 0u64 { "" } else { "," }}${std.json.encode(keys[i])}:$value")
    }
    let fields = "{$json}"
    let readable = try { let _ = std.json.decode<P>(fields)?; true } catch { _ => false }
    if !readable { return (asked, stop("${tag.name} has a value that does not fit: ${std.text.join(given, ", ")}")) }
    let html = web.render_html() { v => v.mount(make().with(std.json.decode<P>(fields) ?? Default.default<P>()), src: src, boot: .Idle) }
    (asked, "{% raw %}${html.replace("{%", "{% endraw %}{{ \"{\" }}{% raw %}%")}{% endraw %}")
}

/// Everything the hook does. Returns the exit code.
pub fn run_kit(add: fn(mut Kit) -> ()) -> u8 needs { std.sys.Fs, std.sys.Process, std.sys.Stdio } {
    try {
        for (name, folder) in [("static_dir", "static"), ("templates_dir", "templates")] {
            let there = setting(name)? ?? folder
            if there != folder { fail Problem { message: "site.yaml: templates/islands/kit.blood works only with `$name: $folder`" } }
        }
        std.sys.Fs.make_dir_all("static/$FILES")?
        std.sys.Fs.make_dir_all("templates/components")?
        let kit = Kit { tags: [], wasm: "${site_path()?}/$FILES/${compile()?}", made: [], problems: [] }
        find_tags("content", mut kit.tags)?
        add(mut kit)
        if !kit.problems.is_empty() { fail Problem { message: std.text.join(kit.problems, "\n") } }
        for (name, html) in kit.made {
            let path = "templates/components/$name.html"
            let there = std.sys.Fs.read_text(path) ?? made_here(name)
            if !there.contains(made_here(name)) { fail Problem { message: "$path is a component of your own. Give the one in templates/islands another name" } }
            write_changed(path, html)?
        }
        // A component that is gone from the list must not stay on the pages without its code.
        for e in std.sys.Fs.list("templates/components")? {
            let path = "templates/components/${e.name}"
            let listed = for (name, _) in kit.made { if e.name == "$name.html" { break true } } else { false }
            if !listed && e.name.ends_with(".html") && (std.sys.Fs.read_text(path) ?? "").contains(made_here(e.name[0u64..e.name.len() - 5u64].clone())) { std.sys.Fs.remove(path)? }
        }
        for a in web.runtime.all() { if a.name.contains("prod") || a.name.contains("motion") || a.name.contains("net") || a.name.contains("host") { write_changed("static/$FILES/${a.name}", a.body)? } }
        0u8
    } catch {
        Problem { message } => { std.sys.Stdio.eprintln(message); 1u8 },
        std.sys.IoError { path, kind } => { std.sys.Stdio.eprintln("$path: ${kind.message()}"); 1u8 },
    }
}

/// Compile all components into one WebAssembly file, unless nothing changed. Returns its name.
priv fn compile() -> str needs { std.sys.Fs, std.sys.Process } fails { Problem, std.sys.IoError } {
    let all = std.sys.Fs.read_text("package.lock") ?? ""
    let names: Vec<str> = []
    for e in std.sys.Fs.list("templates/islands")? { if e.name.ends_with(".blood") { names.push(e.name.clone()) } }
    names.sort()
    for name in names { all.push(std.sys.Fs.read_text("templates/islands/$name") ?? "") }
    let file = "islands.${std.enc.hex_32(std.hash.blake3(all))[0..10]}.wasm"
    if std.sys.Fs.exists("static/$FILES/$file")? { return file }
    let cmd = std.sys.command("blood")
    for a in ["build", "islands.bw_call", "-o", "static/$FILES/$file", "--emit", "cdylib", "--target", "wasm32-unknown-unknown", "--opt", "z", "--lto", "full"] { std.sys.arg(mut cmd, a) }
    cmd.timeout_ns = 0u64
    try { let _ = std.sys.Process.run(cmd)? } catch {
        std.sys.Nonzero { output } => fail Problem { message: output.stderr.clone() },
        _ => ?,
    }
    for e in std.sys.Fs.list("static/$FILES")? { if e.name.starts_with("islands.") && e.name.len() == file.len() && e.name != file { std.sys.Fs.remove("static/$FILES/${e.name}")? } }
    file
}

/// Everything in the Markdown files below `dir` that looks like a tag. Too many do no harm, and redpen stops at one
/// that is missing here.
priv fn find_tags(dir: str, mut out: Vec<Tag>) needs { std.sys.Fs } fails { std.sys.IoError } {
    for e in std.sys.Fs.list(dir)? {
        let path = "$dir/${e.name}"
        if e.kind is .Dir { find_tags(path, mut out)? }
        if !e.name.ends_with(".md") { continue }
        let parts = (std.sys.Fs.read_text(path) ?? "").split("{{<")
        for i in 1..parts.len() { out.push(read_tag(parts[i], path)) }
    }
}

/// Read a tag from behind its `{{<`, by the rules of redpen.
priv fn read_tag(part: str, file: str) -> Tag {
    let end = part.find(">}}") ?? u64.MAX
    let text = (if end == u64.MAX { part.split("\n")[0] } else { part[0u64..end] }).trim().clone()
    let at = word_end(text, 0u64)
    let tag = Tag { name: text[0u64..at].clone(), attrs: [], rest: "", file: file.clone() }
    if end == u64.MAX { tag.rest = "$text, without >}} at its end"; return tag }
    while skip_blanks(text, at) < text.len() {
        let start = skip_blanks(text, at)
        tag.rest = text[start..text.len()].clone()
        let key_end = word_end(text, start)
        let equals = skip_blanks(text, key_end)
        if key_end == start || equals >= text.len() || text.byte(equals) != '=' { return tag }
        let from = skip_blanks(text, equals + 1u64)
        if from >= text.len() { return tag }
        let mark = text.byte(from)
        let to = from
        if mark == '"' || mark == '\'' {
            from += 1u64
            to = from
            while to < text.len() && text.byte(to) != mark { to += 1u64 }
            if to == text.len() { return tag }
            at = to + 1u64
        } else {
            while to < text.len() && !is_blank(text.byte(to)) { to += 1u64 }
            at = to
        }
        let value = text[from..to].clone()
        // redpen leaves `&lt;` as it is.
        for (entity, sign) in [("&quot;", "\""), ("&#34;", "\""), ("&apos;", "'"), ("&#39;", "'"), ("&gt;", ">"), ("&amp;", "&")] { value = value.replace(entity, sign) }
        tag.attrs.push((text[start..key_end].clone(), value))
        tag.rest = ""
    }
    tag
}

priv fn is_blank(b: u8) -> bool { b == ' ' || b == '\n' || b == '\t' || b == '\r' }

priv fn skip_blanks(text: str, from: u64) -> u64 {
    let at = from
    while at < text.len() && is_blank(text.byte(at)) { at += 1u64 }
    at
}

/// The end of a name, which has letters, digits, `_` and `-`.
priv fn word_end(text: str, from: u64) -> u64 {
    let at = from
    while at < text.len() {
        let b = text.byte(at)
        if !((b >= 'a' && b <= 'z') || (b >= 'A' && b <= 'Z') || (b >= '0' && b <= '9') || b == '_' || b == '-') { break }
        at += 1u64
    }
    at
}

priv fn write_changed(path: str, text: str) needs { std.sys.Fs } fails { std.sys.IoError } {
    if (std.sys.Fs.read_text(path) ?? "") != text { std.sys.write_text(path, text)? }
}

/// `/handbook` for a site at `https://example.com/handbook`. redpen adds it to the addresses it knows, but not to this one.
priv fn site_path() -> str needs { std.sys.Fs } fails { Problem } {
    let first = setting("base_url")?
    let url = (if first is .None { setting("url")? } else { first }) ?? ""
    if url.is_empty() { return "" }
    let parts = url.split("/")
    if !url.starts_with("http") || parts.len() < 3u64 || url.contains("?") { fail Problem { message: "site.yaml: templates/islands/kit.blood can't read this `base_url`: $url" } }
    let path = ""
    for i in 3..parts.len() { if !parts[i].is_empty() { path.push("/${parts[i]}") } }
    path
}

/// A text in site.yaml. It has to stand in one line with its name, as in the site that `redpen new` makes.
priv fn setting(name: str) -> Option<str> needs { std.sys.Fs } fails { Problem } {
    let unclear = Problem { message: "site.yaml: write `$name: …` in one line of its own, so that templates/islands/kit.blood can read it" }
    let found: Option<str> = .None
    for line in (std.sys.Fs.read_text("site.yaml") ?? "").replace("\u{feff}", "").split("\n") {
        let start = line.trim()
        // Links in menus have a `url` too.
        if start.len() < line.trim_end().len() && name == "url" { continue }
        if !start.starts_with("$name:") && !start.starts_with("$name ") && !start.starts_with("\"$name\"") && !start.starts_with("'$name'") { continue }
        if !line.starts_with("$name:") || found is .Some(_) { fail unclear }
        let text = line[name.len() + 1u64..line.len()].trim().clone()
        let mark = if text.starts_with("\"") { "\"" } else if text.starts_with("'") { "'" } else { "" }
        let value = text.clone()
        let after = ""
        if mark.is_empty() {
            for blank in [" ", "\t"] { value = value[0u64..value.find(blank) ?? value.len()].clone() }
            after = text[value.len()..text.len()].trim().clone()
            if value.is_empty() || value.starts_with("#") { fail unclear }
        } else {
            let end = text[1u64..text.len()].find(mark) ?? u64.MAX
            if end == u64.MAX { fail unclear }
            value = text[1u64..end + 1u64].clone()
            after = text[end + 2u64..text.len()].trim().clone()
        }
        if !after.is_empty() && !after.starts_with("#") { fail unclear }
        found = .Some(value)
    }
    found
}
```
