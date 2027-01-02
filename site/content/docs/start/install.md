---
title: "Install redpen"
description: "Install redpen from a prebuilt release binary, run it from a Docker image or the Nix flake, or build it from source with Blood."
order: 2
sidebar_label: "Install"
updated: "2027-01-01"
---

redpen is one program. On macOS, Linux, and Windows, a single command installs it. There is also a Docker image, and a flake for people who use Nix. To work on redpen itself, build it with Blood.

## Supported platforms

| Platform | Prebuilt release | Notes |
| --- | --- | --- |
| Linux x86_64 | Yes | `redpen-linux-x86_64.tar.gz`. Needs glibc 2.34, as in Ubuntu 22.04 or Debian 12, or later (releases before 0.39 need 2.36); on an older system, use the [Docker image](#with-docker) |
| Linux arm64 | Yes | `redpen-linux-aarch64.tar.gz`. Needs the same |
| macOS 15 or later, arm64 (Apple silicon) | Yes | `redpen-macos-arm64.tar.gz` |
| macOS Intel | No | There is no build yet; use the [Docker image](#with-docker) |
| Windows x86_64 (10 or 11) | Yes | `redpen-windows-x86_64.zip` |
| Windows on ARM (11) | Yes | Runs the x86_64 program; there is no ARM build yet |

## macOS and Linux

```sh title="terminal"
curl -fsSL https://use-redpen.dev/install.sh | sh
redpen --version
```

The short address leads to the installer of the latest release on GitHub. You can [read the script](https://github.com/steveyackey/redpen/blob/main/scripts/install.sh) first, or use the full address:

```sh title="terminal"
curl -fsSL https://github.com/steveyackey/redpen/releases/latest/download/install.sh | sh
```

If your shell cannot find `redpen`, add its directory to your `PATH`:

```sh title="terminal"
export PATH="$HOME/.local/bin:$PATH"
```

Put that line in `~/.zshrc` or `~/.bashrc` to keep it.

The installer detects the platform, downloads the matching release asset, verifies its SHA-256 checksum, and installs the binary to `~/.local/bin/redpen`.

| Environment variable | Effect |
| --- | --- |
| `REDPEN_INSTALL_DIR` | Install directory; defaults to `~/.local/bin` |
| `REDPEN_VERSION` | A release to install instead of the newest, such as `0.38.0`. [Deploying](../guides/deploying.md#which-redpen-builds-your-site) shows how a host uses the one that your site names |

Supported release assets are listed in [Releases](../reference/releases.md).

## Windows

In PowerShell:

```powershell title="PowerShell"
irm https://use-redpen.dev/install.ps1 | iex
redpen --version
```

The short address leads to the installer of the latest release on GitHub. You can [read the script](https://github.com/steveyackey/redpen/blob/main/scripts/install.ps1) first, or use the full address, `https://github.com/steveyackey/redpen/releases/latest/download/install.ps1`. It works in Windows PowerShell 5.1 and PowerShell 7.

The installer downloads the release zip, verifies its SHA-256 checksum, and puts `redpen.exe` in `%LOCALAPPDATA%\Programs\redpen`. It adds that directory to your user `PATH` and says so; terminals that are already open need a restart. It needs no administrator rights and leaves the execution policy as it is. `REDPEN_INSTALL_DIR` and `REDPEN_VERSION` work as they do on macOS and Linux:

```powershell title="PowerShell"
$env:REDPEN_INSTALL_DIR = "D:\tools"
irm https://use-redpen.dev/install.ps1 | iex
```

### Windows warnings

`redpen.exe` is not signed, so what Windows says depends on how it arrived:

- **With the command above**, the file does not carry the mark that browsers put on downloads, so SmartScreen does not ask about it.
- **With the zip downloaded in a browser**, Windows can show "Windows protected your PC" when you open the program. Compare its checksum with the `.sha256` file in the release, then choose **More info** and **Run anyway**.
- **With Smart App Control turned on**, Windows 11 can block unsigned programs that Microsoft does not know yet, however they were installed. It has no exception for a single program.

### Windows Subsystem for Linux

Inside WSL, use the macOS and Linux command. That installs the Linux program. We have not tested it there.

### Names on Windows

Windows cannot store some names, such as `con` or `a:b`. A page whose URL needs one builds on macOS and Linux, and stops the build with an explanation on Windows.

## With Docker

The image holds the same Linux binaries, for x86_64 and arm64. Run it in the directory of your site, or in an empty one to start a new site:

```sh title="terminal"
docker run --rm -v "${PWD}:/site" ghcr.io/steveyackey/redpen new my-site
cd my-site
docker run --rm -it -p 127.0.0.1:8080:8080 -v "${PWD}:/site" ghcr.io/steveyackey/redpen edit
```

`edit` prints a link. Open it to sign in and write. Press {{< kbd >}}Ctrl+C{{< /kbd >}} to stop.

- **Keep `127.0.0.1:` in `-p`.** Without it, Docker offers the port to your whole network.
- **Another port:** with `-p 127.0.0.1:3000:8080`, change 8080 to 3000 in the printed link.
- **Files belong to you.** redpen writes as the owner of the mounted directory, so you never need `--user`.
- **Dates are in UTC.** To date new files by your own calendar, add `-e TZ=America/Chicago` with the name of your time zone. The editor uses the date of your browser, so it needs no setting.

To type `redpen edit` as usual, add this to `~/.zshrc` or `~/.bashrc`:

```sh title="~/.zshrc"
redpen() {
  case "${1-}" in serve | edit) set -- -p 127.0.0.1:8080:8080 ghcr.io/steveyackey/redpen "$@" ;;
    *) set -- ghcr.io/steveyackey/redpen "$@" ;;
  esac
  docker run --rm -it -v "${PWD}:/site" "$@"
}
```

Or keep a `compose.yaml` next to `site.yaml` and run `docker compose up`:

```yaml title="compose.yaml"
services:
  redpen:
    image: ghcr.io/steveyackey/redpen
    command: edit
    ports:
      - "127.0.0.1:8080:8080"
    volumes:
      - .:/site
```

| Tag | Points to |
| --- | --- |
| `latest` | The newest release |
| `X.Y`, such as `0.7` | The newest patch release of that version |
| `X.Y.Z`, such as `0.7.1` | One release. Use this in CI |

Update with `docker pull ghcr.io/steveyackey/redpen`. Inside the image, `redpen update` updates only your site.

## With Nix

The repository's flake exposes `redpen` as `packages.default` and pins Blood and every package dependency, so you do not need a local Blood toolchain.

```sh title="terminal"
# Install into your Nix profile
nix profile install github:steveyackey/redpen
redpen --version

# Or run it once without installing
nix run github:steveyackey/redpen -- new my-site

# Or open a shell with redpen on PATH
nix shell github:steveyackey/redpen
```

To update a Nix-managed install, use `nix profile upgrade redpen` or `nix flake update` rather than `redpen update`. Nix builds are cached in the [redpen Cachix cache](https://redpen.cachix.org), which `flake.nix` configures automatically.

### Work on redpen from a clone

```sh title="terminal"
git clone https://github.com/steveyackey/redpen.git
cd redpen
nix develop          # Blood 0.0.30, bloodtest, and Python
nix build            # release binary at ./result/bin/redpen
./result/bin/redpen --help
```

Inside `nix develop`, run the CLI without building a binary with `blood run -- <args>`, or invoke the built binary as `./result/bin/redpen`. `scripts/check.sh` runs the checks, the tests, and the example builds.

## Build from source with Blood

redpen targets **Blood 0.0.30** and pins its dependencies (`md`, `html`, `yaml`, `syntax`, and `image`) in `package.blood` and `package.lock`. With a matching Blood compiler on your `PATH`:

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
`package.blood` names the version in `toolchain`. Another Blood on your `PATH` switches to that version and asks before it downloads it. Without a terminal it stops instead, and on Windows you install that version yourself. Prefer `nix develop -c ...`, `nix build`, or a release binary when you need reproducible output.
{{< /callout >}}

## Verify the installation

```sh title="terminal"
redpen version        # prints: redpen <version>
redpen help           # command summary
```

## Updating

`redpen update` downloads the latest release, checks its SHA-256, and replaces the program. In the folder of a site, it brings the site up to date too: it shows what would change and asks first. See [Updating](../guides/updating.md).

```sh title="terminal"
redpen update --check      # show what is new, and change nothing
redpen update              # update redpen, and the site you are in
redpen update --force      # reinstall the latest release
```

On Windows, the replaced program stays next to the new one as `redpen.exe.old` until the next update.

`redpen update` refuses to overwrite Nix-managed installs under `/nix/store`, `~/.nix-profile`, `/etc/profiles`, or `/run/current-system`; update those with Nix instead. See the [CLI reference](../reference/cli.md#update) and [Releases](../reference/releases.md).

## Uninstall

Delete the program. Your sites stay as they are.

```sh title="macOS and Linux"
rm ~/.local/bin/redpen
```

```powershell title="Windows"
Remove-Item -Recurse "$env:LOCALAPPDATA\Programs\redpen"
```

With Nix, run `nix profile remove redpen`. With Docker, run `docker image rm ghcr.io/steveyackey/redpen`. If you chose another directory with `REDPEN_INSTALL_DIR`, delete the program there.

## License

redpen is open source under the [MIT license](https://github.com/steveyackey/redpen/blob/main/LICENSE).

## Next

Continue with the [Quickstart](quickstart.md) to render your first site.
