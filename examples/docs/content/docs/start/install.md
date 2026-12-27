---
title: "Install redpen"
description: "Run redpen from the Nix flake, inside the development shell, or by building the Blood binary from source."
order: 2
---

redpen is a Blood 0.0.25 program. The repository ships a Nix flake that pins the compiler and package dependencies, so the same build works on macOS and Linux without installing Blood globally.

## Run from the Nix flake

The fastest way to try the current revision is `nix run`:

```bash
git clone https://github.com/steveyackey/redpen.git
cd redpen
nix run . -- --help
```

Build a release binary at `./result/bin/redpen`:

```bash
nix build
./result/bin/redpen --help
```

## Enter the development shell

Inside the dev shell you get `blood`, the pinned dependencies, image tools, and the helper commands used in this repository:

```bash
nix develop
blood check
blood test
blood run -- build examples/docs -o public
```

{{< callout type="note" title="Run commands through nix develop" >}}
If you prefer not to enter an interactive shell, prefix commands with `nix develop -c`, for example `nix develop -c blood test`.
{{< /callout >}}

## Build from source with Blood

If Blood 0.0.25 is already on your `PATH`, fetch the package dependencies and run the CLI entry point directly:

```bash
blood pkg install
blood run -- --help
```

## Check the installation

Print the version and run the test suite:

```bash
redpen --help
blood check
blood test
```

{{< details summary="What does the dev shell provide?" >}}
The flake's dev shell includes the Blood compiler, the `pkg/md`, `pkg/yaml`, and `pkg/syntax` packages pinned in `package.lock`, plus the optional image tools used by `scripts/optimize-images.sh`: ImageMagick, `cwebp`, `avifenc`, `oxipng`, `pngquant`, and `jpegoptim`.

You do not need the image tools to build a site; missing tools are skipped with a message.
{{< /details >}}

## Updating

The flake pins the Blood toolchain. To move to a newer revision, update the repository and rebuild:

```bash
git pull --ff-only
nix build
```

{{< callout type="warning" title="Do not rely on a global Blood version" >}}
A different Blood release on your `PATH` may not match the pinned packages. Prefer `nix develop -c ...` or the `./result/bin/redpen` binary when you need reproducible output.
{{< /callout >}}

## Next

Continue with the [quickstart](quickstart.md) to render your first site.
