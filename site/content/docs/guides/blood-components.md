---
title: "Components written in Blood"
sidebar_label: "Blood components"
description: "Put interactive parts on a page with Blood: small ones in HTML with blood-web, and animations with Blood UI or a library for it such as SerumUI."
order: 10
updated: "2027-01-01"
aliases: ["/docs/guides/blood-ui/"]
---

{{< callout type="warning" title="Experimental" >}}
[blood-web](https://github.com/anomalyco/blood-web) says about itself: "do not rely on it. It may change entirely or be removed without notice." Blood UI's support for browsers changes with each version of Blood. The files below name one version of each, which stays until you change it. redpen's promise that [sites keep working](updating.md) covers redpen, not them.
{{< /callout >}}

A calculator or an animation needs a program in the browser. You can write one in [Blood](https://blood-lang.org). This one is live:

{{< estimate people="12" price="8" >}}

A [hook](hooks.md) turns it into an ordinary [component](components.md) before each build, so you use it like any other:

```markdown title="content/pages/examples.md"
{{< estimate people="12" price="8" >}}
```

There are two kinds, and a site can have both:

| | blood-web | Blood UI |
| --- | --- | --- |
| Good for | Calculators and the like, with fields in Markdown | Animations, demos of an app, parts from a library such as [SerumUI](#component-libraries-serumui) |
| The page has | HTML, in the look of your stylesheet | A picture that Blood UI draws, in its own look, with real buttons for the keyboard and screen readers on top |
| Without JavaScript | All of it, as it is at the start | The text between the tags |
| The browser loads, compressed | About 60 KB | 300 to 360 KB, once for all blocks |

Pages without such a component load nothing more. For a part that only shows something, an [HTML component](components.md) is simpler.

## What you need

- Blood 0.0.30, where you write and where you deploy
- `wasm-ld` from [LLVM](https://llvm.org) 21 or later. On Debian and Ubuntu it is in the package `lld-21`, and an older one stops with "Unknown attribute kind". When it is not on your `PATH`, or has another name such as `wasm-ld-21`, put its full path into the variable `BLOOD_WASM_LD`
- The usual folders: `static_dir: static`, `templates_dir: templates`, and your pages in `content/`

This was tried on Linux in Chromium. It was not tried on a Mac, on Windows, or in Firefox and Safari.

## Set it up

{{< steps >}}

1. In the folder of your site, copy the files of the components on this page. You can [look at them](https://github.com/steveyackey/redpen/tree/main/site/blood) first. It keeps files that you already have, and may end with an error that names them:

   ```sh title="terminal"
   curl -L https://github.com/steveyackey/redpen/archive/refs/heads/main.tar.gz | tar -xzk --strip-components=3 redpen-main/site/blood/workspace.blood redpen-main/site/blood/package.lock redpen-main/site/blood/templates
   ```

2. Add the hooks, and allow the one script that starts the components of blood-web:

   ```yaml title="site.yaml"
   hooks:
     before_build:
       - blood run islands.main
       - blood run blood_ui.main
   allowed_scripts: [/islands/blood-boot-prod.min.js]
   ```

3. Keep what the hooks make out of Git:

   ```text title=".gitignore"
   static/islands/
   static/blood-ui/
   templates/components/estimate.html
   templates/partials/blood-ui.html
   ```

4. Add the [styles](#styles), put a tag from this page on one of yours, and run `redpen build --hooks` once. It takes about a minute, and makes files that `redpen serve` needs from the start. Then run `redpen serve`. After that, only a change to the Blood files takes more than a moment.

{{< /steps >}}

{{< details summary="Your site already uses blood-web or Blood UI" >}}
The command keeps your `workspace.blood`, `package.lock`, and `package.blood`, so add by hand what is new in them:

- `workspace.blood` needs the folders of both kinds in `members`: `"templates/islands"`, `"templates/blood-ui/blocks"`, and `"templates/blood-ui/build"`.
- `particles.blood` needs SerumUI and `ui.tokens` in `package.blood`, and its line in `main.blood`, as [shown below](#component-libraries-serumui). Or delete `particles.blood` and `particles.html`.
- `templates/blood-ui/frame.html` from the older guide shows a white box behind a block on a site that is always dark. Delete it before you run the command to get the new one.

Then run `blood pkg lock`.
{{< /details >}}

In a fresh copy of the site, run `redpen build --hooks` first too, before `redpen serve`, `redpen edit`, or `redpen check`.

To use only one kind, take the hook of the other out of `site.yaml` and its folders out of `workspace.blood`, delete its files, and run `blood pkg lock`:

| Kind | Its files |
| --- | --- |
| blood-web | `templates/islands/`, and after a build `static/islands/` and `templates/components/estimate.html` |
| Blood UI | `templates/blood-ui/`, `templates/components/switches.html`, `templates/components/particles.html`, and after a build `static/blood-ui/` and `templates/partials/blood-ui.html` |

Run `blood pkg lock` after each change to a `package.blood` too. It writes the exact versions into `package.lock`.

## With blood-web

`Props` are the fields of the component, with their defaults. `State` is what it remembers while someone uses it, `Msg` is what can happen, `on` changes the state, and `draw` makes the HTML from it.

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

Fields can be text (`str`), whole numbers (`i64`), and on or off (`bool`). The name in `web.App.from` is the name of the tag. For another component, write a file like this one with other names for its types and functions, and add it to both lists in `templates/islands/main.blood`. In [`redpen edit`](editor.md), it is in the {{< kbd >}}/{{< /kbd >}} menu and has a form for its fields.

### Styles

```css title="static/style.css"
[data-bw-island]:not([data-bw-hydrated]) { pointer-events: none; }
.estimate { display: grid; gap: .75rem; justify-items: start; padding: 1.25rem; margin-block: 1.5rem; border: 1px solid var(--border); border-radius: var(--radius); }
.estimate-people { display: flex; align-items: center; gap: .75rem; }
.estimate button { inline-size: 2.5rem; block-size: 2.5rem; font: inherit; font-size: 1.25em; border: 1px solid var(--border); border-radius: var(--radius-s); background: transparent; color: inherit; cursor: pointer; }
.estimate-count { min-inline-size: 7rem; text-align: center; font-variant-numeric: tabular-nums; }
.estimate-total { font-size: 1.75em; font-variant-numeric: tabular-nums; }
.blood-ui figcaption { margin-block-start: .5rem; color: var(--muted); font-size: var(--t-s); }
```

The first line keeps the mouse off a component until its code is there, which takes a few seconds on a slow connection. With the keyboard, a box can still be ticked too early, and then doesn't match the price until the page is loaded again.

## With Blood UI

[Blood UI](https://github.com/anomalyco/blood/tree/main/pkg/ui) is the part of Blood for apps with windows, buttons, and animations. These switches come from its own kit:

{{< switches >}}
Drafts and the weekly summary can be on or off.
{{< /switches >}}

```markdown title="content/pages/examples.md"
{{< switches >}}
Drafts and the weekly summary can be on or off.
{{< /switches >}}
```

Write what the block is about between the tags. It is shown below the block, and it is what search, the Markdown copy, and readers without JavaScript get.

`Model` is what the block remembers, `Msg` is what can happen, `draw` shows the model, and `on` changes it:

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

For another block, write a file like `switches.blood` with its own `namespace`, add it to the list in `templates/blood-ui/blocks/main.blood` in one line, and give it a component. Keep Blood packages of your own that it uses in `templates/blood-ui/` too, because the hook looks there for changes.

### Component libraries: SerumUI

A component library for Blood UI is a Blood package, so you can use its parts next to those of Blood UI. [SerumUI](https://github.com/rishabhx29/serumui) has more than a hundred: tabs, cards, buttons, and many animations. These are its particles and tabs:

{{< particles >}}
Small triangles take the shape of a cube, a sphere, a heart, or a ring.
{{< /particles >}}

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

The library and its version stand in `package.blood`, next to `main.blood`. `ui.tokens` is the part of Blood UI with its colors, which this block uses. Another one works the same way, when it is a Blood package that draws with Blood UI:

```blood title="in templates/blood-ui/blocks/package.blood"
Dep { name: "ui.tokens", source: .Blood }
Dep { name: "serumui", source: .Git { url: "https://github.com/rishabhx29/serumui.git", rev: "47794747f1d280281632af0c33aaa975563d9165" }, allow_ffi: true }
```

A block that moves by itself has its first message at the end of its line in `main.blood`. Readers who asked their system for less motion don't get it, and `still` is `true` for them:

```blood title="in templates/blood-ui/blocks/main.blood"
c.block("particles", blocks.particles.start, blocks.particles.draw, blocks.particles.on, .Some(blocks.particles.Msg.Tick))
```

SerumUI is made by other people, and is fetched from its own address. The shaders on its website are written in JavaScript for that site. What you get here are its Blood components, and some of them are simpler drawings of the same idea.

## When something is wrong

The build stops, and says what to correct:

| What | What it says |
| --- | --- |
| A mistake in the Blood code | The place in the code |
| blood-web: a field that the component doesn't have, or a value that doesn't fit, such as `people="many"` | The page, and the fields or values |
| blood-web: a tag that redpen can't read, such as `yearly` instead of `yearly="true"`, also in an example in code | The file, and the place in the tag |
| blood-web: a tag that the hook did not find | `estimate with these fields, which templates/islands has not drawn` |
| Blood UI: a component whose block is not in the list | The page, the component, and the blocks that there are |
| Blood UI: another version of Blood, which these files don't fit | The file of Blood UI that has changed |
| Files of your own where a hook writes | The file or the folder |
| `static_dir`, `templates_dir`, or `base_url` that the hooks can't work with | The setting |

Know these limits of blood-web:

- The hook looks for tags in the Markdown files in `content/`. It misses a tag in a template or in an HTML page, and one with an unusual entity such as `&nbsp;` in a field. `&amp;lt;` shows as `<`.
- There is no closing tag, so text around a component can't go into it.
- In the editor, the message about a tag that was not found shows for about a second after you change a field, until the hook has drawn the new values.
- Translations were not tried.

And these of Blood UI:

- In [`redpen edit`](editor.md) you see the text below a block and can change it. The block itself runs only in the preview.
- `redpen audit` doesn't look into the frame of a block, so it says nothing about the scripts there.
- Icons and pictures are not drawn in a browser yet. The files that you copied add its triangles, which most animations of SerumUI are made of.
- Names for screen readers come from the library. Try the block with the keyboard and a screen reader before you publish it: SerumUI's `switch_toggle`, for example, has no name.
- Animations keep the processor of a phone busy while they are on the screen. One on a page is plenty.

## Another version, or none

For another version of blood-web or a library, change `rev` in its `package.blood` to another commit, in both lines for blood-web. Run `blood pkg lock`, build, and look at your pages before you publish.

To stop using all this, take the hooks and `allowed_scripts` out of `site.yaml` and the lines above out of `.gitignore`. Delete the files that you copied and what the hooks made. Then remove the tags from your pages, or write an HTML component with the same name for them.
