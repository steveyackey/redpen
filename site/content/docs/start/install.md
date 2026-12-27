---
title: "Install redpen"
description: "Install redpen from a prebuilt release binary, run it from the Nix flake, or build it from source with Blood."
order: 2
sidebar_label: "Install"
---

redpen ships as a single native executable. Use the release installer for the shortest path, the Nix flake for reproducible builds, or the Blood toolchain to work on redpen itself.

## Supported platforms

| Platform | Prebuilt release | Notes |
| --- | --- | --- |
| Linux x86_64 | Yes | `redpen-linux-x86_64.tar.gz` |
| Linux arm64 | Yes | `redpen-linux-aarch64.tar.gz` |
| macOS arm64 (Apple silicon) | Yes | `redpen-macos-arm64.tar.gz` |
| macOS Intel | No | Blood requires Apple silicon |
| Windows | No | Build from source only, unsupported by the installer and updater |

## Install a prebuilt binary

```sh title="terminal"
curl -fsSL https://github.com/steveyackey/redpen/releases/latest/download/install.sh | sh
redpen --version
```

The installer detects the platform, downloads the matching release asset, verifies its SHA-256 checksum, and installs the binary to `~/.local/bin/redpen`. Add that directory to your `PATH` if the installer reminds you to.

| Environment variable | Effect |
| --- | --- |
| `REDPEN_INSTALL_DIR` | Install directory; defaults to `~/.local/bin` |
| `REDPEN_VERSION` | Pin a release tag such as `v0.1.0` (a leading `v` is added if omitted) |

Supported release assets are listed in [Releases](../reference/releases.md).

## Run from the Nix flake

The repository's flake exposes `redpen` as `packages.default` and pins Blood and every package dependency, so you do not need a local Blood toolchain.

```sh title="terminal"
# Run once without installing
nix run github:steveyackey/redpen -- --help
nix run github:steveyackey/redpen -- new my-site
nix run github:steveyackey/redpen -- build my-site

# Ephemeral shell with redpen on PATH
nix shell github:steveyackey/redpen -c redpen --help

# Install into your Nix profile
nix profile install github:steveyackey/redpen
redpen --version
```

To update a Nix-managed install, use `nix profile upgrade` or `nix flake update` rather than `redpen update`. Nix builds are cached on Cachix at https://redpen.cachix.org, which `flake.nix` configures automatically.

### Work on redpen from a clone

```sh title="terminal"
git clone https://github.com/steveyackey/redpen.git
cd redpen
nix develop          # Blood 0.0.25, pinned packages, image tools, bloodtest
nix build            # release binary at ./result/bin/redpen
./result/bin/redpen --help
```

Inside `nix develop`, run the CLI without building a binary with `blood run -- <args>`, or invoke the built binary as `./result/bin/redpen`. The dev shell also provides `scripts/check.sh` and the optional image tools used by the image pipeline.

## Build from source with Blood

redpen targets **Blood 0.0.25** and pins its dependencies (`md`, `html`, `yaml`, `syntax`) in `package.blood` and `package.lock`. With a matching Blood compiler on your `PATH`:

```sh title="terminal"
blood pkg install
blood run -- --help
```

To produce an optimized executable directly:

```sh title="terminal"
blood build redpen.main --release -o redpen
./redpen --version
```

{{< callout type="warning" title="Use the pinned Blood version" >}}
A different Blood release on your `PATH` may not match the pinned packages. Prefer `nix develop -c ...`, `nix build`, or a release binary when you need reproducible output.
{{< /callout >}}

## Verify the installation

```sh title="terminal"
redpen version        # prints: redpen <version>
redpen help           # command summary
```

## Updating

Release-binary installs can update themselves from GitHub Releases:

```sh title="terminal"
redpen update --check      # compare current and latest versions
redpen update              # download, verify SHA-256, replace this binary
redpen update --force      # reinstall the latest release
```

`redpen update` refuses to overwrite Nix-managed installs under `/nix/store`, `~/.nix-profile`, `/etc/profiles`, or `/run/current-system`; update those with Nix instead. See the [CLI reference](../reference/cli.md#update) and [Releases](../reference/releases.md).

## Next

Continue with the [Quickstart](quickstart.md) to render your first site.
