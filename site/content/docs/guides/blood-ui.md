---
title: "Blood UI on a page"
sidebar_label: "Blood UI"
description: "Show blocks made with Blood UI, or with a component library for it such as SerumUI, on the pages of your site."
order: 10
updated: "2027-01-01"
---

{{< callout type="warning" title="Experimental" >}}
Blood UI's support for browsers is young and changes with each version of Blood. The files below are for Blood 0.0.30, and stop the build with a message when a later version doesn't fit. redpen's promise that [sites keep working](updating.md) covers redpen, not Blood UI or the libraries made for it.
{{< /callout >}}

[Blood UI](https://github.com/anomalyco/blood/tree/main/pkg/ui) is the part of [Blood](https://blood-lang.org) for apps with windows, buttons, and animations. It also runs in a browser. A [hook](hooks.md) compiles your blocks before each build, and each one is an ordinary [component](components.md) that you use like any other:

```markdown title="content/pages/settings.md"
{{< switches >}}
Drafts and the weekly summary can be on or off.
{{< /switches >}}
```

The same way, you can use component libraries for Blood UI. [SerumUI](#component-libraries-serumui) is one.

Blood UI draws a block as a picture, the way a game does, with real buttons for the keyboard and screen readers on top. That costs more than HTML:

| | Blood UI | [Blood components](blood-components.md) |
| --- | --- | --- |
| Good for | Animations, demos of an app, parts from a library | Calculators and the like, with fields in Markdown |
| The browser loads | About 300 KB compressed, once for all blocks, and 60 KB more with the block from SerumUI below | About 60 KB |
| Without JavaScript | The text between the tags | All of it, as it is at the start |
| Look | Its own | Your stylesheet |

## What you need

- Blood 0.0.30, where you write and where you deploy
- `wasm-ld` from [LLVM](https://llvm.org) 21 or later. On Debian and Ubuntu it is in the package `lld-21`. When it is not on your `PATH`, or has another name such as `wasm-ld-21`, put its full path into the variable `BLOOD_WASM_LD`
- The usual folders: `static_dir: static` and `templates_dir: templates`

This was tried on Linux in Chromium. It was not tried on a Mac, on Windows, or in Firefox and Safari.

## Set it up

{{< steps >}}

1. Save these files in your site. The ones in the second half are the same for every site: [the kit](#the-kit).

   | File | What it is |
   | --- | --- |
   | `workspace.blood` | Tells Blood where the programs are |
   | `templates/blood-ui/blocks/package.blood` | What your blocks use |
   | `templates/blood-ui/blocks/main.blood` | The list of your blocks |
   | `templates/blood-ui/blocks/switches.blood` | A block |
   | `templates/components/switches.html` | Its component |
   | `templates/blood-ui/blocks/frame.blood` | Kit: connects the blocks to the browser |
   | `templates/blood-ui/blood-ui.js` | Kit: the same, from the other side |
   | `templates/blood-ui/frame.html` | Kit: the place on the page |
   | `templates/blood-ui/build/package.blood` and `main.blood` | Kit: the hook |

   If your site has [components written with blood-web](blood-components.md) too, keep one `workspace.blood` with the folders of both in `members`, and both hooks.

2. Write down the exact versions, once and after each change to `package.blood`:

   ```sh title="terminal"
   blood pkg lock
   ```

3. Add the hook:

   ```yaml title="site.yaml"
   hooks:
     before_build:
       - blood run blood_ui.main
   ```

4. Put the tag from above on a page, and run `redpen build --hooks` once. It takes about half a minute, and makes files that `redpen serve` needs from the start. Then run `redpen serve`. After that, only a change to the Blood files takes more than a moment.

{{< /steps >}}

The hook makes `static/blood-ui/` and a partial. Keep them out of Git:

```text title=".gitignore"
static/blood-ui/
templates/partials/blood-ui.html
```

In a fresh copy of the site, run `redpen build --hooks` first here too, before `redpen serve`, `redpen edit`, or `redpen check`.

## A block

```blood title="workspace.blood"
Workspace {
    members: ["templates/blood-ui/blocks", "templates/blood-ui/build"]
}
```

```blood title="templates/blood-ui/blocks/package.blood"
Package {
    name: "blocks"
    src: "."
    ffi: Ffi { symbols: ["open_block", "close_surface", "step_surface", "edit_surface", "read_surface_*"] }
    deps: [
        Dep { name: "ui", source: .Blood, allow_ffi: true, allow_callbacks: ["blood_ui_live_relayout_cb"] }
        Dep { name: "ui.web", source: .Blood, allow_ffi: true }
    ]
}
```

```blood title="templates/blood-ui/blocks/main.blood"
/// The Blood UI blocks of this site.
namespace blocks

pub fn all(mut c: Call) {
    c.block("switches", blocks.switches.start, blocks.switches.draw, blocks.switches.on)
}
```

`Model` is what the block remembers, `Msg` is what can happen, `draw` shows the model, and `on` changes it. The switches come from `ui.kit`, which is part of Blood UI.

```blood title="templates/blood-ui/blocks/switches.blood"
/// Two switches from Blood UI's own kit.
namespace blocks.switches

@derive(Copy)
pub enum Msg { Drafts, Weekly }

pub struct Model { drafts: bool = true, weekly: bool = false }

pub fn start(_still: bool) -> Model { Model {} }

pub fn draw(m: Model, mut v: ui.View<Msg>) {
    let card = v.style(ui.Style { pad: ui.Insets.xy(0.0, 4.0), bg: .Some(ui.Color.from_rgb(0x1b1b1du32, 1.0)), radius: 14.0 })
    v.col("card", ui.Box { style: card }) { mut v =>
        ui.kit.switch(mut v, "drafts", "Show drafts", m.drafts, .Drafts, .Dark)
        ui.kit.switch(mut v, "weekly", "Weekly summary", m.weekly, .Weekly, .Dark)
    }
}

pub fn on(mut m: Model, move msg: Msg, move cmds: ui.Cmds<Msg>) -> ui.Cmds<Msg> {
    match msg { .Drafts => m.drafts = !m.drafts, .Weekly => m.weekly = !m.weekly }
    move cmds
}
```

The component says which block it shows, its name for screen readers, and its height in pixels. Its width is that of the text around it.

```html title="templates/components/switches.html"
{# description: Two switches from Blood UI's own kit #}
{% include "partials/blood-ui.html" with block="switches", title="What to show", height=100 %}
```

For a second block, write a file like `switches.blood` with its own `namespace`, add it to the list in `main.blood` in one line, and give it a component. Keep Blood packages of your own that it uses in `templates/blood-ui/` too, because the hook looks there for changes. All blocks are in one file, which the browser loads once.

Write what the block is about between the tags. It is shown below the block, and it is what search, the Markdown copy, and readers without JavaScript get.

## Component libraries: SerumUI

A component library for Blood UI is a Blood package, so you can use its parts next to those of `ui.kit`. [SerumUI](https://github.com/rishabhx29/serumui) has more than a hundred: tabs, cards, buttons, and many animations.

1. Add it to `deps` in `package.blood`, with the version you want, and run `blood pkg lock`:

   ```blood title="in deps of package.blood"
   Dep { name: "ui.tokens", source: .Blood }
   Dep { name: "serumui", source: .Git { url: "https://github.com/rishabhx29/serumui.git", rev: "47794747f1d280281632af0c33aaa975563d9165" }, allow_ffi: true }
   ```

2. Write a block with it. This one shows particles that take the shape you pick:

   ```blood title="templates/blood-ui/blocks/particles.blood"
   /// SerumUI's particles and tabs.
   namespace blocks.particles

   @derive(Copy)
   pub enum Msg { Tick, Pick(u64) }

   pub struct Model { still: bool = false, tick: u64 = 0, shape: u64 = 1, burst: f32 = 0.0 }

   pub fn start(still: bool) -> Model { Model { still } }

   pub fn draw(m: Model, mut v: ui.View<Msg>) {
       let p = serumui.palette(ui.tokens.Theme.Dark, .CrimsonNocturne)
       v.col("root", ui.Box { align: .Center, gap: 12.0 }) { mut v =>
           serumui.components.particle_scene(mut v, "scene", m.shape, std.f32.fract(m.tick.to_f32() * 0.004), m.tick, m.burst, p)
           serumui.components.tabs(mut v, "shape", ["Glyph", "Cube", "Sphere", "Heart", "Torus"], m.shape, 320.0, p, |i| Msg.Pick(i))
       }
   }

   pub fn on(mut m: Model, move msg: Msg, move cmds: ui.Cmds<Msg>) -> ui.Cmds<Msg> {
       match msg {
           .Tick => {
               m.tick += 1u64
               m.burst = std.num.max<f32>(0.0, m.burst - 0.045)
               cmds.after(std.time.millis(33), .Tick)
           }
           .Pick(i) => { m.shape = i; if !m.still { m.burst = 1.0 } }
       }
       move cmds
   }
   ```

   ![A cube made of small red and purple triangles inside thin rings, with a row of five buttons below it](/guides/serumui-particles.webp)

3. Add it to `main.blood`. The last value is the first message, for a block that moves by itself. Readers who asked their system for less motion don't get it, and `still` is `true` for them:

   ```blood title="in main.blood"
   c.block("particles", blocks.particles.start, blocks.particles.draw, blocks.particles.on, .Some(blocks.particles.Msg.Tick))
   ```

4. Give it a component:

   ```html title="templates/components/particles.html"
   {# description: SerumUI's particles, which change their shape #}
   {% include "partials/blood-ui.html" with block="particles", title="Particles", height=380 %}
   ```

SerumUI is made by other people, and is fetched from its own address. The shaders on its website are written in JavaScript for that site. What you get here are its Blood components, and some of them are simpler drawings of the same idea.

Another library works the same way, when it is a Blood package that draws with Blood UI.

## When something is wrong

The build stops, and says what to correct:

| What | What it says |
| --- | --- |
| A page with a component whose block is not in the list | The page, the component, and the blocks that there are |
| Files of your own where the hook writes | The file or the folder |
| A mistake in the Blood code | The place in the code |
| A version of Blood that these files don't fit | The file of Blood UI that has changed |
| `static_dir`, `templates_dir`, or `base_url` that the kit can't work with | The setting |

Know these limits:

- **In [`redpen edit`](editor.md)** you see the text below a block and can change it. The block itself doesn't run there. It does in the preview.
- **`redpen audit`** doesn't look into the frame of a block, so it says nothing about the scripts there.
- **Icons and pictures** of Blood UI are not drawn in a browser yet. The kit adds its triangles, which most animations of SerumUI are made of.
- **Names for screen readers** come from the library. Try the block with the keyboard and a screen reader before you publish it: SerumUI's `switch_toggle`, for example, has no name.
- **Animations** keep the processor of a phone busy while they are on the screen. One on a page is plenty.

To stop using it, take the hook out of `site.yaml` and the lines above out of `.gitignore`. Delete `templates/blood-ui/`, `static/blood-ui/`, `templates/partials/blood-ui.html`, and the components of your blocks, and also `workspace.blood` and `package.lock` if nothing else in your site uses Blood. Then remove the tags from your pages.

## The kit

```blood title="templates/blood-ui/build/package.blood"
Package {
    name: "blood_ui"
    src: "."
    entry: "blood_ui.main"
    caps: [.Env, .Fs, .Process, .Stdio]
}
```

```blood title="templates/blood-ui/build/main.blood"
/// Builds the blocks in templates/blood-ui/blocks into static/blood-ui. redpen runs this as a `before_build` hook
/// and knows nothing of Blood UI. What is wrong stops the build.
namespace blood_ui

priv const BLOCKS: str = "templates/blood-ui/blocks"
priv const OUT: str = "static/blood-ui"

priv const PARTIAL: str = "templates/partials/blood-ui.html"
/// The browser files of Blood UI.
priv const HOST: str = "abi.js editor.js host.js render.js trap.js window.js"
priv const MADE_SCRIPT: str = "// Made from templates/blood-ui. Changes in static/blood-ui are lost."
priv const MADE_HERE: str = "Made from templates/blood-ui/frame.html. Changes in templates/partials are lost."

priv struct Problem { message: str }

pub fn main() -> u8 {
    provide { std.sys.Host } {
        try { build()?; 0u8 } catch {
            Problem { message } => { std.sys.Stdio.eprintln(message); 1u8 }
            std.sys.IoError { path, kind } => { std.sys.Stdio.eprintln("$path: ${kind.message()}"); 1u8 }
        }
    }
}

priv fn build() needs { std.sys.Env, std.sys.Fs, std.sys.Process } fails { Problem, std.sys.IoError } {
    let path = check_settings()?
    let names = block_names()?
    let known = "true"
    for name in names { known.push(" and block != \"$name\"") }
    let frame = read("templates/blood-ui/frame.html")?.replace("TOP/", "$path/").replace("UNKNOWN", known).replace("NAMES", std.text.join(names, ", "))
    let there = if std.sys.Fs.exists(PARTIAL)? { read(PARTIAL)? } else { MADE_HERE }
    if !there.contains(MADE_HERE) { fail Problem { message: "$PARTIAL is a file of your own. Give it another name" } }
    std.sys.Fs.make_dir_all("templates/partials")?
    if there != frame { std.sys.write_text(PARTIAL, frame)? }

    let script = read("templates/blood-ui/blood-ui.js")?
    let all = "$script${read("package.lock")?}"
    add_sources("templates/blood-ui", mut all)?
    // The script is written last, so its version stands for everything.
    let made = script.replace("VERSION", std.enc.hex_32(std.hash.blake3(all))[0..10])
    let old = if std.sys.Fs.exists("$OUT/blood-ui.js")? { read("$OUT/blood-ui.js")? } else { "" }
    let complete = old == made && std.sys.Fs.exists("$OUT/blocks.wasm")?
    for name in HOST.split(" ") { if !std.sys.Fs.exists("$OUT/$name")? { complete = false } }
    if complete { return }
    if std.sys.Fs.exists(OUT)? && !std.sys.Fs.list(OUT)?.is_empty() && !old.contains(MADE_SCRIPT) { fail Problem { message: "$OUT has files of your own. Give the folder another name" } }
    std.sys.Fs.make_dir_all(OUT)?
    let from = "${packages()}/${hash_of("ui.web")?}/js"
    if !std.sys.Fs.exists(from)? { fail Problem { message: "Blood UI is not in $from. Run `blood pkg fetch`, or put the folder where Blood keeps its packages into the variable BLOOD_PKG_CACHE" } }
    if old.is_empty() { std.sys.write_text("$OUT/blood-ui.js", "$MADE_SCRIPT\n")? }
    let host: Vec<(str, str)> = []
    for name in HOST.split(" ") {
        let text = read("$from/$name")?
        // ui.web opens one block and does not draw triangles. blood-ui.js does both.
        if name == "host.js" { text = swapped(name, text, "import { load, renderer } from './render.js'", "import { load, renderer } from './blood-ui.js'")? }
        if name == "window.js" { text = swapped(name, text, "e.open_surface(width, height, reduced ? 1 : 0)", "openBlock(e, width, height, reduced ? 1 : 0)")?; text = "import { openBlock } from './blood-ui.js'\n$text" }
        host.push((name.clone(), text))
    }
    // Until everything is ready, the old files stay, so a mistake leaves the blocks as they were.
    run(["build", "blocks.open_block", "-o", "$OUT/new.wasm", "--emit", "cdylib", "--target", "wasm32-unknown-unknown", "--opt", "z", "--lto", "full"])?
    std.sys.Fs.rename("$OUT/new.wasm", "$OUT/blocks.wasm")?
    for (name, text) in host { std.sys.write_text("$OUT/$name", text)? }
    std.sys.write_text("$OUT/blood-ui.js", made)?
}

priv fn read(path: str) -> str needs { std.sys.Fs } fails { Problem, std.sys.IoError } {
    try { std.sys.Fs.read_text(path)? } catch { std.Malformed => fail Problem { message: "$path is not text" }, _ => ? }
}

priv fn swapped(name: str, text: str, old: str, new: str) -> str fails { Problem } {
    if text.split(old).len() != 2u64 { fail Problem { message: "This version of Blood has another $name. The files in templates/blood-ui are for Blood 0.0.30: look for newer ones in redpen's guide on Blood UI, or use that version" } }
    text.replace(old, new)
}

/// The names in main.blood.
priv fn block_names() -> Vec<str> needs { std.sys.Fs } fails { Problem, std.sys.IoError } {
    let names: Vec<str> = []
    for line in read("$BLOCKS/main.blood")?.split("\n") {
        let start = line.trim()
        if start.starts_with("c.block(\"") { names.push(start.split("\"")[1].clone()) }
    }
    names
}

/// Everything that the blocks are made from.
priv fn add_sources(dir: str, mut all: str) needs { std.sys.Fs } fails { Problem, std.sys.IoError } {
    let found: Vec<(str, bool)> = []
    for e in std.sys.Fs.list(dir)? { found.push((e.name.clone(), e.kind is .Dir)) }
    found.sort()
    for (name, is_dir) in found {
        if is_dir { add_sources("$dir/$name", mut all)? } else if name.ends_with(".blood") { all.push("$dir/$name\n${read("$dir/$name")?}") }
    }
}

/// Returns `/handbook` for a site at `https://example.com/handbook`: redpen adds it to other addresses, but not inside a frame.
priv fn check_settings() -> str needs { std.sys.Fs } fails { Problem, std.sys.IoError } {
    let first = ""
    let second = ""
    for line in read("site.yaml")?.split("\n") {
        let plain = line.replace("\"", "").replace("'", "")
        // Settings inside others, such as the `url` of a link in a menu.
        if plain != plain.trim_start() { continue }
        let at = plain.find(":") ?? u64.MAX
        if at == u64.MAX { continue }
        let name = plain[0u64..at].trim().clone()
        let rest = plain.replace("\t#", " #").split(" #")[0].clone()
        let value = if at + 1u64 < rest.len() { "${rest[at + 1u64..rest.len()].trim()}" } else { "" }
        for (setting, folder) in [("static_dir", "static"), ("templates_dir", "templates")] {
            if name == setting && value != folder { fail Problem { message: "site.yaml: templates/blood-ui works only with `$setting: $folder`" } }
        }
        if name != "base_url" && name != "url" { continue }
        if !value.starts_with("http") && !line.contains("\"\"") { fail Problem { message: "site.yaml: write `$name: https://…` in one line, so that templates/blood-ui can read it" } }
        if name == "url" { second = value.clone() } else { first = value.clone() }
    }
    let path = ""
    let parts = (if first.is_empty() { second } else { first }).split("/")
    for i in 3..parts.len() { if !parts[i].is_empty() { path.push("/${parts[i]}") } }
    path
}

/// Where Blood keeps the packages it has fetched.
priv fn packages() -> str needs { std.sys.Env } {
    if std.sys.Env.var("BLOOD_PKG_CACHE") is .Some(dir) { return dir.clone() }
    if std.sys.Env.var("XDG_CACHE_HOME") is .Some(dir) { if !dir.is_empty() { return "$dir/blood/v1/pkgs" } }
    "${std.sys.Env.var("HOME") ?? ""}/.cache/blood/v1/pkgs"
}

priv fn hash_of(name: str) -> str needs { std.sys.Process } fails { Problem } {
    let parts = run(["pkg", "why", name.clone()])?.split("blake3:")
    if parts.len() < 2u64 { fail Problem { message: "`blood pkg why $name` does not say where it is: run `blood pkg lock`" } }
    parts[1].split("\n")[0].trim().clone()
}

/// Run `blood` and return what it prints.
priv fn run(args: [str]) -> str needs { std.sys.Process } fails { Problem } {
    let cmd = std.sys.command("blood")
    for a in args { std.sys.arg(mut cmd, a) }
    cmd.timeout_ns = 0u64
    try { std.sys.Process.run(cmd)?.stdout.clone() } catch {
        std.sys.Nonzero { output } => fail Problem { message: output.stderr.clone() }
        _ => fail Problem { message: "`blood` did not start" }
    }
}
```

```html title="templates/blood-ui/frame.html"
{# The frame of a block. It is part of the page, so hosts that forbid frames from an address still show it.
Made from templates/blood-ui/frame.html. Changes in templates/partials are lost. #}
{% if UNKNOWN %}{% include "a block that is not in templates/blood-ui/blocks/main.blood. It has: NAMES" %}{% endif %}
<figure class="blood-ui">
<iframe title="{{ title }}" height="{{ height }}" loading="lazy" style="display: block; width: 100%; border: 0" srcdoc="<!doctype html>
<html lang='en'>
<meta charset='utf-8'>
<meta name='color-scheme' content='light dark'>
<title>{{ title | escape | escape }}</title>
<style>
html, body { margin: 0; height: 100%; overflow: hidden; }
#surface { height: 100%; user-select: none; touch-action: pan-y pinch-zoom; }
#waiting, #error { font: 1rem system-ui; margin: 1rem; }
#waiting { position: absolute; animation: wait 5s step-end; }
@keyframes wait { from { visibility: hidden; } }
</style>
<body data-block='{{ block }}'>
<p id='waiting'>This part needs JavaScript. It is not shown while you edit.</p>
<p id='error' role='alert' hidden></p>
<div id='surface' role='group' aria-label='{{ title | escape | escape }}'><canvas id='back'></canvas><canvas id='labels'></canvas><div id='access'></div></div>
<script type='module' src='TOP/blood-ui/host.js'></script>"></iframe>
{% if content %}<figcaption>{{ content }}</figcaption>{% endif %}
</figure>
```

```js title="templates/blood-ui/blood-ui.js"
// Made from templates/blood-ui. Changes in static/blood-ui are lost.
// Runs inside the frame of a block, beside the browser files of Blood UI.
import * as render from './render.js'

// Draw with Canvas 2D. With WebGPU, a block stays empty when the browser loses the graphics device.
Object.defineProperty(navigator, 'gpu', { value: undefined })

export const load = (path) => render.load(path === 'surface.wasm' ? new URL('blocks.wasm?VERSION', import.meta.url) : path)

/** Opens the block that the page asks for. They are all in one file. */
export function openBlock(wasm, width, height, reduced) {
  const name = new TextEncoder().encode(document.body.dataset.block)
  const at = wasm.blood_alloc(name.length, 16)
  new Uint8Array(wasm.memory.buffer, at, name.length).set(name)
  const handle = wasm.open_block(at, name.length, width, height, reduced)
  wasm.blood_free(at, name.length)
  if (!handle) throw Error(`There is no block "${document.body.dataset.block}"`)
  document.getElementById('waiting').remove()
  return handle
}

/** Blood UI's own drawing, and its triangles, which it hands over but does not draw in a browser. */
export async function renderer(back, fail, overlay) {
  const [kind, draw, destroy] = await render.renderer(back, fail, overlay)
  const triangles = trianglesAbove(document.getElementById('back'))
  return [kind, (frame, width, height, scale, targets) => {
    for (const text of frame.runs) if (!text.roomy) makeRoom(text)
    triangles(frame, width, height, scale)
    return draw(frame, width, height, scale, targets)
  }, destroy]
}

/** Blood UI guesses how wide a text is, and would cut off its last letter when the font is wider. */
function makeRoom(text) {
  const room = text.size + text.w / 8
  text.x -= room * text.align / 2
  text.w += room
  text.roomy = true
}

const VERTEX = `#version 300 es
in vec2 p; in vec4 ink; in vec4 clip; in float r; uniform vec2 size; out vec2 at; out vec4 c; flat out vec4 k; flat out float rr;
void main() { at = p; c = ink; k = clip; rr = r; gl_Position = vec4(p / size * vec2(2, -2) + vec2(-1, 1), 0, 1); }`
// Cut to a box with round corners, and from linear light to sRGB.
const FRAGMENT = `#version 300 es
precision highp float; in vec2 at; in vec4 c; flat in vec4 k; flat in float rr; out vec4 o;
void main() {
  vec2 q = abs(at - k.xy - k.zw * .5) - k.zw * .5 + rr;
  float inside = clamp(.5 - length(max(q, 0.)) - min(max(q.x, q.y), 0.) + rr, 0., 1.);
  if (c.a <= 0. || inside <= 0.) discard;
  vec3 l = max(c.rgb / c.a, 0.);
  vec3 s = mix(l * 12.92, 1.055 * pow(l, vec3(1. / 2.4)) - .055, step(.0031308, l));
  o = vec4(s, 1) * c.a * inside;
}`

/** The number in 16 bits. */
const half = (bits) => {
  const power = bits >> 10 & 31, rest = bits & 1023, sign = bits & 32768 ? -1 : 1
  return power ? sign * (1024 + rest) * 2 ** (power - 25) : sign * rest * 2 ** -24
}

function trianglesAbove(shapes) {
  let gl, size, canvas
  const open = () => {
    canvas = document.createElement('canvas')
    canvas.setAttribute('aria-hidden', 'true')
    shapes.after(canvas)
    gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: true })
    if (!gl) throw Error('This block needs WebGL 2, which this browser does not have')
    const program = gl.createProgram()
    for (const [kind, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(kind)
      gl.shaderSource(shader, text)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    let offset = 0
    for (const [name, count] of [['p', 2], ['ink', 4], ['clip', 4], ['r', 1]]) {
      const at = gl.getAttribLocation(program, name)
      gl.enableVertexAttribArray(at)
      gl.vertexAttribPointer(at, count, gl.FLOAT, false, 44, offset)
      offset += count * 4
    }
    size = gl.getUniformLocation(program, 'size')
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  }
  return (frame, width, height, scale) => {
    const count = frame.triCount
    if (!count && !gl) return
    if (!gl) open()
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    gl.viewport(0, 0, canvas.width, canvas.height)
    if (!count) return
    const from = new DataView(frame.tris.buffer, frame.tris.byteOffset, count * 64)
    const clips = frame.clipCount ? new DataView(frame.clips.buffer, frame.clips.byteOffset, frame.clipCount * 32) : null
    const data = new Float32Array(count * 33)
    let to = 0
    for (let i = 0; i < count * 64; i += 64) {
      const slot = from.getUint32(i + 48, true), at = (slot & 0xffff) * 32
      const clip = slot !== 0xffffffff && at < frame.clipCount * 32 ? [0, 4, 8, 12, 16].map((k) => clips.getFloat32(at + k, true)) : [-1e4, -1e4, 2e4, 2e4, 0]
      for (let corner = i; corner < i + 24; corner += 8) {
        data[to++] = from.getFloat32(corner, true)
        data[to++] = from.getFloat32(corner + 4, true)
        for (let k = 0; k < 8; k += 2) data[to++] = half(from.getUint16(corner + 24 + k, true))
        data.set(clip, to)
        to += 5
      }
    }
    gl.uniform2f(size, width, height)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
    gl.drawArrays(gl.TRIANGLES, 0, count * 3)
  }
}
```

```blood title="templates/blood-ui/blocks/frame.blood"
/// Connects the blocks in main.blood to the browser files of Blood UI (`ui.web`), in one WebAssembly file.
namespace blocks

/// What the browser asks a block to do.
priv enum Ask {
    Open { width: f32, height: f32, still: bool }
    Step { now: u64, kind: u32, mods: u32, a: i32, b: i32 }
    Edit { id: u64, time: u64, basis: u64, command: u32, anchor: u32, caret: u32, text: Vec<u8> }
    Close
}

/// One question to the block called `name`. main.blood offers it to each block.
pub struct Call {
    priv name: str
    priv ask: Ask
    /// The address of its `Live`, or 0 as long as there is none.
    priv live: u64
    priv done: bool = false
    priv header: Vec<u32> = []
    priv frame: Frame = Frame {}
}

priv struct Live<Model: std.Storable, Msg: std.Storable> {
    model: Model
    surface: ui.web.Surface<Msg>
}

/// What is on the screen, for the browser to read.
priv struct Frame {
    text: Vec<u8> = []
    quads: Vec<ui.engine.QuadInst> = []
    tris: Vec<ui.engine.TriInst> = []
    icons: Vec<ui.engine.IconRun> = []
    runs: Vec<ui.engine.TextRun> = []
    glyphs: Vec<ui.engine.GlyphInst> = []
    strokes: Vec<ui.engine.StrokeInst> = []
    images: Vec<ui.engine.ImageInst> = []
    clips: Vec<ui.engine.ClipRect> = []
    controls: Vec<ui.engine.A11yNode> = []
    names: Vec<u8> = []
    surfaces: Vec<ui.web.SurfaceWire> = []
}

/// Add a block. `first` is sent at the start, for what moves by itself, but not for readers who asked for less motion.
pub fn Call.block<Model: std.Storable, Msg: std.Clone + std.Storable>(
    mut c: Call,
    name: str,
    start: fn(bool) -> Model,
    draw: fn(Model, mut ui.View<Msg>) -> (),
    on: fn(mut Model, move Msg, move ui.Cmds<Msg>) -> ui.Cmds<Msg>,
    first: Option<Msg> = .None,
) {
    if c.name != name { return }
    if c.ask is .Open { width, height, still } {
        let s = Live<Model, Msg> { model: start(still), surface: ui.web.Surface.open<Msg>(width, height, still) }
        if !still { if first is .Some(msg) { ui.dispatch_with(mut s.surface.win, mut s.model, msg.clone(), |m, mut v| draw(m, mut v), |mut m, move x, move to| on(mut m, move x, move to)) } }
        c.live = std.hot.box_new<Live<Model, Msg>>(move s)
        c.done = true
        return
    }
    if c.ask is .Close { c.done = std.hot.try_box_drop<Live<Model, Msg>>(c.live); return }
    let .Some(s) = std.hot.try_box_take<Live<Model, Msg>>(c.live) else { return }
    let live = c.live
    defer { std.hot.box_put<Live<Model, Msg>>(live, move s) }
    match c.ask {
        .Step { now, kind, mods, a, b } => {
            let h = s.surface.step_with(mut s.model, now, kind, mods, a, b, |m, mut v| draw(m, mut v), |mut m, move x, move to| on(mut m, move x, move to))
            c.header = []
            for _ in 0..ui.web.HEADER_WORDS { c.header.push(0u32) }
            c.done = ui.web.write_header(h, mut c.header[0u64..ui.web.HEADER_WORDS]) != 0u32
            c.frame = frame_of(s.surface)
        }
        .Edit { id, time, basis, command, anchor, caret, text } => {
            c.done = s.surface.edit_with(mut s.model, id, time, basis, command, anchor, caret, text.view_of(), |m, mut v| draw(m, mut v), |mut m, move x, move to| on(mut m, move x, move to))
        }
        _ => {}
    }
}

priv fn frame_of<Msg>(s: ui.web.Surface<Msg>) -> Frame {
    Frame {
        text: (if s.shell.core.fb.text.is_empty() { s.win.slab.v.decl.bytes } else { s.shell.core.fb.text }).clone()
        quads: s.shell.core.fb.quads.clone()
        tris: s.shell.core.fb.tris.clone()
        icons: s.shell.core.fb.icons.clone()
        runs: s.runs.clone()
        glyphs: s.shell.core.fb.glyphs.clone()
        strokes: s.shell.core.fb.strokes.clone()
        images: s.shell.core.fb.images.clone()
        clips: s.shell.core.fb.clips.clone()
        controls: s.controls.clone()
        names: copy_of(s.win.a11y.curr.name_bytes())
        surfaces: s.surfaces.clone()
    }
}

/// A block on a page, between two calls.
priv struct Open {
    name: str
    live: u64
    frame: Frame
}

priv fn ask(handle: u64, move what: Ask) -> Option<Call> {
    let .Some(o) = std.hot.try_box_take<Open>(handle) else { return .None }
    let c = Call { name: o.name.clone(), ask: move what, live: o.live }
    all(mut c)
    if c.ask is .Step { .. } { o.frame = move c.frame; c.frame = Frame {} }
    std.hot.box_put<Open>(handle, move o)
    .Some(move c)
}

/// 0 when main.blood has no block with this name.
@export("open_block")
pub fn open_block(name: [u8], width: f32, height: f32, still: bool) -> u64 {
    let c = Call { name: std.text.from_utf8_lossy(name), ask: .Open { width, height, still }, live: 0u64 }
    all(mut c)
    if !c.done { return 0u64 }
    std.hot.box_new<Open>(Open { name: c.name.clone(), live: c.live, frame: Frame {} })
}

@export("close_surface")
pub fn close_surface(handle: u64) -> bool {
    let .Some(c) = ask(handle, .Close) else { return false }
    std.hot.try_box_drop<Open>(handle) && c.done
}

@export("step_surface")
pub fn step_surface(handle: u64, now: u64, kind: u32, mods: u32, a: i32, b: i32, mut header: [u32]) -> u32 {
    let .Some(c) = ask(handle, .Step { now, kind, mods, a, b }) else { return 0u32 }
    if c.done { hand_over(c.header.view_of(), mut header) } else { 0u32 }
}

@export("edit_surface")
pub fn edit_surface(handle: u64, id: u64, time: u64, basis: u64, command: u32, anchor: u32, caret: u32, text: [u8]) -> bool {
    let .Some(c) = ask(handle, .Edit { id, time, basis, command, anchor, caret, text: copy_of(text) }) else { return false }
    c.done
}

priv fn copy_of(bytes: [u8]) -> Vec<u8> {
    let out: Vec<u8> = []
    for b in bytes { out.push(b) }
    out
}

/// The number of things there are. They are copied only if there is room for all.
priv fn hand_over<T: std.Copy>(things: [T], mut out: [T]) -> u32 {
    if things.len() <= out.len() { for i in 0..things.len() { out[i] = things[i] } }
    things.len().to_u32()
}

@export("read_surface_text")
pub fn read_surface_text(handle: u64, mut out: [u8]) -> u32 { let .Some(o) = std.hot.try_box_take<Open>(handle) else { return 0u32 }; let n = hand_over(o.frame.text.view_of(), mut out); std.hot.box_put<Open>(handle, move o); n }

@export("read_surface_quads")
pub fn read_surface_quads(handle: u64, mut out: [ui.engine.QuadInst]) -> u32 { let .Some(o) = std.hot.try_box_take<Open>(handle) else { return 0u32 }; let n = hand_over(o.frame.quads.view_of(), mut out); std.hot.box_put<Open>(handle, move o); n }

@export("read_surface_tris")
pub fn read_surface_tris(handle: u64, mut out: [ui.engine.TriInst]) -> u32 { let .Some(o) = std.hot.try_box_take<Open>(handle) else { return 0u32 }; let n = hand_over(o.frame.tris.view_of(), mut out); std.hot.box_put<Open>(handle, move o); n }

@export("read_surface_icons")
pub fn read_surface_icons(handle: u64, mut out: [ui.engine.IconRun]) -> u32 { let .Some(o) = std.hot.try_box_take<Open>(handle) else { return 0u32 }; let n = hand_over(o.frame.icons.view_of(), mut out); std.hot.box_put<Open>(handle, move o); n }

@export("read_surface_runs")
pub fn read_surface_runs(handle: u64, mut out: [ui.engine.TextRun]) -> u32 { let .Some(o) = std.hot.try_box_take<Open>(handle) else { return 0u32 }; let n = hand_over(o.frame.runs.view_of(), mut out); std.hot.box_put<Open>(handle, move o); n }

@export("read_surface_glyphs")
pub fn read_surface_glyphs(handle: u64, mut out: [ui.engine.GlyphInst]) -> u32 { let .Some(o) = std.hot.try_box_take<Open>(handle) else { return 0u32 }; let n = hand_over(o.frame.glyphs.view_of(), mut out); std.hot.box_put<Open>(handle, move o); n }

@export("read_surface_strokes")
pub fn read_surface_strokes(handle: u64, mut out: [ui.engine.StrokeInst]) -> u32 { let .Some(o) = std.hot.try_box_take<Open>(handle) else { return 0u32 }; let n = hand_over(o.frame.strokes.view_of(), mut out); std.hot.box_put<Open>(handle, move o); n }

@export("read_surface_images")
pub fn read_surface_images(handle: u64, mut out: [ui.engine.ImageInst]) -> u32 { let .Some(o) = std.hot.try_box_take<Open>(handle) else { return 0u32 }; let n = hand_over(o.frame.images.view_of(), mut out); std.hot.box_put<Open>(handle, move o); n }

@export("read_surface_clips")
pub fn read_surface_clips(handle: u64, mut out: [ui.engine.ClipRect]) -> u32 { let .Some(o) = std.hot.try_box_take<Open>(handle) else { return 0u32 }; let n = hand_over(o.frame.clips.view_of(), mut out); std.hot.box_put<Open>(handle, move o); n }

@export("read_surface_controls")
pub fn read_surface_controls(handle: u64, mut out: [ui.engine.A11yNode]) -> u32 { let .Some(o) = std.hot.try_box_take<Open>(handle) else { return 0u32 }; let n = hand_over(o.frame.controls.view_of(), mut out); std.hot.box_put<Open>(handle, move o); n }

@export("read_surface_names")
pub fn read_surface_names(handle: u64, mut out: [u8]) -> u32 { let .Some(o) = std.hot.try_box_take<Open>(handle) else { return 0u32 }; let n = hand_over(o.frame.names.view_of(), mut out); std.hot.box_put<Open>(handle, move o); n }

@export("read_surface_surfaces")
pub fn read_surface_surfaces(handle: u64, mut out: [ui.web.SurfaceWire]) -> u32 { let .Some(o) = std.hot.try_box_take<Open>(handle) else { return 0u32 }; let n = hand_over(o.frame.surfaces.view_of(), mut out); std.hot.box_put<Open>(handle, move o); n }
```
